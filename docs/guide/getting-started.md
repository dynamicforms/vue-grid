---
description: 'Install @dynamicforms/vue-grid, register the Vue 3 plugin and render a first <DfGrid> data grid from columns, records and a key field.'
---

# Getting Started

## Installation

```bash
npm install @dynamicforms/vue-grid
```

The filter row renders `@dynamicforms/vuetify-inputs` controls, which need Vuetify 4 (`^4.3.5`). The stylesheet of
`@dynamicforms/vuetify-inputs` styles them and sizes the grid's icons ([Icon size](/reference/df-grid#icon-size)).

In your `main.ts`:

```typescript
import { DynamicFormsVueGrid } from '@dynamicforms/vue-grid';
import '@dynamicforms/vuetify-inputs/styles.css';
import '@dynamicforms/vue-grid/styles.css';

const app = createApp(MyApp);
app.use(router);
app.use(vuetify);

// makes <DfGrid> available globally
app.use(DynamicFormsVueGrid, { registerComponents: true });
// skip global component registration; still registers v-longpress
// app.use(DynamicFormsVueGrid);
```

If you prefer to register `<DfGrid>` locally in individual components:

```typescript
import { DfGrid } from '@dynamicforms/vue-grid';
```

See [`DynamicFormsVueGridOptions`](/reference/index#plugin-options) for the full set of install options.

## Basic Usage

```vue
<template>
  <df-grid
    :columns="columns"
    :records="records"
    key-field="id"
  />
</template>

<script setup lang="ts">
import { createColumn, DfGrid } from '@dynamicforms/vue-grid';

const columns = [
  createColumn('id',    'ID',    'int'),
  createColumn('name',  'Name',  'plain', { sortable: true }),
  createColumn('email', 'Email', 'email'),
];

const records = [
  { id: 1, name: 'Alice', email: 'alice@example.com' },
  { id: 2, name: 'Bob',   email: 'bob@example.com' },
];
</script>

<style>
.df-record-grid {
  display:               grid;
  grid-template-columns: minmax(2em, 4em) 1fr 1fr;
  gap:                   0.25em;
}
</style>
```

::: warning The `<style>` block above is required, not optional polish
The template and script alone render every cell stacked on its own line, one per row of text, not a table — the
grid has no fallback layout of its own. `.df-record-grid` has to be `display: grid` with a track per column
before anything lines up. See [Card layout CSS](#card-layout-css) below for why.
:::

::: warning `<df-grid>` needs a definite height from somewhere
Rows are virtualized against the grid's own scroll viewport, so `<df-grid>` (or an ancestor of it) needs a bounded
height — a fixed `height`, a `vh`/`%` value backed by a sized ancestor, or being a flex/grid item that fills
available space (`flex: 1 1 auto; min-height: 0`, say). Leave every ancestor unconstrained and the body scroller
collapses to zero height instead, with nothing left to window rows against; `<df-grid>` logs a console warning when
this happens, but the fix is still on your side of the boundary — give it height.
:::

A grid whose columns cannot shrink to the container's width scrolls horizontally as a whole: the header, the filter
row, the status bar and the body move together, and the body scrolls only vertically.

## Card layout CSS

The grid's own layout comes from your own stylesheet, as set above — make `.df-record-grid` a grid and give it a
base track list, one track per column; the grid reads the body's actual (natively-resolved) widths and republishes
them onto the header for you. `.df-record-grid` is the marker every place that lays out a record's fields carries —
the real scrolling body, the header, and the filter row alike — so this one declaration covers all three, instead
of just the body. Each cell carries its column's `fieldName` as a CSS class, so you can target individual columns
by name once the base grid is in place:

```css
.df-grid.cell.id { text-align: right; }
```

See [Card layout CSS](/reference/df-grid#card-layout-css) for how column widths are measured and published, and
[Grid structure](/reference/df-grid#grid-structure) for the full section layout diagram.

## Translation

The grid draws a small number of English strings of its own, each under a key naming what it says rather than
its English text. The library ships no translations and selects no locale: the application passes its translation
function to `translateStrings` once, with the namespace that holds the grid's keys in its translations.

The authoritative list is
[`src/table/translations.ts`](https://github.com/dynamicforms/vue-grid/blob/main/src/table/translations.ts) - the
object passed to `createTranslatable` there is the whole catalogue:

| Key | English default | Where it appears |
| --- | --- | --- |
| `Loading` | `Loading…` | Summary bar, while `loading` is `true` |
| `NoData` | `No data` | Summary bar, when `records` is empty |
| `FilterColumn` | `Filter {column}...` | Filter row's default placeholder, when a filterable column has none of its own |
| `FilterColumnName` | `Filter {column}` | Accessible name of a column's filter input |
| `SortByColumn` | `Sort by {column}` | Accessible name of a sortable column's sort button |
| `Sort` | `Sort` | Accessible name of the sort button when the column label has no text |
| `CancelSelectionMode` | `Cancel selection mode` | Tooltip and accessible name of the selection status bar's cancel button |
| `InvertSelection` | `Invert selection` | Tooltip and accessible name of the selection status bar's invert button |
| `SelectionCountSelected` | `{count} items selected` | Selection status bar, in `'selection'` mode |
| `SelectionCountExcluded` | `{count} items excluded` | Selection status bar, in `'exclusion'` mode |
| `ActiveFilters` | `Active filters: {count}` | Status bar's default `statusBar` slot content |
| `RecordCount` | `{count} records` | Status bar's default `statusBar` slot content, when the total is unknown |
| `RecordCountOfTotal` | `{count} of {total} records` | Status bar's default `statusBar` slot content |
| `NullValue` | `null` | A cell's content when its value is `null`/`undefined` and no `nullHandler` says otherwise |

With vue-i18n:

```typescript
import { formatParams } from '@dynamicforms/translatable';
import { translateStrings } from '@dynamicforms/vue-grid';

const { t, n } = i18n.global;
// formats `{count}` for the locale before t substitutes it
translateStrings(formatParams(t, (value) => (typeof value === 'number' ? n(value) : value)), 'grid');
```

```json
{ "grid": { "NoData": "Ni podatkov", "ActiveFilters": "Aktivni filtri: {count}" } }
```

- A key is looked up as `grid.<Key>`; without a namespace, as `<Key>`.
- The grid passes each placeholder's value to the translation function, which substitutes it. A translation uses
  the placeholder names of the English default.
- A key the translation function returns unchanged has no translation and reads as the English default.
- The grid calls the translation function on every render, so a grid on screen follows a locale switch of
  vue-i18n's `t` without another `translateStrings` call. A translation function over non-reactive translations
  needs another `translateStrings` call after they change.

`translate(key, params?)` returns the current text of one of these keys, for an application drawing its own
status bar or summary with the grid's strings.

The [`@dynamicforms/translatable` readme](https://github.com/dynamicforms/translatable#readme) describes the
translation function, the resolution order and a translation function written without an i18n library.

### Column labels

A column label is the application's own text. A function label is re-read when the reactive state it reads changes,
so a label over vue-i18n's `t` follows a locale switch:

```typescript
import { createColumn } from '@dynamicforms/vue-grid';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const columns = [
  createColumn('name',  () => t('columns.name'),  'plain'),
  createColumn('email', () => t('columns.email'), 'email'),
];
```

See [Labels](/reference/columns#labels) for the forms a label takes.

## Next steps

The example above covers a plain, read-only grid. From here:

- **[Sorting](/reference/sorting)** — `sortable: true` on any column
- **[Filtering](/reference/filtering)** — `filterable: true` on a column, `:show-filter-row="true"` on the grid
- **[Responsive layouts](/reference/columns#responsive-layouts)** — multiple column sets that switch automatically with
  container width
- **[Row selection](/reference/selection)** — shift+click, long-press, and `#groupActions` batch actions, built in

The **[Cookbook](/guide/cookbook)** has copy-pasteable recipes for common tasks beyond a plain data column — clickable
action icons, a dedicated selection checkbox column, responsive card layouts, and more.
