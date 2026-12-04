/**
 * @file df-grid-render-count.spec.ts
 *
 * How often a column's renderer runs for one record. The body, the shadow grids that measure each responsive layout and
 * every layout listing the column share the cell's rendered value: the renderer runs once per record, and again only
 * when reactive state it read changes.
 */
import { RenderableValue } from '@dynamicforms/vuetify-inputs';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { createColumn, filterColumns, type ResponsiveColumnDefinition } from './columns';
import DfGrid from './df-grid.vue';
import { longpress } from './helpers';
import PreContentPost from './helpers/pre-content-post.vue';
import SortingIndicator from './helpers/sorting-indicator.vue';

vi.mock('vue-cached-icon', () => ({ CachedIcon: { name: 'CachedIcon', template: '<i/>' } }));

const calls = new Map<number, number>();
const counted = (value: unknown, row: Record<string, any>) => {
  calls.set(row.id, (calls.get(row.id) ?? 0) + 1);
  return new RenderableValue(String(value));
};
const marker = ref('a');
const withMarker = (value: unknown) => new RenderableValue(`${String(value)} ${marker.value}`);

const base = [
  createColumn('name', 'Name', counted),
  createColumn('email', 'Email', 'plain'),
  createColumn('note', 'Note', withMarker),
];
const layouts: ResponsiveColumnDefinition[] = [
  { cssClass: 'wide', rows: 2, columns: filterColumns(base, [0, 1, 2]) },
  { cssClass: 'medium', columns: filterColumns(base, [0, 1]) },
  { cssClass: 'narrow', columns: filterColumns(base, [0, 2]) },
  { cssClass: 'stacked', rows: 2, columns: filterColumns(base, [0]) },
];
const records = Array.from({ length: 500 }, (_, i) => ({ id: i, name: `Name ${i}`, email: `${i}@x.si`, note: i }));

async function mountGrid() {
  calls.clear();
  const wrapper = mount(DfGrid, {
    props: { columns: layouts, records, keyField: 'id', activeColumns: 'stacked' },
    global: { directives: { longpress }, components: { PreContentPost, SortingIndicator } },
  });
  await flushPromises();
  return wrapper;
}

const maxCallsPerRecord = () => Math.max(...calls.values());

describe('DfGrid renderer runs', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  it('runs a column renderer once per record across the body and the shadow grids of every layout', async () => {
    const wrapper = await mountGrid();
    // the shadow grids measure 4 layouts in 2 passes each
    expect(wrapper.findAll('.shadow-grid')).toHaveLength(8);
    expect(wrapper.findAll('[data-section="body"] .df-anchored .df-grid.cell.name').length).toBeGreaterThan(0);
    expect(maxCallsPerRecord()).toBe(1);
    // the body window holds more records than the shadow sample
    expect(calls.size).toBe(wrapper.findAll('[data-section="body"] .df-anchored > .df-grid.card').length);
  });

  it('does not run a column renderer again on a layout switch', async () => {
    const wrapper = await mountGrid();
    const before = calls.size;
    await wrapper.setProps({ activeColumns: 'wide' });
    await wrapper.setProps({ activeColumns: 'narrow' });
    expect(wrapper.find('[data-section="body"]').classes()).toContain('narrow');
    expect(calls.size).toBe(before);
    expect(maxCallsPerRecord()).toBe(1);
  });

  it('runs again only the renderer whose reactive state changed', async () => {
    const wrapper = await mountGrid();
    await wrapper.setProps({ activeColumns: 'wide' });
    expect(wrapper.find('[data-section="body"] .df-anchored .df-grid.cell.note').text()).toBe('0 a');
    marker.value = 'b';
    await flushPromises();
    expect(wrapper.find('[data-section="body"] .df-anchored .df-grid.cell.note').text()).toBe('0 b');
    expect(maxCallsPerRecord()).toBe(1);
    marker.value = 'a';
  });
});

describe('DfGrid renders a cell again', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  const global = { directives: { longpress }, components: { PreContentPost, SortingIndicator } };
  const bodyCell = (wrapper: ReturnType<typeof mount>, field: string) =>
    wrapper.find(`[data-section="body"] .df-anchored .df-grid.cell.${field}`).text();

  it('for a plain record changed in place once the grid gets a new records array', async () => {
    const columns = [createColumn('name', 'Name', 'plain'), createColumn('id', 'Id', 'plain')];
    const plainRecords = [{ id: 1, name: 'old' }];
    const wrapper = mount(DfGrid, {
      props: {
        columns: [
          { cssClass: 'wide', columns: filterColumns(columns, [0, 1]) },
          { cssClass: 'narrow', columns: filterColumns(columns, [0]) },
        ],
        records: plainRecords,
        keyField: 'id',
        activeColumns: 'wide',
      },
      global,
    });
    await flushPromises();
    expect(bodyCell(wrapper, 'name')).toBe('old');
    plainRecords[0].name = 'new';
    await wrapper.setProps({ records: [...plainRecords] });
    await wrapper.setProps({ activeColumns: 'narrow' });
    expect(bodyCell(wrapper, 'name')).toBe('new');
  });

  it('for renderer options changed in place once the grid gets a new columns array', async () => {
    const options = { locale: 'en-GB' };
    const columns = [createColumn('v', 'V', 'float', { rendererOptions: options })];
    const wrapper = mount(DfGrid, {
      props: { columns, records: [{ id: 1, v: 1234.5 }], keyField: 'id' },
      global,
    });
    await flushPromises();
    expect(bodyCell(wrapper, 'v')).toBe('1234.5');
    options.locale = 'de-DE';
    await wrapper.setProps({ columns: [...columns] });
    expect(bodyCell(wrapper, 'v')).toBe('1234,5');
  });

  it("for every cell of a column whose `padToLength: 'auto'` width grew", async () => {
    const columns = [createColumn('v', 'V', 'int', { rendererOptions: { locale: 'en-GB', padToLength: 'auto' } })];
    const records = [5, 123, 12345, 42].map((v, id) => ({ id, v }));
    const wrapper = mount(DfGrid, { props: { columns, records, keyField: 'id' }, global });
    await flushPromises();
    const cells = wrapper.findAll('[data-section="body"] .df-anchored .df-grid.cell.v').map((cell) => cell.text());
    expect(cells).toEqual(['00005', '00123', '12345', '00042']);
  });
});
