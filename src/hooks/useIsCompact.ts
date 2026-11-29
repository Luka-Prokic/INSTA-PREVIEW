"use client";

import { useEffect, useState } from "react";

const QUERY = "(max-width: 768px)";

/** Matches shell mobile breakpoint (`Shell.module.css` @media max-width: 768px). */
export function useIsCompact() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return compact;
}
