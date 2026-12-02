import { useCallback, useEffect, useMemo, useRef } from 'react';
import { getSetting, setSetting } from '../core/settings.js';

const MARGIN = 8; // the widget always keeps this far from every window edge
const DEFAULT = { left: 16, bottom: 56 }; // 56 px clears Torn's own bottom bar
const THRESHOLD = 5; // px of movement before a press becomes a drag, so a click stays a click

// The player's chosen spot, pulled inside the window for display. The chosen spot itself is kept as it was, so a
// widget that was pushed in by a tall panel goes back to where it was put once the panel is smaller again.
function clamp(host, pos) {
  const r = host.getBoundingClientRect();
  const left = Math.min(Math.max(MARGIN, pos.left), Math.max(MARGIN, window.innerWidth - r.width - MARGIN));
  const bottom = Math.min(Math.max(MARGIN, pos.bottom), Math.max(MARGIN, window.innerHeight - r.height - MARGIN));
  return { left: Math.round(left), bottom: Math.round(bottom) };
}

/**
 * Lets the player drag the widget's host element around the window by a handle. Works with mouse, touch and pen
 * (pointer events). The spot is saved, and the widget is kept inside the window as the window or the widget resizes.
 * Spread `handlers` onto the drag handle (give it touch-action: none); `wasDragged()` is true for the click that
 * ends a drag, so a handle that is also a button can ignore it.
 */
export function useDraggable(host) {
  const chosen = useRef(getSetting('position') ?? DEFAULT);
  const drag = useRef(null);
  const justDragged = useRef(false);

  const apply = useCallback(() => {
    const p = clamp(host, chosen.current);
    host.style.left = `${p.left}px`;
    host.style.bottom = `${p.bottom}px`;
    return p;
  }, [host]);

  useEffect(() => {
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(host);
    window.addEventListener('resize', apply);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, [host, apply]);

  const handlers = useMemo(() => {
    const end = () => {
      const d = drag.current;
      drag.current = null;
      if (!d?.active) return;
      chosen.current = apply();
      setSetting('position', chosen.current);
      // The click that follows this release runs before the timer, so it can still see the flag.
      setTimeout(() => { justDragged.current = false; }, 0);
    };
    return {
      onPointerDown(e) {
        if (e.button !== 0) return;
        justDragged.current = false;
        drag.current = { x: e.clientX, y: e.clientY, start: clamp(host, chosen.current), active: false };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      },
      onPointerMove(e) {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.active && Math.hypot(dx, dy) < THRESHOLD) return;
        d.active = true;
        justDragged.current = true;
        chosen.current = { left: d.start.left + dx, bottom: d.start.bottom - dy };
        apply();
      },
      onPointerUp: end,
      onPointerCancel: end,
    };
  }, [host, apply]);

  const reset = useCallback(() => {
    chosen.current = DEFAULT;
    setSetting('position', null);
    apply();
  }, [apply]);

  return { handlers, wasDragged: () => justDragged.current, reset };
}
