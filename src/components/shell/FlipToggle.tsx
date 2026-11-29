"use client";

import { useEffect, useState, type MouseEvent } from "react";
import styles from "./FlipToggle.module.css";

type Option = { value: string; label: string };

/** Sliding thumb segment (CAKA-CMS Theme pattern). */
export function FlipToggle({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  const count = options.length;
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    setReady(true);
    const id = window.requestAnimationFrame(() => setLive(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (count <= 2) {
      const next = index === 0 ? 1 : 0;
      onChange(options[next].value);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const next = Math.min(count - 1, Math.max(0, Math.floor((x / rect.width) * count)));
    const option = options[next];
    if (option && option.value !== value) onChange(option.value);
  };

  return (
    <button
      type="button"
      role={count <= 2 ? "switch" : "radiogroup"}
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-checked={count <= 2 ? index === 1 : undefined}
      aria-label={count <= 2 ? `${ariaLabel}, ${options[index]?.label ?? ""}` : ariaLabel}
      data-index={index}
      data-count={count > 2 ? count : undefined}
      data-ready={ready || undefined}
      data-live={live || undefined}
      style={
        count > 2 ?
          { ["--count" as string]: count, ["--index" as string]: index }
        : undefined
      }
      onClick={onClick}
    >
      <span className={styles.faces} aria-hidden>
        {options.map((option) => (
          <span key={option.value}>{option.label}</span>
        ))}
      </span>
      <span className={styles.thumb} aria-hidden>
        <span className={styles.faces}>
          {options.map((option) => (
            <span key={option.value}>{option.label}</span>
          ))}
        </span>
      </span>
    </button>
  );
}
