// Fork-only: the sidebar View menu's choices, stored on this device.
import { useSyncExternalStore } from "react";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  writeLocalStorageValue,
} from "../../hooks/useLocalStorage";
import {
  DEFAULT_SIDEBAR_VIEW_SETTINGS,
  SIDEBAR_VIEW_STORAGE_KEY,
  SidebarViewSettingsSchema,
  reorderSidebarViewGroups,
  type SidebarViewSettings,
} from "./sidebarView.logic";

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

export function updateSidebarViewSettings(
  update: (current: SidebarViewSettings) => SidebarViewSettings,
): void {
  writeLocalStorageValue(
    SIDEBAR_VIEW_STORAGE_KEY,
    update,
    DEFAULT_SIDEBAR_VIEW_SETTINGS,
    SidebarViewSettingsSchema,
  );
}

export function toggleSidebarViewGroup(nodeId: string): void {
  updateSidebarViewSettings((current) => ({
    ...current,
    collapsed: current.collapsed.includes(nodeId)
      ? current.collapsed.filter((id) => id !== nodeId)
      : [...current.collapsed, nodeId],
  }));
}

export function reorderSidebarViewGroup(
  input: Omit<Parameters<typeof reorderSidebarViewGroups>[0], "groupOrder">,
): void {
  updateSidebarViewSettings((current) => ({
    ...current,
    groupOrder: reorderSidebarViewGroups({ ...input, groupOrder: current.groupOrder }),
  }));
}

export function useSidebarViewSettings(): SidebarViewSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
