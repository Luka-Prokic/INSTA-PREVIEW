"use client";

import { IonIcon } from "@/lib/caka-admin";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { extensionBridgeAvailable } from "@/features/import/clientBridge";
import { useWorkspace } from "@/features/planner/store";
import { useForwardWheelScroll } from "@/hooks/useForwardWheelScroll";
import { useIsCompact } from "@/hooks/useIsCompact";
import { BottomSheet } from "./BottomSheet";
import sheetStyles from "./BottomSheet.module.css";
import shell from "./Shell.module.css";
import styles from "./ConnectForm.module.css";
import motion from "./ModalMotion.module.css";

export function ConnectForm({
  variant = "panel",
  closing = false,
  onClose,
}: {
  variant?: "panel" | "dialog";
  closing?: boolean;
  onClose?: () => void;
}) {
  const {
    usernameInput,
    setUsernameInput,
    tokenInput,
    setTokenInput,
    connectProfile,
    startBlankProfile,
    status,
    error,
  } = useWorkspace();
  const compact = useIsCompact();
  const [showToken, setShowToken] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [cardHeight, setCardHeight] = useState<number | null>(null);
  const [needsScroll, setNeedsScroll] = useState(false);
  const [helperReady, setHelperReady] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onWheel = useForwardWheelScroll(scrollRef);
  const busy = status === "loading";
  const dismissible = variant === "dialog" && Boolean(onClose);
  const canLoad = Boolean(usernameInput.trim()) && !busy;
  const useSheet = variant === "dialog" && compact;

  useEffect(() => {
    const sync = () => setHelperReady(extensionBridgeAvailable());
    sync();
    const id = window.setInterval(sync, 1500);
    return () => window.clearInterval(id);
  }, []);

  const submit = useCallback(() => {
    if (!canLoad) return;
    void connectProfile(usernameInput, tokenInput);
  }, [canLoad, connectProfile, usernameInput, tokenInput]);

  const measure = useCallback(() => {
    if (useSheet) return;
    const el = cardRef.current;
    if (!el) return;
    const header = el.querySelector("header");
    const scroll = el.querySelector("[data-modal-scroll]");
    // Never touch the card's height style here: setting it to "auto" cancels CSS transitions.
    let body = 0;
    if (scroll instanceof HTMLElement) {
      const snap = {
        height: scroll.style.height,
        flex: scroll.style.flex,
        minHeight: scroll.style.minHeight,
        maxHeight: scroll.style.maxHeight,
        overflow: scroll.style.overflow,
      };
      scroll.style.height = "auto";
      scroll.style.flex = "0 0 auto";
      scroll.style.minHeight = "auto";
      scroll.style.maxHeight = "none";
      scroll.style.overflow = "visible";
      body = scroll.scrollHeight;
      scroll.style.height = snap.height;
      scroll.style.flex = snap.flex;
      scroll.style.minHeight = snap.minHeight;
      scroll.style.maxHeight = snap.maxHeight;
      scroll.style.overflow = snap.overflow;
    } else {
      body = el.scrollHeight;
    }
    const head = header instanceof HTMLElement ? header.offsetHeight : 0;
    const cs = getComputedStyle(el);
    const borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
    const max = Math.min(Math.round(window.innerHeight * 0.9), 48 * 16);
    const total = head + body + borderY;
    setNeedsScroll(total > max);
    const next = Math.max(1, Math.ceil(Math.min(total, max)));
    setCardHeight((prev) => (prev === next ? prev : next));
  }, [useSheet]);

  // Lock height on mount before paint.
  useLayoutEffect(() => {
    measure();
  }, [measure]);

  // Content changes: wait two frames so the previous height is painted, then tween.
  useEffect(() => {
    if (useSheet) return;
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => measure());
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [advancedOpen, error, showToken, busy, canLoad, helperReady, measure, useSheet]);

  useEffect(() => {
    if (useSheet) return;
    const scroll = scrollRef.current;
    if (!scroll || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    // Observe only the body: observing the card itself retriggers on every tween frame.
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => measure());
    });
    ro.observe(scroll);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [measure, useSheet]);

  useEffect(() => {
    if (variant !== "dialog" || !dismissible || useSheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !closing) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [variant, dismissible, closing, onClose, useSheet]);

  const form = (
    <form
      id="connect-form"
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className={shell.field} htmlFor="ig-username">
        <span className={styles.handle} data-disabled={busy || undefined}>
          <span className={styles.handleAt} aria-hidden>
            @
          </span>
          <input
            id="ig-username"
            name="username"
            className={styles.handleInput}
            autoComplete="username"
            placeholder="username"
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value.replace(/^@+/, ""))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              submit();
            }}
            disabled={busy}
            autoFocus={variant === "dialog"}
          />
        </span>
      </label>

      <details
        className={styles.advanced}
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary>
          Advanced
          <IonIcon name={advancedOpen ? "chevron-up-outline" : "chevron-down-outline"} />
        </summary>
        <div className={styles.advancedBody}>
          <label className={shell.field}>
            Access token
            <div className={styles.password}>
              <input
                id="ig-token"
                name="token"
                autoComplete="off"
                spellCheck={false}
                type={showToken ? "text" : "password"}
                placeholder="IGAA…"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className={styles.toggle}
                onClick={() => setShowToken((v) => !v)}
                tabIndex={-1}
              >
                {showToken ? "Hide" : "Show"}
              </button>
            </div>
          </label>
        </div>
      </details>

      {error ?
        <p className={shell.modalError} role="alert">
          {error}
        </p>
      : null}

      <p className={styles.helperHint} data-ready={helperReady || undefined}>
        {helperReady ?
          "GRID helper connected - Connect uses your browser’s Instagram access."
        : "On hosted deploys Instagram often returns name/avatar only. For a full grid, load the unpacked GRID helper from extensions/ig-connect, then retry."}
      </p>

      <button
        type="button"
        className={styles.blankLink}
        disabled={busy || !usernameInput.trim()}
        onClick={() => void startBlankProfile(usernameInput)}
      >
        Blank grid
      </button>
    </form>
  );

  const headerActions = (
    <>
      <button type="submit" form="connect-form" className={shell.modalPrimary} disabled={!canLoad}>
        {busy ? "Loading…" : "Load profile"}
      </button>
      {dismissible && !useSheet ?
        <button type="button" className={shell.modalClose} aria-label="Close" onClick={onClose}>
          <IonIcon name="close-outline" />
        </button>
      : null}
    </>
  );

  if (useSheet) {
    return (
      <BottomSheet
        open={!closing}
        onClose={() => onClose?.()}
        size="tall"
        header={
          <>
            <h2 className={sheetStyles.headerTitle} id="connect-title">
              Connect profile
            </h2>
            <div className={sheetStyles.headerActions}>{headerActions}</div>
          </>
        }
      >
        {form}
      </BottomSheet>
    );
  }

  const dialogMotion =
    variant === "dialog" ? (closing ? motion.dialogClosing : motion.dialog) : undefined;

  const card = (
    <div
      ref={cardRef}
      className={[shell.modalCard, styles.card, dialogMotion].filter(Boolean).join(" ")}
      role={variant === "dialog" ? "dialog" : undefined}
      aria-modal={variant === "dialog" || undefined}
      aria-labelledby="connect-title"
      style={cardHeight ? { height: cardHeight } : undefined}
      onClick={variant === "dialog" ? (e) => e.stopPropagation() : undefined}
    >
      <header className={shell.modalHeader}>
        <h2 id="connect-title">Connect profile</h2>
        <div className={shell.modalHeaderActions}>{headerActions}</div>
      </header>

      <div
        ref={scrollRef}
        className={shell.modalPad}
        data-modal-scroll
        data-scroll={needsScroll || undefined}
      >
        {form}
      </div>
    </div>
  );

  if (variant === "dialog") {
    if (typeof document === "undefined") return null;
    return createPortal(
      <div
        className={`${shell.modalBackdrop} ${closing ? motion.backdropClosing : motion.backdrop}`}
        role="presentation"
        onWheel={onWheel}
        onClick={() => {
          if (dismissible && !closing) onClose?.();
        }}
      >
        {card}
      </div>,
      document.body,
    );
  }

  return (
    <div className={`${styles.panel} ${motion.panel}`} onWheel={onWheel}>
      {card}
    </div>
  );
}
