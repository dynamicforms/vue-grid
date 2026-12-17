# Incoming Records Indicator

Demonstrates the `useRecentlyAdded` composable and the arc overlay for notifying users of newly arrived records, and
the `state-updated` class for records that just changed.

## How it works

**`useRecentlyAdded(records, keyField)`** returns a composable instance you pass to `<DfGrid :recently-added="...">`.

When you call `addRecentlyAdded(pks, timeout?)`:

- Each pk is added to the recently-added list with a timestamp.
- The grid applies the `state-adding` CSS class to rows whose pk is in the list.
- If any pk maps to a row **above** the current viewport, a flash arc appears at the **top** of the body.
- If any pk maps to a row **below** the current viewport, a flash arc appears at the **bottom**.
- A pk whose record is not in `records` yet (e.g. a push announces a record the app then fetches) is judged when the
  record arrives, if the pk is still in the list then, against the viewport at that moment.
- Each pk is removed from the list `timeout` ms (default 250) after its latest add. Adding a pk that is still in the
  list restarts its timeout and its `timeSinceAdded`.

When you call `addRecentlyUpdated(pks, timeout?)`:

- Each pk is added to the recently-updated list.
- The grid applies the `state-updated` CSS class to rows whose pk is in the list.
- Each pk is removed from the list `timeout` ms (default 250) after its latest update. Updating a pk that is still in
  the list restarts its timeout; the class stays on the row in between, so a CSS animation on `.state-updated` does
  not start again.
- No arc flashes and `isAdding` is not raised.

When you call `markChanges(before, after, { keyField?, timeout?, equals? })` with the records before and after a
change (a save, an applied push, a reload):

- Each record of `after` whose key is not in `before` goes to the recently-added list, as with `addRecentlyAdded`
  (arc flashes and `isAdding` included).
- Each record of `after` that differs from the record with its key in `before` goes to the recently-updated list, as
  with `addRecentlyUpdated`.
- Records that are equal in both, and records missing from `after`, mark nothing. A change that leaves the records as
  they were (e.g. the echo of the user's own save, already applied) marks no row.
- `before` is a snapshot the change leaves untouched: a new array with new records in `after`. A change that mutates
  the same array or the same record objects in place makes `before` equal to `after` and marks nothing.
- `keyField` defaults to the composable's `keyField`, `timeout` to 250 ms. `equals(before, after)` returns true for an
  unchanged record; the default compares the `JSON.stringify()` output of the two records, so it sees changes in nested
  values and treats records whose keys are in a different order as changed.

```typescript
const before = records.value;
records.value = await api.list();
recentlyAdded.markChanges(before, records.value, { timeout: 900 });
```

The arc flashes at `incomingArcMaxOpacity` (default 1) on the first trigger and then fades linearly to zero over
800 ms. If triggered again within 1.5 s, each successive flash starts a further 15 % of `incomingArcMaxOpacity` lower
than the one before, down to a floor of 0.15 × `incomingArcMaxOpacity`.

## Row animation

Apply a CSS animation to `.df-grid.card.state-adding` — the row-anchor element, not a wrapper
around the cells (see [Card layout CSS](/reference/df-grid#card-layout-css)). The example below
scales the card open and follows with a brightness wink; neither a transform nor a filter changes
the element's layout box, so it doesn't perturb the row's own height.

```css
@keyframes df-row-scale-in {
  from { transform: scaleY(0); opacity: 0.3; }
  to   { transform: scaleY(1); opacity: 1;   }
}
@keyframes df-row-wink {
  0%, 100% { filter: brightness(1);   }
  50%      { filter: brightness(2.2); }
}
.df-grid.card.state-adding {
  transform-origin: center center;
  animation:
    df-row-scale-in 0.25s ease-out,
    df-row-wink     0.4s  0.25s ease-in-out both;
}
```

Style `.df-grid.card.state-updated` the same way to mark a changed row, for example with a short outline flash:

```css
@keyframes df-row-updated {
  0%, 100% { box-shadow: inset 0 0 0 0 transparent; }
  30%      { box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary)); }
}
.df-grid.card.state-updated {
  animation: df-row-updated 0.6s ease-in-out;
}
```

## API

```typescript
// records must be a Ref to the array the grid renders; wrap a reactive array with ref().
const recentlyAdded = useRecentlyAdded(records, 'id')

// Add pks. timeout (ms) controls how long the class stays on the row.
recentlyAdded.addRecentlyAdded([1, 2, 3], 600)

// Reactive: true while pk is in the list — use in rowClass or a custom #item slot.
recentlyAdded.isPendingAdd(pk)

// Reactive (rAF-ticked): ms elapsed since pk was added, or null if not pending.
// Use when you need a JS animation keyed to exact elapsed time.
recentlyAdded.timeSinceAdded(pk)

// Add pks of records that changed. timeout (ms) controls how long state-updated stays on the row.
recentlyAdded.addRecentlyUpdated([4], 600)

// Reactive: true while pk is in the recently-updated list.
recentlyAdded.isPendingUpdate(pk)

// Compare records before and after a change: new keys → added, changed records → updated.
recentlyAdded.markChanges(before, after, { keyField: 'id', timeout: 600, equals: (a, b) => a.version === b.version })

// The row index range the grid currently shows; start is inclusive, end exclusive.
// The grid keeps it up to date and the arc detection compares new rows against it.
recentlyAdded.visibleRange.value

// Fire a flash yourself when your insertion logic knows more than the automatic detection.
recentlyAdded.triggerTopArc()
recentlyAdded.triggerBottomArc()

// True for 300 ms after each addRecentlyAdded call, and after a record it listed arrives later
// (while still listed). While it is true the grid ignores click,
// double-click and long-press, so a row arriving under the finger cannot be mis-clicked.
// Scrolling, wheel, swipe and pinch are unaffected.
recentlyAdded.isAdding.value
```

Pass the instance to the grid:

```html
<df-grid :recently-added="recentlyAdded" :incoming-arc-max-opacity="0.8" .../>
```

### Arc slot override

Replace the default arc with your own content via named slots:

```html
<df-grid :recently-added="recentlyAdded">
  <template #incoming-arc-top>
    <div class="my-custom-top-indicator">↑ New records above</div>
  </template>
  <template #incoming-arc-bottom>
    <div class="my-custom-bottom-indicator">↓ New records below</div>
  </template>
</df-grid>
```

## Live demo

Scroll the grid to the middle, then press **Add at top** or **Add at bottom** to see the arc
flash without row animation. **Add in visible range** inserts a record inside the viewport, where
the row animation plays and no arc fires. **Add random** and **Start auto-add** mix both effects. **Update in visible
range** changes the rating of a record on screen and marks it with `state-updated`.

<table-incoming/>

<script setup>
import TableIncoming from '../components/table-incoming.vue';
</script>
