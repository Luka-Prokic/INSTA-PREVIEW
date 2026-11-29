"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/shell/BottomSheet";
import { DeviceCarousel } from "@/components/shell/DeviceCarousel";
import type { PreviewTab, ViewMode } from "@/features/planner/types";
import {
  DEFAULT_PHONE_MODEL_ID,
  type PhoneModelId,
  type PhoneScaleMode,
} from "@/features/preview/devices";
import { MobileProfile } from "@/features/preview/mobile/MobileProfile";
import type { SharedPlan } from "@/features/share/types";
import { useIsCompact } from "@/hooks/useIsCompact";
import styles from "./ShareView.module.css";

export function ShareView({ plan }: { plan: SharedPlan }) {
  const compact = useIsCompact();
  const [viewMode, setViewMode] = useState<ViewMode>(plan.viewMode ?? "mobile");
  const [phoneModelId, setPhoneModelId] = useState<PhoneModelId>(
    plan.phoneModelId ?? DEFAULT_PHONE_MODEL_ID,
  );
  const phoneScaleMode: PhoneScaleMode = "actual";
  const [tab, setTab] = useState<PreviewTab>("posts");
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className={styles.root} data-compact={compact || undefined}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <p className={styles.title}>@{plan.username}</p>
          <p className={styles.sub}>Shared plan · swipe devices to preview</p>
        </div>
        <div className={styles.actions}>
          <a className={styles.home} href={`/?share=${encodeURIComponent(plan.id)}`}>
            Open GRID
          </a>
        </div>
      </header>
      <div className={styles.stageMobile}>
        <MobileProfile
          snapshot={plan.snapshot}
          planned={plan.planned}
          editMode={false}
          tab={tab}
          onTabChange={setTab}
          variant="app"
          onOpenMenu={() => setMenuOpen(true)}
        />
      </div>
      {compact ? null : (
        <div className={styles.stage}>
          <DeviceCarousel
            snapshot={plan.snapshot}
            planned={plan.planned}
            editMode={false}
            tab={tab}
            onTabChange={setTab}
            viewMode={viewMode}
            phoneModelId={phoneModelId}
            phoneScaleMode={phoneScaleMode}
            onViewModeChange={setViewMode}
            onPhoneModelIdChange={setPhoneModelId}
          />
        </div>
      )}
      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Shared plan">
        <p className={styles.sheetLede}>@{plan.username}</p>
        <a className={styles.sheetLink} href={`/?share=${encodeURIComponent(plan.id)}`}>
          Open GRID
        </a>
      </BottomSheet>
    </div>
  );
}

export function ShareMissing({ id }: { id: string }) {
  const compact = useIsCompact();

  return (
    <div className={styles.root} data-compact={compact || undefined}>
      <div className={styles.missing}>
        <p className={styles.title}>Share not found</p>
        <p className={styles.sub}>No planned look is stored for “{id}”.</p>
        <a className={styles.home} href="/">
          Back to GRID
        </a>
      </div>
    </div>
  );
}
