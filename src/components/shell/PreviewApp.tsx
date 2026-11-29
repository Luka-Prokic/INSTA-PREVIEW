"use client";

import { usePresence } from "@/hooks/usePresence";
import { useIsCompact } from "@/hooks/useIsCompact";
import { useWorkspace } from "@/features/planner/store";
import { useEffect, useRef } from "react";
import { AppSidebar } from "./AppSidebar";
import { ConnectForm } from "./ConnectForm";
import { MediaIntake } from "./MediaIntake";
import { PreviewStage } from "./PreviewStage";
import { PreviewToolbar } from "./PreviewToolbar";
import styles from "./Shell.module.css";

export function PreviewApp() {
  const { sidebarOpen, setSidebarOpen, connectOpen, setConnectOpen, snapshot, hydrated } =
    useWorkspace();
  const compact = useIsCompact();
  const dialogOpen = Boolean(connectOpen && snapshot);
  const dialog = usePresence(dialogOpen);
  const wasCompact = useRef(false);

  // Mobile starts with the preview fullscreen; sheet opens from the = menu.
  useEffect(() => {
    if (compact && !wasCompact.current) {
      setSidebarOpen(false);
    }
    wasCompact.current = compact;
  }, [compact, setSidebarOpen]);

  return (
    <MediaIntake>
      <div
        className={`adminRoot ${styles.root}`}
        data-rail={!sidebarOpen || undefined}
        data-sidebar-open={(compact && sidebarOpen) || undefined}
        data-compact={compact || undefined}
      >
        <AppSidebar />
        <div className={styles.main}>
          <PreviewToolbar />
          <div className={styles.previewArea}>
            {!hydrated ?
              <div className={styles.empty}>
                <p className={styles.muted}>Loading workspace...</p>
              </div>
            : connectOpen && !snapshot ?
              <div className={styles.empty}>
                <ConnectForm variant="panel" />
              </div>
            : <>
                <PreviewStage />
                {dialog.mounted ?
                  <ConnectForm
                    variant="dialog"
                    closing={dialog.closing}
                    onClose={() => setConnectOpen(false)}
                  />
                : null}
              </>
            }
          </div>
        </div>
      </div>
    </MediaIntake>
  );
}
