"use client";

import { usePresence } from "@/hooks/usePresence";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import styles from "./BottomSheet.module.css";

const EXIT_MS = 440;
const DISMISS_PX = 96;
const DISMISS_VELOCITY = 0.42; // px / ms
const DRAG_THRESHOLD = 6;
const HEIGHT_MS = 480;

export type BottomSheetSize = "default" | "tall" | "fullscreen";

function maxHeightFor(size: BottomSheetSize) {
  if (size === "fullscreen") return window.innerHeight;
  if (size === "tall") return Math.round(window.innerHeight * 0.75);
  return Math.min(window.innerHeight * 0.78, 36 * 16);
}

/**
 * Web bottom sheet (gorhom-style): springy rise, height tween, handle drag dismiss.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  header,
  size = "default",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Custom header row (replaces title). */
  header?: ReactNode;
  size?: BottomSheetSize;
  children: ReactNode;
}) {
  const presence = usePresence(open, EXIT_MS);
  const rootRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragY = useRef(0);
  const startY = useRef(0);
  const lastY = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const tracking = useRef(false);
  const dragging = useRef(false);
  const fromHandle = useRef(false);
  const pointerId = useRef<number | null>(null);
  const closingRef = useRef(false);
  const settledRef = useRef(false);
  const measuringRef = useRef(false);
  const heightRef = useRef<number | null>(null);

  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const [heightReady, setHeightReady] = useState(false);
  /** Dismiss continued from a drag offset — skip the default sheetOut from y=0. */
  const [dragOut, setDragOut] = useState(false);
  const dragOutRef = useRef(false);

  useEffect(() => {
    closingRef.current = presence.closing;
  }, [presence.closing]);

  useEffect(() => {
    if (open) {
      dragOutRef.current = false;
      setDragOut(false);
    }
  }, [open]);

  useEffect(() => {
    if (!presence.mounted) {
      heightRef.current = null;
      setSheetHeight(null);
      setHeightReady(false);
      settledRef.current = false;
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [presence.mounted]);

  useEffect(() => {
    if (!presence.mounted) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presence.mounted, onClose]);

  const applyHeight = useCallback((next: number) => {
    const prev = heightRef.current;
    if (prev != null && Math.abs(prev - next) < 1) return;
    heightRef.current = next;
    setSheetHeight(next);
  }, []);

  const measureHeight = useCallback(() => {
    if (measuringRef.current || closingRef.current) return;

    if (size === "fullscreen") {
      applyHeight(window.innerHeight);
      return;
    }

    // Tall sheets open at a fixed 75vh resting height (not content-shrink).
    if (size === "tall") {
      applyHeight(maxHeightFor("tall"));
      return;
    }

    const sheet = sheetRef.current;
    const chrome = chromeRef.current;
    const body = bodyRef.current;
    if (!sheet || !body) return;

    measuringRef.current = true;

    const sheetHeightSnap = sheet.style.height;
    const snap = {
      height: body.style.height,
      flex: body.style.flex,
      minHeight: body.style.minHeight,
      maxHeight: body.style.maxHeight,
      overflow: body.style.overflow,
    };

    // Measure unconstrained so fixed sheet height can't feed back into scrollHeight.
    sheet.style.height = "auto";
    body.style.height = "auto";
    body.style.flex = "0 0 auto";
    body.style.minHeight = "auto";
    body.style.maxHeight = "none";
    body.style.overflow = "visible";

    const bodyH = body.scrollHeight;
    const chromeH = chrome?.offsetHeight ?? 0;
    const cs = getComputedStyle(sheet);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
    const max = maxHeightFor(size);
    const next = Math.max(120, Math.ceil(Math.min(chromeH + bodyH + padY + borderY, max)));

    sheet.style.height = sheetHeightSnap;
    body.style.height = snap.height;
    body.style.flex = snap.flex;
    body.style.minHeight = snap.minHeight;
    body.style.maxHeight = snap.maxHeight;
    body.style.overflow = snap.overflow;

    measuringRef.current = false;
    applyHeight(next);
  }, [size, applyHeight]);

  useLayoutEffect(() => {
    if (!presence.mounted || presence.closing) return;
    measureHeight();
    setHeightReady((ready) => ready || true);
  }, [presence.mounted, presence.closing, measureHeight, title, size]);

  useEffect(() => {
    if (!presence.mounted || typeof ResizeObserver === "undefined") return;
    const body = bodyRef.current;
    if (!body) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (measuringRef.current || closingRef.current || dragging.current) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => measureHeight());
    });
    // Observe the content wrapper only - ignore sheet height feedback.
    ro.observe(body);
    for (const child of Array.from(body.children)) {
      ro.observe(child);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [presence.mounted, measureHeight, title, size]);

  const settleEnter = useCallback(() => {
    const motion = motionRef.current;
    if (!motion || settledRef.current) return;
    settledRef.current = true;
    motion.dataset.settled = "";
    motion.style.transform = "translate3d(0, 0, 0)";
  }, []);

  useEffect(() => {
    if (!presence.mounted || presence.closing) return;
    const motion = motionRef.current;
    if (!motion) return;
    const onEnd = (event: AnimationEvent) => {
      if (event.target !== motion) return;
      settleEnter();
    };
    motion.addEventListener("animationend", onEnd);
    const fallback = window.setTimeout(settleEnter, 600);
    return () => {
      motion.removeEventListener("animationend", onEnd);
      window.clearTimeout(fallback);
    };
  }, [presence.mounted, presence.closing, settleEnter]);

  // Default (non-drag) dismiss: clear settled so CSS sheetOut can run from open.
  // Drag-dismiss must keep the live translate — never snap back to y=0.
  useEffect(() => {
    if (!presence.closing) return;
    const motion = motionRef.current;
    if (!motion) return;
    delete motion.dataset.settled;
    if (dragOutRef.current) return;
    motion.style.transform = "";
    motion.style.transition = "";
  }, [presence.closing]);

  const applyDrag = useCallback((y: number) => {
    const motion = motionRef.current;
    const sheet = sheetRef.current;
    const root = rootRef.current;
    if (!motion || !root) return;
    // Soft rubber-band upward; free drag downward.
    const clamped = y < 0 ? y * 0.18 : y;
    dragY.current = Math.max(0, y);
    const h = Math.max(sheet?.offsetHeight ?? 0, 1);
    const p = Math.min(1, Math.max(0, clamped) / (h * 0.85));
    motion.style.transform = `translate3d(0, ${clamped}px, 0)`;
    root.style.setProperty("--sheet-drag", String(p));
  }, []);

  const clearDragStyles = useCallback(() => {
    const motion = motionRef.current;
    const root = rootRef.current;
    if (motion) {
      motion.style.transform = "translate3d(0, 0, 0)";
      motion.style.transition = "";
    }
    if (root) {
      root.style.removeProperty("--sheet-drag");
      delete root.dataset.dragging;
    }
    dragY.current = 0;
    dragOutRef.current = false;
    setDragOut(false);
  }, []);

  const springBack = useCallback(() => {
    const motion = motionRef.current;
    const root = rootRef.current;
    if (!motion) return;
    motion.style.transition = `transform ${HEIGHT_MS}ms cubic-bezier(0.22, 1.35, 0.36, 1)`;
    motion.style.transform = "translate3d(0, 0, 0)";
    if (root) {
      root.style.setProperty("--sheet-drag", "0");
      delete root.dataset.dragging;
    }
    window.setTimeout(() => {
      if (motion) motion.style.transition = "";
      dragY.current = 0;
    }, HEIGHT_MS + 20);
  }, []);

  const finishDismiss = useCallback(() => {
    const motion = motionRef.current;
    const sheet = sheetRef.current;
    const root = rootRef.current;
    const h = Math.max(sheet?.offsetHeight ?? 0, window.innerHeight * 0.4);
    const from = Math.max(0, dragY.current);
    const to = Math.max(from, h) + 56;

    dragOutRef.current = true;
    setDragOut(true);
    if (root) {
      root.style.setProperty("--sheet-drag", "1");
      delete root.dataset.dragging;
    }
    if (motion) {
      delete motion.dataset.settled;
      // Pin current drag offset, then ease the rest of the way off-screen.
      motion.style.transition = "none";
      motion.style.transform = `translate3d(0, ${from}px, 0)`;
      void motion.offsetHeight;
      motion.style.transition = "transform 380ms cubic-bezier(0.32, 0.05, 0.2, 1)";
      motion.style.transform = `translate3d(0, ${to}px, 0)`;
    }
    onClose();
  }, [onClose]);

  const endTracking = () => {
    tracking.current = false;
    dragging.current = false;
    pointerId.current = null;
    fromHandle.current = false;
  };

  const onPointerDown = (event: ReactPointerEvent, handle: boolean) => {
    if (closingRef.current || tracking.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    if (!handle) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, [role='menuitem']")) return;
      const body = bodyRef.current;
      if (body && body.scrollTop > 1) return;
    }

    settleEnter();
    tracking.current = true;
    dragging.current = false;
    fromHandle.current = handle;
    pointerId.current = event.pointerId;
    startY.current = event.clientY;
    lastY.current = event.clientY;
    lastT.current = performance.now();
    velocity.current = 0;
    dragY.current = 0;

    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    if (!tracking.current) return;
    if (pointerId.current != null && event.pointerId !== pointerId.current) return;

    const dy = event.clientY - startY.current;
    const now = performance.now();
    const dt = Math.max(1, now - lastT.current);
    velocity.current = (event.clientY - lastY.current) / dt;
    lastY.current = event.clientY;
    lastT.current = now;

    if (!dragging.current) {
      const threshold = fromHandle.current ? 2 : DRAG_THRESHOLD;
      if (Math.abs(dy) < threshold) return;
      if (!fromHandle.current && dy < 0) {
        endTracking();
        return;
      }
      dragging.current = true;
      const motion = motionRef.current;
      const root = rootRef.current;
      if (motion) {
        motion.dataset.settled = "";
        motion.style.transition = "none";
      }
      if (root) root.dataset.dragging = "";
      if (bodyRef.current) bodyRef.current.style.overflow = "hidden";
    }

    if (fromHandle.current) {
      applyDrag(dy);
      return;
    }
    applyDrag(Math.max(0, dy));
  };

  const onPointerUp = (event: ReactPointerEvent) => {
    if (!tracking.current) return;
    if (pointerId.current != null && event.pointerId !== pointerId.current) return;

    const wasDragging = dragging.current;
    const y = dragY.current;
    const v = velocity.current;
    endTracking();

    if (bodyRef.current) bodyRef.current.style.overflow = "";

    if (!wasDragging) return;

    const shouldDismiss = y > DISMISS_PX || v > DISMISS_VELOCITY;
    if (shouldDismiss) {
      finishDismiss();
      return;
    }
    springBack();
  };

  if (!presence.mounted || typeof document === "undefined") return null;

  const heightStyle =
    size === "fullscreen" ? { height: "100dvh" as const }
    : sheetHeight != null ? { height: sheetHeight }
    : undefined;

  return createPortal(
    <div
      ref={rootRef}
      className={styles.root}
      data-closing={presence.closing || undefined}
      data-drag-out={dragOut || undefined}
      role="presentation"
    >
      <button
        type="button"
        className={styles.backdrop}
        aria-label="Dismiss"
        onClick={() => {
          clearDragStyles();
          onClose();
        }}
      />
      <div ref={motionRef} className={styles.motion}>
        <div
          ref={sheetRef}
          className={styles.sheet}
          data-size={size === "default" ? undefined : size}
          data-ready={heightReady || undefined}
          role="dialog"
          aria-modal="true"
          aria-label={title ?? "Options"}
          style={heightStyle}
          onPointerDown={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest(`.${styles.handleHit}`)) return;
            if (target.closest("button, a, input, textarea, select, [role='menuitem']")) return;
            if (target.closest(`.${styles.chrome}`)) {
              onPointerDown(e, true);
              return;
            }
            onPointerDown(e, false);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div ref={chromeRef} className={styles.chrome}>
            <div
              className={styles.handleHit}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPointerDown(e, true);
              }}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div className={styles.handle} aria-hidden />
            </div>
            {header ?
              <div className={styles.header}>{header}</div>
            : title ?
              <div className={styles.headerBar}>
                <div className={styles.headerBarStart} aria-hidden />
                <h2 className={styles.headerTitleCenter}>{title}</h2>
                <div className={styles.headerBarEnd} aria-hidden />
              </div>
            : null}
          </div>
          <div ref={bodyRef} className={styles.body}>
            {children}
          </div>
        </div>
        <div className={styles.tail} aria-hidden />
      </div>
    </div>,
    document.body,
  );
}
