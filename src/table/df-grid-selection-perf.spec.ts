/**
 * @file df-grid-selection-perf.spec.ts
 *
 * Switching `selectionMode` keeps the grid's internal column copies (`internalColumns` of `useColumns()`): no column
 * is registered with the renderers again (`gridColumnCreate`), and every row card gets the same `columns` array, so no
 * cell renders again. The width of the selection column is set through `--grid-template-columns` on each row
 * element; row classes (selected / unselected) come from the `:class` binding.
 */

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import DfGrid from './df-grid.vue';
import type { SelectionMode } from './selection';

// ===========================================================================
// vi.hoisted — must exist before vi.mock() factories run
// ===========================================================================

const { lastSeenColumns } = vi.hoisted(() => ({
  // Tracks the most-recent `columns` prop reference received by any GridCard render.
  lastSeenColumns: { value: null as unknown[] | null },
}));

// ===========================================================================
// Module mocks
// ===========================================================================

vi.mock('vue-cached-icon', () => ({ CachedIcon: { name: 'CachedIcon', template: '<i/>' } }));

vi.mock('./df-grid-header.vue', () => ({ default: { name: 'DfGridHeader', template: '<div/>' } }));

vi.mock('./excessive-scroll.vue', () => ({ default: { name: 'ExcessiveScroll', template: '<div/>' } }));

vi.mock('./helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./helpers')>();
  return {
    // rowBaseVars/headerRowBaseVars are plain pure functions — real implementation is fine here.
    rowBaseVars: actual.rowBaseVars,
    headerRowBaseVars: actual.headerRowBaseVars,

    // GridCard that records the most-recent `columns` prop reference.
    // By comparing the reference before and after a selectionMode change we can tell
    // whether `internalColumns` returned a new (re-computed) array.
    GridCard: defineComponent({
      name: 'GridCard',
      // `class`, `data-pk` and `data-idx` are deliberately not declared: they are fallthrough
      // attrs on the real component too, and only `columns` is ever read here.
      props: {
        item: { type: Object, default: () => ({}) },
        columns: { type: Array, default: () => [] },
        renderers: { type: Object, default: () => ({}) },
        noWrapperItem: { type: Boolean, default: false },
      },
      setup(props) {
        return () => {
          lastSeenColumns.value = props.columns as unknown[];
          return h('div', { class: 'grid-card' });
        };
      },
    }),

    ShadowGrid: defineComponent({
      name: 'ShadowGrid',
      props: {
        records: { type: Array, default: () => [] },
        columns: { type: Array, default: () => [] },
        renderers: { type: Object, default: () => ({}) },
        count: { type: Number, default: 0 },
        offset: { type: Number, default: 0 },
        keyField: { type: String, default: '' },
        selectionActive: { type: Boolean, default: false },
      },
      setup(_, { expose }) {
        expose({ reMeasure: vi.fn() });
        return () => h('div', { class: 'shadow-grid' });
      },
    }),

    useHeaderContent: () => ({ provideHeaderContent: () => ref([]) }),
  };
});

vi.mock('./cell-renderers', () => ({
  DefaultRenderers: {},
  gridColumnCreate: vi.fn(),
  gridDestroy: vi.fn(),
  RendererOptionsMap: {},
}));

vi.mock('./cell-renderers/internal-exports', () => ({
  columnIdOption: Symbol('columnId'),
  columnNameOption: Symbol('columnName'),
  gridIdOption: Symbol('gridId'),
  CellOptionsInternal: {},
}));

vi.mock('./use-excessive-scroll', () => ({ useExcessiveScroll: () => ({ amount: ref(0) }) }));

// ===========================================================================
// Fixtures
// ===========================================================================

const ROW_COUNT = 20;
const records = Array.from({ length: ROW_COUNT }, (_, i) => ({ id: i, name: `Row ${i}` }));
const columns = [
  { fieldName: 'name', label: 'Name' },
  { fieldName: 'id', label: 'ID' },
];

// ===========================================================================
// Helpers
// ===========================================================================

function mountGrid(selectionMode: SelectionMode = null) {
  return mount(DfGrid, {
    props: { columns, records, keyField: 'id', selectionMode },
    global: { directives: { longpress: { mounted: () => {}, unmounted: () => {} } } },
  });
}

// ===========================================================================
// Tests
// ===========================================================================

describe('DfGrid — selection mode switch performance', () => {
  let gridColumnCreate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    lastSeenColumns.value = null;

    const mod = await import('./cell-renderers');
    gridColumnCreate = vi.mocked(mod.gridColumnCreate);

    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      getPropertyValue: (prop: string) => {
        if (prop === 'grid-template-columns') return '30px 200px';
        if (prop === 'width') return '600px';
        return '';
      },
    } as CSSStyleDeclaration);

    // vitest 4 requires a real function here since the mock is invoked with `new`

    globalThis.ResizeObserver = vi.fn().mockImplementation(function () {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    });

    globalThis.requestAnimationFrame = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // `gridColumnCreate` registers each internal column copy; a selection mode switch makes none.
  it('[PERF] gridColumnCreate not called when selectionMode toggles on', async () => {
    const wrapper = mountGrid(null);
    await flushPromises();

    gridColumnCreate.mockClear(); // discard initial-mount calls

    await wrapper.setProps({ selectionMode: 'selection' });
    await flushPromises();

    expect(gridColumnCreate).toHaveBeenCalledTimes(0);
  });

  // -----------------------------------------------------------------------
  it('[PERF] gridColumnCreate not called when selectionMode toggles off', async () => {
    const wrapper = mountGrid('selection');
    await flushPromises();

    gridColumnCreate.mockClear();

    await wrapper.setProps({ selectionMode: null });
    await flushPromises();

    expect(gridColumnCreate).toHaveBeenCalledTimes(0);
  });

  // -----------------------------------------------------------------------
  // A new `columns` array would render every cell of every card again; a re-render for `:class` (selected / unselected)
  // is not counted.
  it('[PERF] columns prop reference is stable when selectionMode toggles on', async () => {
    const wrapper = mountGrid(null);
    await flushPromises();

    const columnsBefore = lastSeenColumns.value;
    expect(columnsBefore).not.toBeNull(); // sanity: cards rendered at all

    await wrapper.setProps({ selectionMode: 'selection' });
    await flushPromises();

    expect(lastSeenColumns.value).toBe(columnsBefore);
  });

  // -----------------------------------------------------------------------
  it('[PERF] columns prop reference is stable when selectionMode toggles off', async () => {
    const wrapper = mountGrid('selection');
    await flushPromises();

    const columnsBefore = lastSeenColumns.value;
    expect(columnsBefore).not.toBeNull();

    await wrapper.setProps({ selectionMode: null });
    await flushPromises();

    expect(lastSeenColumns.value).toBe(columnsBefore);
  });
});
