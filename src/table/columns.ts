/**
 * @file columns.ts
 *
 * Column definitions, utilities, and the `useColumns` Vue composable for df-grid.
 *
 * Key exports:
 *  - `ColumnDefinition<R>` — typed column descriptor that links a data field to a renderer. `renderer`
 *    is either a name from the built-in registry (`RendererOptionsMap`) or a `CellRendererTransformer`
 *    function that owns the cell's entire main content, for columns whose content isn't a formatted
 *    field value (an actions column, say) — see `useFormattedData` for how the two are dispatched.
 *  - `createColumn()` — convenience factory that builds a ColumnDefinition with safe defaults
 *  - `columnLabel()` / `columnLabelText()` — a column's label as it reads now, as content and as text
 *  - `filterColumns()` — selects a subset of columns by numeric index, field name string, or
 *    `{ fieldName: n }` object (nth occurrence of a repeated field)
 *  - `ResponsiveColumnDefinitions` — union type for flat or responsive (breakpoint-based)
 *    column arrays
 *  - `useColumns()` — resolves the currently active column set from a flat or responsive
 *    column array, attaches internal renderer state via `gridColumnCreate` for each column,
 *    and exposes computed refs for the active name, CSS class, and column list
 */
import {
  isCallableFunction,
  type RenderContent,
  type RenderContentNonCallable,
  renderContentText,
} from '@dynamicforms/vuetify-inputs';
import { filter, find, isArray, isEmpty, isNumber, isObject, isString } from 'lodash-es';
import { computed, nextTick, shallowRef, type ShallowRef } from 'vue';

import { CellRendererTransformer, gridColumnCreate, gridColumnDestroy, RendererOptionsMap } from './cell-renderers';
import { CellOptionsInternal, columnIdOption, columnNameOption, gridIdOption } from './cell-renderers/internal-exports';
import { Filterable } from './columns-filtering';
import { Sortable } from './columns-sorting';
import { GridProps } from './df-grid-types';

export interface ColumnDefinition<R extends keyof RendererOptionsMap = 'plain'> {
  /** Property of the row read for the cell value; also a CSS class on the column's cells. */
  fieldName: string;
  /** Header content; a function label is re-read when reactive state it reads changes (e.g. the locale). */
  label: RenderContent;
  /** Name of a registered renderer, or a function that renders the cell's main content. Default `'plain'`. */
  renderer?: R | CellRendererTransformer;
  /** Options of the named renderer. */
  rendererOptions?: RendererOptionsMap[R];
  /** Whether and how the column sorts. */
  sortable?: Sortable;
  /** Whether and how the column filters. */
  filterable?: Filterable;
  /** Additional CSS class(es) on the column's header and body cells. */
  cssClass?: string | undefined;
}

export type AnyColumnDefinition = {
  [K in keyof RendererOptionsMap]: ColumnDefinition<K>;
}[keyof RendererOptionsMap];

export function createColumn<R extends keyof RendererOptionsMap = 'plain'>(
  fieldName: string,
  label: RenderContent,
  renderer?: R | CellRendererTransformer,
  otherOptions?: Omit<ColumnDefinition<R>, 'fieldName' | 'label' | 'renderer'>,
): ColumnDefinition<R> {
  const result = { fieldName, label, renderer, sortable: true, ...(otherOptions ?? {}) };

  // If renderer is 'header' and rendererOptions doesn't have sortState, add default
  if (renderer === 'header') {
    if (result.rendererOptions == null) result.rendererOptions = {} as RendererOptionsMap[R];
    const opts = result.rendererOptions as any;
    if (opts.sortState === undefined) opts.sortState = { direction: undefined, index: undefined, sortable: true };
  }

  return result as ColumnDefinition<R>;
}

/** The column's label as it reads now: a function label called. */
export function columnLabel(column: Pick<ColumnDefinition<any>, 'label'>): RenderContentNonCallable {
  return isCallableFunction(column.label) ? column.label() : column.label;
}

/** The text of the column's label, for an attribute or a placeholder. */
export function columnLabelText(column: Pick<ColumnDefinition<any>, 'label'>): string {
  return renderContentText(columnLabel(column) ?? '');
}

/** Labels of the columns as they read now, by field name. */
export type ColumnLabels = Record<string, RenderContentNonCallable>;

export type ColumnFilterSelectors = (number | string | { [key: string]: number })[];
export type ColumnDefinitionsList = ColumnDefinition<keyof RendererOptionsMap>[];

export interface ResponsiveColumnDefinition {
  name?: string;
  cssClass: string;
  columns: ColumnDefinitionsList;
  /**
   * Grid rows this layout's cards occupy per record — the physical row count implied by the
   * layout's own CSS (e.g. 3 for a wrapping/three-row layout). Default 1. Every record's cells
   * are placed on grid rows relative to this count (see `use-row-placement.ts`), since a shared
   * grid has no other way to know where one record's card ends and the next begins.
   */
  rows?: number;
}

export type ResponsiveColumnDefinitions = ColumnDefinitionsList | ResponsiveColumnDefinition[];

export function filterColumns(columns: ColumnDefinitionsList, selectors: ColumnFilterSelectors): ColumnDefinitionsList {
  return selectors
    .map((selector) => {
      if (isNumber(selector)) return columns[selector];
      if (isString(selector)) return find(columns, { fieldName: selector });
      if (isObject(selector)) {
        const [fieldName, occurrence] = Object.entries(selector)[0];
        return filter(columns, { fieldName })[occurrence];
      }
      return null;
    })
    .filter(Boolean) as ColumnDefinitionsList;
}

function isResponsiveDefinition(columns: ResponsiveColumnDefinitions): columns is ResponsiveColumnDefinition[] {
  if (!isArray(columns)) throw new Error('columns prop must be an array');

  const firstDefinition = columns[0];
  return ('name' in firstDefinition || 'cssClass' in firstDefinition) && 'columns' in firstDefinition;
}

/** Key of the counter a column's cells read; `redrawColumn` of the column's renderer options increments it. */
export const columnRedrawKey = Symbol('column-redraw');

export type InternalColumnDefinition = ColumnDefinition<keyof RendererOptionsMap> & {
  rendererOptions: CellOptionsInternal;
  [columnRedrawKey]: ShallowRef<number>;
};

/** Returns `redrawColumn` for a column: increments `redraw` once in the next microtask, however often it is called. */
function redrawScheduler(redraw: ShallowRef<number>) {
  let scheduled = false;
  return () => {
    if (scheduled) return;
    scheduled = true;
    // a renderer calls it while a cell renders: the increment waits until the render is done
    queueMicrotask(() => {
      scheduled = false;
      redraw.value++;
    });
  };
}

/**
 * Makes the grid's internal copies of column definitions: each copy has its own renderer options, a copy of the
 * definition's with the grid's state added. One factory serves one value of the `columns` prop: a definition listed by
 * several layouts gets one copy, so the cells of every layout share their rendered values (see `useFormattedData`).
 */
function internalColumnFactory(gridId: symbol) {
  const made = new Map<ColumnDefinition<keyof RendererOptionsMap>, InternalColumnDefinition>();
  const internalColumn = (column: ColumnDefinition<keyof RendererOptionsMap>): InternalColumnDefinition => {
    const existing = made.get(column);
    if (existing) return existing;
    const redraw = shallowRef(0);
    const opt = {
      ...(column.rendererOptions ?? { nullHandler: 'null-null' }),
      [gridIdOption]: gridId,
      [columnNameOption]: column.fieldName,
      [columnIdOption]: Symbol('grid-column'),
      redrawColumn: redrawScheduler(redraw),
    } as CellOptionsInternal;

    gridColumnCreate(gridId, column.renderer as keyof RendererOptionsMap, opt);
    const internal: InternalColumnDefinition = { ...column, rendererOptions: opt, [columnRedrawKey]: redraw };
    made.set(column, internal);
    return internal;
  };
  /** Releases the renderer state of every copy made. */
  const release = () =>
    made.forEach((column) =>
      gridColumnDestroy(gridId, column.renderer as keyof RendererOptionsMap, column.rendererOptions),
    );
  return { internalColumn, release };
}

export function useColumns(props: GridProps, gridId: symbol) {
  let factory: ReturnType<typeof internalColumnFactory> | undefined;
  const builtColumns = computed(() => {
    // a new `columns` array makes new internal copies and registers them with the renderers again; the copies it
    // replaces are released once the grid has rendered with the new ones
    const previous = factory;
    if (previous) nextTick(previous.release);
    factory = internalColumnFactory(gridId);
    const { internalColumn } = factory;
    const makeColumnRenderOptsInternal = (columns: ColumnDefinitionsList) => columns.map(internalColumn);
    if (isResponsiveDefinition(props.columns)) {
      return props.columns.map((cDef, idx) => {
        const ret = {
          name: cDef.name ?? cDef.cssClass,
          cssClass: cDef.cssClass,
          columns: cDef.columns,
          rows: cDef.rows ?? 1,
          columnRenderOptsInternal: computed(() => makeColumnRenderOptsInternal(cDef.columns)),
        };
        if (!isString(ret.name) || isEmpty(ret.name)) {
          throw new Error(`column definition ${idx} must have a name or cssClasses assigned and non-empty`);
        }
        return ret;
      });
    }
    return [
      {
        name: 'default',
        cssClass: '',
        columns: props.columns,
        rows: 1,
        columnRenderOptsInternal: computed(() => makeColumnRenderOptsInternal(props.columns as ColumnDefinitionsList)),
      },
    ];
  });
  const actualActiveColumns = computed(() => props.activeColumns ?? builtColumns.value[0].name);
  const columns = computed(
    () => builtColumns.value.find((c) => c.name === actualActiveColumns.value) ?? builtColumns.value[0],
  );

  return {
    active: actualActiveColumns,
    builtColumns,
    activeColumnsDefinition: columns,

    name: computed(() => columns.value.name!),
    cssClass: computed(() => columns.value.cssClass),
    columns: computed(() => columns.value.columns),
    internalColumns: computed(() => columns.value.columnRenderOptsInternal.value),
    rowsPerRecord: computed(() => columns.value.rows),
  };
}
