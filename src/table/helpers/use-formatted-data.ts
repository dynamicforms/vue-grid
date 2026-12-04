/**
 * @file use-formatted-data.ts
 *
 * Vue composable that transforms raw row data into a list of renderable cell values.
 *
 * For each column in the provided definition list the composable:
 *  1. Reads the cell value from the row item using the column's `fieldName`
 *  2. Selects the renderer:
 *     - `nullHandler`, when the value is `null`/`undefined` and the column names one
 *     - the column's own `renderer` otherwise — a registry name (`'plain'` by default) or,
 *       when `renderer` is a function, that function itself, called directly instead of a
 *       registry lookup and then wrapped with `preRender`/`postRender` the same way every
 *       registry renderer already wraps itself
 *  3. Invokes the renderer to produce a `RenderableValue`
 *  4. Merges column-level CSS classes (`fieldName` + optional `cssClass`) with any classes
 *     returned by the renderer itself
 *
 * A cell's value is computed once per record and column definition and kept in the `CellValues` the grid's `CellCache`
 * returns; the renderer runs again when reactive state it read changes.
 *
 * When `addRowResetItem` is `true`, a sentinel `<span class="df-grid-card-break-item">` is
 * appended to the result list, which the card layout uses to force a grid-row break between
 * column groups.
 */
import { RenderableValue } from '@dynamicforms/vuetify-inputs';
import { computed, type ComputedRef, hasInjectionContext, inject, type InjectionKey } from 'vue';

import { RendererOptionsMap, RenderersMap, RowValue, wrapWithPrePost } from '../cell-renderers';
import { ColumnDefinition, columnRedrawKey, type InternalColumnDefinition } from '../columns';

export interface FormattedDataProps {
  item: RowValue;
  columns: ColumnDefinition<keyof RendererOptionsMap>[];
  renderers: RenderersMap;
  addRowResetItem?: boolean;
}

type CellEntry = { renderers: RenderersMap; value: ComputedRef<RenderableValue> };

/**
 * Rendered cell values by record and column definition. Cards that share them render a cell once for all of them and
 * again only when reactive state its renderer read changes: a layout switch and the shadow grids reuse the values the
 * body already rendered.
 */
export type CellValues = WeakMap<RowValue, WeakMap<object, CellEntry>>;

/** Returns the `CellValues` the cards use for the cells they render from now on. */
export type CellCache = () => CellValues;

export const cellCacheKey: InjectionKey<CellCache> = Symbol('df-grid-cell-cache');

function renderCell(
  item: RowValue,
  column: ColumnDefinition<keyof RendererOptionsMap>,
  renderers: RenderersMap,
): RenderableValue {
  // read for its dependency: the column's `redrawColumn` renders all its cells again
  void (column as Partial<InternalColumnDefinition>)[columnRedrawKey]?.value;
  const value = item[column.fieldName];
  const rendererOptions = column.rendererOptions;
  const nullHandler = column.rendererOptions?.nullHandler as keyof RenderersMap;

  let res: RenderableValue;
  if (value == null && nullHandler != null) {
    res = renderers[nullHandler](value, item, rendererOptions as any);
  } else if (typeof column.renderer === 'function') {
    const main = column.renderer(value, item, rendererOptions as any);
    res = wrapWithPrePost(main, value, item, rendererOptions as any);
  } else {
    res = renderers[column.renderer ?? 'plain'](value, item, rendererOptions as any);
  }

  let extraClasses: any[] = [];
  if (Array.isArray(res.classes)) extraClasses = res.classes;
  else if (res.classes) extraClasses = [res.classes];
  res.classes = [column.fieldName, column.cssClass ?? '', ...extraClasses];
  return res;
}

export function useFormattedData(props: FormattedDataProps) {
  const own: CellValues = new WeakMap();
  const cache: CellCache = (hasInjectionContext() ? inject(cellCacheKey, null) : null) ?? (() => own);

  function cell(item: RowValue, column: ColumnDefinition<keyof RendererOptionsMap>, renderers: RenderersMap) {
    const values = cache();
    let byColumn = values.get(item);
    if (!byColumn) values.set(item, (byColumn = new WeakMap()));
    let entry = byColumn.get(column);
    if (!entry || entry.renderers !== renderers) {
      entry = { renderers, value: computed(() => renderCell(item, column, renderers)) };
      byColumn.set(column, entry);
    }
    return entry.value.value;
  }

  const formattedData = computed(() => {
    const itemValue = props.item;
    const renderersValue = props.renderers;
    const result = props.columns.map((column) => cell(itemValue, column, renderersValue));

    if (props.addRowResetItem) {
      result.push(new RenderableValue({ componentName: 'span' }, 'df-grid-card-break-item'));
    }

    return result;
  });

  return { formattedData };
}
