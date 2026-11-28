"use client";

import { readStoredAdminTheme } from "@/lib/caka-admin";
import { applyPreviewTheme } from "@/features/theme/applyPreviewTheme";
import { watchExtensionReady } from "@/features/import/clientBridge";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { WorkspaceProvider } from "@/features/planner/store";

function ThemeSync({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyPreviewTheme(readStoredAdminTheme());
  }, []);
  useEffect(() => watchExtensionReady(), []);
  return children;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeSync>
      <WorkspaceProvider>{children}</WorkspaceProvider>
    </ThemeSync>
  );
}
