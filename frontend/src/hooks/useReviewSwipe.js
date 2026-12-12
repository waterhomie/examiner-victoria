import { useRef } from "react";

export function reviewSwipeStep(dx, dy, duration) {
  if (duration > 800 || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return 0;
  return dx > 0 ? 1 : -1;
}

// Keep vertical scrolling, text editing, pinch zoom and system edge swipes native.
export function useReviewSwipe(enabled, onStep) {
  const start = useRef(null);
  if (!enabled) return {};
  return {
    onTouchStart(event) {
      start.current = null;
      if (event.touches.length !== 1 || event.target.closest("button, textarea, input, select, a")) return;
      const { clientX: x, clientY: y } = event.touches[0];
      if (x < 24 || x > window.innerWidth - 24) return;
      start.current = { x, y, time: event.timeStamp };
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(event) {
      const origin = start.current;
      start.current = null;
      if (!origin || event.touches.length) return;
      const { clientX, clientY } = event.changedTouches[0];
      const step = reviewSwipeStep(clientX - origin.x, clientY - origin.y, event.timeStamp - origin.time);
      if (step && window.getSelection()?.type !== "Range") onStep(step);
    },
  };
}
