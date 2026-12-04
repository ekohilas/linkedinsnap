import { createSignal, onCleanup, type JSX } from 'solid-js';
import { TrashIcon } from './icons';
import './SwipeToDelete.css';

/** How far a drag must go to delete, as a share of the row's width. */
const DELETE_FRACTION = 0.4;
/** A flick this fast deletes even when it's short, in px per ms. */
const FLICK_SPEED = 0.5;
/** Movement before a press is treated as a swipe or a scroll, in px. */
const SLOP = 10;
/** Matches the transitions in SwipeToDelete.css. */
const SLIDE_MS = 200;
const COLLAPSE_MS = 200;

type Phase = 'idle' | 'dragging' | 'settling' | 'leaving' | 'collapsing';

interface SwipeToDeleteProps {
  onDelete: () => void;
  class?: string;
  children: JSX.Element;
}

/**
 * Lets a row be dragged sideways, either way, to delete it. A long enough drag
 * or a quick flick slides the row away and closes the gap; anything less
 * springs it back. Vertical drags are left to the page so it still scrolls.
 */
export function SwipeToDelete(props: SwipeToDeleteProps) {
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
    const far = Math.abs(dx) > row.offsetWidth * DELETE_FRACTION;
    const flicked =
      Math.abs(velocity) > FLICK_SPEED && Math.sign(velocity) === Math.sign(dx);
    if (dx !== 0 && (far || flicked)) dismiss(Math.sign(dx));
    else settle();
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
        classList={{ 'swipe-action--end': offset() < 0 }}
        style={{ opacity: phase() === 'idle' ? 0 : 1 }}
        aria-hidden="true"
      >
        <TrashIcon />
        <span>Delete</span>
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
