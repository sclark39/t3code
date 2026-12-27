// Fork-only: the sidebar View menu's choices, stored on this device.
import { useState, useSyncExternalStore } from "react";

import { useDeadlinePassed } from "../../hooks/useDeadline";
import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  writeLocalStorageValue,
} from "../../hooks/useLocalStorage";
import {
  DEFAULT_SIDEBAR_VIEW_SETTINGS,
  SIDEBAR_TIME_LEVEL,
  SIDEBAR_VIEW_STORAGE_KEY,
  SidebarViewSettingsSchema,
  type SidebarViewSettings,
} from "./sidebarTimeGroups.logic";

// The sidebar re-renders on every thread update; one decoded value per stored string keeps
// the grouped list from being rebuilt each time.
let cached: { raw: string | null; value: SidebarViewSettings } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(SIDEBAR_VIEW_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): SidebarViewSettings {
  const raw = readRaw();
  if (cached === null || cached.raw !== raw) {
    cached = {
      raw,
      value: readLocalStorageValue(
        SIDEBAR_VIEW_STORAGE_KEY,
        DEFAULT_SIDEBAR_VIEW_SETTINGS,
        SidebarViewSettingsSchema,
      ),
    };
  }
  return cached.value;
}

const subscribe = (onChange: () => void) =>
  subscribeLocalStorageKey(SIDEBAR_VIEW_STORAGE_KEY, onChange);

function updateSidebarViewSettings(
  update: (current: SidebarViewSettings) => SidebarViewSettings,
): void {
  writeLocalStorageValue(
    SIDEBAR_VIEW_STORAGE_KEY,
    update,
    DEFAULT_SIDEBAR_VIEW_SETTINGS,
    SidebarViewSettingsSchema,
  );
}

export function setSidebarTimeGrouping(enabled: boolean): void {
  updateSidebarViewSettings((current) => ({
    ...current,
    groupBy: enabled ? [SIDEBAR_TIME_LEVEL] : [],
  }));
}

export function toggleSidebarTimeGroup(groupId: string): void {
  updateSidebarViewSettings((current) => ({
    ...current,
    collapsed: current.collapsed.includes(groupId)
      ? current.collapsed.filter((id) => id !== groupId)
      : [...current.collapsed, groupId],
  }));
}

export function useSidebarViewSettings(): SidebarViewSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** `Date.now()` read at mount and again at each local midnight, when threads change time group. */
export function useSidebarTimeGroupNow(): number {
  const [clockMs, setClockMs] = useState(() => Date.now());
  const clock = new Date(clockMs);
  const nextMidnightMs = new Date(
    clock.getFullYear(),
    clock.getMonth(),
    clock.getDate() + 1,
  ).getTime();
  if (useDeadlinePassed(nextMidnightMs)) setClockMs(() => Math.max(Date.now(), nextMidnightMs));
  return clockMs;
}
