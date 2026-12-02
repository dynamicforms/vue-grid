<template>
  <div class="demo-container" style="display: flex; flex-direction: column; height: 40em">
    <df-grid
      v-model:sort-state="sortState"
      v-model:active-columns="activeColumns"
      :columns="columnsResponsive"
      :records="records"
      :loading="loading"
      class="grid-class"
      key-field="id"
      :show-filter-row="true"
      selection-mode="non-select"
      @sort="onSort"
      @filter="onFilter"
      @load="loadNextPage"
    >
      <template #toolbar-start>
        <span style="font-weight: bold; padding: 4px 8px">Music Library</span>
      </template>
      <template #toolbar-end>
        <div style="display: flex; align-items: center; gap: 8px; padding: 4px 8px">
          <label style="font-size: 0.9em">
            Server answers
            <select v-model="latency" class="server-latency">
              <option value="instant">at once</option>
              <option value="next-task">on the next task</option>
              <option value="slow">after 0.8–1.6 s</option>
              <option value="fails">with an error</option>
            </select>
          </label>
          <span v-if="error" class="server-error" style="color: rgb(var(--v-theme-error)); font-size: 0.9em">
            {{ error }}
          </span>
          <span v-if="total > 0" style="opacity: 0.7; font-size: 0.9em">{{ records.length }} / {{ total }}</span>
          <v-btn size="small" variant="tonal" :loading="loading && !records.length" @click="initialLoad">
            {{ records.length ? 'Reload' : 'Load data' }}
          </v-btn>
          <v-btn v-if="records.length" size="small" variant="text" :disabled="loading" @click="clear">Clear</v-btn>
        </div>
      </template>
    </df-grid>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { createColumn, filterExternal, sortExternal } from '../../src';
import type { GridFilterEvent, GridSortEvent, ResponsiveColumnDefinitions, SortState } from '../../src';

import { generateMusicLibrary } from './data-generator';

const PAGE_SIZE = 30;

// Full dataset lives in memory — simulates a database the "server" queries.
type MusicRecord = ReturnType<typeof generateMusicLibrary>[number];

const allRecords = generateMusicLibrary(300);

const columns = [
  createColumn('id', 'ID', 'int', { cssClass: 'text-right' }),
  createColumn('title', 'Title', 'plain', {
    sortable: { key: sortExternal },
    filterable: { key: filterExternal },
  }),
  createColumn('artist', 'Artist', 'plain', {
    sortable: { key: sortExternal },
    filterable: { key: filterExternal },
  }),
  createColumn('year', 'Year', 'int', {
    cssClass: 'text-right',
    sortable: { key: sortExternal },
    filterable: { fieldType: 'number', key: filterExternal },
  }),
  createColumn('rating', 'Rating', 'int', {
    cssClass: 'text-right',
    sortable: { key: sortExternal },
    filterable: { fieldType: 'number', key: filterExternal },
  }),
];

// The grid starts empty and measures each layout again once a page of records has arrived, so the
// layout it picks fits the records rather than the header alone.
const columnsResponsive: ResponsiveColumnDefinitions = [
  { cssClass: 'single-line', columns },
  { cssClass: 'two-row', rows: 2, columns },
];
const activeColumns = ref<string>();

const records = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const sortState = ref<SortState>([]);
const currentFilters = ref<Record<string, any>>({});

// Filtered+sorted full result set — recomputed on every sort/filter change.
let serverResult: any[] = [];

function applyFiltersAndSort(sort: SortState, filters: Record<string, any>): any[] {
  let result = [...allRecords];

  if (filters.title) result = result.filter((r) => r.title.toLowerCase().includes(String(filters.title).toLowerCase()));
  if (filters.artist)
    result = result.filter((r) => r.artist.toLowerCase().includes(String(filters.artist).toLowerCase()));
  if (filters.year != null && filters.year !== '') result = result.filter((r) => r.year === Number(filters.year));
  if (filters.rating != null && filters.rating !== '')
    result = result.filter((r) => r.rating === Number(filters.rating));

  for (let i = sort.length - 1; i >= 0; i--) {
    const { columnName, direction } = sort[i];
    result.sort((a, b) => {
      const key = columnName as keyof MusicRecord;
      const av = a[key],
        bv = b[key];
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return direction === 'asc' ? cmp : -cmp;
    });
  }

  return result;
}

type Latency = 'instant' | 'next-task' | 'slow' | 'fails';
const latency = ref<Latency>('slow');
const error = ref('');

/** The simulated server's answer with the timing chosen in the toolbar. */
function serverAnswer<T>(value: () => T): Promise<T> {
  const after = (ms: number) =>
    new Promise<T>((resolve, reject) => {
      setTimeout(() => {
        if (latency.value === 'fails') reject(new Error('The server did not answer'));
        else resolve(value());
      }, ms);
    });
  switch (latency.value) {
    case 'instant':
      return Promise.resolve(value());
    case 'next-task':
      return after(0);
    case 'fails':
      return after(300);
    default:
      return after(800 + Math.random() * 800);
  }
}

// Guards against out-of-order responses: a filter/sort change started while the previous one is
// still pending must win once both eventually resolve, not whichever answer happens to arrive
// first. Every load bumps this and captures its own value; a response only applies if it's
// still the latest when it arrives, so an in-flight request never has to be blocked (and its own
// trigger silently dropped) just to keep this simple.
let loadToken = 0;

/** Asks the server for `rows`; the answer is applied only while no newer request has started. */
async function request(rows: () => any[], apply: (page: any[]) => void) {
  const token = ++loadToken;
  loading.value = true;
  error.value = '';
  try {
    const page = await serverAnswer(rows);
    if (token === loadToken) apply(page);
  } catch (e) {
    if (token === loadToken) error.value = (e as Error).message;
  } finally {
    if (token === loadToken) loading.value = false;
  }
}

// Load first page — resets everything. Called on initial load, sort, filter, or reload.
function initialLoad() {
  records.value = [];
  serverResult = applyFiltersAndSort(sortState.value, currentFilters.value);
  total.value = serverResult.length;
  request(
    () => serverResult.slice(0, PAGE_SIZE),
    (page) => (records.value = page),
  );
}

// Append next page — called by @load when user scrolls near the end.
function loadNextPage() {
  if (loading.value || records.value.length >= total.value) return;
  const from = records.value.length;
  request(
    () => serverResult.slice(from, from + PAGE_SIZE),
    (page) => (records.value = [...records.value, ...page]),
  );
}

function onSort({ suggestedSort }: GridSortEvent) {
  sortState.value = suggestedSort;
  initialLoad();
}

function onFilter({ filterValues }: GridFilterEvent) {
  currentFilters.value = filterValues;
  initialLoad();
}

function clear() {
  loadToken++; // invalidate any in-flight request so it can't repopulate records after this
  loading.value = false;
  error.value = '';
  records.value = [];
  total.value = 0;
  serverResult = [];
}
</script>

<style scoped>
.server-latency {
  border: 1px solid rgba(128, 128, 128, 0.5);
  border-radius: 4px;
  padding: 0 4px;
  color: inherit;
  background: transparent;
}

.grid-class {
  height: 40em;
}

:deep(.df-grid.header) {
  font-weight: bold;
}

:deep(.df-grid.card.even) {
  background-color: #b0b0b040;
}

:deep(.df-grid.card.odd) {
  background-color: #60606040;
}

/* `.df-record-grid` is the marker the body, header, and filter row all carry, so one declaration
   covers all three.

   `grid-auto-rows: min-content` matters because the cells below are `overflow: hidden` — a grid
   item with non-visible overflow gets an *automatic minimum size* of 0 for the default `auto`
   row-sizing function, instead of its content size, which once the
   body grid's own `overflow-y: scroll` gives it a definite height smaller than every row's true
   height combined, lets rows compress toward 0 rather than the grid scrolling as expected —
   every row in the shared grid overlapping the next instead of each keeping its own height.
   `min-content` is an explicit (non-`auto`) row-sizing function, so it isn't subject to that
   automatic-minimum-size reduction and rows keep their real height regardless of overflow. */
:deep(.df-record-grid) {
  display: grid;
  grid-auto-rows: min-content;
  gap: 0.25em;
  font-size: 0.85rem;
}

/* single-line: id | title | artist | year | rating

   `minmax(min-content, ...)` rather than `1fr`: the automatic minimum of an `overflow: hidden` cell
   is 0, so a `1fr` track would let the layout measure as fitting any width. */
:deep(.df-record-grid.single-line) {
  grid-template-columns: minmax(2em, 4em) minmax(min-content, 1fr) minmax(min-content, 1fr) minmax(3em, 5em) minmax(
      3em,
      5em
    );
}

/* two-row: id | title  | year
            -- | artist | rating */
:deep(.df-record-grid.two-row) {
  grid-template-columns: minmax(2em, 4em) minmax(min-content, 1fr) minmax(3em, 5em);
}
:deep(.df-record-grid.two-row .df-grid.cell.id) {
  grid-column: 1;
}
:deep(.df-record-grid.two-row .df-grid.cell.title) {
  grid-column: 2;
}
:deep(.df-record-grid.two-row .df-grid.cell.year) {
  grid-column: 3;
}
:deep(.df-record-grid.two-row .df-grid.cell.artist) {
  grid-column: 2;
  grid-row: calc(var(--row-base) + 2);
}
:deep(.df-record-grid.two-row .df-grid.cell.rating) {
  grid-column: 3;
  grid-row: calc(var(--row-base) + 2);
}

:deep(.df-grid.card) {
  border-bottom: 1px solid rgba(128, 128, 128, 0.25);
}

:deep(.df-grid.card.header) {
  border-bottom: 1px solid rgba(128, 128, 128, 0.5);
}

:deep(.df-grid.cell) {
  padding-inline: 0.25em;
  white-space: nowrap;
  overflow: hidden;
}

:deep(.df-grid.cell.id),
:deep(.df-grid.cell.year),
:deep(.df-grid.cell.rating) {
  text-align: right;
}
</style>
