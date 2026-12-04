// Fork-only: a group header in the sidebar's grouped view (folder, project or time).
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type { ContextMenuSource } from "@t3tools/contracts";
import { ChevronDownIcon, FolderIcon, PlusIcon } from "lucide-react";
import { useGT } from "gt-react";
import { memo, useState, type DragEvent } from "react";

import { cn } from "~/lib/utils";
import { contextMenuSourceOf } from "../../contextMenuSource";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { resolveSidebarFolderDot, resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import type { SidebarViewRow, SidebarViewTimeBucket } from "./sidebarView.logic";

type HeaderRow = Extract<
  SidebarViewRow<EnvironmentThreadShell, SidebarProjectSnapshot>,
  { kind: "header" }
>;

const DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  unread: "bg-success",
  working: "bg-info",
} as const;

/** The header's sidebar tree row; the rows under it name it as their parent. */
export function sidebarViewGroupRowId(nodeId: string) {
  return `view-group:${nodeId}`;
}

// A header drag stays inside the list, so the group being dragged is tracked here.
let draggedGroup: { orderId: string; siblingOrderIds: readonly string[] } | null = null;

function useTimeBucketLabel(): (bucket: SidebarViewTimeBucket) => string {
  const gt = useGT();
  return (bucket) => {
    switch (bucket) {
      case "today":
        return gt({ context: "sidebar time group" })`Today`;
      case "last3Days":
        return gt({ context: "sidebar time group" })`Last 3 days`;
      case "lastWeek":
        return gt({ context: "sidebar time group" })`Last week`;
      case "lastMonth":
        return gt({ context: "sidebar time group" })`Last month`;
      case "older":
        return gt({ context: "sidebar time group" })`Older`;
    }
  };
}

export const SidebarViewGroupHeader = memo(function SidebarViewGroupHeader(props: {
  row: HeaderRow;
  onToggle: (nodeId: string) => void;
  onNewThread: (group: SidebarProjectSnapshot) => void;
  onProjectContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
  onReorder: (input: {
    siblingOrderIds: readonly string[];
    movedId: string;
    targetId: string;
    position: "before" | "after";
  }) => void;
}) {
  const gt = useGT();
  const timeBucketLabel = useTimeBucketLabel();
  const { node, collapsed, hiddenThreads, siblingOrderIds } = props.row;
  const { header, depth, orderId } = node;
  const rowId = sidebarViewGroupRowId(node.id);
  const [dropPosition, setDropPosition] = useState<"before" | "after" | null>(null);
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
  const project = header.kind === "project" ? header.project : null;
  const label =
    header.kind === "project"
      ? header.project.displayName
      : header.kind === "folder"
        ? header.folder.name
        : header.kind === "time"
          ? timeBucketLabel(header.bucket)
          : gt({ context: "sidebar group for threads without a listed project" })`Other`;
  const top = depth === 0;

  const acceptsDrop = () =>
    orderId !== null &&
    draggedGroup !== null &&
    draggedGroup.orderId !== orderId &&
    siblingOrderIds.includes(draggedGroup.orderId);
  const positionOf = (event: DragEvent<HTMLLIElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return event.clientY < box.top + box.height / 2 ? "before" : "after";
  };

  return (
    <li
      data-testid="sidebar-view-group"
      data-view-group-kind={header.kind}
      draggable={orderId !== null}
      onDragStart={(event) => {
        if (orderId === null) return;
        draggedGroup = { orderId, siblingOrderIds };
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-t3-sidebar-group", orderId);
      }}
      onDragEnd={() => {
        draggedGroup = null;
        setDropPosition(null);
      }}
      onDragOver={(event) => {
        if (!acceptsDrop()) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropPosition(positionOf(event));
      }}
      onDragLeave={() => setDropPosition(null)}
      onDrop={(event) => {
        if (!acceptsDrop() || draggedGroup === null || orderId === null) return;
        event.preventDefault();
        props.onReorder({
          siblingOrderIds,
          movedId: draggedGroup.orderId,
          targetId: orderId,
          position: positionOf(event),
        });
        draggedGroup = null;
        setDropPosition(null);
      }}
      className={cn(
        "group/view-group relative list-none",
        top ? "mt-2 first:mt-0" : "mt-0.5",
        dropPosition === "before" &&
          "before:absolute before:inset-x-1 before:-top-px before:h-0.5 before:rounded-full before:bg-primary before:content-['']",
        dropPosition === "after" &&
          "after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary after:content-['']",
      )}
    >
      <button
        type="button"
        data-sidebar-row={rowId}
        data-sidebar-parent={
          node.parentId === null ? undefined : sidebarViewGroupRowId(node.parentId)
        }
        aria-expanded={!collapsed}
        onClick={() => props.onToggle(node.id)}
        onContextMenu={(event) => {
          if (project === null) return;
          event.preventDefault();
          props.onProjectContextMenu(
            project,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
        className={cn(
          "flex w-full cursor-pointer items-center rounded-(--control-radius) px-(--sidebar-row-content-inset) text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          top ? "h-8 gap-2.5" : depth === 1 ? "h-6 gap-2" : "h-5 gap-2",
        )}
      >
        {top && project ? (
          <ProjectFavicon
            project={project}
            fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
            className="size-4 shrink-0"
          />
        ) : top && header.kind === "folder" ? (
          <FolderIcon aria-hidden className="size-4 shrink-0 text-sidebar-muted-foreground" />
        ) : null}
        <span
          data-testid="sidebar-view-group-label"
          className={cn(
            "min-w-0 flex-1 truncate",
            top
              ? "text-sm font-medium text-sidebar-foreground/90"
              : depth === 1
                ? "text-xs font-medium text-sidebar-muted-foreground"
                : "text-xs text-sidebar-muted-foreground/70",
          )}
        >
          {label}
        </span>
        {dot ? (
          <span className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASS_NAME[dot])} />
        ) : null}
        {collapsed && hiddenThreads.length > 0 ? (
          <span
            className={cn(
              "shrink-0 text-xs tabular-nums text-sidebar-muted-foreground",
              project &&
                "group-hover/view-group:invisible group-has-[[data-sidebar-action-for]:focus]/view-group:invisible",
            )}
          >
            {hiddenThreads.length}
          </span>
        ) : project ? (
          // Keeps the chevron clear of the new-thread button, which shows on hover.
          <span className="w-4 shrink-0" />
        ) : null}
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground transition-transform",
            collapsed && "-rotate-90",
          )}
        />
      </button>
      {project ? (
        <span className="absolute inset-y-0 right-6 flex items-center opacity-0 focus-within:opacity-100 group-hover/view-group:opacity-100 pointer-coarse:opacity-100">
          <SharedTooltipTrigger
            render={
              <Button
                data-sidebar-action-for={rowId}
                size="icon-xs"
                variant="ghost-muted"
                aria-label={gt`New thread in ${{ project: project.displayName }}`}
                onClick={() => props.onNewThread(project)}
              />
            }
            label={gt`New thread in ${{ project: project.displayName }}`}
          >
            <PlusIcon aria-hidden />
          </SharedTooltipTrigger>
        </span>
      ) : null}
    </li>
  );
});
