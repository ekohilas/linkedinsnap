import { createSignal, onCleanup, Show, type JSX } from 'solid-js';
import { SaveIcon, TrashIcon } from './icons';
import './SwipeActions.css';

/** How far a drag must go to act, as a share of the row's width. */
const ACTION_FRACTION = 0.4;
/** A flick this fast acts even when it's short, in px per ms. */
const FLICK_SPEED = 0.5;
/** Movement before a press is treated as a swipe or a scroll, in px. */
const SLOP = 10;
/** Matches the transitions in SwipeActions.css. */
const SLIDE_MS = 200;
const COLLAPSE_MS = 200;

type Phase = 'idle' | 'dragging' | 'settling' | 'leaving' | 'collapsing';

interface SwipeActionsProps {
  /** Swiped right. Called inside the gesture, so it may open the share sheet. */
  onSave: () => void;
  /** Swiped left, once the row has slid away and closed up. */
  onDelete: () => void;
  class?: string;
  children: JSX.Element;
}

/**
 * Lets a row be dragged sideways: right to save it, left to delete it. A long
 * enough drag or a quick flick acts; anything less springs back. Saving springs
 * the row back too, while deleting slides it away and closes the gap. Vertical
 * drags are left to the page so it still scrolls.
 */
export function SwipeActions(props: SwipeActionsProps) {
  let row!: HTMLDivElement;
  const [phase, setPhase] = createSignal<Phase>('idle');
  const [offset, setOffset] = createSignal(0);
  const [height, setHeight] = createSignal<number>();

  let press: { id: number; x: number; y: number } | undefined;
  let axis: 'x' | 'y' | undefined;
  let sample = { x: 0, t: 0 };
  let velocity = 0;
  // A swipe ends with a click on whatever was under the finger; swallow it so
  // swiping a photo doesn't also open the share sheet.
  let swallowClick = false;

  const timers: number[] = [];
  const after = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  onCleanup(() => timers.forEach(clearTimeout));

  const settle = () => {
    setPhase('settling');
    setOffset(0);
    after(SLIDE_MS, () => phase() === 'settling' && setPhase('idle'));
  };

  const dismiss = (direction: number) => {
    setPhase('leaving');
    setOffset(direction * row.offsetWidth);
    after(SLIDE_MS, () => {
      // Pin the height so it has something to shrink from.
      setHeight(row.offsetHeight);
      // Read layout so the pinned height applies before collapsing starts.
      // oxlint-disable-next-line typescript/no-meaningless-void-operator
      void row.offsetHeight;
      setPhase('collapsing');
      after(COLLAPSE_MS, () => props.onDelete());
    });
  };

  const onPointerDown = (e: PointerEvent) => {
    if (phase() !== 'idle' && phase() !== 'settling') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    axis = undefined;
    sample = { x: e.clientX, t: e.timeStamp };
    velocity = 0;
    swallowClick = false;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;

    if (!axis) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'y') return;
      row.setPointerCapture(e.pointerId);
      setPhase('dragging');
      swallowClick = true;
    }
    if (axis !== 'x') return;

    e.preventDefault();
    const dt = e.timeStamp - sample.t;
    if (dt > 0) velocity = (e.clientX - sample.x) / dt;
    sample = { x: e.clientX, t: e.timeStamp };
    setOffset(dx);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    press = undefined;
    if (axis !== 'x') return;

    // A flick that stopped before the finger lifted is just a drag.
    if (e.timeStamp - sample.t > 100) velocity = 0;
    const dx = offset();
    const far = Math.abs(dx) > row.offsetWidth * ACTION_FRACTION;
    const flicked =
      Math.abs(velocity) > FLICK_SPEED && Math.sign(velocity) === Math.sign(dx);
    if (dx < 0 && (far || flicked)) return dismiss(-1);
    settle();
    // The share sheet needs a user gesture, so open it while this one lasts
    // rather than after the row has sprung back.
    if (dx > 0 && (far || flicked)) props.onSave();
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    press = undefined;
    if (axis === 'x') settle();
  };

  const onClickCapture = (e: MouseEvent) => {
    if (!swallowClick && phase() === 'idle') return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  };

  const rowStyle = () => {
    if (phase() === 'collapsing') return { height: '0px' };
    const h = height();
    return h === undefined ? {} : { height: `${h}px` };
  };

  return (
    <div
      ref={(el) => {
        row = el;
        el.addEventListener('click', onClickCapture, true);
      }}
      class={`swipe-row ${props.class ?? ''}`}
      classList={{ 'swipe-row--collapsing': phase() === 'collapsing' }}
      style={rowStyle()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div
        class="swipe-action"
        classList={{
          'swipe-action--save': offset() > 0,
          'swipe-action--delete': offset() < 0,
        }}
        style={{ opacity: phase() === 'idle' ? 0 : 1 }}
        aria-hidden="true"
      >
        <Show
          when={offset() > 0}
          fallback={
            <>
              <TrashIcon />
              <span>Delete</span>
            </>
          }
        >
          <SaveIcon />
          <span>Save</span>
        </Show>
      </div>
      <div
        class="swipe-content"
        classList={{ 'swipe-content--dragging': phase() === 'dragging' }}
        style={{ transform: offset() ? `translateX(${offset()}px)` : undefined }}
      >
        {props.children}
      </div>
    </div>
  );
}
