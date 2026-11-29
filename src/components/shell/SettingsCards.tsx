"use client";

import type { ReactNode } from "react";
import styles from "./Shell.module.css";

/** Settings column layout - no pointer tilt / hot-follow. */
export function SettingsCards({ children }: { children: ReactNode }) {
  return <div className={styles.settingsColumn}>{children}</div>;
}
