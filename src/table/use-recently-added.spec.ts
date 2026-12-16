/**
 * @file use-recently-added.spec.ts
 *
 * Tests for `useRecentlyAdded` (use-recently-added.ts), the composable behind the grid's
 * "records just arrived" affordances.
 *
 * It answers three questions for the grid:
 *
 *  - **which rows are new** (`isPendingAdd` / `timeSinceAdded`), so a row can be animated in.
 *    `timeSinceAdded` is a plain function over a Map, so it is re-evaluated on a rAF ticker —
 *    the tests check that the ticker really is a reactive dependency, because without it a
 *    computed reading it would cache its first value and the animation would freeze.
 *
 *  - **whether the user could see them arrive** (`topArcFlashTick` / `bottomArcFlashTick`).
 *    The visible range is captured when the records are added, not when the check runs a tick
 *    later, because by then the virtual scroller may have shifted it. The index lookup, on the
 *    other hand, must happen after the tick, when `records` includes the new rows. Several
 *    tests below pin that ordering down.
 *
 *  - **whether a click should be believed** (`isAdding`), which suppresses taps for 300 ms
 *    while the content shifts under the user's finger.
 *
 * It also tracks **which rows were just updated** (`isPendingUpdate`), on the same timed set as the
 * added rows but without `isAdding` and arc flashes. `markChanges` fills both lists from the records
 * before and after a change.
 *
 * Timers and requestAnimationFrame are faked: the composable's whole contract is about when
 * things happen, and a real 250 ms would be 250 ms of test.
 */
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import type { Ref } from 'vue';

import type { RowValue } from './cell-renderers';
import { useRecentlyAdded } from './use-recently-added';
import type { UseRecentlyAdded } from './use-recently-added';

// ---------------------------------------------------------------------------
// requestAnimationFrame stub
//
// The ticker re-schedules itself for as long as entries are pending, so the frames have to be
// pumped by hand — a passthrough to a timer would run away.
// ---------------------------------------------------------------------------

let rafQueue: Map<number, FrameRequestCallback>;
let rafNextId: number;
let rafCancelled: number[];

function flushFrames(count = 1) {
  for (let i = 0; i < count; i++) {
    const pending = [...rafQueue.entries()];
    rafQueue.clear();
    pending.forEach(([, cb]) => cb(i));
  }
}

// ---------------------------------------------------------------------------
// Mounting
// ---------------------------------------------------------------------------

interface Harness {
  api: UseRecentlyAdded;
  records: Ref<RowValue[]>;
  unmount: () => void;
}

function mountComposable(initialRecords: RowValue[] = [], keyField: string | Ref<string> = 'id'): Harness {
  const records = ref<RowValue[]>(initialRecords);
  let api: UseRecentlyAdded;

  // onUnmounted only runs inside a component instance, so the composable needs a host.
  const wrapper = mount(
    defineComponent({
      setup() {
        api = useRecentlyAdded(records, keyField);
        return () => h('div');
      },
    }),
  );

  return { api: api!, records, unmount: () => wrapper.unmount() };
}

const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i, name: `Row ${i}` }));

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('useRecentlyAdded', () => {
  beforeEach(() => {
    rafQueue = new Map();
    rafNextId = 1;
    rafCancelled = [];

    // Fake the clock but not the frames: sinon's fake rAF fires on its own 16ms cadence when
    // timers are advanced, which would tick the composable's ticker behind the tests' back.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });

    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = rafNextId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCancelled.push(id);
      rafQueue.delete(id);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // -------------------------------------------------------------------------
  describe('pending entries', () => {
    it('marks added pks as pending', () => {
      const { api } = mountComposable(rows(3));

      expect(api.isPendingAdd(1)).toBe(false);
      api.addRecentlyAdded([1]);
      expect(api.isPendingAdd(1)).toBe(true);
    });

    it('forgets them after the default 250ms', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(249);
      expect(api.isPendingAdd(1)).toBe(true);

      vi.advanceTimersByTime(1);
      expect(api.isPendingAdd(1)).toBe(false);
    });

    it('honours a caller-supplied timeout', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1], 1_000);

      vi.advanceTimersByTime(250);
      expect(api.isPendingAdd(1)).toBe(true);

      vi.advanceTimersByTime(750);
      expect(api.isPendingAdd(1)).toBe(false);
    });

    it('expires each pk on its own schedule', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);
      vi.advanceTimersByTime(100);
      api.addRecentlyAdded([2]);

      vi.advanceTimersByTime(150); // 250ms for pk 1, only 150ms for pk 2
      expect(api.isPendingAdd(1)).toBe(false);
      expect(api.isPendingAdd(2)).toBe(true);
    });

    it('restarts the timeout when the same pk is added again', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(200);
      api.addRecentlyAdded([1]);
      vi.advanceTimersByTime(100); // past the first add's expiry

      expect(api.isPendingAdd(1)).toBe(true);
      expect(api.timeSinceAdded(1)).toBe(100);
      vi.advanceTimersByTime(150);
      expect(api.isPendingAdd(1)).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  describe('timeSinceAdded', () => {
    it('reports the age of a pending entry', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(120);

      expect(api.timeSinceAdded(1)).toBe(120);
    });

    it('returns null for a pk that was never added', () => {
      const { api } = mountComposable(rows(3));

      expect(api.timeSinceAdded(99)).toBeNull();
    });

    it('returns null once the entry has expired', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(250);

      expect(api.timeSinceAdded(1)).toBeNull();
    });

    it('re-evaluates in a computed as frames tick, so animations keep moving', () => {
      const { api } = mountComposable(rows(3));
      const age = computed(() => api.timeSinceAdded(1));

      api.addRecentlyAdded([1]);
      expect(age.value).toBe(0);

      // Without the ticker dependency the computed would keep serving this first value.
      vi.advanceTimersByTime(50);
      flushFrames();

      expect(age.value).toBe(50);
    });
  });

  // -------------------------------------------------------------------------
  describe('rAF ticker', () => {
    it('keeps requesting frames while entries are pending', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      expect(rafQueue.size).toBe(1);
      flushFrames();
      expect(rafQueue.size).toBe(1); // rescheduled itself
    });

    it('stops requesting frames once the last entry expires', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(250);
      flushFrames();

      expect(rafQueue.size).toBe(0);
    });

    it('does not start a second ticker for a second add', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);
      api.addRecentlyAdded([2]);

      expect(rafQueue.size).toBe(1);
    });
  });

  // -------------------------------------------------------------------------
  describe('isAdding', () => {
    it('is raised for the duration of the content shift', () => {
      const { api } = mountComposable(rows(3));

      expect(api.isAdding.value).toBe(false);
      api.addRecentlyAdded([1]);
      expect(api.isAdding.value).toBe(true);

      vi.advanceTimersByTime(300);
      expect(api.isAdding.value).toBe(false);
    });

    it('is extended by a follow-up add rather than expiring on the first schedule', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      vi.advanceTimersByTime(200);
      api.addRecentlyAdded([2]);
      vi.advanceTimersByTime(200); // 400ms since the first add, 200ms since the second

      expect(api.isAdding.value).toBe(true);

      vi.advanceTimersByTime(100);
      expect(api.isAdding.value).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  describe('arc flashes', () => {
    it('flashes the top arc for a record that landed above the viewport', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([2]); // index 2 < start
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
      expect(api.bottomArcFlashTick.value).toBe(0);
    });

    it('flashes the bottom arc for a record that landed below the viewport', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 0, end: 4 });

      api.addRecentlyAdded([7]); // index 7 >= end
      await nextTick();

      expect(api.bottomArcFlashTick.value).toBe(1);
      expect(api.topArcFlashTick.value).toBe(0);
    });

    it('stays quiet for a record the user can already see', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 0, end: 6 });

      api.addRecentlyAdded([3]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(0);
      expect(api.bottomArcFlashTick.value).toBe(0);
    });

    it('flashes both arcs when records landed on either side', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 6 });

      api.addRecentlyAdded([1, 8]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
      expect(api.bottomArcFlashTick.value).toBe(1);
    });

    it('flashes once per side, however many records landed there', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 5, end: 8 });

      api.addRecentlyAdded([0, 1, 2]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
    });

    it('ignores a pk that is not in the records at all', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([999]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(0);
      expect(api.bottomArcFlashTick.value).toBe(0);
    });

    it('ignores a pk whose entry expired before the check ran', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([2], 0);
      vi.advanceTimersByTime(1); // expiry timer runs before the nextTick microtask below
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(0);
    });

    it('judges by the range that was visible when the records arrived', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([2]);
      // The scroller reports a new range before the check runs - as it does when the added
      // records shift the viewport. The decision must still use the range from arrival time.
      api.setVisibleRange({ start: 0, end: 4 });
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
    });

    it('finds records that only entered the list after the add', async () => {
      const { api, records } = mountComposable(rows(3));
      api.setVisibleRange({ start: 1, end: 3 });

      records.value = [{ id: 42, name: 'new' }, ...rows(3)]; // pk 42 lands at index 0
      api.addRecentlyAdded([42]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
    });

    it('resolves pks through a keyField given as a ref', async () => {
      const keyField = ref('name');
      const { api } = mountComposable(rows(10), keyField);
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded(['Row 1']);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
    });
  });

  // -------------------------------------------------------------------------
  describe('topInsertedPks', () => {
    // The grid watches this (alongside topArcFlashTick) to compensate scrollTop so the viewport
    // doesn't visually shift when content lands above it — see df-grid.vue.
    it('carries the pks that landed above the viewport, in order', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 5, end: 8 });

      api.addRecentlyAdded([1, 2]);
      await nextTick();

      expect(api.topInsertedPks.value).toEqual([1, 2]);
    });

    it('excludes pks that landed below the viewport, even in the same call', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 6 });

      api.addRecentlyAdded([1, 8]);
      await nextTick();

      expect(api.topInsertedPks.value).toEqual([1]);
    });

    it('stays at its previous value when a later call has nothing above the viewport', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([1]);
      await nextTick();
      expect(api.topInsertedPks.value).toEqual([1]);

      api.addRecentlyAdded([5]); // index 5 is within [4, 8) - not above it
      await nextTick();

      // topArcFlashTick did not fire for this second call, so nothing consumes the stale value —
      // the grid only reads topInsertedPks when topArcFlashTick itself changes.
      expect(api.topArcFlashTick.value).toBe(1);
      expect(api.topInsertedPks.value).toEqual([1]);
    });
  });

  // -------------------------------------------------------------------------
  // An app announces a created record and gets the record itself from its server: the records arrive at once (same
  // tick), on the next macrotask, after 400 ms, or never (the request fails).
  describe.each([
    ['immediate', 0],
    ['macrotask', 1],
    ['delayed', 400],
    ['rejected', null],
  ] as const)('records arriving after the add: %s', (_timing, delayMs) => {
    async function arrive(records: Ref<RowValue[]>, next: RowValue[]) {
      if (delayMs === null) {
        await vi.advanceTimersByTimeAsync(600);
        return;
      }
      if (delayMs === 0) records.value = next;
      else {
        setTimeout(() => {
          records.value = next;
        }, delayMs);
      }
      await vi.advanceTimersByTimeAsync(delayMs);
      await nextTick();
    }

    it('flashes the top arc for a record that lands above the viewport', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([42], 1000);
      await arrive(records, [{ id: 42, name: 'new' }, ...rows(10)]);

      expect(api.topArcFlashTick.value).toBe(delayMs === null ? 0 : 1);
      expect(api.topInsertedPks.value).toEqual(delayMs === null ? [] : [42]);
      expect(api.isPendingAdd(42)).toBe(true);
    });

    it('flashes the bottom arc for a record that lands below the viewport', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 0, end: 4 });

      api.addRecentlyAdded([42], 1000);
      await arrive(records, [...rows(10), { id: 42, name: 'new' }]);

      expect(api.bottomArcFlashTick.value).toBe(delayMs === null ? 0 : 1);
      expect(api.topArcFlashTick.value).toBe(0);
    });

    it('stays quiet for a record that lands where the user can see it', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 0, end: 8 });

      api.addRecentlyAdded([42], 1000);
      await arrive(records, [...rows(3), { id: 42, name: 'new' }, ...rows(10).slice(3)]);

      expect(api.topArcFlashTick.value).toBe(0);
      expect(api.bottomArcFlashTick.value).toBe(0);
    });

    it('flashes once, however often the records change while the pk is listed', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([42], 1000);
      await arrive(records, [{ id: 42, name: 'new' }, ...rows(10)]);
      records.value = [{ id: 43, name: 'other' }, ...records.value];
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(delayMs === null ? 0 : 1);
    });

    it('ignores clicks for 300 ms after the record arrives', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 0, end: 8 });

      api.addRecentlyAdded([42], 1000);
      await arrive(records, [...rows(3), { id: 42, name: 'new' }, ...rows(10).slice(3)]);
      const afterArrival = api.isAdding.value;
      await vi.advanceTimersByTimeAsync(299);
      const shortlyAfter = api.isAdding.value;

      expect([afterArrival, shortlyAfter]).toEqual(delayMs === null ? [false, false] : [true, true]);
    });

    it('does not flash for a record that arrives after its entry expired', async () => {
      const { api, records } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyAdded([42], 100);
      await vi.advanceTimersByTimeAsync(150);
      records.value = [{ id: 42, name: 'new' }, ...rows(10)];
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(0);
    });
  });

  // -------------------------------------------------------------------------
  describe('recently updated', () => {
    it('marks updated pks as pending until the default timeout', () => {
      const { api } = mountComposable(rows(3));

      expect(api.isPendingUpdate(1)).toBe(false);
      api.addRecentlyUpdated([1]);
      expect(api.isPendingUpdate(1)).toBe(true);

      vi.advanceTimersByTime(249);
      expect(api.isPendingUpdate(1)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(api.isPendingUpdate(1)).toBe(false);
    });

    it('honours a custom timeout', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyUpdated([1], 1_000);

      vi.advanceTimersByTime(999);
      expect(api.isPendingUpdate(1)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(api.isPendingUpdate(1)).toBe(false);
    });

    it('is reactive in a computed', () => {
      const { api } = mountComposable(rows(3));
      const pending = computed(() => api.isPendingUpdate(1));

      expect(pending.value).toBe(false);
      api.addRecentlyUpdated([1]);
      expect(pending.value).toBe(true);
    });

    it('is tracked apart from the added pks', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyUpdated([1]);
      api.addRecentlyAdded([2]);

      expect(api.isPendingAdd(1)).toBe(false);
      expect(api.timeSinceAdded(1)).toBeNull();
      expect(api.isPendingUpdate(2)).toBe(false);
    });

    it('restarts the timeout when the same pk is updated again', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyUpdated([1], 600);

      vi.advanceTimersByTime(500);
      api.addRecentlyUpdated([1], 600);
      vi.advanceTimersByTime(200); // past the first update's expiry

      expect(api.isPendingUpdate(1)).toBe(true);
      vi.advanceTimersByTime(399);
      expect(api.isPendingUpdate(1)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(api.isPendingUpdate(1)).toBe(false);
    });

    it('schedules no animation frame', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyUpdated([1]);

      expect(rafQueue.size).toBe(0);
    });

    it('does not raise isAdding', () => {
      const { api } = mountComposable(rows(3));
      api.addRecentlyUpdated([1]);

      expect(api.isAdding.value).toBe(false);
    });

    it('flashes no arc for a record outside the viewport', async () => {
      const { api } = mountComposable(rows(10));
      api.setVisibleRange({ start: 4, end: 8 });

      api.addRecentlyUpdated([1, 9]);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(0);
      expect(api.bottomArcFlashTick.value).toBe(0);
      expect(api.topInsertedPks.value).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  describe('markChanges', () => {
    it('marks records new in after as added and changed ones as updated, until the default timeout', async () => {
      const before = rows(3);
      const after = [
        { id: 0, name: 'Row 0' },
        { id: 1, name: 'Renamed' },
        { id: 3, name: 'Row 3' },
      ];
      const { api, records } = mountComposable(before);
      records.value = after;

      api.markChanges(before, after);
      await nextTick();

      expect(after.map((r) => [api.isPendingAdd(r.id), api.isPendingUpdate(r.id)])).toEqual([
        [false, false],
        [false, true],
        [true, false],
      ]);
      expect(api.isAdding.value).toBe(true);
      vi.advanceTimersByTime(250);
      expect(api.isPendingAdd(3)).toBe(false);
      expect(api.isPendingUpdate(1)).toBe(false);
    });

    it('marks nothing when after holds the same records, in another order and without the removed ones', () => {
      const before = rows(3);
      const { api } = mountComposable(before);

      api.markChanges(before, [
        { id: 2, name: 'Row 2' },
        { id: 0, name: 'Row 0' },
      ]);

      [0, 1, 2].forEach((pk) => {
        expect(api.isPendingAdd(pk)).toBe(false);
        expect(api.isPendingUpdate(pk)).toBe(false);
      });
      expect(api.isAdding.value).toBe(false);
    });

    it('flashes the arc for an added record outside the viewport', async () => {
      const before = rows(10);
      const after = [{ id: 99, name: 'New' }, ...before];
      const { api, records } = mountComposable(before);
      api.setVisibleRange({ start: 4, end: 8 });
      records.value = after;

      api.markChanges(before, after);
      await nextTick();

      expect(api.topArcFlashTick.value).toBe(1);
      expect(api.topInsertedPks.value).toEqual([99]);
    });

    it('honours timeout, keyField and equals', () => {
      const before = [{ key: 'a', name: 'A', seen: 1 }];
      const after = [
        { key: 'a', name: 'A', seen: 2 },
        { key: 'b', name: 'B', seen: 1 },
      ];
      const { api } = mountComposable([]);

      api.markChanges(before, after, { keyField: 'key', timeout: 900, equals: (x, y) => x.name === y.name });
      expect(api.isPendingUpdate('a')).toBe(false);
      expect(api.isPendingAdd('b')).toBe(true);

      api.markChanges(before, [{ key: 'a', name: 'A2', seen: 1 }], { keyField: 'key', timeout: 900 });
      vi.advanceTimersByTime(899);
      expect(api.isPendingAdd('b')).toBe(true);
      expect(api.isPendingUpdate('a')).toBe(true);
      vi.advanceTimersByTime(1);
      expect(api.isPendingUpdate('a')).toBe(false);
    });

    it('uses the composable keyField when the options give none', () => {
      const before = [{ code: 'x', v: 1 }];
      const { api } = mountComposable([], 'code');

      api.markChanges(before, [
        { code: 'x', v: 2 },
        { code: 'y', v: 1 },
      ]);

      expect(api.isPendingUpdate('x')).toBe(true);
      expect(api.isPendingAdd('y')).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  describe('manual triggers', () => {
    it('triggerTopArc / triggerBottomArc flash without any records changing', () => {
      const { api } = mountComposable(rows(3));

      api.triggerTopArc();
      api.triggerBottomArc();
      api.triggerBottomArc();

      expect(api.topArcFlashTick.value).toBe(1);
      expect(api.bottomArcFlashTick.value).toBe(2);
    });

    it('exposes the visible range the grid last reported', () => {
      const { api } = mountComposable(rows(3));

      api.setVisibleRange({ start: 2, end: 9 });

      expect(api.visibleRange.value).toEqual({ start: 2, end: 9 });
    });
  });

  // -------------------------------------------------------------------------
  describe('teardown', () => {
    it('cancels the pending frame on unmount', () => {
      const { api, unmount } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);
      const pendingFrame = [...rafQueue.keys()][0];

      unmount();

      expect(rafCancelled).toContain(pendingFrame);
    });

    it('drops the isAdding timer on unmount, so nothing writes to a dead component', () => {
      const { api, unmount } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);

      unmount();
      vi.advanceTimersByTime(300);

      // The timer never fired: isAdding is still raised rather than having been reset.
      expect(api.isAdding.value).toBe(true);
    });

    it('drops the expiry timers on unmount', () => {
      const { api, unmount } = mountComposable(rows(3));
      api.addRecentlyAdded([1]);
      api.addRecentlyUpdated([2]);

      unmount();
      vi.advanceTimersByTime(250);

      expect(api.isPendingAdd(1)).toBe(true);
      expect(api.isPendingUpdate(2)).toBe(true);
    });

    it('unmounts cleanly when nothing was ever added', () => {
      const { unmount } = mountComposable(rows(3));

      expect(() => unmount()).not.toThrow();
      expect(rafCancelled).toHaveLength(0);
    });
  });
});
