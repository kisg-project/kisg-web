"use client";

import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

const CLOSE_DISTANCE = 110;
const CLOSE_VELOCITY = 0.6;

export function useSwipeClose(
  ref: RefObject<HTMLDivElement | null>,
  onClose: () => void,
  disabled = false,
) {
  const drag = useRef<{ startY: number; startTime: number; offset: number } | null>(null);

  const setOffset = (offset: number, animate: boolean) => {
    const element = ref.current;
    if (!element) return;
    element.style.transition = animate ? "transform 200ms cubic-bezier(0.32, 0.72, 0, 1)" : "none";
    element.style.transform = offset > 0 ? `translateY(${String(offset)}px)` : "";
  };

  const end = () => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    const velocity = current.offset / Math.max(1, performance.now() - current.startTime);
    if (current.offset > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY) {
      setOffset(window.innerHeight, true);
      window.setTimeout(() => {
        onClose();
        setOffset(0, false);
      }, 180);
    } else {
      setOffset(0, true);
    }
  };

  return {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (disabled || !window.matchMedia("(max-width: 639px)").matches) return;
      drag.current = { startY: event.clientY, startTime: performance.now(), offset: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!drag.current) return;
      drag.current.offset = Math.max(0, event.clientY - drag.current.startY);
      setOffset(drag.current.offset, false);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
