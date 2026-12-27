// Fork-only: a time group's header in the sidebar's Active list.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { ChevronDownIcon } from "lucide-react";
import { useGT } from "gt-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { useUiStateStore } from "../../uiStateStore";
import { resolveSidebarFolderDot, resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { sidebarTimeGroupId, type SidebarTimeBucket } from "./sidebarTimeGroups.logic";

const DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  unread: "bg-success",
  working: "bg-info",
} as const;

/** The header's sidebar tree row; the rows under it name it as their parent. */
export function sidebarTimeGroupRowId(bucket: SidebarTimeBucket) {
  return `view-group:${sidebarTimeGroupId(bucket)}`;
}

export const SidebarTimeGroupHeader = memo(function SidebarTimeGroupHeader(props: {
  bucket: SidebarTimeBucket;
  collapsed: boolean;
  hiddenThreads: readonly EnvironmentThreadShell[];
  onToggle: (groupId: string) => void;
}) {
  const gt = useGT();
  const { bucket, collapsed, hiddenThreads } = props;
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const dot =
    hiddenThreads.length > 0
      ? resolveSidebarFolderDot(
          hiddenThreads.map((thread) => ({
            ...thread,
            lastVisitedAt: resolveThreadLastVisitedAt(
              thread.lastVisitedAt,
              localLastVisitedAtById[
                scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))
              ],
            ),
          })),
        )
      : null;
  const label =
    bucket === "today"
      ? gt({ context: "sidebar time group" })`Today`
      : bucket === "last3Days"
        ? gt({ context: "sidebar time group" })`Last 3 days`
        : bucket === "lastWeek"
          ? gt({ context: "sidebar time group" })`Last week`
          : bucket === "lastMonth"
            ? gt({ context: "sidebar time group" })`Last month`
            : gt({ context: "sidebar time group" })`Older`;

  return (
    <li
      data-testid="sidebar-time-group"
      data-time-group={bucket}
      className="mt-2 list-none first:mt-0"
    >
      <button
        type="button"
        data-sidebar-row={sidebarTimeGroupRowId(bucket)}
        aria-expanded={!collapsed}
        onClick={() => props.onToggle(sidebarTimeGroupId(bucket))}
        className="flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-(--control-radius) px-(--sidebar-row-content-inset) text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          data-testid="sidebar-time-group-label"
          className="min-w-0 flex-1 truncate text-sm font-medium text-sidebar-foreground/90"
        >
          {label}
        </span>
        {dot ? (
          <span className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASS_NAME[dot])} />
        ) : null}
        {collapsed && hiddenThreads.length > 0 ? (
          <span className="shrink-0 text-xs tabular-nums text-sidebar-muted-foreground">
            {hiddenThreads.length}
          </span>
        ) : null}
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground transition-transform",
            collapsed && "-rotate-90",
          )}
        />
      </button>
    </li>
  );
});
