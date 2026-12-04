/**
 * @file df-grid-numbers.spec.ts
 *
 * Numeric columns in a mounted grid: `padToLength` padding, columns and grids that share column definitions or renderer
 * options, and the per-column state the numeric renderers keep.
 */
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gridColumnCreate, gridColumnDestroy } from './cell-renderers';
import { type ColumnDefinitionsList, createColumn } from './columns';
import DfGrid from './df-grid.vue';
import { longpress } from './helpers';
import PreContentPost from './helpers/pre-content-post.vue';
import SortingIndicator from './helpers/sorting-indicator.vue';

vi.mock('vue-cached-icon', () => ({ CachedIcon: { name: 'CachedIcon', template: '<i/>' } }));
vi.mock('./cell-renderers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./cell-renderers')>();
  return {
    ...actual,
    gridColumnCreate: vi.fn(actual.gridColumnCreate),
    gridColumnDestroy: vi.fn(actual.gridColumnDestroy),
  };
});

const errors: unknown[] = [];
const mounted: ReturnType<typeof mount>[] = [];

function mountGrid(props: { columns: ColumnDefinitionsList; records: Record<string, unknown>[] }) {
  const wrapper = mount(DfGrid, {
    props: { keyField: 'id', ...props },
    global: {
      directives: { longpress },
      components: { PreContentPost, SortingIndicator },
      config: { errorHandler: (error) => void errors.push(error) },
    },
  });
  mounted.push(wrapper);
  return wrapper;
}

const cells = (wrapper: ReturnType<typeof mount>, field: string) =>
  wrapper.findAll(`[data-section="body"] .df-anchored .df-grid.cell.${field}`).map((cell) => cell.text());

async function settle() {
  for (let i = 0; i < 10; i++) {
    await flushPromises();
  }
}

describe('DfGrid numeric columns', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    errors.length = 0;
    vi.mocked(gridColumnCreate).mockClear();
    vi.mocked(gridColumnDestroy).mockClear();
  });

  it("pads to the most integer digits with padToLength: 'auto', not counting the minus sign", async () => {
    const columns = [createColumn('v', 'V', 'float', { rendererOptions: { padToLength: 'auto', locale: 'en-GB' } })];
    const wrapper = mountGrid({
      columns,
      records: [
        { id: 1, v: -5 },
        { id: 2, v: 13 },
      ],
    });
    await settle();
    expect(errors).toEqual([]);
    expect(cells(wrapper, 'v')).toEqual(['-05', '13']);
  });

  it("pads to the most integer digits with padToLength: 'auto', not counting group separators", async () => {
    const locale = { locale: 'en-GB', localeOptions: { useGrouping: true } };
    const columns = [createColumn('v', 'V', 'int', { rendererOptions: { padToLength: 'auto', locale } })];
    const wrapper = mountGrid({
      columns,
      records: [
        { id: 1, v: 1234 },
        { id: 2, v: 3 },
      ],
    });
    await settle();
    expect(errors).toEqual([]);
    expect(cells(wrapper, 'v')).toEqual(['1,234', '0,003']);
  });

  it('does not pad with padToLength: 0', async () => {
    const columns = [createColumn('v', 'V', 'int', { rendererOptions: { padToLength: 0, locale: 'en-GB' } })];
    const wrapper = mountGrid({ columns, records: [{ id: 1, v: 5 }] });
    await settle();
    expect(errors).toEqual([]);
    expect(cells(wrapper, 'v')).toEqual(['5']);
  });

  it('measures each column on its own when columns share one renderer options object', async () => {
    const options = { padToLength: 'auto' as const, locale: 'en-GB' };
    const columns = [
      createColumn('a', 'A', 'int', { rendererOptions: options }),
      createColumn('b', 'B', 'int', { rendererOptions: options }),
    ];
    const wrapper = mountGrid({
      columns,
      records: [
        { id: 1, a: 1, b: 1 },
        { id: 2, a: 123, b: 2 },
      ],
    });
    await settle();
    expect(cells(wrapper, 'a')).toEqual(['001', '123']);
    expect(cells(wrapper, 'b')).toEqual(['1', '2']);
  });

  it('measures each grid on its own when grids share column definitions', async () => {
    const columns = [createColumn('v', 'V', 'float', { rendererOptions: { padToLength: 'auto', locale: 'en-GB' } })];
    const first = mountGrid({
      columns,
      records: [
        { id: 1, v: 1 },
        { id: 2, v: 2 },
      ],
    });
    const second = mountGrid({ columns, records: [{ id: 1, v: 1 }] });
    await settle();
    await first.setProps({
      records: [
        { id: 1, v: 333 },
        { id: 2, v: 2 },
      ],
    });
    await settle();
    expect(cells(first, 'v')).toEqual(['333', '002']);
    expect(cells(second, 'v')).toEqual(['1']);
  });

  it('keeps rendering a grid after another grid with the same column definitions unmounts', async () => {
    const columns = [createColumn('v', 'V', 'float', { rendererOptions: { locale: 'en-GB' } })];
    const first = mountGrid({ columns, records: [{ id: 1, v: 1 }] });
    const second = mountGrid({ columns, records: [{ id: 1, v: 1 }] });
    await settle();
    second.unmount();
    await first.setProps({ records: [{ id: 1, v: 1.5 }] });
    await settle();
    expect(errors).toEqual([]);
    expect(cells(first, 'v')).toEqual(['1.5']);
  });

  it('accepts frozen renderer options', async () => {
    const columns = [createColumn('v', 'V', 'int', { rendererOptions: Object.freeze({ locale: 'en-GB' }) })];
    const wrapper = mountGrid({ columns, records: [{ id: 1, v: 7 }] });
    await settle();
    expect(errors).toEqual([]);
    expect(cells(wrapper, 'v')).toEqual(['7']);
  });

  it('releases the state of the column copies a new columns array replaces', async () => {
    const definition = createColumn('v', 'V', 'int', { rendererOptions: { locale: 'en-GB' } });
    const wrapper = mountGrid({ columns: [definition], records: [{ id: 1, v: 7 }] });
    await settle();
    for (let i = 0; i < 5; i++) {
      await wrapper.setProps({ columns: [definition] });
    }
    await settle();
    const intCalls = (fn: typeof gridColumnCreate) => vi.mocked(fn).mock.calls.filter(([, type]) => type === 'int');
    expect(intCalls(gridColumnCreate)).toHaveLength(6);
    expect(intCalls(gridColumnDestroy)).toHaveLength(5);
    expect(cells(wrapper, 'v')).toEqual(['7']);
  });
});
