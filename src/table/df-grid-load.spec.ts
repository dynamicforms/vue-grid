/**
 * @file df-grid-load.spec.ts
 *
 * Infinite scroll as an app wires it (cookbook recipe): `@load` sets `loading`, asks a server for the next page and
 * appends it. Every scenario runs with each server timing an app produces: an answer at once (resolved promise), on
 * the next macrotask, after the grid's throttles and animations (400 ms), and a rejection, at once and after 400 ms.
 *
 * JSDOM has no layout: the body scroller's `scrollHeight` follows the record count (30 px a record) and `scrollTop`
 * is what the simulated user last scrolled to.
 */

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import DfGrid from './df-grid.vue';

vi.mock('vue-cached-icon', () => ({ CachedIcon: { name: 'CachedIcon', template: '<i/>' } }));
vi.mock('./df-grid-header.vue', () => ({ default: { name: 'DfGridHeader', template: '<div/>' } }));
vi.mock('./excessive-scroll.vue', () => ({ default: { name: 'ExcessiveScroll', template: '<div/>' } }));
vi.mock('./incoming-arc.vue', () => ({ default: { name: 'IncomingArc', template: '<div/>' } }));

vi.mock('./helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./helpers')>();
  return {
    rowBaseVars: actual.rowBaseVars,
    headerRowBaseVars: actual.headerRowBaseVars,
    GridCard: {
      name: 'GridCard',
      props: ['item', 'columns', 'renderers', 'noWrapperItem'],
      template: '<div class="df-grid card">{{ item?.name }}</div>',
    },
    ShadowGrid: { name: 'ShadowGrid', template: '<div class="shadow-grid"/>' },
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

const ROW_HEIGHT = 30;
const VIEWPORT = 400;
const columns = [{ fieldName: 'name', label: 'Name' }];

type Timing = 'immediate' | 'macrotask' | 'delayed' | 'rejected' | 'rejected later';
const TIMINGS: Timing[] = ['immediate', 'macrotask', 'delayed', 'rejected', 'rejected later'];
const fails = (timing: Timing) => timing.startsWith('rejected');
// longer than the grid's 100 ms throttles and the 300 ms isAdding window
const DELAYED_MS = 400;

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function answer<T>(timing: Timing, value: () => T): Promise<T> {
  switch (timing) {
    case 'immediate':
      return Promise.resolve(value());
    case 'macrotask':
      return wait(0).then(value);
    case 'delayed':
      return wait(DELAYED_MS).then(value);
    case 'rejected later':
      return wait(DELAYED_MS).then(() => Promise.reject(new Error('server error')));
    default:
      return Promise.reject(new Error('server error'));
  }
}

const rows = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: from + i, name: `Row ${from + i}` }));

interface Options {
  timing: Timing;
  /** Records the server holds. */
  total: number;
  pageSize: number;
  initial: number;
  /** The grid's `minRenderedRows`: the records mounted beyond the viewport. */
  minRenderedRows?: number;
}

const bodyMetrics = { scrollHeight: () => 0, scrollTop: () => 0 };
const ownDescriptors = (['scrollHeight', 'clientHeight', 'scrollTop'] as const).map(
  (name) => [name, Object.getOwnPropertyDescriptor(Element.prototype, name)] as const,
);

function installBodyMetrics() {
  const isBody = (el: Element) => el.classList.contains('body-grid');
  const fallback = (name: string, el: Element) => ownDescriptors.find(([n]) => n === name)?.[1]?.get?.call(el) ?? 0;
  Object.defineProperty(Element.prototype, 'scrollHeight', {
    configurable: true,
    get() {
      return isBody(this) ? bodyMetrics.scrollHeight() : fallback('scrollHeight', this);
    },
  });
  Object.defineProperty(Element.prototype, 'clientHeight', {
    configurable: true,
    get() {
      return isBody(this) ? VIEWPORT : fallback('clientHeight', this);
    },
  });
  Object.defineProperty(Element.prototype, 'scrollTop', {
    configurable: true,
    get() {
      return isBody(this) ? bodyMetrics.scrollTop() : fallback('scrollTop', this);
    },
    set(value: number) {
      if (!isBody(this)) ownDescriptors.find(([n]) => n === 'scrollTop')?.[1]?.set?.call(this, value);
    },
  });
}

function restoreBodyMetrics() {
  ownDescriptors.forEach(([name, descriptor]) => {
    if (descriptor) Object.defineProperty(Element.prototype, name, descriptor);
  });
}

function mountApp({ timing, total, pageSize, initial, minRenderedRows = 1000 }: Options) {
  // the records the server holds
  let serverRows = rows(0, total);
  const records = ref(serverRows.slice(0, initial));
  const loading = ref(false);
  const requests = ref(0);

  async function loadNextPage() {
    requests.value++;
    loading.value = true;
    try {
      const from = records.value.length;
      const page = await answer(timing, () => serverRows.slice(from, from + pageSize));
      records.value = [...records.value, ...page];
    } catch {
      // the app shows its own error; the grid keeps the records it has
    } finally {
      loading.value = false;
    }
  }

  let scrollTop = 0;
  const scrollHeight = () => Math.max(VIEWPORT, records.value.length * ROW_HEIGHT);
  // installed before the mount, so the grid's first check already sees this geometry
  bodyMetrics.scrollHeight = scrollHeight;
  bodyMetrics.scrollTop = () => scrollTop;

  // a sort or filter the server applies: the records are replaced by its first page
  async function reload(count: number) {
    loading.value = true;
    records.value = [];
    serverRows = rows(1000, count);
    try {
      records.value = await answer(timing, () => serverRows.slice(0, pageSize));
    } catch {
      // the app shows its own error
    } finally {
      loading.value = false;
    }
  }

  const App = defineComponent(
    () => () =>
      h(DfGrid, {
        columns,
        records: records.value,
        loading: loading.value,
        keyField: 'id',
        minRenderedRows,
        onLoad: loadNextPage,
      }),
  );
  const wrapper = mount(App, {
    global: { directives: { longpress: { mounted: () => {}, unmounted: () => {} } } },
  });
  const bodyGrid = wrapper.element.querySelector('.body-grid') as HTMLElement;

  async function scrollToEnd() {
    scrollTop = scrollHeight() - VIEWPORT;
    bodyGrid.dispatchEvent(new Event('scroll'));
    await settle();
  }

  /** Names of the records the grid shows. */
  const shown = () => wrapper.findAll('.df-anchored .df-grid.card:not([data-idx])').map((c) => c.text());

  async function scrollTo(top: number) {
    scrollTop = top;
    bodyGrid.dispatchEvent(new Event('scroll'));
    await settle();
  }

  /** The app empties the grid and leaves the first page to the grid's `load`. */
  function clear() {
    serverRows = rows(2000, total);
    records.value = [];
  }

  return { wrapper, records, requests, scrollToEnd, scrollTo, reload, clear, shown };
}

async function settle() {
  // the grid's throttles, the server's answer and the renders that follow it
  await wait(DELAYED_MS + 250);
  await flushPromises();
}

describe('DfGrid — infinite scroll with server answers at every timing', () => {
  beforeEach(() => {
    const getPropertyValue = (prop: string) => (prop === 'width' ? '400px' : '100px');
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ getPropertyValue } as CSSStyleDeclaration);
    globalThis.ResizeObserver = vi.fn().mockImplementation(function () {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    });
  });

  beforeEach(installBodyMetrics);
  afterEach(() => {
    vi.restoreAllMocks();
    restoreBodyMetrics();
  });

  describe.each(TIMINGS)('server answers: %s', (timing) => {
    it('shows the next page after the user scrolls to the end', async () => {
      const app = mountApp({ timing, total: 100, pageSize: 30, initial: 30 });
      await settle();
      const requestsBefore = app.requests.value;

      await app.scrollToEnd();

      expect(app.requests.value).toBe(requestsBefore + 1);
      const expected = fails(timing) ? 30 : 60;
      expect(app.shown()).toHaveLength(expected);
      expect(app.shown().at(-1)).toBe(`Row ${expected - 1}`);
      expect(app.wrapper.find('.df-summary-loading').exists()).toBe(false);
    });

    it('asks for a page once per scroll to the end, not again while the user does not scroll', async () => {
      const app = mountApp({ timing, total: 100, pageSize: 30, initial: 30 });
      await settle();
      const requestsBefore = app.requests.value;

      await app.scrollToEnd();
      await settle();
      await settle();

      expect(app.requests.value).toBe(requestsBefore + 1);
    });

    it('stops asking at the end of the data while the user stays at the end', async () => {
      const app = mountApp({ timing, total: 30, pageSize: 30, initial: 30 });
      await settle();
      const requestsBefore = app.requests.value;

      await app.scrollToEnd();
      await settle();
      await settle();

      expect(app.requests.value).toBe(requestsBefore + 1);
      expect(app.shown()).toHaveLength(30);
      expect(app.wrapper.find('.df-summary-loading').exists()).toBe(false);
    });

    it('asks again when the user scrolls to the end again', async () => {
      const app = mountApp({ timing, total: 30, pageSize: 30, initial: 30 });
      await settle();
      await app.scrollToEnd();
      const requestsBefore = app.requests.value;

      await app.scrollToEnd();
      // a scroll event at the same position: the user wheels up and back down
      app.wrapper.element.querySelector('.body-grid')!.dispatchEvent(new Event('scroll'));
      await settle();

      expect(app.requests.value).toBeGreaterThan(requestsBefore);
    });
    it('shows the records a reload answers while the user is scrolled deep into a long list', async () => {
      const app = mountApp({ timing, total: 300, pageSize: 300, initial: 300, minRenderedRows: 5 });
      await settle();
      await app.scrollTo(6000);
      expect(app.shown()).toContain('Row 200');

      await app.reload(8);
      await app.scrollTo(0);

      if (fails(timing)) {
        expect(app.shown()).toEqual([]);
        expect(app.wrapper.find('.df-summary-no-data').exists()).toBe(true);
      } else {
        expect(app.shown()).toEqual(rows(1000, 8).map((r) => r.name));
      }
      expect(app.wrapper.find('.df-summary-loading').exists()).toBe(false);
    });
  });

  describe.each(TIMINGS.filter((t) => !fails(t)))('server answers: %s', (timing) => {
    it('fills an empty grid page by page until the viewport is full, without a scroll', async () => {
      const app = mountApp({ timing, total: 100, pageSize: 5, initial: 0 });
      await settle();
      await settle();
      await settle();

      // the viewport holds 400 / 30 = 13.3 records; the grid asks while the end is within 200 px
      expect(app.shown().length).toBeGreaterThanOrEqual(15);
      expect(app.shown().length).toBeLessThan(100);
    });
  });

  it('asks for the first page again after the app empties the grid', async () => {
    const app = mountApp({ timing: 'immediate', total: 100, pageSize: 30, initial: 0 });
    await settle();
    expect(app.shown()).toHaveLength(30);
    const requestsBefore = app.requests.value;

    app.clear();
    await settle();

    expect(app.requests.value).toBe(requestsBefore + 1);
    expect(app.shown()).toEqual(rows(2000, 30).map((r) => r.name));
  });

  it.each(['rejected', 'rejected later'] as const)(
    'asks once for an empty grid whose server rejects, not again without a scroll: %s',
    async (timing) => {
      const app = mountApp({ timing, total: 100, pageSize: 5, initial: 0 });
      await settle();
      await settle();

      expect(app.requests.value).toBe(1);
      expect(app.wrapper.find('.df-summary-no-data').exists()).toBe(true);
    },
  );
});
