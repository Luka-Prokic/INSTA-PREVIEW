"use client";

import { IonIcon } from "@/lib/caka-admin";
import { useEffect, useState } from "react";
import { useWorkspace } from "@/features/planner/store";
import { useIsCompact } from "@/hooks/useIsCompact";
import { ManualImportModal } from "./ManualImportModal";
import { useMediaIntake } from "./MediaIntake";
import { AddPostIcon, MenuEqualsIcon } from "./PlanIcons";
import { PhoneControls } from "./PhoneControls";
import { PlannedList } from "./PlannedList";
import { SettingsCards } from "./SettingsCards";
import { ShareButton } from "./ShareButton";
import { SidebarSection } from "./SidebarSection";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./Shell.module.css";
import sideStyles from "./AppSidebar.module.css";

export function AppSidebar() {
  const {
    sidebarOpen,
    setSidebarOpen,
    snapshot,
    username,
    planned,
    setConnectOpen,
    clearPreview,
    profileEditOpen,
    setProfileEditOpen,
  } = useWorkspace();
  const compact = useIsCompact();
  const { openAddPicker } = useMediaIntake();
  const [clearArmed, setClearArmed] = useState(false);
  const contentCount = (snapshot?.fields.media.value?.length ?? 0) + planned.length;
  const contentEmpty = contentCount === 0;

  useEffect(() => {
    if (!clearArmed) return;
    const timer = window.setTimeout(() => setClearArmed(false), 3200);
    return () => window.clearTimeout(timer);
  }, [clearArmed]);

  useEffect(() => {
    setClearArmed(false);
  }, [username, snapshot?.fetchedAt]);

  useEffect(() => {
    if (!clearArmed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setClearArmed(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearArmed]);

  return (
    <aside className={styles.sidebar}>
      <div className={sideStyles.layers} data-rail={!sidebarOpen || undefined}>
        <div className={sideStyles.rail} aria-hidden={sidebarOpen || undefined} inert={sidebarOpen || undefined}>
          <div className={sideStyles.railActions}>
            <button type="button" className={sideStyles.railIcon} aria-label="Expand sidebar" onClick={() => setSidebarOpen(true)}>
              <MenuEqualsIcon />
            </button>
            {contentEmpty ?
              <button
                type="button"
                className={`${sideStyles.railIcon} ${sideStyles.railAdd}`}
                aria-label="Add content"
                disabled={!snapshot}
                onClick={openAddPicker}
              >
                <AddPostIcon />
              </button>
            : null}
          </div>
          {!contentEmpty ?
            <div className={sideStyles.railContent}>
              <PlannedList variant="rail" onAdd={openAddPicker} />
            </div>
          : null}
        </div>

        <div className={sideStyles.inner} aria-hidden={!sidebarOpen || undefined} inert={!sidebarOpen || undefined}>
          <div className={sideStyles.scroll}>
            <div className={sideStyles.brand}>
              <p className={sideStyles.brandTitle}>GRID</p>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={compact ? "Close menu" : "Collapse sidebar"}
                onClick={() => setSidebarOpen(false)}
              >
                <IonIcon name={compact ? "chevron-down-outline" : "chevron-back-outline"} />
              </button>
            </div>

            <SettingsCards>
              <SidebarSection title="Profile" collapsible={!compact}>
                <ul className={styles.card}>
                  <li>
                    <button type="button" className={`${styles.row} ${styles.rowBlue}`} onClick={() => setConnectOpen(true)}>
                      {username ? `Connected @${username}` : "Connect profile"}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={`${styles.row} ${styles.rowCenter}`}
                      onClick={() => setProfileEditOpen(true)}
                    >
                      Edit profile
                    </button>
                  </li>
                  {username ?
                    <li>
                      <button
                        type="button"
                        className={`${styles.row} ${styles.rowDanger}`}
                        data-armed={clearArmed || undefined}
                        aria-label={clearArmed ? "Confirm clear" : "Clear"}
                        onClick={() => {
                          if (clearArmed) {
                            setClearArmed(false);
                            void clearPreview();
                            return;
                          }
                          setClearArmed(true);
                        }}
                      >
                        <span key={clearArmed ? "armed" : "idle"} className={styles.swap}>
                          {clearArmed ? "Confirm clear" : "Clear"}
                        </span>
                      </button>
                    </li>
                  : null}
                </ul>
              </SidebarSection>

              <ThemeToggle />

              <SidebarSection title="Plan" collapsible={!compact}>
                <ul className={styles.card}>
                  <li>
                    <button type="button" className={styles.row} disabled={!snapshot} onClick={openAddPicker}>
                      <span className={styles.rowLabel}>
                        <AddPostIcon />
                        Add
                      </span>
                    </button>
                  </li>
                  <li className={sideStyles.mobileOnly}>
                    <ShareButton variant="row" />
                  </li>
                </ul>
              </SidebarSection>

              <SidebarSection
                title="Content"
                collapsible={!compact && !contentEmpty}
                summary={String(contentCount)}
              >
                {contentEmpty ? undefined : <PlannedList />}
              </SidebarSection>

              <div className={sideStyles.desktopOnly}>
                <PhoneControls />
              </div>
            </SettingsCards>
          </div>
        </div>
      </div>

      <ManualImportModal open={profileEditOpen} onOpenChange={setProfileEditOpen} />
    </aside>
  );
}
