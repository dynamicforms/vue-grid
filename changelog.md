# Changelog

All notable changes to `@dynamicforms/vue-grid` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.10.4] - 2026-12-16

### Added

- `useRecentlyAdded().markChanges(before, after, { keyField?, timeout?, equals? })` compares the records before and
  after a change: a record whose key is new in `after` is marked as added (`state-adding`, arc flashes), a record that
  differs from its counterpart in `before` as updated (`state-updated`). The default `equals` compares the
  `JSON.stringify()` output of the two records.
- `RecentlyAddedState`: the type of the grid's `recentlyAdded` prop, `UseRecentlyAdded` without `markChanges`.
  `UseRecentlyAdded` extends it with `markChanges`.

## [0.10.3] - 2026-12-04

### Changed

- A cell is rendered once per record and column definition: the body, the responsive layouts that list the column and
  the shadow grids that measure the layouts share the rendered value. A layout switch no longer calls the renderers
  again, and a change of reactive state a renderer read calls only that renderer, not every renderer of the row. A
  column in four layouts of a 5000-record grid calls its renderer 126 times on load instead of 366 (records arriving
  after mount) or 491 (records present at mount). A new `columns` array makes new internal column copies, so
  `rendererOptions` changed in place apply; a new `records` array drops the rendered values, so cells rendered from
  then on show records changed in place. `useColumns()` returns the internal copies as `internalColumns`. Each copy has
  its own copy of the definition's `rendererOptions`; the grid no longer writes to the application's object. Other
  state a renderer reads must be reactive: a cell rendered from a plain variable (a lookup table, the current time)
  keeps its value on a layout switch and when its row scrolls out of view and back.

### Fixed

- `padToLength: 'auto'` (`int`, `float`, `decimal`) no longer throws `options.redrawColumn is not a function` in the
  grid body. When the column's longest integer part or fraction grows, all its cells are rendered again and pad to the
  same width.
- `int` with `padToLength` renders the padded value; with a locale whose decimal separator is `.` (e.g. `en-GB`) the
  cell was empty.
- `padToLength: 'auto'` counts digits: a minus sign or group separators no longer grow the width with every redraw until
  `Intl.NumberFormat` throws `RangeError`. A non-numeric value does not change the width.
- `padToLength: 0` does not pad instead of throwing `RangeError`; a larger value than 21 pads to 21 digits.
- Leading padding zeros of a negative number and of a grouped number are rendered at half opacity; trailing zeros are
  dimmed only in the fraction, not in a grouped integer part.
- Columns that share one `rendererOptions` object, or grids that share column definitions, keep their own numeric
  measurements: a column was padded to another column's width, and a grid rendered nothing (`TypeError`) once another
  grid sharing its column definitions was unmounted. Frozen `rendererOptions` no longer throw.
- A new `columns` array releases the numeric measurements of the column copies it replaces; they were kept until the
  grid unmounted. `gridColumnDestroy(gridId, dataType, options)` releases the state `gridColumnCreate` made.

## [0.10.2] - 2026-12-03

### Changed

- The package is published from GitHub Actions through trusted publishing. The npm package carries a provenance
  statement linking it to this repository's workflow run and commit.

## [0.10.1] - 2026-12-01

### Fixed

- `load` is no longer fired again after every render while the end of the list stays within 200 px: a page answered
  with no records, or a failed fetch, repeated the request without end until the user scrolled away. Without a scroll,
  `load` is fired only once the records changed in number or last key since the previous `load`.
- `useRecentlyAdded`: a record that arrives in `records` after `addRecentlyAdded` was called for its pk flashes the top
  or bottom arc, above the viewport keeps the rows on screen in place, and raises `isAdding` for 300 ms. The arcs
  flashed only for records already in `records` on the next tick, and `isAdding` ran only from the call.

## [0.10.0] - 2026-11-30

### Changed

- **Breaking:** requires `@dynamicforms/vuetify-inputs` `^0.17.0`, and with it Vuetify `^4.3.5`, and
  `vue-cached-icon` `^3.3.1`.
- **Breaking:** the stylesheet's rules are in the cascade layer `vuetify-overrides.dynamicforms-vue-grid`, and the
  stylesheet declares Vuetify's layer order (`vuetify-core, vuetify-components, vuetify-overrides, vuetify-utilities,
  vuetify-final`). Vuetify's utility classes and the application's unlayered rules override the grid's rules whatever
  their specificity, except the properties the grid declares `!important` (the column tracks of the header and filter
  row, the column of the shadow grid's card-break item, the collapsed cells of the hidden header copy). Those win over
  the application's unlayered `!important` declarations of the same properties and, the grid's layer being before
  `vuetify-utilities`, over the `!important` declarations of Vuetify's utility classes.
- The root element of `df-grid` carries the class `df-component`: the stylesheet of `@dynamicforms/vuetify-inputs`
  sizes every `cached-icon` in the grid at 1.5em of its text, as in the vuetify-inputs components.
- The peer dependencies `@mdi/font` and `vue-markdown-render` are removed; the grid uses neither.

### Fixed

- The bundle imports `vue-cached-icon` and `date-fns` from the application instead of containing its own copies. The
  grid's icons share the application's icon cache and icon providers (`registerIconProvider`), and the `CachedIcon`
  that `registerComponents` registers is the application's.

## [0.9.3] - 2026-11-28

### Fixed

- The shadow grid stops waiting for its CSS grid layout after 10 animation frames and when it unmounts. A `df-grid`
  in an environment without layout (jsdom) no longer retries the measurement on every frame, and an unmount during
  the retry no longer throws `TypeError` from `getComputedStyle`.

## [0.9.2] - 2026-11-28

### Changed

- Requires `@dynamicforms/vue-forms` `^3.0.0-alpha.5` and `vue-cached-icon` `^3.2.3`.

### Fixed

- `df-grid` declares its slots with `defineSlots`: the component type includes every slot with its scope, including
  `summary-bar` with `cellAttrs`. The `GridSlots` interface is exported.

## [0.9.1] - 2026-11-27

### Added

- Table semantics for screen readers: `df-grid` is a table (`role="table"`) with a header row, an optional filter row,
  one row per record and a summary row, in that reading order (`aria-owns`). Cells are announced with their column
  header in every responsive layout. Decorative elements (row anchors, windowing spacers, incoming arcs) are out of
  the accessibility tree.
- `aria-rowcount` on the table and `aria-rowindex` on every rendered row, counted over the whole data set (header rows,
  the record count the status bar shows and the summary row), also while windowing renders only part of the records.
- Props `ariaLabel`, `ariaLabelledby` and `ariaDescribedby` give the grid its accessible name and description.
- `aria-sort` on the primary sort column's header and `aria-sort="none"` on the other sortable headers;
  `aria-selected` on record rows while selection mode is active.
- Keyboard sorting: the sort indicator of a sortable column is a focusable button ("Sort by &lt;column&gt;"). Enter and
  Space sort as a click does, Shift+Enter and Shift+Space add the column to a multi-column sort.
- The status bar is a live region (`role="status"`). The selection bar's "cancel selection" and "invert selection"
  controls are buttons activated by Enter and Space. Filter inputs are named after their column.
- The record list (the body's scroll container) is focusable and scrolls from the keyboard.
- The summary bar (loading, no data) is a table row with one cell spanning all columns.
- Slot props: `#item` gets `cellAttrs`, `#header` gets `rowAttrs` and `cellAttrs`, for the elements a custom slot
  renders.
- The incoming arcs, the loading spinner and the header's transitions respect `prefers-reduced-motion: reduce`.
- Guide page [Accessibility](https://docs.velis.si/dynamicforms/vue-grid/guide/accessibility.html).

### Changed

- Requires `@dynamicforms/vuetify-inputs` 0.16.5.

## [0.9.0] - 2026-11-14

### Added

- `useRecentlyAdded` tracks recently updated records: `addRecentlyUpdated(pks, timeout?)` (default 250 ms) and
  `isPendingUpdate(pk)`. With the `recentlyAdded` prop the grid sets `state-updated` on the row card of a pending
  record. An update raises no `isAdding` and flashes no arc.
- `click:body` and `click:header` events on `df-grid`, emitted together with `click`. `click:body` fires
  for a data row with the clicked record and the `GridClickEvent`, `click:header` for the header row with the
  `GridClickEvent`.

### Changed

- Requires `@dynamicforms/vuetify-inputs` 0.16.0.
- **Breaking:** a column label (`ColumnDefinition.label`, the `label` parameter of `createColumn()`) is `RenderContent`
  from `@dynamicforms/vuetify-inputs`: a string, an `MdString`, an `HtmlString`, a `SimpleComponentDef` or a function
  returning one of them. The header cell renders markdown, HTML and components; a string renders as text. A function
  label is re-read when the reactive state it reads changes, so `() => t('columns.name')` follows a locale switch.
  The filter row's default placeholder takes the label's text (`renderContentText()`). The `header` slot's `item`
  holds the labels with function labels called. Code that reads `column.label` as a string: see the migration guide.
- **Breaking:** every row card has the class `even` or `odd` by its index, also with a custom `rowClass`. `rowClass`
  has no default and its classes are added next to `even` / `odd`. A `rowClass` that left out `even` / `odd` to
  drop the stripe: see the migration guide.
- **Breaking:** the `UseRecentlyAdded` interface has the required members `addRecentlyUpdated` and `isPendingUpdate`,
  and the grid calls `isPendingUpdate` for every row. An object passed as `recentlyAdded` that is not built by
  `useRecentlyAdded()`: see the migration guide.

### Fixed

- `addRecentlyAdded` for a pk that is still pending restarts its timeout; the pk no longer expires at the earlier
  add's timeout. Expiry timers are cleared when the component unmounts.
- A click on a data row whose `keyField` value is the string `'header'` is handled as a data-row click: it starts or
  toggles selection and no longer sorts the grid.

## [0.8.3] - 2026-11-04

### Fixed

- A tap on an element inside a row that stops its `click` (a row icon) no longer enters selection mode a second later.
  `v-longpress` ignores the compatibility `mousedown` a browser sends after a tap and ends the press on `mouseup`.

## [0.8.2] - 2026-11-02

### Fixed

- A grid wider than its container scrolls horizontally as a whole (`.df-grid.container` is the horizontal scroller).
  The body scrolled horizontally on its own, leaving the header in place above the wrong columns.
- A container narrower than every responsive layout selects the layout with the smallest recorded width. The grid
  kept the active layout, so a grid mounted or resized below every layout stayed on the widest one.

## [0.8.1] - 2026-10-21

### Added

- `view-change` event with `GridViewChangeEvent`: emitted when the grid is created and whenever what it displays
  changes. It carries the sort state in effect, the filter values, the number of records shown and loaded, whether
  filtering and sorting are local, and `reasons` (`initial`, `filter`, `sort`, `records`, `columns`).
- `recordCount` prop (`GridRecordCount`: `matching`, optional `total`) for counts known only to the backend.
- The default status bar shows the record count next to the active filter count; new translation keys `RecordCount`
  and `RecordCountOfTotal`. The `statusBar` slot also receives `view` (`GridViewState`) and `recordCount`.

## [0.8.0] - 2026-10-20

### Changed

- Peer dependencies: `@dynamicforms/vuetify-inputs` `^0.15.0` and `@dynamicforms/vue-forms` `^3.0.0-alpha.3`. Both
  report namespaced error codes (`vuetify-inputs.<code>`, `vue-forms.<code>`); vue-grid reads no error codes itself.

## [0.7.2] - 2026-10-20

### Added

- `link-fast`, `email-fast`, `file-fast` and `null-null-fast` renderers: they render the `<a>` or the framed `null`
  as the cell itself, one element less per cell. The element is stretched to the cell's grid area: the whole cell is
  the link, a click anywhere in a `file-fast` cell does not reach the row, and the `null` frame is drawn around the
  whole cell.
- `setAllowedUrlSchemes()`, `getAllowedUrlSchemes()` and `defaultUrlSchemes`: the URL schemes a link in a cell may
  take, for every grid; the grids render their links again when they are set. The `urlSchemes` renderer option of
  `link`, `email`, `file` and their `-fast` variants sets them for one column. The default remains `http`, `https`,
  `mailto` and `tel`.
- The Built-in Renderers example shows every built-in renderer.

### Fixed

- `color`: the cell keeps the size of its grid area and the swatch is a 1.25em square centred vertically in it. The
  renderer's element is the cell itself, so the swatch's size and `background-color` were applied to the whole cell:
  it was not square and sat at the top of the row. The value is now passed as the `--df-cell-color` custom property
  and drawn by the cell's `::before`.
- `link`, `email`, `file`: the `<a>` is put in a `div` that is the cell, so the link is as wide as its text. The `<a>`
  was the cell itself, stretched to its grid area, and a click anywhere in a `file` cell did not reach the row.
- `null-null`: the text is put in a `span` with the CSS class `df-cell-null`, in a `div` that is the cell, so the
  frame is drawn around the text. The class was on the cell, and the frame was drawn around the whole cell.

## [0.7.1] - 2026-10-13

### Fixed

- The grid no longer throws when `records` shrinks below the first mounted row while the body is scrolled down, e.g.
  when the records are cleared or filtered after more rows have been loaded.

## [0.7.0] - 2026-10-13

### Changed

- **Breaking:** requires `@dynamicforms/vue-forms` 3.0 and `@dynamicforms/vuetify-inputs` 0.14.1
  (`peerDependencies` `^3.0.0-alpha.1` and `^0.14.1`). `RenderableValue`, `SimpleComponentDef`, `MdString` and
  `MessagesWidget`, which cell renderers return and the grid renders with, are imported from
  `@dynamicforms/vuetify-inputs`.
- **Breaking:** requires `@dynamicforms/translatable` 0.3 (`peerDependencies` `^0.3.0`). `translateStrings(t,
  namespace?)` takes the application's translation function, shaped like vue-i18n's `t`, in place of a callback
  returning templates; the translation function substitutes the placeholders. `translatableStrings` is removed;
  `translate(key, params?)` returns the current text of a key.
- **Breaking:** a renderer passed to `setCellRenderer()` returns HTML as an `HtmlString` from
  `@dynamicforms/vuetify-inputs`; `SimpleComponentDef` has no `componentVHtml`.
- **Breaking:** a cell value, and a string returned by `transform`, `preRender` or `postRender`, is rendered as text.
  `int`, `float`, `decimal`, `ip4`, `ip6` and `ip` escape the value in the HTML they build; `link`, `email`, `file` and
  `color` render an element with the value as a prop. `link`, `email` and `file` render a URL whose scheme is not
  `http`, `https`, `mailto` or `tel` as text. `file` opens the file with `target="_blank"` and stops the click in a
  handler, without an inline script. HTML is returned as an `HtmlString`.

## [0.6.2] - 2026-10-02

### Added

- `reMeasureLayouts()` exposed method: measures the width every responsive layout needs again from
  the records sampled now and selects the widest layout that fits. The returned promise resolves
  once the layout has been selected.

### Fixed

- Responsive layouts measured before the records arrived kept the width measured from the header
  alone, so a grid whose first page loaded asynchronously stayed on a layout too wide for its
  container. A layout is now measured again whenever more records are available to sample than it
  was measured from.

## [0.6.1] - 2026-10-02

### Fixed

- The sorting indicator in a header cell with `text-right` (or any right/end `text-align`) sat past
  the label at the cell's right edge, overflowing it; it now follows the label as in left-aligned
  columns.
- Columns sized by their header came out narrower than the header cell by its horizontal padding
  and border, so a header label and its sorting indicator overlapped in a narrow column.
- A non-sortable column's header reserved room for a sorting indicator it never draws, widening
  columns sized by their header; `SortingIndicator` now renders nothing when `sortable` is false.
- A header cell whose column carries `text-right`, `text-end` or `text-center` kept its label at the
  start of the cell; the label and sorting indicator now follow that alignment.
- The hidden header copies that size the columns and pick the responsive layout did not receive
  styling set on `.df-grid.header`, so a bold header label was measured in the regular weight and
  wrapped in a column sized for it. Both copies now carry the `df-grid header` classes.

## [0.6.0] - 2026-10-01

### Changed

- **Breaking:** requires `@dynamicforms/vue-forms` 2.0.2 and `@dynamicforms/vuetify-inputs` 0.12.1
  (`peerDependencies` `^2.0.2` and `^0.12.1`). A filter field's `access` decides what it contributes
  to `filterValues`: `'disabled'` leaves it out, as a disabled field was left out before, and
  `'disabled-null'` sends `null` whatever it holds. Neither filters locally or counts as an active
  filter in the status bar, and while every `filterExternal` column's field is `'disabled'` the grid
  filters locally. A field's `visibility` changes none of this.
- `update:filterState` and `filter` are emitted when the filter state's value becomes empty - every
  filter field disabled, or a `filterState` without filterable columns passed in - with
  `filterValues: {}`. Before, nothing was emitted, so an application filtering server-side kept the
  last filters it was sent.

## [0.5.2] - 2026-09-11

### Added

- `.df-grid.cell` now defaults to `grid-row: calc(var(--row-base) + 1)` — a single-row-per-record
  layout needs no `grid-row` declaration at all; a multi-row layout still overrides it per field for
  rows after the first.
- `--card-position` CSS custom property, read by `.df-grid.card`'s `position` (default `absolute`).
  Set it to `static` or `relative` on any ancestor to opt the row-anchor into a real, in-flow box —
  padding and margin on `.df-grid.card` then do something, though padding grows the row's own
  track height rather than insetting cell content, since it's still a sibling of the cells, not
  their container. Only safe for a layout where every cell has an explicit `grid-column`: an
  auto-placed `grid-column` collides with an in-flow row-anchor spanning the full row, the same
  collision `absolute` exists to avoid. See
  [Row-anchor position](https://dynamicforms.github.io/vue-grid/reference/df-grid#row-anchor-position).

### Changed

- `.df-grid.body-grid` now defaults to `align-content: start`. The body scroller has a definite
  height of its own, so its `auto`-sized row tracks were previously subject to `align-content`'s
  own default of `stretch`: with fewer rows than the container's height needs, or a container
  taller than its content, every row track grew by an equal share of the leftover space instead of
  leaving it below the last row — inflating every row well past its real content height. Override
  `align-content` on `.df-grid.body-grid` if you want the leftover space distributed some other
  way. See [Card layout CSS](https://dynamicforms.github.io/vue-grid/reference/df-grid#card-layout-css).

## [0.5.1] - 2026-09-10

### Added

- `topInsertedPks` on `UseRecentlyAdded` (`useRecentlyAdded`'s return value): the grid now shifts
  `scrollTop` by the height (plus the surrounding `row-gap`) of records that land above the
  visible viewport, so rows already on screen stay in place instead of visually sliding down when
  content is prepended above them.

## [0.5.0] - 2026-09-07

### Changed

- Every row is now a direct item of one shared `display: grid` instead of being its own
  independent grid, and column widths are resolved by the browser natively instead of being
  measured on a hidden shadow-grid copy and broadcast via a CSS variable. Consuming CSS that
  declared `.df-grid.card { display: grid; grid-template-columns: ...; }` must move that
  declaration to `.df-record-grid` instead — the marker every place that lays out a record's
  fields carries (the real scrolling body, the header, and the filter row alike), so one
  declaration covers all three instead of just the body. `.df-grid.card` is now the row-anchor: a
  styleable but otherwise empty box, not a grid container. Every layout, including a plain single
  row per record, must now give each cell an explicit `grid-row: calc(var(--row-base) + N)` rather
  than an absolute row number or none at all — plain CSS auto-placement has no notion of record
  boundaries once rows share a grid, so an unplaced cell's `grid-row: auto` keeps advancing across
  the whole grid instead of restarting per record. A layout with more than one row of fields per
  record must additionally declare `rows` on its `ResponsiveColumnDefinition`. See
  [Card layout CSS](https://dynamicforms.github.io/vue-grid/reference/df-grid#card-layout-css) and
  the [Cookbook](https://dynamicforms.github.io/vue-grid/guide/cookbook#a-responsive-multi-row-card-layout).
- Row virtualization no longer depends on `@pdanpdan/virtual-scroll` (dropped as a peer
  dependency); windowing is now a small internal composable with the same externally-visible
  behaviour (`load`, `recentlyAdded`'s viewport signal, the scrollbar-width measurement).

### Fixed

- The secondary shadow grids used to pick which responsive layout is active could report a
  layout's required width as far wider than it actually needs, whenever that layout's columns
  have no fixed upper bound (e.g. free-text fields laid out with `auto` or `fr` tracks): the
  measurement was always taken at each field's natural, single-line width, so one long sampled
  value could make an otherwise-comfortable layout look too wide to pick, falling back to a
  narrower one than necessary. Each candidate is now also measured with every field forced to wrap
  at every opportunity, and the median number of lines the sample actually wraps into — not the
  worst case — shrinks the reported width back down for fields whose typical content wraps
  comfortably, so a rare long outlier no longer forces the whole layout to look wider than it
  needs to be. No API changed; layouts using unbounded `auto`/`fr` tracks for free-text columns
  are simply picked more accurately.
- A record's `--row-base` and the windowing spacers' `grid-row` were computed from the record's
  absolute index in the full dataset (`recordIndex * rows`), so the number of CSS grid row lines
  actually referenced grew with the dataset's total size rather than with how many rows were
  mounted. Firefox stops generating further implicit grid row tracks past roughly 10,000 of them,
  silently collapsing every row beyond that onto the same line — on a large enough dataset (around
  3,300 records for a three-row layout, fewer for a layout with more rows per record), every row
  scrolled past that point rendered on top of the last working one. `--row-base` is now computed
  from a record's position within the currently-mounted window instead, which keeps the grid lines
  actually used bounded by `minRenderedRows` regardless of the dataset's total size. Chromium was
  not observed to have this limit, so this was invisible there.
- A single-row layout that relies on plain CSS column auto-placement (no explicit `grid-column` on
  any cell) had every cell overflow into newly-created implicit columns instead of the declared
  track list: the row-anchor (`.df-grid.card`, spanning the full row for zebra/border/selection
  styling) occupied every column of its row for auto-placement purposes, leaving no free cell for
  a real cell to land in, and the hidden header-measurement clone competed with whichever record
  was first in the mounted window for the same reason. The row-anchor is now `position: absolute`
  (still filling its grid area via `inset: 0`), removing it from auto-placement bookkeeping
  entirely; the clone gets its own permanently-reserved rows instead of sharing one with a real
  record, collapsed to zero height/padding/border so the reservation stays invisible.
- The row-anchor (`.df-grid.card`) intercepted clicks meant for cell content underneath it: being
  `position: absolute`, it is a stacking-context participant painted above its static in-flow
  siblings by default, and nothing pulled it back behind them. The body grid now sets `isolation:
  isolate` and the row-anchor `z-index: -1`, scoped to that grid's own children so it doesn't
  affect stacking decisions further up the page.
- `windowing.recompute()` could mount the wrong end of the dataset on first render: called before
  the body grid has a real measured height, it read that as "scrolled past every record" and
  clamped the window to the last `buffer` records instead of the first ones a fresh mount actually
  needs, visible as the grid appearing to load already scrolled to the bottom until the user
  scrolled or resized. It now mounts a `buffer`-sized window from the current scroll position
  (usually still `0` this early) instead.
- The header/filter row's cached height (`min-height`, used so it isn't left at `auto` and
  resized by every scroll-driven reflow) could lock in a value taller than the header actually
  needs and never correct itself: nothing re-measured it once the body grid's real column widths
  arrived later, and a measurement taken while a filter-row input was still mid-layout could read
  too tall in the first place. It now re-measures when column widths change and retries across a
  few animation frames until two consecutive readings agree.
- The hidden header-measurement clone's reserved rows showed as a visible blank gap above the
  first real row, growing with how many rows a layout stacks per record (barely noticeable for a
  single-row layout, over a centimetre for one stacking many fields into a single column): the
  clone's own height collapses to zero, but the consumer's own `row-gap` still applied between
  each reserved track and before the first real row. The body scroller is now shifted up and
  grown by that same measured amount, clipping the reservation away without losing any scrollable
  height at the bottom.
- The summary bar (loading, no-data, or a consumer's own `showSummaryBar` content) could render
  entirely outside the visible, clipped area: `.df-grid-body`'s scroller was `height: 100%`,
  claiming the whole of `.df-grid-body`'s own box in plain block flow and leaving the summary bar
  — its sibling — no room to render in, invisible in every state that shows it rather than just a
  layout tight on space. `.df-grid-body` is now a flex column so the two share its height
  properly, the scroller shrinking to make room instead of always claiming all of it. With no
  records at all, the bar also now renders where a row would — right below the header — instead
  of at the bottom of the empty scroller with nothing visually anchoring it there; loading a
  further page of an already-populated grid keeps its default position at the bottom, where the
  new rows are about to arrive.

### Added

- `estimatedRowHeight` prop: row height, in pixels, assumed for a not-yet-rendered record —
  used to size the placeholder standing in for windowed-out rows. Default `30`; pick something
  close to your actual row height, since the grid does not average measured heights to refine
  this for you.
- `minRenderedRows` prop: minimum number of records kept mounted on each side of the visible
  range. Default `100`, replacing the removed `mainShadowCount`.
- `rows` field on `ResponsiveColumnDefinition`: declares how many grid rows that layout's card
  occupies per record (default `1`), needed for the relative `--row-base` cell placement above.

### Removed

- `mainShadowCount` prop — the primary shadow grid it configured no longer exists; column widths
  are now resolved natively rather than measured on a hidden copy.

## [0.4.1] - 2026-09-06

### Added

- `<DfGrid>` exposes `reMeasure()` on its template ref: re-measures column widths off the shadow
  grid and copies them onto the container, for layout changes the grid cannot detect on its own -
  for example a column's rendered content changing width without the container itself resizing.
  Returns a promise that resolves once the new widths have actually reached the container.

### Fixed

- The shadow grid's column-width measurement no longer briefly reads `grid-template-columns` as
  `"none"` and copies that onto the container, collapsing the row layout for a frame. That value
  is what the property reads back as in the gap between the shadow grid's element existing in the
  DOM and the stylesheet rule that makes it a grid taking effect; it is now retried on the next
  animation frame instead.

## [0.4.0] - 2026-09-01

### Added

- Every user-facing string the grid draws itself is translatable through `translatableStrings`/`translateStrings`,
  from `@dynamicforms/translatable`: the loading and no-data indicators, the filter row's default placeholder, the
  selection status bar's cancel/invert tooltips and item count, the active-filter count, and the placeholder text
  a cell with a `null` value renders. Reading a key inside a template or a `computed` subscribes to it, so a later
  `translateStrings` call reaches what's already on screen.

### Changed

- Bumps the `@dynamicforms/vue-forms` peer range to `^1.0.0` and `@dynamicforms/vuetify-inputs` to `^0.11.0`, and
  adds `@dynamicforms/translatable` (`^0.1.0`) as a peer dependency.

## [0.3.3] - 2026-08-28

### Fixed

- A column's sort indicator no longer disappears when its `sortable` config sets `key` (or `nulls`,
  `compare`, `locale`) without an explicit `direction` - e.g. a compound-key column such as
  `sortable: { key: ['width', 'height'] }`. The header computed whether to draw the indicator from
  the raw `sortable.direction` field instead of `getSortConfig()`, which defaults `direction` to
  `'both'` for such columns; clicking the header already sorted correctly through `getSortConfig`,
  only the indicator was suppressed.

## [0.3.2] - 2026-08-27

### Fixed

- A column's header no longer draws sort-direction arrows when its `sortable` is `false`.
  `SortingIndicator` read `direction` and `index` but never `sortable`, so every header drew the
  asc/desc chevrons regardless of whether clicking them did anything - indistinguishable from an
  actually-sortable, currently-unsorted column.
- The sort indicator is toned down to `opacity: .55` so it no longer reads as bolder than the
  column label it sits next to, and the header label no longer stretches to push the indicator to
  the cell's far edge - it now sits right next to the label, so neighbouring columns' labels and
  indicators don't run together across the gap between them.

## [0.3.1] - 2026-08-22

### Changed

- The peer range on `@dynamicforms/vuetify-inputs` moves to `^0.10.0`. That release rebuilds
  `<df-rtf-editor>` on TipTap instead of CKEditor 5, so the VitePress SSR plugin that stubbed out
  CKEditor's browser-only modules during pre-rendering (`docs/.vitepress/ssr-ckeditor-stub.ts`) has
  nothing left to stub and is removed along with its wiring in `docs/.vitepress/config.ts`.

## [0.3.0] - 2026-08-22

### Changed

- The peer ranges move to `@dynamicforms/vue-forms@^0.17.1` and `@dynamicforms/vuetify-inputs@^0.9.2`, and `vue`
  rises to `^3.5.2` with `engines.node` at `>=22`. The last two are floors the peer libraries themselves impose:
  the type declarations vue-tsc emits for `MessagesWidget` take a `DefineComponent` with 20 type arguments, and
  that shape is only available from Vue 3.5.2. The docs workspace carries the same floors, plus `vuetify@^3.9` as
  stated by vuetify-inputs 0.9.
- Filter state construction follows `Field.create()` being removed from vue-forms 0.6.0: `createFilterState()`
  now builds fields with `new Field()`. A field built with `value: null` reads back `null` instead of `undefined`,
  so `GridFilterEvent.filterValues` carries a `null` entry for a filterable column with no filter set, rather than
  omitting the key. Local filtering and the active-filter count treat both the same way, so what the grid filters
  is unchanged - only the documented shape of `filterValues` reflects the `null`.

## [0.2.0] - 2026-08-14

### Added

- Statement coverage raised from 74.94% to 95% with new specs for `use-excessive-scroll.ts`, `use-recently-added.ts`,
  `incoming-arc.vue`, `header-renderers.ts` and grid lifecycle behaviour (visible-range reporting, overflow
  learning, teardown), plus a dedicated auto-sizing spec and Playwright regression tests covering overlay and
  classic scrollbars.

### Fixed

- The grid no longer overflows its container in a Vuetify app. Column widths are measured on a hidden shadow
  grid, absolutely positioned against `.df-grid.container`; without `position: relative` on that container the
  shadow stretched to whatever ancestor happened to be positioned instead - `.v-application__wrap`, the full page
  width - and the widths measured there were copied onto rows that were only as wide as the actual container.
- Header column widths account for the scrollbar gutter correctly on both overlay and classic scrollbars. The
  scroller declared `scrollbar-gutter: stable`, but the reservation it gets does not match what the surrounding
  layout reserves: Chromium with overlay scrollbars still reserves roughly 15px for the gutter while the
  container around it reserves nothing, leaving the header short of the tracks it was given; Firefox reserves
  nothing for either. The scrollbar width is now measured directly off the scroller
  (`offsetWidth - clientWidth`), published as `--df-grid-scrollbar-width`, and consumed by the header as
  padding - re-measured on mount, on container resize, and whenever rows update, since incoming rows can make
  the scrollbar appear without a resize event.
- A row click or long-press resolves against the displayed (sorted and filtered) record list instead of the raw
  `records` prop. Rows carry their position in the displayed list as `data-idx`, but the mouse-event handler
  looked that position up in `records`; under any active sort or filter this pointed at the wrong record, so a
  click or long-press could select a different row than the one the pointer landed on.
- Selecting a row no longer forces every visible card to remount. Each column's render options carried a fresh
  `Symbol` keyed to the current selection mode, so toggling selection produced a new options object for every
  column on every card, even ones unaffected by the change.

## [0.1.8] - 2026-08-13

### Added

- `types` and `module` export conditions on the package manifest. Without `types`, TypeScript could not resolve
  `dist/index.d.ts` through the `.` export, so consumers got implicit `any` for the whole grid; `module` points
  bundlers that still read it at the ESM build instead of the UMD one.
- A GitHub Actions CI workflow: lint, test, build and docs build on two Node versions, incremental coverage
  reporting on pull requests, and a second job running the Playwright e2e suite against the docs dev server.

## [0.1.7] - 2026-08-01

### Added

- Column sorting: clicking a header cycles a column through ascending, descending and unsorted (skipping
  descending where a column disallows it), multiple columns can be sorted at once, and sort state can be used
  either as an uncontrolled internal state or as a `v-model:sortState` bound by the consumer. A `sort` event
  reports the clicked column and the suggested resulting sort state.
- Column filtering: any column can be marked `filterable` (a boolean for a plain string filter, or a
  `FilterConfig` choosing the field type - `string`, `number`, `boolean` or `date` - a list of choices, or a
  placeholder). Filter state is a vue-forms `Group` of `Field`s keyed by column name. A filter can be marked to
  be resolved on the backend instead of locally, in which case the grid emits the filter state for the consumer
  to act on rather than filtering the displayed rows itself.
- Row selection via `useSelection`, with four modes: `null` (selection inactive), `'selection'` (`selectionKeys`
  holds the selected keys), `'exclusion'` (`selectionKeys` holds the keys excluded from an otherwise
  all-selected set), and `'non-select'` (selection disabled). Selection works both controlled, through
  `selectionMode`/`selectionKeys` props and their `update:*` events, and uncontrolled, with the grid managing
  its own state.
- Toolbar and footer slots (`toolbar-start`, `toolbar-end` above the header; `footer-start`, `footer-end` below
  the scroller) for placing custom content around the grid.
- Pre- and post-render hooks on a column's renderer options (`preRender`, `postRender`) for wrapping a cell's
  rendered value with additional content, such as an icon or action button, without replacing the renderer
  itself.
- A summary bar below the data rows, shown automatically when `loading` is `true` or `records` is empty, and
  configurable to show at other times. While `loading` is `true` the bar shows a spinner and the no-data state
  is suppressed even when `records` is empty.
- A `load` event (`direction: 'vertical' | 'horizontal'`), proxied from the underlying virtual-scroll `load`
  event and fired when the user scrolls within `loadDistance` px (default 200) of the end of the list while
  `loading` is `false`. Use it to fetch and append the next page of records; setting `loading` to `true` while a
  fetch is in flight suppresses duplicate events until it completes.
- An overscroll indicator and `excessive-scroll` event: scrolling past either end of the list accumulates a
  visible overscroll displacement (up to 60px), and when `excessiveScrollThreshold` is set, crossing that
  percentage of the maximum fires an `excessive-scroll` event with the signed displacement - positive past the
  bottom, negative past the top. The event fires at most once per crossing, gated by a 1-second minimum interval
  and requiring the displacement to fall back under the threshold first. The visual indicator itself is always
  shown regardless of whether the event is wired up.
- Pull-to-refresh, built on the same overscroll tracking used for the excessive-scroll indicator.
- An incoming-records indicator (`recentlyAdded`, via `useRecentlyAdded`): rows added to the data set flash, and
  an arc overlay flashes at the top or bottom edge of the viewport when a newly added row is currently scrolled
  out of view. The grid calls `setVisibleRange()` on the composable automatically as the viewport scrolls;
  `incomingArcMaxOpacity` controls the peak opacity of the arc, with rapid repeated flashes decaying toward a
  lower opacity automatically.

### Changed

- The sort indicator direction is inverted: an ascending sort now shows the indicator that previously meant
  descending, since watching a descending-looking indicator while data was actually sorted ascending read as
  backwards.
- Column render options no longer collide across grid instances: each column's options are stamped with the
  owning grid's id and column identity internally.

### Fixed

- The published CSS path in the package manifest now points at `dist/dynamicforms-vue-grid.css`, matching the
  file the build actually emits, instead of the stale `dist/style.css`.
- Row selection survives a reflow of the underlying data (sort, filter, or the record list changing shape)
  without losing or misattributing which rows are selected.
- Column width measurement stays correct when selection mode is switched on or off, rather than leaving the
  shadow grid's measurements out of sync with the visible one.

## [0.1.6] - 2025-09-07

### Added

- Mouse handling on the grid: `click` and `dblclick` events report the row index, key, row data and the CSS
  classes of the clicked column.
- A dedicated header component (`df-grid-header.vue`), with grid layout, mouse-event handling and per-column
  measurement logic factored out of the main grid component into their own modules.
- Dynamic column configuration: columns are declared as data (field name, renderer, renderer options, CSS
  class) via `createColumn()` rather than being derived implicitly from the data shape, and header cells render
  from the same column definitions.
- Column width is now measured against the header row as well as the data rows, so header content that is wider
  than any cell in a column no longer gets clipped.

### Changed

- Responsive layout rendering is optimised to avoid redundant measurement passes.

## [0.1.4] - 2025-09-07

### Fixed

- The shadow grid used for measuring column widths renders with the same markup as the visible grid again, after
  drifting out of sync with it.

## [0.1.3] - 2025-09-06

### Added

- A cell renderer system: a `CellRendererTransformer` function per data type (`plain`, `md`, `color`, `checkbox`,
  `link`, `email`, `file`, `ip4`, `ip6`, `ip`, `date`, `time`, `datetime`, `int`, `float`, `decimal`), registered
  in a `DefaultRenderers` map that a consumer can extend via `setCellRenderer()`.
- `createColumn()` and `ColumnDefinition` for declaring a column's field name, renderer, renderer options and
  CSS class.

### Changed

- The card-based row rendering (`df-table.vue`) is replaced by `df-grid.vue`, rendering rows through the new cell
  renderer system instead of dumping raw field values.

## [0.1.0] - 2025-08-30

### Added

- Initial release: a virtual-scrolling data grid for Vue 3, built on `vue-virtual-scroller`, rendering
  arbitrary records as user-supplied row cards with a shadow grid used to measure column widths for CSS grid
  layout.
