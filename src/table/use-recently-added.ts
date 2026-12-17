import { computed, nextTick, onUnmounted, reactive, ref, toValue, watch } from 'vue';
import type { MaybeRef, Ref } from 'vue';

import type { RowValue } from './cell-renderers';

export interface MarkChangesOptions<R extends object = RowValue> {
  /** Field that holds the record's key. Default: the composable's `keyField`. */
  keyField?: keyof R & string;
  /** How long the marks stay, in ms. Default 250. */
  timeout?: number;
  /** Returns true when a record is unchanged. Default: equal `JSON.stringify()` output. */
  equals?: (before: R, after: R) => boolean;
}

/** State the grid's `recentlyAdded` prop reads and drives. */
export interface RecentlyAddedState {
  /**
   * Add pks to the recently-added list. Each is removed `timeout` ms (default 250) after its latest add; adding a pk
   * that is still listed restarts its timeout. A pk whose record arrives in `records` after the call flashes its arc
   * when the record arrives, if it is still listed then.
   */
  addRecentlyAdded(pks: any[], timeout?: number): void;
  /** Returns true while a pk is in the recently-added list. Reactive. */
  isPendingAdd(pk: any): boolean;
  /** Returns ms elapsed since the pk was added, or null if not in the list. Reactive (rAF-ticked). */
  timeSinceAdded(pk: any): number | null;
  /**
   * Add pks to the recently-updated list. Each is removed `timeout` ms (default 250) after its latest update; updating
   * a pk that is still listed restarts its timeout. Sets neither `isAdding` nor an arc flash.
   */
  addRecentlyUpdated(pks: any[], timeout?: number): void;
  /** Returns true while a pk is in the recently-updated list. Reactive. */
  isPendingUpdate(pk: any): boolean;
  /**
   * Called by the grid to inform the composable of the currently visible row index range.
   * Must be called whenever the virtual scroll's visible range changes.
   */
  setVisibleRange(range: { start: number; end: number }): void;
  /** Explicitly trigger a top-arc flash. Useful for custom insertion logic where auto-detection is not enough. */
  triggerTopArc(): void;
  /** Explicitly trigger a bottom-arc flash. */
  triggerBottomArc(): void;
  /** Increments each time a flash should trigger on the top arc (newly added pks above viewport). */
  topArcFlashTick: Ref<number>;
  /**
   * pks from the most recent addRecentlyAdded() call that landed above the visible range,
   * updated immediately before topArcFlashTick increments. The grid uses this to shift
   * scrollTop by their combined estimated height when topArcFlashTick fires, keeping the
   * viewport visually stable instead of shifting the rows already on screen down.
   */
  topInsertedPks: Ref<any[]>;
  /** Increments each time a flash should trigger on the bottom arc (newly added pks below viewport). */
  bottomArcFlashTick: Ref<number>;
  /** The currently visible row index range as reported by the grid. Read-only for consumers. */
  visibleRange: Ref<{ start: number; end: number }>;
  /**
   * True for 300 ms after any addRecentlyAdded call and after a record it listed arrives in
   * `records` later. The grid uses this to suppress
   * click/tap events during the content-shift window (prevents the "inbox shift" mis-click).
   * Scroll, wheel, swipe and pinch events are NOT affected.
   */
  isAdding: Ref<boolean>;
}

/** Return value of `useRecentlyAdded()`. */
export interface UseRecentlyAdded extends RecentlyAddedState {
  /**
   * Compares the records before and after a change: a record of `after` whose key is not in `before` goes to the
   * recently-added list, one that differs from the record with its key in `before` to the recently-updated list, both
   * with `timeout`. Records missing from `after` mark nothing.
   */
  markChanges<R extends object>(before: readonly R[], after: readonly R[], options?: MarkChangesOptions<R>): void;
}

const DEFAULT_TIMEOUT = 250;

/**
 * A reactive set of pks, each removed `timeout` ms after its latest add. With `rafTicker`, a rAF ticker keeps `since()`
 * reactive while the set is not empty.
 */
function useTimedSet({ rafTicker }: { rafTicker: boolean }) {
  // pk → addedAt timestamp. Vue 3 reactive() wraps Maps with full reactivity.
  const entries = reactive(new Map<any, number>());
  // Drives since() reactivity while entries are pending.
  const ticker = ref(0);
  let rafId: number | null = null;

  function startTicker() {
    if (rafId !== null) return;
    const tick = () => {
      ticker.value++;
      if (entries.size > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  // pk → expiry timer; a repeated add replaces the pk's timer.
  const timers = new Map<any, ReturnType<typeof setTimeout>>();

  onUnmounted(() => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
  });

  function add(pks: any[], timeout = DEFAULT_TIMEOUT) {
    const now = Date.now();
    pks.forEach((pk) => {
      entries.set(pk, now);
      clearTimeout(timers.get(pk));
      timers.set(
        pk,
        setTimeout(() => {
          entries.delete(pk);
          timers.delete(pk);
        }, timeout),
      );
    });
    if (rafTicker) startTicker();
  }

  function has(pk: any): boolean {
    return entries.has(pk);
  }

  function since(pk: any): number | null {
    void ticker.value; // establish reactive dependency on the rAF tick
    const addedAt = entries.get(pk);
    return addedAt != null ? Date.now() - addedAt : null;
  }

  return { add, has, since };
}

function sameJson(before: unknown, after: unknown): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

/**
 * Tracks recently-added and recently-updated records for animation purposes.
 *
 * @param records  - reactive ref to the sorted/filtered records the grid is displaying
 * @param keyField - the field name used as pk (matches the grid's `keyField` prop)
 */
export function useRecentlyAdded(records: Ref<RowValue[]>, keyField: MaybeRef<string>): UseRecentlyAdded {
  const added = useTimedSet({ rafTicker: true });
  const updated = useTimedSet({ rafTicker: false });
  const visibleRange = ref<{ start: number; end: number }>({ start: 0, end: 0 });
  const isAdding = ref(false);
  let isAddingTimer: ReturnType<typeof setTimeout> | null = null;

  const topArcFlashTick = ref(0);
  const bottomArcFlashTick = ref(0);
  const topInsertedPks = ref<any[]>([]);

  const pkToIndex = computed(() => {
    const kf = toValue(keyField);
    const map = new Map<any, number>();
    records.value.forEach((record, index) => map.set(record[kf], index));
    return map;
  });

  onUnmounted(() => {
    if (isAddingTimer !== null) clearTimeout(isAddingTimer);
  });

  // Suppresses click/tap for 300 ms to prevent mis-clicks during content shift.
  function raiseIsAdding() {
    isAdding.value = true;
    if (isAddingTimer !== null) clearTimeout(isAddingTimer);
    isAddingTimer = setTimeout(() => {
      isAdding.value = false;
    }, 300);
  }

  function addRecentlyAdded(pks: any[], timeout = DEFAULT_TIMEOUT) {
    raiseIsAdding();

    // Capture the visible range NOW (before the virtual scroll has a chance to
    // update it in response to the records mutation). Virtual-scroll fires
    // visible-range-change asynchronously (next Vue render cycle), so at this
    // point visibleRange still reflects where the user was looking before the
    // mutation — which is exactly what we need to decide if new records landed
    // outside the viewport.
    const range = visibleRange.value;
    added.add(pks, timeout);

    // Use nextTick so pkToIndex (computed from records) is already updated.
    nextTick(() => flashFor(pks, range).forEach((pk) => awaitingRecords.add(pk)));
  }

  /** Flashes the arcs for the listed `pks` outside `range`; returns the listed pks not in the records. */
  function flashFor(pks: any[], { start, end }: { start: number; end: number }): any[] {
    const indexMap = pkToIndex.value;
    const topPks: any[] = [];
    const missing: any[] = [];
    let hasBottom = false;
    pks.forEach((pk) => {
      if (!added.has(pk)) return; // already expired
      const idx = indexMap.get(pk);
      if (idx === undefined) missing.push(pk);
      else if (idx < start) topPks.push(pk);
      else if (idx >= end) hasBottom = true;
    });
    if (topPks.length > 0) {
      topInsertedPks.value = topPks;
      topArcFlashTick.value++;
    }
    if (hasBottom) bottomArcFlashTick.value++;
    return missing;
  }

  // pks added before their records arrived: the arcs flash and `isAdding` is raised when the records arrive while the
  // pks are still listed, judged by the range visible then
  const awaitingRecords = reactive(new Set<any>());
  // reads the records only while a pk is awaited
  watch(
    () => (awaitingRecords.size > 0 ? pkToIndex.value : undefined),
    (indexMap) => {
      if (!indexMap) return;
      const arrived: any[] = [];
      [...awaitingRecords].forEach((pk) => {
        if (!added.has(pk)) awaitingRecords.delete(pk);
        else if (indexMap.has(pk)) {
          awaitingRecords.delete(pk);
          arrived.push(pk);
        }
      });
      if (arrived.length > 0) {
        raiseIsAdding();
        flashFor(arrived, visibleRange.value);
      }
    },
  );

  function markChanges<R extends object>(
    before: readonly R[],
    after: readonly R[],
    { keyField: field, timeout = DEFAULT_TIMEOUT, equals = sameJson }: MarkChangesOptions<R> = {},
  ) {
    const kf = (field ?? toValue(keyField)) as keyof R;
    const previous = new Map(before.map((record) => [record[kf], record]));
    const addedPks: any[] = [];
    const updatedPks: any[] = [];
    after.forEach((record) => {
      const pk = record[kf];
      if (!previous.has(pk)) addedPks.push(pk);
      else if (!equals(previous.get(pk)!, record)) updatedPks.push(pk);
    });
    if (addedPks.length > 0) addRecentlyAdded(addedPks, timeout);
    if (updatedPks.length > 0) updated.add(updatedPks, timeout);
  }

  function setVisibleRange(range: { start: number; end: number }) {
    visibleRange.value = range;
  }

  function triggerTopArc() {
    topArcFlashTick.value++;
  }
  function triggerBottomArc() {
    bottomArcFlashTick.value++;
  }

  return {
    addRecentlyAdded,
    isPendingAdd: added.has,
    timeSinceAdded: added.since,
    addRecentlyUpdated: updated.add,
    isPendingUpdate: updated.has,
    markChanges,
    setVisibleRange,
    triggerTopArc,
    triggerBottomArc,
    topArcFlashTick,
    topInsertedPks,
    bottomArcFlashTick,
    visibleRange,
    isAdding,
  };
}
