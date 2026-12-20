// A column of rows that can be reordered by dragging a handle.
//
// NitroUI has no reorder component, and the native List recycles its cells, so
// this is built from plain views: a pan recognizer on each row's handle, a
// translation on the row being dragged, and translations on the rows it
// passes. It goes inside a Scroll (or any column), not a List.
//
// How a drag runs:
// - Pan begins: every row is measured once. The dragged row is raised with a
//   z translation, which is the only z-order control a view has.
// - Pan changes: the row follows the finger, kept inside the run of rows it
//   may land among. Each row it passes slides one row-height the other way.
// - Pan ends: the row slides into its slot, then `onReorder` is called with
//   the list as it now reads. The translations stay until the parent renders
//   that order, so nothing jumps back in between.
//
// Limits:
// - The list does not scroll while a row is held: a scroll view reports no
//   offset and cannot be scrolled from JavaScript. A row can be dropped,
//   the list scrolled, and the row picked up again.
// - Dragging starts from the handle only. A recognizer reports no touch
//   location, and a long press cannot hand over to a pan on iOS.

import {
  AnimationCurve,
  GestureRecognizerState,
  PanGestureRecognizer,
  View,
  type ViewRef,
} from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'

import { hapticLight, hapticSelection } from '@/lib/haptics'

/** Spread onto the view that drags the row: `<View {...handle}>`. */
export type DragHandle = { gestureRecognizers: PanGestureRecognizer[] }

/** `data` is the list with the row already in its new place. */
export type ReorderEvent<T> = { data: T[]; from: number; to: number }

type Frame = { y: number; height: number }

type Drag = {
  key: string
  from: number
  to: number
  /** First and last index the row may land on. */
  min: number
  max: number
  keys: string[]
  frames: Frame[]
  /** The offset each other row currently sits at. */
  shifts: number[]
}

/** How long a passed row takes to slide out of the way, and a dropped row to settle. */
const SLIDE = 0.16
/** How long the rows hold their dragged positions waiting for the parent to render the new order. */
const SETTLE_TIMEOUT = 800
const LIFT_SCALE = 1.02

type Controller = {
  pan: (key: string, gesture: PanGestureRecognizer) => void
}

export function DragList<T>({
  items,
  keyOf,
  canDrag,
  canPass,
  renderRow,
  onReorder,
}: {
  items: T[]
  keyOf: (item: T) => string
  /** Rows that cannot be dragged. By default a drag also cannot pass them. */
  canDrag?: (item: T) => boolean
  /**
   * Rows a drag may pass even when they cannot be dragged, such as calendar
   * meetings. Defaults to `canDrag`.
   */
  canPass?: (item: T) => boolean
  /** `handle` is undefined on a row that cannot be dragged. */
  renderRow: (item: T, handle: DragHandle | undefined, index: number) => ReactNode
  onReorder: (event: ReorderEvent<T>) => void
}) {
  const container = useRef<ViewRef | null>(null)
  const rows = useRef(new Map<string, ViewRef>())
  const drag = useRef<Drag | null>(null)
  // Set between a drop and the render that shows its order.
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A drop whose order has not been reported yet.
  const pending = useRef<{ from: number; to: number; keys: string[] } | null>(null)
  const latest = useRef({ items, keyOf, canDrag, canPass, onReorder })
  latest.current = { items, keyOf, canDrag, canPass, onReorder }

  const order = items.map(keyOf).join('\n')

  function rest(key: string, animated: boolean) {
    const row = rows.current.get(key)
    if (!row) return
    const apply = () => {
      row.setTranslation(0, 0, 0)
      row.setScale(1, 1, 1)
    }
    if (animated) row.animate(SLIDE, AnimationCurve.EaseOut, apply).startAnimation()
    else apply()
  }

  /** Hands the pending drop to the parent. False when there is none, or the list changed under it. */
  function report() {
    const drop = pending.current
    pending.current = null
    if (drop === null) return false
    const current = latest.current
    if (current.items.map(current.keyOf).join('\n') !== drop.keys.join('\n')) return false
    const data = [...current.items]
    const [moved] = data.splice(drop.from, 1)
    if (moved === undefined) return false
    data.splice(drop.to, 0, moved)
    current.onReorder({ data, from: drop.from, to: drop.to })
    return true
  }

  function restAll(animated: boolean) {
    if (settling.current !== null) clearTimeout(settling.current)
    settling.current = null
    pending.current = null
    drag.current = null
    for (const key of rows.current.keys()) rest(key, animated)
  }

  // The parent rendered a new order (the drop's, or someone else's change):
  // the rows are laid out where they belong, so every offset goes.
  useLayoutEffect(() => {
    restAll(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order])

  // Unmounted while a dropped row is still landing (the screen left reorder
  // mode straight after the drop): report it now, or the drop would be lost.
  useEffect(
    () => () => {
      if (settling.current !== null) clearTimeout(settling.current)
      settling.current = null
      report()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const controller = useRef<Controller>({ pan: () => {} })
  controller.current.pan = (key, gesture) => {
    const state = gesture.state

    if (state === GestureRecognizerState.Began) {
      if (drag.current !== null || settling.current !== null) return
      const current = latest.current
      const keys = current.items.map(current.keyOf)
      const from = keys.indexOf(key)
      if (from < 0) return
      const frames: Frame[] = []
      for (const rowKey of keys) {
        const row = rows.current.get(rowKey)
        if (!row) return
        const frame = row.getFrame()
        frames.push({ y: frame.y, height: frame.height })
      }
      const passable = (index: number) => {
        const item = current.items[index]
        if (item === undefined) return false
        if (current.canPass) return current.canPass(item)
        return current.canDrag?.(item) ?? true
      }
      let min = from
      while (min > 0 && passable(min - 1)) min -= 1
      let max = from
      while (max < keys.length - 1 && passable(max + 1)) max += 1
      drag.current = { key, from, to: from, min, max, keys, frames, shifts: keys.map(() => 0) }
      const row = rows.current.get(key)
      row?.setScale(LIFT_SCALE, LIFT_SCALE, 1)
      row?.setTranslation(0, 0, 1)
      hapticLight()
      return
    }

    const active = drag.current
    if (active === null || active.key !== key) return
    const row = rows.current.get(key)
    const own = active.frames[active.from]
    if (!row || !own) return

    if (state === GestureRecognizerState.Changed || state === GestureRecognizerState.Ended) {
      const first = active.frames[active.min]
      const last = active.frames[active.max]
      if (!first || !last) return
      const parent = container.current
      const raw = parent ? gesture.translation(parent).y : 0
      const dy = Math.min(Math.max(raw, first.y - own.y), last.y + last.height - (own.y + own.height))

      // The slot the row is over: it takes a neighbour's place once its
      // leading edge is past that neighbour's middle.
      let to = active.from
      if (dy > 0) {
        const bottom = own.y + own.height + dy
        for (let index = active.from + 1; index <= active.max; index += 1) {
          const frame = active.frames[index]
          if (!frame || bottom <= frame.y + frame.height / 2) break
          to = index
        }
      } else if (dy < 0) {
        const top = own.y + dy
        for (let index = active.from - 1; index >= active.min; index -= 1) {
          const frame = active.frames[index]
          if (!frame || top >= frame.y + frame.height / 2) break
          to = index
        }
      }

      if (to !== active.to) {
        active.to = to
        if (state === GestureRecognizerState.Changed) hapticSelection()
        for (let index = active.min; index <= active.max; index += 1) {
          if (index === active.from) continue
          const shift =
            index > active.from && index <= to ? -own.height : index < active.from && index >= to ? own.height : 0
          if (shift === active.shifts[index]) continue
          active.shifts[index] = shift
          const other = rows.current.get(active.keys[index] ?? '')
          other?.animate(SLIDE, AnimationCurve.EaseOut, () => other.setTranslation(0, shift, 0)).startAnimation()
        }
      }

      if (state === GestureRecognizerState.Changed) {
        row.setTranslation(0, dy, 1)
        return
      }

      // Dropped. Where the slot is: past every row that moved aside.
      let slot = 0
      for (let index = active.from + 1; index <= to; index += 1) slot += active.frames[index]?.height ?? 0
      for (let index = to; index < active.from; index += 1) slot -= active.frames[index]?.height ?? 0
      row
        .animate(SLIDE, AnimationCurve.EaseOut, () => {
          row.setTranslation(0, slot, 1)
          row.setScale(1, 1, 1)
        })
        .startAnimation()
      drag.current = null
      const { from } = active
      pending.current = to === from ? null : { from, to, keys: active.keys }
      // Once the row has landed, report the order. The offsets stay until the
      // parent renders it; if it never does, they are let go.
      settling.current = setTimeout(() => {
        if (pending.current === null) {
          restAll(false)
          return
        }
        settling.current = setTimeout(() => restAll(true), SETTLE_TIMEOUT)
        if (!report()) restAll(true)
      }, SLIDE * 1000 + 20)
      return
    }

    if (state === GestureRecognizerState.Cancelled || state === GestureRecognizerState.Failed) {
      restAll(true)
    }
  }

  return (
    <View ref={container}>
      {items.map((item, index) => {
        const key = keyOf(item)
        return (
          <DragRow
            key={key}
            id={key}
            draggable={canDrag?.(item) ?? true}
            rows={rows.current}
            controller={controller.current}
          >
            {(handle) => renderRow(item, handle, index)}
          </DragRow>
        )
      })}
    </View>
  )
}

function DragRow({
  id,
  draggable,
  rows,
  controller,
  children,
}: {
  id: string
  draggable: boolean
  rows: Map<string, ViewRef>
  controller: Controller
  children: (handle: DragHandle | undefined) => ReactNode
}) {
  const handle = useMemo<DragHandle>(() => {
    const pan = new PanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.onPan = (gesture) => controller.pan(id, gesture)
    return { gestureRecognizers: [pan] }
  }, [controller, id])

  return (
    <View
      ref={(view) => {
        if (view) rows.set(id, view)
        else rows.delete(id)
      }}
    >
      {children(draggable ? handle : undefined)}
    </View>
  )
}
