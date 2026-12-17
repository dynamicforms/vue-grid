# `<DfGrid>` Component

The main grid component. Handles column layout, virtual scrolling, sorting, and filtering.

```vue
<df-grid
  :columns="columns"
  :records="records"
  key-field="id"
/>
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `columns` | `ResponsiveColumnDefinitions` | — |
| `records` | `RowValue[]` | — |
| `keyField` | `string` | — |
| `activeColumns` | `string` | first layout |
| `sortState` | `SortState` | — |
| `filterState` | `FilterState` | — |
| `showFilterRow` | `boolean` | `false` |
| `showStatusBar` | `boolean` | `false` |
| `recordCount` | `GridRecordCount` | — |
| `showSummaryBar` | `boolean` | `false` |
| `loading` | `boolean` | `false` |
| `secondaryShadowCount` | `number` | `30` |
| `estimatedRowHeight` | `number` | `30` |
| `minRenderedRows` | `number` | `100` |
| `rowClass` | `(item: RowValue, index: number) => string \| string[] \| Record<string, boolean>` | — |
| `selectionMode` | `SelectionMode` | `null` |
| `selectionKeys` | `Set<any>` | — |
| `recentlyAdded` | `RecentlyAddedState` | — |
| `incomingArcMaxOpacity` | `number` | `1` |
| `excessiveScrollThreshold` | `number` | — |
| `ariaLabel` | `string` | — |
| `ariaLabelledby` | `string` | — |
| `ariaDescribedby` | `string` | — |

`columns` — column layout definitions. Can be a flat list or a responsive array. See [Column Definitions](./columns).

`records` — array of row data objects. Each item should contain at least the `keyField` property.

`keyField` — name of the property used as a unique row identifier (like a primary key).

`activeColumns` — name of the currently active responsive layout: the `name` of a `ResponsiveColumnDefinition`, or
its `cssClass` when the definition has no `name`. A flat column list forms a single layout named `default`. Supports
`v-model`.

`sortState` — external sort state. Use with `v-model:sortState` for controlled sorting. When omitted the grid sorts
internally.

`filterState` — external filter state. Use with `v-model:filterState` for controlled filtering. When omitted the
grid filters internally.

`showFilterRow` — show the filter input row below the column headers.

`showStatusBar` — show the status bar below the filter row (displays the active filter count and the record count).
The bar also appears automatically while selection mode is active, showing the selection controls instead. See
[Filtering → Status bar](./filtering#status-bar).

`recordCount` — record counts known only to the backend, for a grid whose `records` the backend filters or pages:

```typescript
interface GridRecordCount {
  matching: number;  // records that match the current filter
  total?: number;    // records without a filter
}
```

When set, the default status bar shows these counts instead of the ones derived from `records`. The `statusBar` slot
receives it as `recordCount`.

`showSummaryBar` — show the summary bar below the data rows. The bar also appears automatically when `loading` is
`true` or when `records` is empty. The automatic appearance is decided from the `records` prop, before filtering,
so a local filter that matches no rows leaves the bar hidden.

`loading` — indicates that data is being fetched. When `true` the default summary bar shows a loading spinner; the
no-data indicator is suppressed even when `records` is empty.

`secondaryShadowCount` — number of rows rendered in secondary shadow grids (one per responsive layout, used to
pre-measure a layout's width before it becomes active so the resize handler can pick the right one). A layout is
measured again when more records than it was measured from become available, up to this count. Rarely needs
changing.

`estimatedRowHeight` — row height, in pixels, assumed for a record that hasn't been rendered (and therefore
measured) yet. Only the currently-windowed rows and a small buffer around them are ever mounted; everything else is
represented by a placeholder sized from this estimate until it actually scrolls into range and gets measured. Pick
something close to your actual row height — the grid does not average measured heights to refine this for you, so a
badly-off estimate leaves the scrollbar and scroll position visibly wrong until enough of the dataset has been
scrolled past.

`minRenderedRows` — minimum number of records kept mounted outside the strictly visible range, on each side (a
buffer above and below the viewport). Smooths scrolling, and keeps enough real rows mounted for the shared grid's
native column auto-sizing to have a representative sample to size columns from.

`rowClass` — returns extra CSS classes applied to each data row card. Receives the row data object and its 0-based
index. Return type matches Vue's `:class` binding — a string, an array, or an object. The classes are added next to
the `even` / `odd` class the grid always sets. See [Row CSS classes](#row-css-classes).

`selectionMode` — active selection mode (`null`, `'selection'`, `'exclusion'`, or `'non-select'`). Use with
`v-model:selectionMode` for controlled selection. See [Selection](./selection).

`selectionKeys` — set of selected (or excluded) row keys. Use with `v-model:selectionKeys`. See
[Selection](./selection).

`recentlyAdded` — composable instance returned by `useRecentlyAdded`. Rows whose key is in the recently-added list
get the `state-adding` CSS class, rows whose key is in the recently-updated list get the `state-updated` CSS class, and
flash arc overlays are rendered at the top/bottom edge of the body when newly added records land outside the visible
viewport. The grid keeps the composable's visible range up to date as the viewport scrolls. When records land *above*
the viewport, the grid also shifts `scrollTop` by their height so the rows already on screen stay in place instead of
visually sliding down — first using `estimatedRowHeight` (the inserted rows are never mounted, so nothing more is
known yet), then corrected by the difference if one of them is later measured. See [Incoming Records Indicator](/examples/incoming).

`incomingArcMaxOpacity` — peak opacity (0–1) of the incoming-records arc overlay. Applies to the first flash;
flashes that follow within 1.5 s start progressively dimmer, down to 15 % of this peak.

`excessiveScrollThreshold` — percentage (0–100) of the maximum overscroll displacement (60 px) at which the
`excessive-scroll` event fires. When omitted the event is never emitted. See [Pull to refresh](#pull-to-refresh).

`ariaLabel` — accessible name of the grid's table, rendered as `aria-label` on the element with `role="table"`
(`div.df-grid-body`). A grid needs `ariaLabel` or `ariaLabelledby` to be accessible. See
[Accessibility](/guide/accessibility).

`ariaLabelledby` — id(s) of the element(s) that name the grid's table (usually a visible heading), rendered as
`aria-labelledby`.

`ariaDescribedby` — id(s) of the element(s) that describe the grid's table, rendered as `aria-describedby`.

## Emits

| Event | Payload |
| --- | --- |
| `click` | `GridClickEvent` |
| `click:body` | `RowValue, GridClickEvent` |
| `click:header` | `GridClickEvent` |
| `sort` | `GridSortEvent` |
| `filter` | `GridFilterEvent` |
| `view-change` | `GridViewChangeEvent` |
| `load` | `'vertical' \| 'horizontal'` |
| `excessive-scroll` | `number` |
| `update:activeColumns` | `string` |
| `update:sortState` | `SortState` |
| `update:filterState` | `FilterState` |
| `update:selectionMode` | `SelectionMode` |
| `update:selectionKeys` | `Set<any>, SelectionAction, key?` |

`click` — fired on a click on a data row when `selectionMode` is `null` and Shift is not held, and on every click on
a data row when `selectionMode` is `'non-select'`. In `'selection'` and `'exclusion'` mode the click toggles the row
instead, as does Shift+click while `selectionMode` is anything other than `'non-select'`; no event is emitted in
those cases. Clicks on the header always fire.

`click:body` — fired together with `click` on a click on a data row, under the same conditions. The first argument
is the clicked record, the second the `GridClickEvent`. Header clicks do not fire it, so a handler needs no check for
`key === 'header'`:

```vue
<df-grid :columns="columns" :records="records" key-field="id" @click:body="openRecord" />
```

```typescript
function openRecord(row: RowValue, event: GridClickEvent) {
  router.push(`/records/${row.id}`);
}
```

`click:header` — fired together with `click` on a click on the header row, with the `GridClickEvent`. Data-row
clicks do not fire it.

`click:body` and `click:header` are events of their own: a `@click` listener receives neither.

`sort` — fired when the user clicks or long-presses a column header cell. The payload carries the clicked column
and the sort state the grid would apply. See [Sorting → User interaction model](./sorting#user-interaction-model).

`filter` — fired when any filter value changes.

`view-change` — fired once when the grid is created and then whenever what it displays changes. Unlike `sort` and
`filter`, which report user input, it reports the state after the grid applied it. See
[`GridViewChangeEvent`](#gridviewchangeevent).

`load` — fired when the user scrolls within 200 px of the end of the list and the grid is not in loading state. Use
this to fetch and append the next page. Set `:loading="true"` while fetching to suppress duplicate events. Without a
scroll (on mount, after a render) `load` is fired only while the end of the list is within 200 px and the records
changed in number or last key since the previous `load`, so a grid whose first pages leave the viewport unfilled, or
that the app empties, asks for further pages. A page answered with no records, or a failed fetch, is asked for again
on the user's next scroll.

`excessive-scroll` — fired when the user overscrolls past the `excessiveScrollThreshold`. Payload is the signed
displacement in pixels: positive = past the bottom, negative = past the top. Re-fires only after 1 second has
elapsed **and** the overscroll has fallen back below the threshold. Requires `excessiveScrollThreshold` to be set.

`update:activeColumns` — fired when the grid's ResizeObserver selects a different responsive layout.

`update:sortState` — fired immediately after every `sort` event, carrying the same `suggestedSort` array. Use with
`v-model:sortState`.

`update:filterState` — fired together with `filter` when filter state changes internally.

`update:selectionMode` — fired when selection mode changes. Use with `v-model:selectionMode`.

`update:selectionKeys` — fired when the selected key set changes. `action` is `'add'`, `'remove'`, or `'clear'`.

### `GridClickEvent`

```typescript
interface GridClickEvent {
  rowId: number | 'header';  // 0-based position of the row in the displayed list, i.e. after
                             // filtering and sorting — or 'header' for a header cell
  key: any;                  // value of keyField for this row, or 'header'
  rowData: RowValue | undefined;  // the record displayed in that row
  columnClasses: string[];   // classes of the clicked cell — fieldName, the column's cssClass and any renderer
                             // classes such as 'has-pre-post'; 'df-grid', 'cell' and 'df-header-cell' are stripped
  columnName?: string;       // fieldName of the clicked column
  event: MouseEvent | TouchEvent;
}
```

### `GridSortEvent`

See [Sorting → GridSortEvent](./sorting#gridsortevent).

### `GridFilterEvent`

See [Filtering → GridFilterEvent](./filtering#gridfilterevent).

### `GridViewChangeEvent`

```typescript
type GridViewChangeReason = 'initial' | 'filter' | 'sort' | 'records' | 'columns';

interface GridViewState {
  sortState: SortState;               // sort state in effect
  filterValues: Record<string, any>;  // same map as GridFilterEvent.filterValues
  shownCount: number;                 // records displayed
  loadedCount: number;                // records.length
  filteringLocal: boolean;            // false when a filterable column uses filterExternal
  sortingLocal: boolean;              // false when sortState sorts by a sortExternal column
}

interface GridViewChangeEvent extends GridViewState {
  reasons: GridViewChangeReason[];
}
```

`sortState` is the `sortState` prop or internal state without the segments validation skips (see
[Sorting → Validation](./sorting#validation)). `shownCount` is the number of `records` that pass the local filter; when
`filteringLocal` is `false` the grid filters nothing and `shownCount` equals `loadedCount`. The number of records the
backend holds is not part of the event; pass it to the status bar with the `recordCount` prop.

`reasons` lists what changed since the previous event:

| Reason | When |
| --- | --- |
| `initial` | The event emitted when the grid is created. Carries no other reason. |
| `filter` | `filterValues` changed. |
| `sort` | `sortState` changed. |
| `records` | The `records` prop was replaced or its length changed, or a record edited in place changed `shownCount`. |
| `columns` | The active columns changed and with them `shownCount`, `filteringLocal` or `sortingLocal`. |

Changes made in the same tick produce one event listing every reason. No event is emitted when none of the above
happened, so a column layout switch that changes no count or mode, or a record edit that changes only the order,
emits nothing. The payload is a copy: changing it does not change the grid.

```vue
<df-grid :columns="columns" :records="records" key-field="id" @view-change="onViewChange" />
```

```typescript
function onViewChange({ shownCount, loadedCount }: GridViewChangeEvent) {
  summary.value = `${shownCount} / ${loadedCount}`;
}
```

## Exposed methods

Access these through a template ref on `<df-grid>`.

| Method | Returns | Description |
| --- | --- | --- |
| `reMeasure()` | `Promise<void>` | Re-reads the body grid's own natively-resolved column widths and republishes them onto the header. |
| `reMeasureLayouts()` | `Promise<void>` | Measures the width every responsive layout needs again and selects the widest layout that fits, or the narrowest when none fits. |

`reMeasure()` — forces the same header re-sync a container resize triggers automatically, for
layout changes the grid has no way to detect on its own — for example a column's rendered content
changing width without the container itself resizing. The returned promise resolves once the new
widths have actually reached the header, not merely once they were read.

`reMeasureLayouts()` — discards the width recorded for each [responsive layout](./columns#responsive-layouts) and
measures every layout again from the records sampled now, then selects the widest layout that fits the container,
or the narrowest one when none fits.
The grid does this by itself only when more records become available to sample; call it when the sampled records
change without growing in number — for example records replaced by wider ones, or a font that finished loading
after the first measurement. While a layout is being measured, its previous width keeps driving the layout choice.
The returned promise resolves once every layout has been measured and the layout has been selected.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { DfGrid } from '@dynamicforms/vue-grid';

const gridRef = ref<InstanceType<typeof DfGrid>>();

async function onContentResized() {
  await gridRef.value?.reMeasure();
}

async function onRecordsReplaced() {
  await gridRef.value?.reMeasureLayouts();
}
</script>

<template>
  <df-grid ref="gridRef" :columns="columns" :records="records" key-field="id" />
</template>
```

## Slots

The slots and their scopes are typed by the exported `GridSlots` interface.

| Slot | Scope | Description |
| --- | --- | --- |
| `toolbar-start` | — | Rendered at the left side of the toolbar bar above the header. The toolbar wrapper (`div.df-grid-toolbar`) is only rendered when at least one toolbar slot is provided. |
| `toolbar-end` | — | Rendered at the right side of the toolbar. |
| `header` | `{ item, rowAttrs, cellAttrs }` | Replaces the entire header row. `item` is a `{ fieldName: label }` map of the active columns, each label a `RenderContentNonCallable` (a function label is called). `rowAttrs` (`id`, `role: 'row'`, `aria-rowindex`) goes on the slot's row element: the table refers to the header row by this `id` in `aria-owns`. `cellAttrs` (`{ role: 'columnheader' }`) goes on each header cell element. Forwarded to `<DfGridHeader>`. |
| `statusBar` | `{ filterState, view, recordCount }` | Overrides the default status bar content (filter count and record count). `view` is the current `GridViewState`, `recordCount` the `recordCount` prop. Only visible when `showStatusBar` is `true` and selection mode is inactive. |
| `groupActions` | — | Rendered on the right side of the selection status bar. Only visible while selection mode is active. Use it for batch actions (delete, export, …). |
| `item` | `{ item, index, active, cellAttrs }` | Replaces the default `<GridCard>` row rendering. `item` is the raw row object, `index` its 0-based position in the filtered and sorted list, `active` is always `true`. The record wrapper around the slot keeps `role="row"`, `aria-rowindex` and `aria-selected`; `cellAttrs` (`{ role: 'cell' }`) goes on each cell element the slot renders. |
| `summary-bar` | `{ cellAttrs }` | Replaces the entire summary bar content. The summary bar is visible when `showSummaryBar` is `true`, `loading` is `true`, or `records` is empty. When the slot renders a single html element, the summary bar is a table row and that element its cell: it gets `cellAttrs` (`{ role: 'cell', 'aria-colspan': <column count> }`) without the slot binding them. Other slot output (several elements, text only, a component root, nothing) leaves the summary bar out of the table rows. |
| `loading` | — | Replaces the default loading indicator (spinning icon + "Loading…" text) inside the summary bar. Only rendered when `loading` is `true`. |
| `no-data` | — | Replaces the default no-data indicator (database-off icon + "No data" text) inside the summary bar. Only rendered when `loading` is `false` and `records` is empty. |
| `incoming-arc-top` | — | Replaces the default wave of the top incoming-records arc. Rendered only when the `recentlyAdded` prop is supplied. |
| `incoming-arc-bottom` | — | Replaces the default wave of the bottom incoming-records arc. Rendered only when the `recentlyAdded` prop is supplied. |
| `footer-start` | — | Rendered at the left side of the footer bar below the scroller. The footer wrapper (`div.df-grid-footer`) is only rendered when at least one footer slot is provided. |
| `footer-end` | — | Rendered at the right side of the footer. |

### Example

```vue
<df-grid :columns="columns" :records="records" key-field="id">
  <template #toolbar-start>
    <h2>My Grid</h2>
  </template>
  <template #toolbar-end>
    <button @click="addRow">Add row</button>
  </template>
  <template #footer-start>
    <span>{{ records.length }} records</span>
  </template>
  <template #footer-end>
    <span>Page 1 of 10</span>
  </template>
</df-grid>
```

### Grid structure

The grid renders the following layers from top to bottom. Each section carries a `data-section` attribute so you can
target it from CSS or event handlers without relying on internal class names.

```text
┌─────────────────────────────────────┐  data-section="toolbar"
│  toolbar-start    │    toolbar-end  │  div.df-grid-toolbar  (only when a slot has content)
├─────────────────────────────────────┤  data-section="header"
│           column headers            │  df-grid-header component root
├─────────────────────────────────────┤  data-section="filter"   (inside header, when showFilterRow)
│           filter row                │
├─────────────────────────────────────┤  data-section="status-bar" (inside header, when visible)
│           status bar                │
├─────────────────────────────────────┤  data-section="body"
│           data rows                 │  div.df-grid.body-grid (the shared grid)
├─────────────────────────────────────┤  data-section="summary-bar" (when visible)
│           summary bar               │  div.df-summary-bar
├─────────────────────────────────────┤  data-section="footer"
│  footer-start     │    footer-end   │  div.df-grid-footer   (only when a slot has content)
└─────────────────────────────────────┘
```

`data-section` values:

| Value | Element | Notes |
| --- | --- | --- |
| `toolbar` | `div.df-grid-toolbar` | Present only when `toolbar-start` or `toolbar-end` slot has content |
| `header` | `df-grid-header` root | Always present |
| `filter` | Filter row `div` inside header | Present only when `showFilterRow` is `true` |
| `status-bar` | Status bar `div` inside header | Present when `showStatusBar` is `true` or selection mode is active |
| `body` | Virtual scroll container | Always present |
| `summary-bar` | `div.df-summary-bar` | Present when `showSummaryBar` is `true`, `loading` is `true`, or `records` is empty. Rendered at the end of the scrolled content, after the last row |
| `footer` | `div.df-grid-footer` | Present only when `footer-start` or `footer-end` slot has content |

The grid's own mouse event handler (`processMouse`) reads `data-section` first and immediately ignores clicks that
originate in `toolbar`, `filter`, `status-bar`, and `footer` — those sections never trigger row interactions or
selection.

Both `div.df-grid-toolbar` and `div.df-grid-footer` use `display: flex; justify-content: space-between` and are only
mounted when at least one of their two slots has content.

### Row attributes

Every row card carries two more attributes that identify the row it renders:

| Attribute | Value |
| --- | --- |
| `data-pk` | The row's `keyField` value. On the header card it is the literal string `header`. |
| `data-idx` | The row's 0-based position in the filtered and sorted list. On the header card it is the literal string `header`. |

The grid's mouse event handler reads `data-idx` off the nearest ancestor that carries it (the row's cells are
children of a wrapper element, not of the row card itself — see below) to work out which row was clicked. The same
attributes on the row card itself let you address a row from CSS or find its element from your own code, for
example `grid.querySelector('.df-grid.card[data-pk="42"]')`.

### ARIA roles

The grid exposes a table to assistive technology. Rows and cells carry these attributes:

| Element | Attributes |
| --- | --- |
| `div.df-grid-body` | `role="table"`, `aria-label` / `aria-labelledby` / `aria-describedby` from the props, `aria-rowcount`, `aria-owns` |
| Header row (`.df-grid.card.header`) | `role="row"`, `aria-rowindex="1"`, `id`; its cells `role="columnheader"` |
| Header cell (default header) | `aria-label`: the column text; `aria-sort`: the direction on the primary sort column (the first `sortState` entry the grid applies), `none` on the unsorted sortable columns |
| `.df-grid-sorting-indicator-wrapper` | `role="button"`, `tabindex="0"`, `aria-label` (`Sort by {column}`) |
| Filter row (`.df-grid.card.filter-row`) | `role="row"`, `aria-rowindex="2"`, `id`; its cells `role="cell"` |
| `div.df-grid.body-grid` | `role="rowgroup"`, `id` |
| Record wrapper (`.df-anchored`) | `role="row"`, `aria-rowindex`, `aria-selected` while selection mode is active; its cells `role="cell"` |
| Row card inside a record | `role="none"` |
| `div.df-summary-bar` | `role="row"`, `id`, `aria-rowindex` (the last row), while it holds the loading or no-data indicator or a `summary-bar` slot that renders a single html element; that element `role="cell"` with `aria-colspan` set to the column count |
| `div.df-status-bar` | `role="status"`, `aria-live="polite"`, `aria-atomic="false"` |
| Selection bar icons | `role="button"`, `tabindex="0"`, `aria-label` |
| Windowing spacers, `excessive-scroll`, incoming arcs | `aria-hidden="true"` |

`aria-owns` lists the header row, the filter row (when shown), the body rowgroup and the summary row (when it is a row),
in that order. `aria-rowcount` is the number of header rows (1, or 2 with the filter row) plus the record count the
status bar shows: `recordCount.matching` when `recordCount` is set, otherwise the records left after local filtering,
otherwise the loaded records, plus 1 while the summary bar is a row.
`aria-rowindex` of a record is its 0-based index in the filtered and sorted list plus 1 plus the number of header
rows, also for records rendered while windowing leaves the ones before them unmounted. The summary row's
`aria-rowindex` equals `aria-rowcount`. The ids are generated with Vue's `useId()`; grids in different Vue
applications on one page need different `app.config.idPrefix` values to keep them unique.

## Card layout CSS

Every row is a direct item of one shared grid, `.df-grid.body-grid` — not its own independent grid the way it was
before. The header and filter row, though, sit outside the body scroller and can never themselves be native items of
it, so they need to keep being their own little grid, laid out identically. Rather than write your grid CSS three
times (or, worse, only once and have the other two silently drift), style `.df-record-grid` instead of
`.df-grid.body-grid` — every one of the three carries it, so one declaration covers all three:

```css
.my-grid .df-record-grid {
  display: grid;
  grid-template-columns: 3.5em 1fr 1fr 3em;
  gap: 0.1em 0.5em;
}
```

If any cell in your layout truncates its own content with `overflow: hidden` (a single-line cell using `white-space:
nowrap; text-overflow: ellipsis`, say), also set `grid-auto-rows: min-content` here. A grid item with non-visible
overflow gets an *automatic minimum size* of 0 for the default `auto` row-sizing function instead of its real
content size — harmless on its own, but once there are enough rows for the body grid's own scrolling to give it a
definite height smaller than every row's true height combined, every row in the shared grid can compress toward
that 0 rather than the grid scrolling as expected, each row overlapping the next instead of keeping its own height.
`min-content` is an explicit (non-`auto`) row-sizing function, so it isn't subject to that reduction.

`.df-grid.body-grid` has a definite height of its own (see [Getting Started](/guide/getting-started) for why the
grid needs one from somewhere), so it also sets `align-content: start` by default: with too few rows to fill that
height — or a container taller than the row count needs — the grid's `auto`-sized row tracks would otherwise be
subject to `align-content`'s own default of `stretch`, growing every row by an equal share of the leftover space
instead of leaving it below the last row. Override `align-content` on `.df-grid.body-grid` (not `.df-record-grid`,
which the header and filter row share and have no leftover space to stretch into) if you want the leftover space
distributed some other way.

Column widths are the one exception you don't (and can't) set this way: unlike `gap` or `font-size`, they aren't a
static choice you make once — they depend on the body grid's real content, resolved natively by the browser. The
grid reads that resolution off the body grid, publishes it as the `--grid-template-columns` custom property on the
grid container, and applies it to the header and filter row with `grid-template-columns:
var(--grid-template-columns) !important`, overriding whatever static fallback your `.df-record-grid` rule gave them.
Everything else you put on `.df-record-grid` — `gap`, `font-size`, whatever else — applies to all three as-is,
with no copying involved.

The header's own contribution to those widths comes from a hidden copy of the header row inside the body grid, and
the responsive-layout measurement uses a copy as well. Both copies carry the `df-grid header` classes, so inherited
typography set on `.df-grid.header` (`font-weight`, `font-size`, `letter-spacing`) sizes the columns for the label
as it renders. A rule that reaches only the visible header — `.df-grid.card.header` or `.df-grid.header-container`
— sizes the columns for the unstyled label, and the wider rendered label wraps.

Reach for `.df-grid.body-grid` specifically only when you want a rule to apply to the real scrolling body and
nowhere else (the responsive layout's own per-record cell-placement rules below are the main example, since the
header and filter row use a different placement scheme entirely — see the `df-anchored`/`df-unanchored` paragraph
further down). For anything that should look the same in all three, `.df-record-grid` is almost always what you
want, and `.df-grid.body-grid` is not a safe substitute for it — writing a rule only against `.df-grid.body-grid` is
exactly how the header/filter row end up silently out of step with the body.

`.df-grid.card` — the row-anchor — is what's left for you to style per row: it's an otherwise-empty box spanning
the record's full column and row span, there for zebra striping, borders, and selection highlight, and for
`data-pk`/`data-idx`. It carries no cell content itself, so padding on it does not inset anything by default; style
`.df-grid.cell` for that, or see [Row-anchor position](#row-anchor-position) below for the opt-in that makes
padding on `.df-grid.card` do something instead.

`.df-grid.cell` defaults to `grid-row: calc(var(--row-base) + 1)` — correct for a single row per record, no
declaration needed. A layout with more than one row per record declares `rows` on its `ResponsiveColumnDefinition`
(see [Column Definitions](./columns)) and overrides `grid-row` per field for every row after the first — `--row-base`
advances by `rows` per *mounted* record, not the record's dataset index, so the grid lines a large dataset uses stay
bounded regardless of its total size.

### Row-anchor position

`.df-grid.card`'s `position` is `var(--card-position, absolute)` — two modes, keyed on `grid-column`
(`grid-row` is already covered by its own default, either way):

- **`grid-column: auto` (default).** Less CSS — cells auto-place across the row's tracks. `.df-grid.card` stays
  out of grid placement to make that possible, so it's not a real box: padding/margin on it do nothing; style
  `.df-grid.cell` instead.
- **`grid-column` explicit on every cell**, plus `--card-position: static` (or `relative`) on any ancestor.
  `.df-grid.card` becomes a real, in-flow box — padding/margin work, though padding grows the row's own track
  height rather than insetting cell content (still a sibling of the cells, not their container). `z-index`/
  `isolation` keep it behind its cell siblings either way, unaffected by `--card-position`.

The two modes can't mix: an in-flow row-anchor spans the full row, claiming every column of it before column
auto-placement runs, so an auto-placed cell overflows into newly-created implicit columns instead. Worth the
switch mainly when the layout needs explicit `grid-column` anyway — a responsive layout with duplicate field
names keyed by `:nth-child` (see below), say — so the paddable row-anchor comes for free.

Selecting a field by name (`.df-grid.cell.title`) works for placement rules as long as every field in that layout
has a distinct name. If two columns share a field name (say, the same field rendered twice with different
`transform`s), key your rule off the cell's position among its record's siblings instead: `.df-grid.card` (a real
record's row-anchor) is always immediately followed by that record's cells, so `:nth-child(2)` is the first field,
`:nth-child(3)` the second, and so on. The header, filter row, and the hidden clone that feeds the header's own
column widths render the same field list with no row-anchor of their own, so the same field is one child position
earlier there — each of those three carries a `df-unanchored` class for exactly that reason, so a rule can be
written once as `.df-anchored .df-grid.cell:nth-child(N+1), .df-unanchored .df-grid.cell:nth-child(N)` rather than
assuming any particular ancestor is or isn't `.df-grid.body-grid`. See the `single-column`/`single-line` layouts in
the [Full-featured Demo](https://github.com/dynamicforms/vue-grid/blob/main/docs/components/table-basic.vue)'s
source for a complete, worked example.

### CSS custom properties

Read from your own rules; only `--row-base` isn't set on the grid container itself (see below).

| Property | Value |
| --- | --- |
| `--grid-template-columns` | Set on `.df-grid.container`. The body grid's own natively-resolved track list, in pixels, copied onto the header with `grid-template-columns: var(--grid-template-columns) !important`. |
| `--row-base` | Set per record (and on the hidden header clone that feeds column widths) on an ancestor of that record's cells, not on the container. Advances by `rows` from one mounted record to the next — not the record's own dataset index, see above. Read it in your own `grid-row` rule for every layout, single-row included — see above. |
| `--df-grid-scrollbar-width` | Set on `.df-grid.container`. The width, in pixels, that the body scroller actually reserves for its vertical scrollbar — measured as the scroller's `offsetWidth` minus its `clientWidth`, and re-measured on every container resize. It is `0` on platforms with overlay scrollbars. The header pads itself by this amount so its columns stay aligned with the body columns they label. |

`--card-position` runs the other way — you set it, the grid reads it. See [Row-anchor position](#row-anchor-position).

## Stylesheet

### Cascade layer

Every rule of `@dynamicforms/vue-grid/styles.css` is in the cascade layer `vuetify-overrides.dynamicforms-vue-grid`, a
sub-layer of Vuetify's `vuetify-overrides`, next to the layer of `@dynamicforms/vuetify-inputs`. The stylesheet starts
with Vuetify's layer order, so the order is the same whether it loads before or after Vuetify's:

```css
@layer vuetify-core, vuetify-components, vuetify-overrides, vuetify-utilities, vuetify-final;
```

Vuetify's utility classes (`vuetify-utilities`, e.g. `overflow-x-hidden`) and the application's unlayered rules
override the grid's rules whatever their specificity, except the properties the grid declares `!important`. A rule
such as `.df-grid.cell { padding: 0 }` therefore also applies to the cells of the filter row, which the grid pads with
`.df-grid.cell.filter-cell { padding: .25em }`; set `padding-inline` or exclude `.filter-cell` to keep that padding.

The grid declares `!important` on these properties:

| Rule | Properties |
| --- | --- |
| `.df-grid.container .df-grid.card.header`, `.df-grid.container .df-grid.card.filter-row` | `grid-template-columns` |
| `.df-grid.shadow-grid.card > .df-grid.cell.df-grid-card-break-item` | `grid-column` |
| `.df-grid.container .body-grid .df-unanchored .df-grid.cell` (hidden header copy) | `height`, `padding-top`, `padding-bottom`, `border-top-width`, `border-bottom-width` |

An `!important` declaration in an earlier layer wins over `!important` declarations in later layers and unlayered
ones, so these declarations win over the application's unlayered `!important` declarations of the same properties and
over the `!important` declarations of Vuetify's utility classes (`vuetify-utilities` comes after `vuetify-overrides`).

### Icon size

The root element of `<df-grid>` carries the class `df-component` of `@dynamicforms/vuetify-inputs`. Its stylesheet
(`@dynamicforms/vuetify-inputs/styles.css`) sets the custom properties `--cached-icon-size: 1.5em` and
`--cached-icon-descent: .1667em` on that class, so every `cached-icon` in the grid — the loading and no-data icons, the
selection bar's buttons and the icons the application renders in cells — is 1.5em of its text, the size of a `v-icon`,
as in the filter row's inputs. The grid has no values of its own: without the vuetify-inputs stylesheet the icons render
at `vue-cached-icon`'s 1em.

Override the properties on the grid or on any element inside it:

```css
/* every icon of <df-grid class="my-grid"> */
.my-grid {
  --cached-icon-size: 1.25em;
}
```

## Row CSS classes

Every data row card has the class `even` or `odd`, by its 0-based index in the displayed records (index 0 is `even`).
The grid sets them on every row; there is no option to leave them out. An application that wants a different row
styling uses its own classes and CSS instead of styling `even` / `odd`.

The grid also sets `selected` / `unselected` while selection is active (see [Selection](./selection)), and, with the
`recentlyAdded` prop, `state-adding` / `state-updated` while the record's key is in the recently-added /
recently-updated list (see [Incoming Records Indicator](/examples/incoming)).

The `rowClass` prop adds per-row CSS classes based on row data or position. It receives the raw row object and its
0-based index, and its return value is passed to Vue's `:class` binding next to `even` / `odd`.

```vue
<!-- Highlight negative amounts in red -->
<df-grid
  :columns="columns"
  :records="records"
  key-field="id"
  :row-class="(item) => ({ negative: item.amount < 0 })"
/>
```

```vue
<!-- Data-driven classes stored in the record itself -->
<df-grid
  :columns="columns"
  :records="records"
  key-field="id"
  :row-class="(item) => item.cssClass"
/>
```

## Pull to refresh

The grid detects overscroll gestures (scrolling past the top or bottom edge) and exposes them
through the `excessive-scroll` event. The consumer is responsible for acting on the event —
the grid only detects the gesture and emits the notification.

Set `excessiveScrollThreshold` to the percentage of the maximum overscroll displacement (60 px)
that should trigger the event. A value of `80` fires when the user has scrolled 48 px past the
edge. The visual overscroll indicator (a blue gradient) is always rendered regardless of whether
the event is listened to.

### Firing conditions

The event fires immediately when the threshold is first crossed. After firing it is **silenced**
until **both** of the following are true:

1. At least **1 second** has elapsed since the last firing.
2. The overscroll displacement has **fallen back below the threshold** (the user released the
   gesture or stopped scrolling).

This prevents repeated rapid firings while the user holds the scroll position above the threshold.

### Payload

| Value | Meaning |
| --- | --- |
| positive (`amount > 0`) | Overscroll past the **bottom** of the list (pull-to-load-more) |
| negative (`amount < 0`) | Overscroll past the **top** of the list (pull-to-refresh) |

See [Pull-to-refresh at the top](/guide/cookbook#pull-to-refresh-at-the-top) in the Cookbook for a worked example.
