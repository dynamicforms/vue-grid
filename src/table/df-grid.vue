<template>
  <div
    ref="containerRef"
    v-longpress="($event: TouchEvent | MouseEvent) => processMouse('longpress', $event)"
    class="df-grid container df-component d-flex flex-column"
    :class="{ selection: isSelectionActive, exclusion: uSelection.selectionMode.value === 'exclusion' }"
    :style="[`--${templateColumns}`, { '--df-grid-scrollbar-width': `${scrollbarWidth}px` }]"
    @mousedown="
      ($event) => {
        if ($event.shiftKey && !props.recentlyAdded?.isAdding.value) $event.preventDefault();
      }
    "
    @click="($event) => processMouse('click', $event)"
    @dblclick="($event) => processMouse('dblclick', $event)"
    @keydown.enter="void 0"
  >
    <div v-if="$slots['toolbar-start'] || $slots['toolbar-end']" class="df-grid-toolbar" data-section="toolbar">
      <div class="df-grid-toolbar-start"><slot name="toolbar-start" /></div>
      <div class="df-grid-toolbar-end"><slot name="toolbar-end" /></div>
    </div>
    <df-grid-header
      ref="headerRef"
      data-section="header"
      :columns="uColumns.columns.value"
      :grid-id="gridId"
      :dom-id="domId"
      :template-columns="templateColumns"
      :grid-class="uColumns.cssClass.value"
      :rows-per-record="uColumns.rowsPerRecord.value"
      :sort-state="sortState"
      :show-filter-row="showFilterRow"
      :show-status-bar="showStatusBar"
      :filter-state="filterState"
      :view="view"
      :record-count="recordCount"
      :selection-mode="uSelection.selectionMode.value"
      :selection-keys="uSelection.selectionKeys.value"
      @cancel-selection="uSelection.clearSelection()"
      @invert-selection="uSelection.invertMode()"
    >
      <template #header="headerSlotProps"><slot name="header" v-bind="headerSlotProps" /></template>
      <template #statusBar="statusBarProps"><slot name="statusBar" v-bind="statusBarProps" /></template>
      <template #groupActions><slot name="groupActions" /></template>
    </df-grid-header>
    <div
      class="df-grid-body"
      role="table"
      :aria-label="ariaLabel"
      :aria-labelledby="ariaLabelledby"
      :aria-describedby="ariaDescribedby"
      :aria-rowcount="ariaRowCount()"
      :aria-owns="ariaOwns()"
    >
      <excessive-scroll :height="-excessiveScrollAmount" direction="top" />
      <div
        :id="bodyRowGroupDomId(domId)"
        ref="bodyGridRef"
        class="df-grid body-grid df-record-grid"
        role="rowgroup"
        tabindex="0"
        :class="uColumns.cssClass.value"
        :style="bodyGridStyle"
        data-section="body"
      >
        <!--
        The hidden header-measurement clone. `df-grid header` lets inherited header styling (a bold
        `.df-grid.header`, say) reach the clone, so it sizes the columns with the same font the
        visible header renders in.
        -->
        <div
          class="df-grid header df-unanchored"
          :class="uColumns.cssClass.value"
          style="display: contents; visibility: hidden"
          :style="headerRowBaseVars(uColumns.rowsPerRecord.value)"
        >
          <component :is="() => headerContentVNodes" />
        </div>
        <!--
        Stands in for the (unmounted) records before the windowed range, so the grid's own
        scrollHeight reflects the estimated true total height — everything downstream that reads
        scroll geometry (the load-threshold check, the scrollbar-width measurement) keeps working
        unmodified because the browser is doing real layout on a real box, not because any of it
        knows about windowing. Deliberately a single grid row line regardless of how many records
        it stands in for — its `min-height` carries their combined estimated height instead of a
        `span` matching their count, which would need as many grid row lines as the full dataset
        (`records.length * rowsPerRecord`) and run into Firefox's ~10,000-implicit-row ceiling on
        any large enough dataset. See use-row-placement.ts.
        -->
        <div
          v-if="windowing.start.value > 0"
          class="df-grid-row-spacer"
          aria-hidden="true"
          :style="{
            gridColumn: '1 / -1',
            gridRow: topSpacerGridRow,
            minHeight: `${windowing.topSpacerHeight.value}px`,
          }"
        />
        <!--
        data-pk/data-idx are duplicated on this wrapper AND on the row-anchor below: the anchor
        carries them for the documented `.df-grid.card[data-pk="…"]` query pattern (a real box,
        addressable by class), while the wrapper carries them so useGridMouseEvents can find the
        row from a click on a cell — cells are this wrapper's children, not the anchor's (the
        anchor is a sibling, not an ancestor, of the cells), so `.closest()` from a cell click can
        only reach the row through an ancestor that actually carries the attribute.
        -->
        <div
          v-for="{ item, index, windowIndex } in mountedItems"
          :key="item[keyField]"
          class="df-anchored"
          style="display: contents"
          :style="rowBaseVars(windowIndex, uColumns.rowsPerRecord.value, topSpacerRowOffset)"
          :data-pk="item[keyField]"
          :data-idx="index"
          role="row"
          :aria-rowindex="index + 1 + headerRowCount"
          :aria-selected="isSelectionActive ? (uSelection.isSelected(item[keyField]) ? 'true' : 'false') : undefined"
        >
          <slot name="item" :item="item" :index="index" :active="true" :cell-attrs="bodyCellAttrs">
            <div
              :ref="(el) => handleRowAnchorRef(el as Element | null, item[keyField])"
              class="df-grid card"
              role="none"
              :class="[
                uColumns.cssClass.value,
                index % 2 === 0 ? 'even' : 'odd',
                props.rowClass?.(item, index),
                isSelectionActive ? (uSelection.isSelected(item[props.keyField]) ? 'selected' : 'unselected') : null,
                rowStateClasses(item[props.keyField]),
              ]"
              :data-pk="item[keyField]"
              :data-idx="index"
            />
            <grid-card
              :item="item"
              :columns="columnRendererOptionsInternal"
              :renderers="DefaultRenderers"
              :no-wrapper-item="true"
              :cell-attrs="bodyCellAttrs"
            />
          </slot>
        </div>
        <div
          v-if="windowing.end.value < sortedRecords.length"
          class="df-grid-row-spacer"
          aria-hidden="true"
          :style="{
            gridColumn: '1 / -1',
            gridRow: bottomSpacerGridRow,
            minHeight: `${windowing.bottomSpacerHeight.value}px`,
          }"
        />
      </div>
      <div
        v-if="summaryBarShown"
        :id="summaryRowDomId(domId)"
        class="df-summary-bar"
        :class="{ 'df-summary-bar-empty': !props.records.length }"
        :role="summaryIsRow() ? 'row' : undefined"
        :aria-rowindex="summaryIsRow() ? ariaRowCount() : undefined"
        data-section="summary-bar"
      >
        <component :is="summarySlotView().content" v-if="$slots['summary-bar']" />
        <template v-else>
          <div v-if="loading" class="df-summary-loading" v-bind="summaryCellAttrs">
            <slot name="loading">
              <cached-icon name="mdi-loading" class="df-summary-spin" />
              <span>{{ translate('Loading') }}</span>
            </slot>
          </div>
          <div v-else-if="!props.records.length" class="df-summary-no-data" v-bind="summaryCellAttrs">
            <slot name="no-data">
              <cached-icon name="mdi-database-off" />
              <span>{{ translate('NoData') }}</span>
            </slot>
          </div>
        </template>
      </div>
      <excessive-scroll :height="excessiveScrollAmount" direction="bottom" />
      <template v-if="props.recentlyAdded">
        <incoming-arc
          direction="top"
          :trigger="props.recentlyAdded.topArcFlashTick.value"
          :max-opacity="props.incomingArcMaxOpacity ?? 1"
        >
          <!--
          Pass named slot only when the consumer provided it; a falsy v-if renders a
          Comment VNode which Vue's ensureValidVNode treats as empty — triggering the
          incoming-arc fallback wave instead of a blank slot.
          -->
          <slot v-if="$slots['incoming-arc-top']" name="incoming-arc-top" />
        </incoming-arc>
        <incoming-arc
          direction="bottom"
          :trigger="props.recentlyAdded.bottomArcFlashTick.value"
          :max-opacity="props.incomingArcMaxOpacity ?? 1"
        >
          <slot v-if="$slots['incoming-arc-bottom']" name="incoming-arc-bottom" />
        </incoming-arc>
      </template>
    </div>
    <div v-if="$slots['footer-start'] || $slots['footer-end']" class="df-grid-footer" data-section="footer">
      <slot name="footer-start" />
      <slot name="footer-end" />
    </div>
    <div v-for="colsDef in uColumns.builtColumns.value" :key="colsDef.name">
      <!--
      Secondary shadows render until their layout is measured, and again whenever that measurement is
      discarded: when more records are available to sample than it was taken from (see
      remeasureUndersampledLayouts), or on reMeasureLayouts(). They do not re-render when the sampled
      records merely change, so a sample that is not representative of later records stays in effect
      until reMeasureLayouts() is called; raising secondaryShadowCount makes the sample larger.

      Two passes per layout: one at max-content (today's natural, unwrapped width) and one at
      min-content (forces every field to wrap at every opportunity, so the median line count each
      field's sampled rows actually need can be read off it). shadowMeasurements[colsDef.name] is
      only finalized once both have reported — see onShadowMeasure.
      -->
      <shadow-grid
        v-if="!(colsDef.name in shadowMeasurements) || layoutsBeingMeasured.has(colsDef.name)"
        :key="`max-content-${layoutMeasureRuns[colsDef.name] ?? 0}`"
        style="right: auto"
        :records="sortedRecords"
        :columns="colsDef.columnRenderOptsInternal.value"
        :renderers="DefaultRenderers"
        :count="secondaryShadowCount!"
        :offset="secondaryShadowOffset"
        :class="colsDef.cssClass"
        :key-field="keyField"
        @onmeasure="(event) => onShadowMeasure(colsDef.name, 'maxContent', event)"
      />
      <shadow-grid
        v-if="!(colsDef.name in shadowMeasurements) || layoutsBeingMeasured.has(colsDef.name)"
        :key="`min-content-${layoutMeasureRuns[colsDef.name] ?? 0}`"
        style="right: auto"
        size-to="min-content"
        :records="sortedRecords"
        :columns="colsDef.columnRenderOptsInternal.value"
        :renderers="DefaultRenderers"
        :count="secondaryShadowCount!"
        :offset="secondaryShadowOffset"
        :class="colsDef.cssClass"
        :key-field="keyField"
        @onmeasure="(event) => onShadowMeasure(colsDef.name, 'compact', event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { keys, maxBy, minBy, pickBy, throttle } from 'lodash-es';
import {
  cloneVNode,
  computed,
  Fragment,
  h,
  nextTick,
  onBeforeMount,
  onBeforeUpdate,
  onMounted,
  onUnmounted,
  onUpdated,
  reactive,
  ref,
  toRef,
  useId,
  type VNode,
  watch,
} from 'vue';
import { CachedIcon } from 'vue-cached-icon';

import { DefaultRenderers, gridColumnCreate, gridDestroy, RendererOptionsMap } from './cell-renderers';
import { CellOptionsInternal, columnIdOption, columnNameOption, gridIdOption } from './cell-renderers/internal-exports';
import { useColumns } from './columns';
import { useFiltering } from './columns-filtering';
import { useSorting } from './columns-sorting';
import DfGridHeader from './df-grid-header.vue';
import { useGridMouseEvents } from './df-grid-mouse-events';
import type { GridEmits, GridProps, GridSlots } from './df-grid-types';
import ExcessiveScroll from './excessive-scroll.vue';
import {
  GridCard,
  headerRowBaseVars,
  rowBaseVars,
  ShadowGrid,
  ShadowGridMeasurements,
  useHeaderContent,
} from './helpers';
import {
  bodyCellAttrs,
  bodyRowGroupDomId,
  filterRowDomId,
  headerRowDomId,
  singleElementRoot,
  summaryRowDomId,
} from './helpers/aria';
import { computeLayoutTargetWidth } from './helpers/shadow-metrics';
import IncomingArc from './incoming-arc.vue';
import { useSelection } from './selection';
import { translate } from './translations';
import { useExcessiveScroll } from './use-excessive-scroll';
import { useGridWindowing } from './use-grid-windowing';
import { useViewChange } from './use-view-change';

const props = withDefaults(defineProps<GridProps>(), {
  secondaryShadowCount: 30,
  columns: () => [],
  showFilterRow: false,
  showStatusBar: false,
  showSummaryBar: false,
  loading: false,
  selectionMode: null,
  estimatedRowHeight: 30,
  minRenderedRows: 100,
});
const emit = defineEmits<GridEmits>();

const gridId = Symbol('df-grid');
// prefix of the ids the table's aria-owns refers to
const domId = `df-grid-${useId()}`;
const secondaryShadowOffset = ref(0);
const templateColumns = ref('');

const uColumns = useColumns(props, gridId);

// Processing pipeline: records → filter → sort → display
const records = toRef(props, 'records');
const {
  filterState,
  emitWrapper: filterEmitWrapper,
  filteredRecords,
  filteringLocal,
} = useFiltering(props, emit, uColumns, records);
const {
  sortState,
  validatedSortState,
  emitWrapper: sortEmitWrapper,
  sortedRecords,
  sortingLocal,
} = useSorting(props, filterEmitWrapper, uColumns, filteredRecords);
const { view } = useViewChange(emit, {
  records,
  filteredRecords,
  filterState,
  filteringLocal,
  sortState: validatedSortState,
  sortingLocal,
  columns: uColumns.columns,
});

const headerRef = ref();
const shadowMeasurements = reactive<Record<string, number>>({});
const shadowRawMeasurements: Record<string, { maxContent?: ShadowGridMeasurements; compact?: ShadowGridMeasurements }> =
  {};
// How many records each layout's current measurement was taken from. A layout's previous measurement stays in
// `shadowMeasurements`, and keeps driving layout selection, while it is being measured again.
const shadowSampleSizes: Record<string, number> = {};
const layoutsBeingMeasured = reactive(new Set<string>());
// Part of the shadow grids' keys: a layout measured again gets freshly mounted shadows, which measure whether or not
// their props change
const layoutMeasureRuns = reactive<Record<string, number>>({});
let layoutMeasurementWaiters: (() => void)[] = [];
// Same count the secondary shadow grids render (see shadow-grid.vue)
const availableShadowSample = computed(() =>
  Math.max(
    0,
    Math.min(secondaryShadowOffset.value + props.secondaryShadowCount!, sortedRecords.value.length) -
      secondaryShadowOffset.value,
  ),
);
function measureLayoutsAgain(names: string[]) {
  names.forEach((name) => {
    shadowRawMeasurements[name] = {};
    layoutMeasureRuns[name] = (layoutMeasureRuns[name] ?? 0) + 1;
    layoutsBeingMeasured.add(name);
  });
}
// A measurement taken before the records arrived sizes a layout by its header alone; one taken from fewer records
// than are now available can be just as far off.
function remeasureUndersampledLayouts() {
  const size = availableShadowSample.value;
  measureLayoutsAgain(
    Object.keys(shadowSampleSizes).filter((name) => !layoutsBeingMeasured.has(name) && shadowSampleSizes[name] < size),
  );
}
function settleLayoutMeasurementWaiters() {
  if (layoutsBeingMeasured.size > 0) return;
  const waiters = layoutMeasurementWaiters;
  layoutMeasurementWaiters = [];
  waiters.forEach((resolve) => resolve());
}
function onShadowMeasure(name: string, kind: 'maxContent' | 'compact', event: ShadowGridMeasurements) {
  const raw = (shadowRawMeasurements[name] ??= {});
  raw[kind] = event;
  if (raw.maxContent && raw.compact) {
    shadowMeasurements[name] = computeLayoutTargetWidth(
      raw.maxContent.totalWidth,
      raw.compact.totalWidth,
      raw.maxContent.fieldMaxWidths ?? {},
      raw.compact.fieldCompactMetrics ?? {},
    );
    shadowSampleSizes[name] = Math.min(raw.maxContent.sampleSize, raw.compact.sampleSize);
    layoutsBeingMeasured.delete(name);
    remeasureUndersampledLayouts();
    settleLayoutMeasurementWaiters();
  }
}
watch(availableShadowSample, remeasureUndersampledLayouts);
const containerWidth = ref(0);
function selectResponsiveLayout(width: number) {
  const filtered = pickBy(shadowMeasurements, (config) => config <= width);
  const bestLayout =
    maxBy(keys(filtered), (key) => filtered[key]) ?? minBy(keys(shadowMeasurements), (key) => shadowMeasurements[key]);
  if (bestLayout != null && bestLayout !== props.activeColumns) {
    templateColumns.value = '';
    emit('update:activeColumns', <string>bestLayout);
  }
}
watch(shadowMeasurements, () => {
  if (containerWidth.value > 0) selectResponsiveLayout(containerWidth.value);
});
const bodyGridRef = ref<HTMLElement | null>(null);
const containerRef = ref<HTMLElement | null>(null);

const headerContentRef = useHeaderContent().provideHeaderContent();
const headerContentVNodes = computed(() =>
  headerContentRef.value.map((c) => h(c.tag, { ...c.attrs, innerHTML: c.content })),
);

const windowing = useGridWindowing({
  records: sortedRecords,
  keyField: props.keyField,
  estimatedRowHeight: computed(() => props.estimatedRowHeight!),
  bodyEl: bodyGridRef,
  buffer: props.minRenderedRows!,
});
const mountedItems = computed(() =>
  sortedRecords.value.slice(windowing.start.value, windowing.end.value).map((item, i) => ({
    item,
    index: windowing.start.value + i,
    windowIndex: i,
  })),
);
// Rows 1..rowsPerRecord are permanently reserved for the hidden header-measurement clone below
// (always at row-base 0, regardless of scroll position) — otherwise it would share a row with
// whichever record is first in the mounted window, and a layout that places cells via column
// auto-placement (rather than giving every cell its own explicit grid-column) would have the
// clone's cells and that record's cells compete for the same auto-placed columns, pushing one of
// the two into newly-created implicit columns instead of the intended track list.
//
// The top spacer, when rendered, additionally occupies exactly one grid row line of its own past
// that reservation (its `min-height` — not its row span — is what stands in for everything
// scrolled past above it), so every mounted record's own row-base has to shift down by that one
// line too, or the first mounted record would overlap it.
const topSpacerRowOffset = computed(() => uColumns.rowsPerRecord.value + (windowing.start.value > 0 ? 1 : 0));
const topSpacerGridRow = computed(() => `${uColumns.rowsPerRecord.value + 1} / span 1`);
const bottomSpacerGridRow = computed(() => {
  const visibleRows = (windowing.end.value - windowing.start.value) * uColumns.rowsPerRecord.value;
  const startRow = topSpacerRowOffset.value + visibleRows + 1;
  return `${startRow} / span 1`;
});

// A single shared ResizeObserver measures each mounted row-anchor's real height, feeding the
// windowing composable so the spacers standing in for un-mounted rows are sized from actual
// measurements wherever they're available, falling back to `estimatedRowHeight` elsewhere.
const observedRowElements = new Map<unknown, Element>();
const rowElementKeys = new WeakMap<Element, unknown>();
let rowResizeObserver: ResizeObserver | null = null;
function handleRowAnchorRef(el: Element | null, key: unknown) {
  const prev = observedRowElements.get(key);
  if (prev && prev !== el) {
    rowResizeObserver?.unobserve(prev);
    rowElementKeys.delete(prev);
    observedRowElements.delete(key);
  }
  if (el) {
    observedRowElements.set(key, el);
    rowElementKeys.set(el, key);
    rowResizeObserver?.observe(el);
  }
}

// Prepending records above the visible window grows the (unmounted) content above the viewport
// without moving scrollTop, which the browser reports as-is — visually, the rows already on
// screen slide down by the inserted content's height. `topInsertedPks` (populated by
// recentlyAdded right before topArcFlashTick fires) is the set of pks that just landed there;
// nudging scrollTop by their combined *estimated* height (nothing more is known — they're
// unmounted, so never individually measured), plus one `row-gap` per inserted record for the
// boundary gap that lands between the inserted block and the record that used to be first (not
// part of any single card's own height — see `rowGapPx` above), keeps the viewport showing the
// same rows in the same place, with only the arc flash marking that something arrived above it.
//
// The row-height estimate is provisional. If one of those pks later actually mounts (the window
// scrolls up to it) and windowing measures its real height, `pendingTopHeightCompensation` (pk →
// the estimate charged against it) lets the difference between the real and estimated height be
// nudged into scrollTop too — otherwise the top spacer's own height would jump by exactly that
// difference once the real measurement replaces the estimate, and the viewport would shift again.
const pendingTopHeightCompensation = new Map<unknown, number>();
function compensateScrollTop(delta: number) {
  const el = bodyGridRef.value;
  if (el && delta !== 0) el.scrollTop += delta;
}
watch(
  () => props.recentlyAdded?.topArcFlashTick.value,
  () => {
    const pks = props.recentlyAdded?.topInsertedPks.value;
    if (!pks || pks.length === 0) return;
    const estimate = props.estimatedRowHeight!;
    compensateScrollTop(pks.length * (estimate + rowGapPx.value));
    pks.forEach((pk) => pendingTopHeightCompensation.set(pk, estimate));
  },
);

// Fired when a scroll comes within this many px of the end of the list, matching the documented
// `GridEmits.load` contract.
const LOAD_DISTANCE = 200;

// `load` without a scroll (mount, re-render) is emitted only when the records differ from those at the previous `load`:
// a page answered with no records, or a failed one, would otherwise ask again on every render.
let recordsAtLoad: string | null = null;
let userScrolled = false;
function recordsSignature(): string {
  const last = props.records.at(-1);
  return `${props.records.length}:${String(last?.[props.keyField])}`;
}

const onBodyScrollSettle = throttle(() => {
  const el = bodyGridRef.value;
  if (!el) return;

  windowing.recompute();

  if (props.recentlyAdded) {
    const viewportTop = el.scrollTop;
    const viewportBottom = viewportTop + el.clientHeight;
    let start: number | null = null;
    let end: number | null = null;
    el.querySelectorAll<HTMLElement>('.df-grid.card[data-idx]').forEach((anchor) => {
      const anchorTop = anchor.offsetTop;
      const anchorBottom = anchorTop + anchor.offsetHeight;
      if (anchorBottom <= viewportTop || anchorTop >= viewportBottom) return;
      const idx = Number(anchor.dataset.idx);
      if (start === null || idx < start) start = idx;
      if (end === null || idx > end) end = idx;
    });
    if (start !== null && end !== null) props.recentlyAdded.setVisibleRange({ start, end: end + 1 });
  }

  const scrolled = userScrolled;
  userScrolled = false;
  if (!props.loading && el.scrollHeight - el.scrollTop - el.clientHeight <= LOAD_DISTANCE) {
    const signature = recordsSignature();
    if (scrolled || signature !== recordsAtLoad) {
      recordsAtLoad = signature;
      emit('load', 'vertical');
    }
  }
}, 100);
function onBodyScroll() {
  userScrolled = true;
  onBodyScrollSettle();
}

const uSelection = useSelection(props, emit);
const { processMouse } = useGridMouseEvents(
  sortEmitWrapper,
  props,
  sortedRecords,
  sortState,
  headerRef,
  uColumns,
  uSelection,
);

const isSelectionActive = computed(() => {
  const mode = uSelection.selectionMode.value;
  return mode !== null && mode !== 'non-select';
});

const slots = defineSlots<GridSlots>();
const summaryBarShown = computed(() => props.showSummaryBar || props.loading || !props.records.length);
const summaryCellAttrs = computed(() => ({ role: 'cell', 'aria-colspan': uColumns.columns.value.length }));

interface SummarySlotView {
  content: VNode;
  hasCell: boolean;
}
// the summary-bar slot's output of the current render: the slot runs once per render
let summarySlotCache: SummarySlotView | undefined;
onBeforeMount(() => (summarySlotCache = undefined));
onBeforeUpdate(() => (summarySlotCache = undefined));

/** The summary-bar slot's content: a single element root is the summary cell and gets `cellAttrs`. */
function summarySlotView(): SummarySlotView {
  if (summarySlotCache) return summarySlotCache;
  const nodes = slots['summary-bar']?.({ cellAttrs: summaryCellAttrs.value }) ?? [];
  const root = singleElementRoot(nodes);
  summarySlotCache = root
    ? { content: cloneVNode(root, summaryCellAttrs.value), hasCell: true }
    : { content: h(Fragment, nodes), hasCell: false };
  return summarySlotCache;
}

// the summary bar is a row only while it holds a cell: the loading or no-data indicator, or the summary-bar slot's
// single element root; a function, since slots are not reactive
function summaryHasCell(): boolean {
  if (slots['summary-bar']) return summarySlotView().hasCell;
  return props.loading || !props.records.length;
}
function summaryIsRow(): boolean {
  return summaryBarShown.value && summaryHasCell();
}
const headerRowCount = computed(() => (props.showFilterRow ? 2 : 1));
// the record count the status bar shows
const ariaRecordCount = computed(() => {
  if (props.recordCount) return props.recordCount.matching;
  return view.value.filteringLocal ? view.value.shownCount : view.value.loadedCount;
});
const recordRowCount = computed(() => headerRowCount.value + ariaRecordCount.value);
// header rows, records and the summary row; the summary row's aria-rowindex is the last one
function ariaRowCount(): number {
  return recordRowCount.value + (summaryIsRow() ? 1 : 0);
}
// reading order of the table: header row, filter row, body rowgroup, summary row
function ariaOwns(): string {
  return [
    headerRowDomId(domId),
    props.showFilterRow ? filterRowDomId(domId) : null,
    bodyRowGroupDomId(domId),
    summaryIsRow() ? summaryRowDomId(domId) : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Row-anchor classes for the record states tracked by `recentlyAdded`. */
function rowStateClasses(pk: any): Record<string, boolean> | null {
  const states = props.recentlyAdded;
  if (!states) return null;
  return { 'state-adding': states.isPendingAdd(pk), 'state-updated': states.isPendingUpdate(pk) };
}

watch(uColumns.active, () => {
  // Drop the stale widths now; `onUpdated` re-syncs once the body grid has actually
  // re-rendered with the new layout's own `grid-template-columns`.
  templateColumns.value = '';
});
watch(isSelectionActive, async () => {
  await nextTick();
  syncHeaderColumns();
});

// The header is a structurally separate box (its own filter row / status bar stack beneath it),
// so it can't participate in the body grid's own native column auto-sizing. Its columns are kept
// aligned by reading the body grid's own computed `grid-template-columns` (now resolved natively,
// from real row content — no shadow grid involved) and broadcasting it onto the header via a CSS
// variable, exactly the width the body actually settled on. Nothing else needs this treatment:
// gap, font-size and the rest are static design choices a consumer makes once, not data read off
// real content, so a shared selector (`.df-record-grid`, carried by the body grid, the header and
// the filter row alike — see the shared-grid CSS migration guide) already applies them uniformly
// without any JS involved. Column widths are the one property that can't be written as a plain
// CSS value in the first place, because there is no static value to write — only the body grid's
// own native resolution produces one.
function readBodyColumns(): string | null {
  if (!bodyGridRef.value) return null;
  const columnWidths = window.getComputedStyle(bodyGridRef.value).getPropertyValue('grid-template-columns');
  return columnWidths && columnWidths !== 'none' ? columnWidths : null;
}
function syncHeaderColumnsAttempt() {
  const columnWidths = readBodyColumns();
  if (columnWidths) {
    templateColumns.value = `grid-template-columns: ${columnWidths}`;
  } else if (bodyGridRef.value) {
    // readBodyColumns() reads back empty/"none" for the one frame between the body grid existing
    // in the DOM and its own grid-defining stylesheet rule taking effect (the same race
    // checkShadowGridColumns() in shadow-grid.vue retries around) — retrying on the next frame
    // catches it as soon as it resolves, rather than leaving templateColumns, and every consumer
    // depending on it (the header's own remeasure among them), stuck at a stale value.
    requestAnimationFrame(syncHeaderColumnsAttempt);
  }
}
const syncHeaderColumns = throttle(syncHeaderColumnsAttempt, 100);

const vsCompatRef = computed(() => ({ $el: bodyGridRef.value }));
const { amount: excessiveScrollAmount } = useExcessiveScroll(
  containerRef,
  vsCompatRef,
  toRef(props, 'loading'),
  toRef(props, 'excessiveScrollThreshold'),
  (amt) => emit('excessive-scroll', amt),
);
const scrollbarWidth = ref(0);
function measureScrollbarWidth() {
  // The header is a sibling of the body scroller, so it has to reserve the same width for the
  // vertical scrollbar that the scroller reserves - otherwise its columns are wider than the
  // body columns they label. How much that is cannot be declared: classic scrollbars take
  // ~15px, overlay ones take none, and `scrollbar-gutter: stable` is honoured differently
  // between engines on the same platform. So we ask the scroller what it actually reserved.
  const el = bodyGridRef.value;
  if (el) scrollbarWidth.value = el.offsetWidth - el.clientWidth;
}

// The hidden header-measurement clone's rows (see use-row-placement.ts) have zero height, but
// `row-gap` — a consumer-set, per-track value the library cannot know in advance — still applies
// between each of the `rowsPerRecord` reserved tracks and between the last of them and the first
// real row, showing up as blank space above the first row that grows with how many rows a layout
// stacks per record. `bodyGridRef` is shifted up by that total and grown by the same amount
// (`marginTop`/`height` below) so its scrollport clips exactly the reserved block away at rest,
// without losing any scrollable height at the bottom.
const reservedBlockGap = ref(0);
// A single `row-gap` between two adjacent records' cards — used to compensate for the boundary
// gap a top-inserted record introduces against the record that used to be first (see the
// `topArcFlashTick` watcher below). Each card's own offsetHeight already includes the gap(s)
// *within* its own `rowsPerRecord` span (its grid area, per the CSS Grid spec, extends across
// those internal gaps), so only this one boundary gap per inserted record is otherwise uncounted.
const rowGapPx = ref(0);
function measureReservedBlockGap() {
  const el = bodyGridRef.value;
  if (!el) return;
  const rowGap = Number.parseFloat(window.getComputedStyle(el).rowGap);
  rowGapPx.value = Number.isFinite(rowGap) ? rowGap : 0;
  reservedBlockGap.value = rowGapPx.value * uColumns.rowsPerRecord.value;
}
const bodyGridStyle = computed(() =>
  reservedBlockGap.value > 0
    ? { marginTop: `-${reservedBlockGap.value}px`, height: `calc(100% + ${reservedBlockGap.value}px)` }
    : undefined,
);

// Set once a zero-height body scroller has already triggered the warning below, so a container
// that stays stuck at zero height doesn't spam the console on every subsequent resize entry;
// cleared on recovery so a later regression warns again.
let warnedZeroHeight = false;
let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  measureScrollbarWidth();
  measureReservedBlockGap();
  syncHeaderColumns();
  onBodyScrollSettle();
  bodyGridRef.value?.addEventListener('scroll', onBodyScroll, { passive: true });
  resizeObserver = new ResizeObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target === bodyGridRef.value) {
        // `.df-grid-body`'s `min-height: 0` deliberately drops the body scroller's content size
        // out of its own auto-height computation, so a container with no ancestor-supplied
        // height resolves the whole chain down to a real, persistent 0 here — not a transient
        // pre-layout reading. That is exactly what leaves virtual scrolling with no viewport to
        // measure rows against (see useGridWindowing's own `clientHeight <= 0` fallback).
        if (entry.contentRect.height <= 0) {
          if (!warnedZeroHeight) {
            warnedZeroHeight = true;
            console.warn(
              '[df-grid] <df-grid> has no measurable height. Give it (or an ancestor) a definite ' +
                'height — a fixed height, or a flex/grid item sized to fill available space — ' +
                'otherwise virtual scrolling has no viewport to size and window rows against.',
            );
          }
        } else {
          warnedZeroHeight = false;
        }
        return;
      }
      const { width } = entry.contentRect;
      containerWidth.value = width;
      measureScrollbarWidth();
      syncHeaderColumns();
      selectResponsiveLayout(width);
    });
  });
  resizeObserver.observe(containerRef.value!);
  resizeObserver.observe(bodyGridRef.value!);
  rowResizeObserver = new ResizeObserver((entries) => {
    entries.forEach((entry) => {
      const key = rowElementKeys.get(entry.target);
      if (key === undefined) return;
      const measured = (entry.target as HTMLElement).offsetHeight;
      windowing.setMeasured(key, measured);
      const chargedEstimate = pendingTopHeightCompensation.get(key);
      if (chargedEstimate !== undefined) {
        compensateScrollTop(measured - chargedEstimate);
        pendingTopHeightCompensation.delete(key);
      }
    });
  });
  observedRowElements.forEach((el) => rowResizeObserver!.observe(el));
});
onUnmounted(() => {
  resizeObserver?.disconnect();
  rowResizeObserver?.disconnect();
  bodyGridRef.value?.removeEventListener('scroll', onBodyScroll);
  // Cancel pending trailing-edge invocations — without this, a throttle window open at unmount
  // time fires later against a detached bodyGridRef for no purpose.
  syncHeaderColumns.cancel();
  onBodyScrollSettle.cancel();
});
onUpdated(() => {
  // Rows arriving or leaving can make the body scrollbar appear or disappear without the
  // container ever resizing, and can change the body grid's own native column widths.
  measureScrollbarWidth();
  // A responsive layout switch changes rowsPerRecord (and can change the consumer's own gap for
  // that layout), both of which feed the reserved-block compensation above.
  measureReservedBlockGap();
  onBodyScrollSettle();
  syncHeaderColumns();
});

const columnRendererOptionsInternal = computed(() =>
  uColumns.columns.value.map((column) => {
    const opt: CellOptionsInternal = (column.rendererOptions ?? { nullHandler: 'null-null' }) as CellOptionsInternal;
    opt[gridIdOption] = gridId;
    opt[columnNameOption] = column.fieldName;
    opt[columnIdOption] = Symbol('grid-column');

    gridColumnCreate(gridId, column.renderer as keyof RendererOptionsMap, opt);
    return { ...column, rendererOptions: opt };
  }),
);

onUnmounted(() => gridDestroy(gridId));

defineExpose({
  // Forces the header's column widths to be re-read off the body grid's own native sizing, for
  // layout changes the ResizeObserver has no way to see on its own — e.g. a column's content
  // changing width without the container itself resizing. The returned promise resolves once the
  // new widths have actually reached the header, not merely once they were read:
  // `syncHeaderColumns` is throttled against the flood of updates a resize produces, so an
  // explicit, one-off request flushes it instead of leaving the caller to guess how long the
  // throttle window has left to run.
  reMeasure: async () => {
    await nextTick();
    syncHeaderColumns();
    syncHeaderColumns.flush();
    await nextTick();
  },
  // Measures every responsive layout's width again from the records sampled now, then selects the layout that fits —
  // for content changes the sample-size check cannot see, e.g. records replaced by wider ones of the same count. The
  // returned promise resolves once every layout has been measured and the layout selection has run.
  reMeasureLayouts: async () => {
    const measured = new Promise<void>((resolve) => {
      layoutMeasurementWaiters.push(resolve);
    });
    measureLayoutsAgain(uColumns.builtColumns.value.map((c) => c.name));
    settleLayoutMeasurementWaiters();
    await measured;
    await nextTick();
  },
});
</script>

<style>
.df-grid.container {
  /*
   * The containing block for the secondary (per-alternate-layout) shadow grids, which are
   * `position: absolute; left: 0; right: 0` and direct children of this element. Without this
   * they stretch to whatever ancestor happens to be positioned - in a Vuetify app that is
   * `.v-application__wrap`, the full page width - and the widths they measure would then be
   * wrong for the container they're actually meant to describe.
   */
  position: relative;
  /*
   * The only horizontal scroller: a grid wider than the container scrolls as a whole, so the
   * header stays above its body columns. The header and the body are never narrower than their
   * columns can shrink to.
   */
  overflow-x: auto;
  overflow-y: hidden;
}
.df-grid.container > .df-grid.header-container,
.df-grid.container > .df-grid-body {
  min-width: min-content;
}
.df-grid-toolbar,
.df-grid-footer {
  display: flex;
  justify-content: space-between;
}
.df-grid-toolbar-start,
.df-grid-toolbar-end {
  display: flex;
  align-items: center;
  gap: 0.5em;
}
.df-grid-body {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  overflow: hidden;
}
.df-grid-body .body-grid {
  /*
   * `flex: 1 1 auto` (not `height: 100%` alone) so the summary bar below — a flex sibling, not an
   * absolutely-positioned overlay — gets its own real share of `.df-grid-body`'s height instead
   * of this grid claiming all of it and pushing the summary bar past the clipped (`overflow:
   * hidden`) bottom edge, invisible in every state (loading, no-data, or a consumer's own
   * populated `showSummaryBar` content) that shows it. `height: 100%` is kept as the flex-basis
   * (via `auto`) for exactly the same sizing this had before a summary bar needed the room.
   */
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  overflow-x: hidden;
  overflow-y: scroll;
  /* Containing block for the row-anchor's `position: absolute`, keeping its grid-area based
     sizing resolved against this grid specifically rather than a further-up positioned ancestor.
     `isolation: isolate` scopes its own negative `z-index` (see that rule) to comparing against
     this grid's own children only, not bleeding into stacking decisions further up the page. */
  position: relative;
  isolation: isolate;
  /*
   * Windowing changes the top/bottom spacers' height as rows scroll in and out and get their
   * real height measured — exactly the kind of content-size change CSS scroll anchoring exists
   * to compensate for by nudging `scrollTop` to keep the same visual content in place. Fighting
   * an anchor adjustment on every recompute against a user actively scrolling can leave the
   * browser's own idea of the scroll position stuck for several wheel ticks in a row: `scrollTop`
   * stops advancing even though input keeps arriving, which starves `recompute()` of the signal
   * it needs to keep the mounted window under the viewport, and rows scrolled into view render
   * as empty until a later event finally gets through. Anchoring has nothing correct to preserve
   * here — the spacers are already deliberately reserving the un-mounted rows' space — so this
   * turns it off rather than let it fight windowing's own bookkeeping.
   */
  overflow-anchor: none;
  /*
   * The scroller has a definite height (its own `height: 100%`/`calc()` above) so its `auto`-sized
   * row tracks are subject to `align-content`'s default `stretch`: whenever mounted rows don't add
   * up to the full height — too few records, or a container taller than its content needs — the
   * browser grows every row track by an equal share of the leftover space instead of leaving it
   * below the last row, inflating every row well past its actual content height. `start` leaves
   * that leftover space where it belongs, at the bottom, and can be overridden per consumer the
   * same as any other declaration on this selector.
   */
  align-content: start;
}
.df-summary-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  padding: 1em;
}
/* No records means there's nothing else in the body to anchor to, so this renders where a row
   would — right below the header — rather than at the bottom, its default position (a flex
   sibling after `.body-grid`, a footer below the rows). Keyed on record count, not `loading`:
   loading a further page of an already-populated grid keeps the default order, staying at the
   bottom where the new rows are about to arrive rather than jumping to the top while in flight. */
.df-summary-bar-empty {
  order: -1;
}
.df-summary-loading,
.df-summary-no-data {
  display: flex;
  align-items: center;
  gap: 0.5em;
  font-size: 2.5em;
  opacity: 0.7;
}
@keyframes df-grid-spin {
  to {
    transform: rotate(360deg);
  }
}
.df-summary-spin {
  animation: df-grid-spin 1s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .df-summary-spin {
    animation: none;
  }
}
.df-grid.container .df-grid.card.header,
.df-grid.container .df-grid.card.filter-row {
  /*
   * `display: grid` here is a defensive baseline, not the only place it's declared — consumer CSS
   * targeting `.df-record-grid` (carried by the body grid, the header and the filter row alike)
   * is expected to set it too, along with every other structural property (gap, font-size, the
   * layout's own base track list) that has one correct value shared by all three and no reason to
   * involve JS. Column widths are the sole exception: unlike gap or font-size they are not a
   * static design choice a consumer can just declare, only the body grid's own native resolution
   * of real content produces a value — so that, and only that, still has to be measured off the
   * body grid and copied across as a resolved pixel list, `!important` so it wins regardless of
   * what static fallback `.df-record-grid` gave the header before this ran.
   */
  display: grid;
  /*noinspection CssUnresolvedCustomProperty*/
  grid-template-columns: var(--grid-template-columns) !important;
}
.df-grid.container .body-grid .df-grid.card {
  /*
   * The row-anchor: an otherwise-empty box giving each record something to style (zebra
   * background, border, selection highlight) and something for click handling to `.closest()`
   * onto, now that a record's cells are direct items of the shared body grid rather than being
   * wrapped in their own per-row grid. `--row-base`/`--rows-per-record` are published per record
   * (see use-row-placement.ts) on an ancestor `display:contents` wrapper and inherited here.
   *
   * `position: absolute` (with `inset: 0` to fill the resulting grid area, and the grid itself as
   * containing block via its own `position: relative`) keeps this element out of the grid's
   * normal-flow auto-placement bookkeeping entirely, spanning `1 / -1` still by grid line. A
   * normal-flow item with that same full-row span would otherwise occupy every column of its row
   * for placement purposes, leaving no free cell for a consumer's own cells to auto-place their
   * `grid-column` into — a layout that relies on column auto-placement (rather than declaring
   * `grid-column` on every cell itself) would have every cell overflow into newly-created implicit
   * columns instead of the intended track list. `inset: 0` (not `align-self`/`justify-self`, which
   * do not apply to absolutely positioned boxes) is what makes it fill that area regardless of
   * whatever `align-items`/`justify-items` a consumer sets on `.df-record-grid` to center cell
   * content. `z-index`/`isolation` (below/on the grid container) apply to grid items even when
   * `position` is `static`, so they keep this box painted (and hit-tested) behind its cell siblings
   * regardless of `--card-position`; without them, this otherwise-empty box would sit on top of
   * real cell content and intercept clicks meant for it (a button rendered inside a cell, say).
   *
   * `--card-position` lets a layout that gives every cell an explicit `grid-column` as well as
   * `grid-row` opt out of `absolute` (`--card-position: static` or `relative`, set on any ancestor)
   * to get a real, in-flow box back — padding and margin on `.df-grid.card` then do something
   * (though padding grows the row's own track rather than insetting cell content, since this is
   * still a sibling of the cells, not their container). A layout with even one auto-placed
   * `grid-column` must not do this: an in-flow box spanning the full row still occupies every
   * column of it for auto-placement purposes, the same collision `absolute` exists to avoid.
   */
  position: var(--card-position, absolute);
  inset: 0;
  z-index: -1;
  grid-column: 1 / -1;
  grid-row: calc(var(--row-base) + 1) / span var(--rows-per-record);
}
.df-grid.cell {
  /* Default row 1: covers single-row layouts unwritten; a multi-row layout overrides per field. */
  grid-row: calc(var(--row-base) + 1);
}
.df-grid.container .body-grid .df-unanchored .df-grid.cell {
  /*
   * The hidden header-measurement clone's own cells (see the `df-unanchored` wrapper above) sit
   * in rows permanently reserved for them (see `topSpacerRowOffset` in the script block), so a
   * real record's cells sharing a row-base with them never happens. Collapsing the vertical box
   * model keeps those reserved rows at zero height, so they open no gap above the first real row.
   * The horizontal padding and border stay: each cell's width contributes to column sizing, and
   * without them the columns come out narrower than the visible header cells.
   */
  height: 0 !important;
  padding-block: 0 !important;
  border-block-width: 0 !important;
  overflow: hidden;
}
.df-grid-row-spacer {
  /*
   * Stands in for windowed-out records so the grid's own scrollHeight reflects the estimated
   * true total height. Not interactive, and deliberately undecorated — this is a layout device,
   * not something a consumer's `.df-grid.card`-targeting CSS should touch.
   */
  pointer-events: none;
  background: transparent;
}
.df-grid.cell.has-pre-post {
  display: flex;
  align-items: center;
}
.df-grid.cell.has-pre-post > .pre {
  flex: 0 0 auto;
  align-content: center;
}
.df-grid.cell.has-pre-post > .content {
  flex: 1 1 auto;
  min-width: 0;
  align-content: center;
}
.df-grid.cell.has-pre-post > .post {
  flex: 0 0 auto;
  align-content: center;
}
</style>
