"use client";

import { IonIcon } from "@/lib/caka-admin";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildSharePayload } from "@/features/share/buildSharePayload";
import { downloadDeviceImage } from "@/features/share/captureDeviceImage";
import { useWorkspace } from "@/features/planner/store";
import { PHONE_MODELS, type PhoneModelId } from "@/features/preview/devices";
import { useIsCompact } from "@/hooks/useIsCompact";
import { usePresence } from "@/hooks/usePresence";
import { copyToClipboard } from "@/lib/clipboard";
import { BottomSheet } from "./BottomSheet";
import {
  getActiveDeviceLabel,
  type PreviewDeviceId,
} from "./DeviceCarousel";
import shell from "./Shell.module.css";
import styles from "./ShareButton.module.css";

type Panel = "root" | "devices";

const EXTRA_DEVICES: {
  id: "bare" | "desktop" | "macbook";
  name: string;
  subtitle: string;
}[] = [
  { id: "bare", name: "No device", subtitle: "Full feed" },
  { id: "desktop", name: "Desktop", subtitle: "16:9" },
  { id: "macbook", name: "MacBook", subtitle: "16:10" },
];

function activeDeviceId(
  viewMode: "mobile" | "desktop" | "macbook" | "bare",
  phoneModelId: PhoneModelId,
): PreviewDeviceId {
  if (viewMode === "desktop" || viewMode === "macbook" || viewMode === "bare") {
    return viewMode;
  }
  return phoneModelId;
}

export function ShareButton({ variant = "row" }: { variant?: "row" | "icon" }) {
  const {
    snapshot,
    planned,
    username,
    viewMode,
    phoneModelId,
    phoneScaleMode,
    setViewMode,
    setPhoneModelId,
  } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>("root");
  const [busy, setBusy] = useState<"link" | "image" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [menuHeight, setMenuHeight] = useState<number | null>(null);
  const [heightReady, setHeightReady] = useState(false);
  const [needsScroll, setNeedsScroll] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const compact = useIsCompact();
  const presence = usePresence(open && !compact, 420);

  const disabled = !snapshot || busy !== null;
  /* Mobile preview is fullscreen: Current downloads as No device. */
  const activeId = compact ? "bare" : activeDeviceId(viewMode, phoneModelId);
  const activeLabel = compact
    ? { name: "No device", subtitle: "Full feed" }
    : getActiveDeviceLabel(viewMode, phoneModelId);

  const placeMenu = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    setMenuPos({
      top: Math.round(rect.bottom + 8),
      right: Math.round(window.innerWidth - rect.right),
    });
  };

  const measureHeight = useCallback(() => {
    if (compact) return;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!inner) return;
    const next = Math.ceil(inner.scrollHeight);
    const max = Math.round(Math.min(window.innerHeight * 0.7, 28 * 16));
    let borderY = 0;
    if (menu) {
      const cs = getComputedStyle(menu);
      borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
    }
    const total = next + borderY;
    setNeedsScroll(total > max);
    setMenuHeight(Math.min(total, max));
  }, [compact]);

  useLayoutEffect(() => {
    if (compact || !presence.mounted) {
      setMenuPos(null);
      setMenuHeight(null);
      setHeightReady(false);
      setNeedsScroll(false);
      return;
    }
    placeMenu();
    measureHeight();
    const id = window.requestAnimationFrame(() => setHeightReady(true));
    window.addEventListener("resize", placeMenu);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("resize", placeMenu);
    };
  }, [compact, presence.mounted, measureHeight]);

  useLayoutEffect(() => {
    if (compact || !presence.mounted) return;
    measureHeight();
  }, [compact, panel, busy, error, shareUrl, copied, presence.mounted, measureHeight]);

  useEffect(() => {
    if (compact) return;
    const inner = innerRef.current;
    if (!inner || !presence.mounted || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureHeight());
    ro.observe(inner);
    return () => ro.disconnect();
  }, [compact, presence.mounted, panel, measureHeight]);

  useEffect(() => {
    if (!open || compact) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const timer = window.setTimeout(() => {
      window.addEventListener("mousedown", onPointer);
    }, 0);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, compact]);

  useEffect(() => {
    if (!open) {
      setPanel("root");
      setError(null);
      setShareUrl(null);
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => {
      setCopied(false);
      setOpen(false);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const ensureSelected = (id: PreviewDeviceId) => {
    if (id === "desktop" || id === "macbook" || id === "bare") {
      setViewMode(id);
      return;
    }
    setPhoneModelId(id);
    setViewMode("mobile");
  };

  const createShareUrl = useCallback(async () => {
    if (shareUrl) return shareUrl;
    if (!snapshot) throw new Error("Nothing to share.");
    const payload = await buildSharePayload({
      snapshot,
      planned,
      viewMode,
      phoneModelId,
      phoneScaleMode,
    });
    const response = await fetch("/api/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => null)) as
      | { id?: string; url?: string; error?: string }
      | null;
    if (!response.ok || !data?.url) {
      throw new Error(data?.error ?? "Could not create share link.");
    }
    return new URL(data.url, window.location.origin).toString();
  }, [shareUrl, snapshot, planned, viewMode, phoneModelId, phoneScaleMode]);

  const onCopyLink = () => {
    if (!snapshot || busy || copied) return;
    setBusy("link");
    setError(null);

    // Start URL work immediately; ClipboardItem can keep user activation across await.
    const urlPromise = createShareUrl();

    void (async () => {
      try {
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({
                "text/plain": urlPromise.then(
                  (url) => new Blob([url], { type: "text/plain" }),
                ),
              }),
            ]);
            const absolute = await urlPromise;
            setShareUrl(absolute);
            setCopied(true);
            return;
          } catch {
            // Fall through to plain copy helpers.
          }
        }

        const absolute = await urlPromise;
        setShareUrl(absolute);
        if (await copyToClipboard(absolute)) {
          setCopied(true);
        }
        // If copy failed, URL stays visible for manual select/copy.
      } catch (err) {
        setError(err instanceof Error ? err.message : "Share failed.");
      } finally {
        setBusy(null);
      }
    })();
  };

  const onDownload = async (deviceId: PreviewDeviceId) => {
    if (!snapshot || busy) return;
    setBusy("image");
    setError(null);
    try {
      await downloadDeviceImage({
        deviceId,
        username: username || snapshot.username,
        activeId,
        ensureSelected,
      });
      setOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not capture preview.";
      setError(message || "Could not capture preview.");
    } finally {
      setBusy(null);
    }
  };

  const trigger =
    variant === "icon" ?
      <button
        ref={triggerRef}
        type="button"
        className={shell.iconBtn}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={presence.mounted ? menuId : undefined}
        aria-label={busy ? "Sharing…" : "Share"}
        title={busy ? "Sharing…" : "Share"}
        onClick={() => setOpen((v) => !v)}
      >
        <IonIcon name="share-outline" />
      </button>
    : <button
        ref={triggerRef}
        type="button"
        className={shell.row}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={presence.mounted ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={shell.rowLabel}>
          <IonIcon name="share-outline" />
          {busy === "link" ? "Sharing…" : busy === "image" ? "Saving image…" : "Share plan"}
        </span>
      </button>;

  const menuBody = (
    <>
      {error ?
        <p className={styles.error} role="alert">
          {error}
        </p>
      : null}
      {shareUrl ?
        <p className={styles.shareUrl} title="Select and copy">
          {shareUrl}
        </p>
      : null}
      {panel === "root" ?
        <>
          <button
            type="button"
            className={styles.item}
            role="menuitem"
            disabled={busy !== null || copied}
            onClick={onCopyLink}
          >
            <span className={styles.copyLabel} data-copied={copied || undefined}>
              <span className={styles.copyFace} data-face="idle">
                <IonIcon name="link-outline" />
                {busy === "link" ? "Copying link…" : "Copy share link"}
              </span>
              <span className={styles.copyFace} data-face="done" aria-live="polite">
                <IonIcon name="checkmark-outline" />
                Copied!
              </span>
            </span>
          </button>
          <div className={styles.sep} role="separator" />
          <p className={styles.sectionTitle}>Download image</p>
          <button
            type="button"
            className={styles.item}
            role="menuitem"
            disabled={busy !== null}
            onClick={() => void onDownload(activeId)}
          >
            <span className={styles.itemLabel}>
              <IonIcon name="image-outline" />
              {busy === "image" ? "Saving…" : "Current"}
            </span>
            <span className={styles.itemMeta}>{activeLabel.name}</span>
          </button>
          <button
            type="button"
            className={styles.item}
            role="menuitem"
            disabled={busy !== null}
            onClick={() => setPanel("devices")}
          >
            <span className={styles.itemLabel}>
              <IonIcon name="scan-outline" />
              Select device
            </span>
            <IonIcon name="chevron-forward-outline" />
          </button>
        </>
      : <>
          <button type="button" className={styles.back} onClick={() => setPanel("root")}>
            <IonIcon name="chevron-back-outline" />
            {compact ? "Share" : "Download image"}
          </button>
          {PHONE_MODELS.map((model) => {
            const selected = model.id === activeId;
            return (
              <button
                key={model.id}
                type="button"
                className={styles.item}
                role="menuitem"
                disabled={busy !== null}
                onClick={() => void onDownload(model.id)}
              >
                <span className={styles.itemLabel}>
                  <span className={styles.deviceDot} data-active={selected || undefined} />
                  {model.name}
                </span>
                <span className={styles.itemMeta}>{model.sizeLabel}</span>
              </button>
            );
          })}
          {EXTRA_DEVICES.map((device) => {
            const selected = device.id === activeId;
            return (
              <button
                key={device.id}
                type="button"
                className={styles.item}
                role="menuitem"
                disabled={busy !== null}
                onClick={() => void onDownload(device.id)}
              >
                <span className={styles.itemLabel}>
                  <span className={styles.deviceDot} data-active={selected || undefined} />
                  {device.name}
                </span>
                <span className={styles.itemMeta}>{device.subtitle}</span>
              </button>
            );
          })}
        </>
      }
    </>
  );

  const sheet =
    compact ?
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={panel === "devices" ? "Download image" : "Share plan"}
      >
        {menuBody}
      </BottomSheet>
    : null;

  const menu =
    !compact && presence.mounted && menuPos && typeof document !== "undefined" ?
      createPortal(
        <div
          className={styles.anchor}
          style={{ top: menuPos.top, right: menuPos.right }}
        >
          <div
            ref={menuRef}
            id={menuId}
            className={styles.menu}
            role="menu"
            data-panel={panel}
            data-ready={heightReady || undefined}
            data-closing={presence.closing || undefined}
            data-scroll={needsScroll || undefined}
            aria-label="Share options"
            style={menuHeight ? { height: menuHeight } : undefined}
          >
            <div ref={innerRef} className={styles.inner}>
              {menuBody}
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className={styles.wrap} data-block={variant === "row" || undefined}>
      {trigger}
      {sheet}
      {menu}
    </div>
  );
}
