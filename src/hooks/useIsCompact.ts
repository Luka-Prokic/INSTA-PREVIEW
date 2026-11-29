"use client";

import { useSyncExternalStore } from "react";

/** Matches shell mobile breakpoint (`Shell.module.css` @media max-width: 768px). */
export const COMPACT_QUERY = "(max-width: 768px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(COMPACT_QUERY);
  const sync = () => {
    document.documentElement.setAttribute("data-compact", mq.matches ? "true" : "false");
    onChange();
  };
  sync();
  mq.addEventListener("change", sync);
  return () => mq.removeEventListener("change", sync);
}

function getSnapshot() {
  return window.matchMedia(COMPACT_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

/** Viewport compact mode. Prefer CSS @media for layout; use this for JS-only branches. */
export function useIsCompact() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
