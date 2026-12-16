import { RowValue } from './cell-renderers';
import { type ColumnLabels, type ResponsiveColumnDefinitions } from './columns';
import { FilterState, GridFilterEvent } from './columns-filtering';
import { GridSortEvent, SortState } from './columns-sorting';
import { GridClickEvent } from './df-grid-mouse-events';
import type { CellAttrs } from './helpers/aria';
import { SelectionEmits, SelectionProps } from './selection';
import { UseRecentlyAdded } from './use-recently-added';
import { GridViewChangeEvent, type GridViewState } from './use-view-change';

export interface GridProps extends SelectionProps {
  /**
   * Column layout definitions. Can be a flat `ColumnDefinitionsList` or a `ResponsiveColumnDefinition[]` array for
   * responsive layouts.
   */
  columns: ResponsiveColumnDefinitions;

  /**
   * Name of the currently active responsive layout: the `name` of a `ResponsiveColumnDefinition`, or its `cssClass`
   * when that definition has no `name`. Defaults to the first layout. Use with `v-model:activeColumns`.
   */
  activeColumns?: string;

  /** Array of row data objects. Each item must contain at least the property named by `keyField`. */
  records: RowValue[];

  /** Name of the property used as a unique row identifier (like a primary key). */
  keyField: string;

  /**
   * Number of rows rendered in secondary shadow grids (one per responsive layout).
   * The secondary shadow grids are used for measuring required widths for responsive layouts. The measurements will be
   * used for determining when a different layout should be used because the browser window had resized
   * @default 30
   */
  secondaryShadowCount?: number;

  /**
   * Row height, in pixels, assumed for a record that hasn't been rendered (and therefore
   * measured) yet — used to size the placeholder that stands in for windowed-out rows above and
   * below the visible range. Once a row does render, its real measured height is used instead.
   * Pick something close to your actual row height to keep the scrollbar and scroll position
   * stable; the grid does not average measured heights to refine this for you.
   * @default 30
   */
  estimatedRowHeight?: number;

  /**
   * Minimum number of records rendered outside the strictly visible range, on each side (i.e. a
   * buffer above and below the viewport) — smooths scrolling, and keeps enough real rows mounted
   * for the shared grid's native column auto-sizing to have a representative sample.
   * @default 100
   */
  minRenderedRows?: number;

  /** External sort state. Use with `v-model:sortState` for controlled sorting. When omitted the grid sorts locally. */
  sortState?: SortState;

  /**
   * External filter state. Use with `v-model:filterState` for controlled filtering. When omitted the grid filters
   * locally.
   */
  filterState?: FilterState;

  /** Show the filter input row below the column headers. @default false */
  showFilterRow?: boolean;

  /**
   * Show the status bar below the filter row (displays the active filter count and the record count).
   * @default false
   */
  showStatusBar?: boolean;

  /**
   * Record counts known only to the backend, for a grid whose `records` the backend filters or pages. `matching` is
   * the number of records that match the current filter, `total` the number of records without a filter. When set,
   * the default status bar shows these counts instead of the ones derived from `records`; the status bar slot receives
   * it as `recordCount`.
   */
  recordCount?: GridRecordCount;

  /**
   * Show the summary bar below the data rows. The bar also appears automatically when `loading` is
   * `true` or when `records` is empty.
   * @default false
   */
  showSummaryBar?: boolean;

  /**
   * Indicates that data is being fetched. When `true` the default summary bar shows a loading
   * spinner; the no-data indicator is suppressed even when `records` is empty.
   * @default false
   */
  loading?: boolean;

  /**
   * Returns extra CSS classes applied to each data row card. Receives the row data object and its 0-based index.
   * Return type matches Vue's `:class` binding — a string, an array of strings, or an object `{ className: boolean }`.
   *
   * The grid always adds `'even'` or `'odd'` by the row's index; the classes returned here are added next to them.
   *
   * @example
   * // Highlight negative amounts
   * :row-class="(item) => ({ negative: item.amount < 0 })"
   *
   * @example
   * // Data-driven class stored in the record
   * :row-class="(item) => item.cssClass"
   */
  rowClass?: (item: RowValue, index: number) => string | string[] | Record<string, boolean>;

  /**
   * Composable instance returned by `useRecentlyAdded`. When provided, the grid:
   * - applies a `state-adding` CSS class to rows whose pk is in the recently-added list,
   * - applies a `state-updated` CSS class to rows whose pk is in the recently-updated list,
   * - renders flash arc overlays at the top/bottom edge of the body when newly added records
   *   are outside the visible viewport.
   *
   * The grid calls `recentlyAdded.setVisibleRange()` automatically as the viewport scrolls.
   */
  recentlyAdded?: Omit<UseRecentlyAdded, 'markChanges'>;

  /**
   * Peak opacity for the incoming-records arc overlay (0–1). Applies to the first flash;
   * subsequent rapid flashes automatically decay toward 0.15 (discrete behaviour).
   * @default 1
   */
  incomingArcMaxOpacity?: number;

  /**
   * Percentage (0–100) of the maximum overscroll displacement (60 px) at which the
   * `excessive-scroll` event fires. For example, `80` means the event fires once the user has
   * scrolled 48 px past the edge of the list.
   *
   * When omitted or `undefined`, the event is never emitted and only the visual overscroll
   * indicator is shown.
   *
   * After firing, the event will not fire again until **both** conditions are met:
   * - at least 1 second has elapsed since the last firing, **and**
   * - the overscroll displacement has dropped back below the threshold.
   *
   * Use together with the `excessive-scroll` event to implement pull-to-refresh or
   * pull-to-load-more patterns.
   */
  excessiveScrollThreshold?: number;

  /**
   * Accessible name of the grid's table, rendered as `aria-label`. A grid needs `ariaLabel` or `ariaLabelledby` to be
   * accessible.
   */
  ariaLabel?: string;

  /** Id(s) of the element(s) that name the grid's table, rendered as `aria-labelledby`. */
  ariaLabelledby?: string;

  /** Id(s) of the element(s) that describe the grid's table, rendered as `aria-describedby`. */
  ariaDescribedby?: string;
}

export type RowIndex = number | 'header';

export interface GridRecordCount {
  matching: number;
  total?: number;
}

/** Slots of `df-grid` and their scopes. */
export interface GridSlots {
  'toolbar-start'?(props: Record<string, never>): any;
  'toolbar-end'?(props: Record<string, never>): any;
  /** Replaces the header row; `rowAttrs` go on the row element, `cellAttrs` on each header cell. */
  header?(props: {
    item: ColumnLabels;
    rowAttrs: { id: string | undefined; role: string; 'aria-rowindex': number };
    cellAttrs: Readonly<CellAttrs>;
  }): any;
  /** Replaces the status bar content. */
  statusBar?(props: { filterState?: FilterState; view?: GridViewState; recordCount?: GridRecordCount }): any;
  /** Batch actions shown while selection mode is active. */
  groupActions?(props: Record<string, never>): any;
  /** Replaces one record's rendering; `cellAttrs` go on each cell element. */
  item?(props: { item: RowValue; index: number; active: boolean; cellAttrs: Readonly<CellAttrs> }): any;
  /** Replaces the summary bar content; a single element root gets `cellAttrs`. */
  'summary-bar'?(props: { cellAttrs: CellAttrs }): any;
  loading?(props: Record<string, never>): any;
  'no-data'?(props: Record<string, never>): any;
  'incoming-arc-top'?(props: Record<string, never>): any;
  'incoming-arc-bottom'?(props: Record<string, never>): any;
  'footer-start'?(props: Record<string, never>): any;
  'footer-end'?(props: Record<string, never>): any;
}

export interface GridEmits extends SelectionEmits {
  /**
   * Fired on a single click on a data row **when selection mode is inactive**. Not fired while
   * selection is active — clicks toggle row selection instead. Header clicks always fire regardless
   * of selection mode.
   */
  click: [data: GridClickEvent];

  /**
   * Fired on a double click anywhere in the grid (header or data rows).
   */
  dblclick: [data: GridClickEvent];

  /**
   * Fired together with `click` on a click on a data row, under the same conditions. Not fired for header clicks or
   * for a click that resolves to no record. `row` is the clicked record, the same object as `event.rowData`.
   */
  'click:body': [row: RowValue, event: GridClickEvent];

  /**
   * Fired together with `click` on a click on the header row. Not fired for data rows.
   */
  'click:header': [event: GridClickEvent];

  /**
   * Fired when the user interacts with a sortable column header (single or shift-click).
   * `suggestedSort` is the sort state the grid would apply if sorting locally — use it as-is or
   * modify it before storing (e.g. to enforce a fixed primary sort key).
   * On columns marked with `sortExternal`, the grid never reorders `records` itself regardless.
   */
  sort: [data: GridSortEvent];

  /**
   * Fired on every change to any filter input (keystroke, clear, selection change).
   * `filterValues` is a plain `{ fieldName: value }` map ready to forward to a backend query.
   * On columns marked with `filterExternal`, the grid never applies a local predicate regardless.
   */
  filter: [data: GridFilterEvent];

  /**
   * Fired once when the grid is created and then whenever what it displays changes: the filter values, the sort state
   * in effect, the `records` prop (replaced or a different length) or the number of records that pass the filter.
   * Changes made in the same tick produce one event. `reasons` lists what changed. Unlike `sort` and `filter`, which
   * report user input, this event reports the state after the grid applied it.
   */
  'view-change': [data: GridViewChangeEvent];

  /**
   * Fired when the user scrolls within 200px of the end of the list **and** `loading` is
   * `false`. Use this to fetch and append the next page of records. Setting `:loading="true"`
   * while fetching suppresses duplicate events until the fetch completes. Without a scroll (on
   * mount, after a render) it is fired only while the end of the list is within 200px and the
   * records changed in number or last key since the previous `load`: a page answered with
   * no records, or a failed fetch, is asked for again on the user's next scroll. `direction` is
   * always `'vertical'` — the grid only scrolls vertically.
   */
  load: [direction: 'vertical' | 'horizontal'];

  /**
   * Fired when the user overscrolls past the `excessiveScrollThreshold` percentage of the maximum
   * displacement (60 px). The payload is the signed overscroll amount in pixels at the moment of
   * firing: **positive** values indicate a downward overscroll (past the bottom of the list),
   * **negative** values indicate an upward overscroll (past the top).
   *
   * The event fires at most once per threshold crossing. To fire again, at least 1 second must
   * have elapsed **and** the overscroll must have fallen back below the threshold first.
   *
   * Requires `excessiveScrollThreshold` to be set; when omitted the event is never emitted.
   *
   * The visual overscroll indicator is always rendered regardless of this event.
   */
  'excessive-scroll': [amount: number];

  /**
   * Fired when the grid's `ResizeObserver` selects a different responsive column layout: the widest one that fits the
   * available width, or the narrowest one when none fits. Use with `v-model:activeColumns`.
   */
  'update:activeColumns': [newValue: string];

  /**
   * Fired together with `filter` when the internal filter state changes. Use with
   * `v-model:filterState` for controlled filtering.
   */
  'update:filterState': [newValue: FilterState];

  /**
   * Fired together with `sort` when the internal sort state changes. Use with
   * `v-model:sortState` for controlled sorting.
   */
  'update:sortState': [newValue: SortState];

  /**
   * Fired when selection mode changes (e.g. user long-presses a row to start selection, or
   * cancels via the status bar). Use with `v-model:selectionMode`.
   * Inherited from `SelectionEmits`.
   */
  'update:selectionMode': [mode: import('./selection').SelectionMode];

  /**
   * Fired when the set of selected (or excluded) row keys changes. `action` describes what
   * changed: `'add'` — key added, `'remove'` — key removed, `'clear'` — entire set cleared.
   * Use with `v-model:selectionKeys`.
   * Inherited from `SelectionEmits`.
   */
  'update:selectionKeys': [keys: Set<any>, action: import('./selection').SelectionAction, key?: any];
}

export type GridEmit = <K extends keyof GridEmits>(event: K, ...args: GridEmits[K]) => void;
