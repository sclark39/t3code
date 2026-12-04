// Fork-only: the sidebar View menu's grouping of Active threads by folder, project and time.
import * as Schema from "effect/Schema";

export const SIDEBAR_VIEW_LEVELS = ["folder", "project", "time"] as const;
export type SidebarViewLevel = (typeof SIDEBAR_VIEW_LEVELS)[number];

const SIDEBAR_VIEW_TIME_BUCKETS = ["today", "last3Days", "lastWeek", "lastMonth", "older"] as const;
export type SidebarViewTimeBucket = (typeof SIDEBAR_VIEW_TIME_BUCKETS)[number];

const SidebarViewFolderSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  projectKeys: Schema.Array(Schema.String),
});
export type SidebarViewFolder = typeof SidebarViewFolderSchema.Type;

export const SidebarViewSettingsSchema = Schema.Struct({
  groupBy: Schema.Array(Schema.Literals(SIDEBAR_VIEW_LEVELS)),
  settled: Schema.Literals(["shelf", "hidden"]),
  folders: Schema.Array(SidebarViewFolderSchema),
  /** Group ids the user dragged into place, in order. Groups not listed order themselves. */
  groupOrder: Schema.Array(Schema.String),
  collapsed: Schema.Array(Schema.String),
});
export type SidebarViewSettings = typeof SidebarViewSettingsSchema.Type;

export const SIDEBAR_VIEW_STORAGE_KEY = "t3code:sidebar:view";

export const DEFAULT_SIDEBAR_VIEW_SETTINGS: SidebarViewSettings = {
  groupBy: [],
  settled: "shelf",
  folders: [],
  groupOrder: [],
  collapsed: [],
};

const FOLDER_SCOPE_PREFIX = "view-folder:";

export function sidebarViewFolderScopeValue(folderId: string): string {
  return `${FOLDER_SCOPE_PREFIX}${folderId}`;
}

export function sidebarViewFolderIdFromScopeValue(value: string): string | null {
  return value.startsWith(FOLDER_SCOPE_PREFIX) ? value.slice(FOLDER_SCOPE_PREFIX.length) : null;
}

/** Clicking a level adds it as the innermost grouping; clicking it again removes it. */
export function toggleSidebarViewLevel(
  groupBy: readonly SidebarViewLevel[],
  level: SidebarViewLevel,
): SidebarViewLevel[] {
  return groupBy.includes(level)
    ? groupBy.filter((candidate) => candidate !== level)
    : [...groupBy, level];
}

/** A project sits in at most one folder. */
export function assignSidebarViewFolder(
  folders: readonly SidebarViewFolder[],
  projectKey: string,
  folderId: string | null,
): SidebarViewFolder[] {
  return folders.map((folder) => {
    const without = folder.projectKeys.filter((key) => key !== projectKey);
    return {
      ...folder,
      projectKeys: folder.id === folderId ? [...without, projectKey] : without,
    };
  });
}

export function sidebarViewTimeBucket(activityMs: number, nowMs: number): SidebarViewTimeBucket {
  const now = new Date(nowMs);
  const startOfDay = (daysAgo: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
  if (activityMs >= startOfDay(0)) return "today";
  if (activityMs >= startOfDay(2)) return "last3Days";
  if (activityMs >= startOfDay(6)) return "lastWeek";
  if (activityMs >= startOfDay(29)) return "lastMonth";
  return "older";
}

type ThreadActivityInput = {
  readonly createdAt: string;
  readonly latestUserAuthoredMessageAt?: string | null | undefined;
  readonly latestRun: {
    readonly requestedAt: string | null;
    readonly completedAt: string | null;
  } | null;
};

/** The last time the user sent a message or a run started or finished. */
export function sidebarViewThreadActivityMs(thread: ThreadActivityInput): number {
  let latest = 0;
  for (const iso of [
    thread.createdAt,
    thread.latestUserAuthoredMessageAt,
    thread.latestRun?.requestedAt,
    thread.latestRun?.completedAt,
  ]) {
    const ms = iso ? Date.parse(iso) : Number.NaN;
    if (Number.isFinite(ms) && ms > latest) latest = ms;
  }
  return latest;
}

type ViewThread = { readonly environmentId: string; readonly projectId: string };
type ViewProject = {
  readonly projectKey: string;
  readonly memberProjectRefs: ReadonlyArray<{
    readonly environmentId: string;
    readonly projectId: string;
  }>;
};

export type SidebarViewHeader<TProject> =
  | { readonly kind: "folder"; readonly folder: SidebarViewFolder }
  | { readonly kind: "project"; readonly project: TProject }
  | { readonly kind: "time"; readonly bucket: SidebarViewTimeBucket }
  // Threads whose project the sidebar does not list.
  | { readonly kind: "other" };

export interface SidebarViewNode<TThread, TProject> {
  /** Unique along the path from the root, so the same project under two time groups differs. */
  readonly id: string;
  /** Identifies the group for manual ordering; null where the order is fixed. */
  readonly orderId: string | null;
  readonly parentId: string | null;
  readonly depth: number;
  readonly header: SidebarViewHeader<TProject>;
  readonly children: ReadonlyArray<SidebarViewNode<TThread, TProject>>;
  /** Set on leaves only, in the order the threads were given. */
  readonly threads: readonly TThread[];
  readonly count: number;
}

interface Bucket<TThread, TProject> {
  readonly key: string;
  readonly orderId: string | null;
  readonly header: SidebarViewHeader<TProject>;
  readonly projectKey: string | null;
  readonly rank: number;
  readonly threads: TThread[];
}

/**
 * Splits threads into nested groups, one level per entry of `levels`. Grouping never
 * reorders threads: each leaf keeps the order of `threads`. Groups follow `projects`
 * order (a folder follows its first project) unless the user arranged them.
 */
export function buildSidebarViewTree<
  TThread extends ViewThread,
  TProject extends ViewProject,
>(input: {
  readonly levels: readonly SidebarViewLevel[];
  readonly threads: readonly TThread[];
  readonly projects: readonly TProject[];
  readonly folders: readonly SidebarViewFolder[];
  readonly groupOrder: readonly string[];
  readonly activityMs: (thread: TThread) => number;
  readonly nowMs: number;
}): Array<SidebarViewNode<TThread, TProject>> {
  const { projects, folders, groupOrder } = input;
  const projectByRef = new Map<string, TProject>();
  const projectRank = new Map<string, number>();
  projects.forEach((project, index) => {
    projectRank.set(project.projectKey, index);
    for (const ref of project.memberProjectRefs) {
      projectByRef.set(`${ref.environmentId}:${ref.projectId}`, project);
    }
  });
  const folderByProjectKey = new Map<string, SidebarViewFolder>();
  const folderRank = new Map<string, number>();
  for (const folder of folders) {
    let rank = Number.POSITIVE_INFINITY;
    for (const projectKey of folder.projectKeys) {
      folderByProjectKey.set(projectKey, folder);
      rank = Math.min(rank, projectRank.get(projectKey) ?? Number.POSITIVE_INFINITY);
    }
    folderRank.set(folder.id, rank);
  }
  const manualRank = new Map(groupOrder.map((id, index) => [id, index] as const));

  const projectBucket = (
    project: TProject | undefined,
  ): Omit<Bucket<TThread, TProject>, "threads"> =>
    project === undefined
      ? {
          key: "other",
          orderId: null,
          header: { kind: "other" },
          projectKey: null,
          rank: Number.POSITIVE_INFINITY,
        }
      : {
          key: `project:${project.projectKey}`,
          orderId: `project:${project.projectKey}`,
          header: { kind: "project", project },
          projectKey: project.projectKey,
          rank: projectRank.get(project.projectKey) ?? Number.POSITIVE_INFINITY,
        };

  const bucketOf = (
    level: SidebarViewLevel,
    thread: TThread,
  ): Omit<Bucket<TThread, TProject>, "threads"> => {
    if (level === "time") {
      const bucket = sidebarViewTimeBucket(input.activityMs(thread), input.nowMs);
      return {
        key: `time:${bucket}`,
        orderId: null,
        header: { kind: "time", bucket },
        projectKey: null,
        rank: SIDEBAR_VIEW_TIME_BUCKETS.indexOf(bucket),
      };
    }
    const project = projectByRef.get(`${thread.environmentId}:${thread.projectId}`);
    const folder =
      level === "folder" && project ? folderByProjectKey.get(project.projectKey) : undefined;
    if (folder === undefined) return projectBucket(project);
    return {
      key: `folder:${folder.id}`,
      orderId: `folder:${folder.id}`,
      header: { kind: "folder", folder },
      projectKey: null,
      rank: folderRank.get(folder.id) ?? Number.POSITIVE_INFINITY,
    };
  };

  const expand = (
    threads: readonly TThread[],
    levels: readonly SidebarViewLevel[],
    parentId: string | null,
    depth: number,
    underProject: boolean,
  ): Pick<SidebarViewNode<TThread, TProject>, "children" | "threads"> => {
    // A project that stands beside the folders is already its own group.
    const remaining = underProject ? levels.filter((level) => level === "time") : levels;
    const [level, ...rest] = remaining;
    if (level === undefined) return { children: [], threads };
    const buckets = new Map<string, Bucket<TThread, TProject>>();
    for (const thread of threads) {
      const bucket = bucketOf(level, thread);
      const existing = buckets.get(bucket.key);
      if (existing) existing.threads.push(thread);
      else buckets.set(bucket.key, { ...bucket, threads: [thread] });
    }
    const ordered = [...buckets.values()].sort((left, right) => {
      const leftManual = left.orderId === null ? undefined : manualRank.get(left.orderId);
      const rightManual = right.orderId === null ? undefined : manualRank.get(right.orderId);
      // Arranged groups hold their place below the ones that order themselves.
      if (leftManual !== undefined || rightManual !== undefined) {
        if (leftManual === undefined) return left.header.kind === "other" ? 1 : -1;
        if (rightManual === undefined) return right.header.kind === "other" ? -1 : 1;
        return leftManual - rightManual;
      }
      return left.rank - right.rank || left.key.localeCompare(right.key);
    });
    return {
      threads: [],
      children: ordered.map((bucket) => {
        const id = parentId === null ? bucket.key : `${parentId}/${bucket.key}`;
        return {
          id,
          orderId: bucket.orderId,
          parentId,
          depth,
          header: bucket.header,
          count: bucket.threads.length,
          ...expand(
            bucket.threads,
            rest,
            id,
            depth + 1,
            underProject || bucket.projectKey !== null,
          ),
        };
      }),
    };
  };

  return [...expand(input.threads, input.levels, null, 0, false).children];
}

export type SidebarViewRow<TThread, TProject> =
  | {
      readonly kind: "header";
      readonly node: SidebarViewNode<TThread, TProject>;
      readonly collapsed: boolean;
      /** Threads the closed group keeps out of the list. */
      readonly hiddenThreads: readonly TThread[];
      /** Sibling group ids in display order, for dragging the header. */
      readonly siblingOrderIds: readonly string[];
    }
  | { readonly kind: "thread"; readonly thread: TThread; readonly parentId: string };

function threadsUnder<TThread, TProject>(node: SidebarViewNode<TThread, TProject>): TThread[] {
  return node.children.length === 0
    ? [...node.threads]
    : node.children.flatMap((child) => threadsUnder(child));
}

/** The rows to draw, top to bottom. A closed group lists only the open thread. */
export function flattenSidebarViewTree<TThread, TProject>(
  nodes: ReadonlyArray<SidebarViewNode<TThread, TProject>>,
  collapsedIds: ReadonlySet<string>,
  isRouteThread: (thread: TThread) => boolean,
): Array<SidebarViewRow<TThread, TProject>> {
  const rows: Array<SidebarViewRow<TThread, TProject>> = [];
  const visit = (siblings: ReadonlyArray<SidebarViewNode<TThread, TProject>>) => {
    const siblingOrderIds = siblings.flatMap((node) =>
      node.orderId === null ? [] : [node.orderId],
    );
    for (const node of siblings) {
      const collapsed = collapsedIds.has(node.id);
      if (collapsed) {
        const all = threadsUnder(node);
        rows.push({
          kind: "header",
          node,
          collapsed,
          hiddenThreads: all.filter((thread) => !isRouteThread(thread)),
          siblingOrderIds,
        });
        for (const thread of all) {
          if (isRouteThread(thread)) rows.push({ kind: "thread", thread, parentId: node.id });
        }
        continue;
      }
      rows.push({ kind: "header", node, collapsed, hiddenThreads: [], siblingOrderIds });
      if (node.children.length > 0) visit(node.children);
      else
        for (const thread of node.threads) rows.push({ kind: "thread", thread, parentId: node.id });
    }
  };
  visit(nodes);
  return rows;
}

/** The innermost group of every thread, keyed by `threadKey`. */
export function sidebarViewLeafIds<TThread, TProject>(
  nodes: ReadonlyArray<SidebarViewNode<TThread, TProject>>,
  threadKey: (thread: TThread) => string,
): Map<string, string> {
  const leafIds = new Map<string, string>();
  const visit = (node: SidebarViewNode<TThread, TProject>) => {
    for (const thread of node.threads) leafIds.set(threadKey(thread), node.id);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return leafIds;
}

/**
 * Turns a drop in the grouped list into the ungrouped Active order the planner writes keys
 * for. A thread moves only beside a neighbor of its own innermost group; null rejects the drop.
 */
export function resolveSidebarViewActiveOrder(input: {
  readonly activeKey: string;
  /** The Active rows as drawn, after the move. */
  readonly renderedOrder: readonly string[];
  /** Every Active thread in ungrouped order, before the move. */
  readonly flatOrder: readonly string[];
  readonly leafIdByThreadKey: ReadonlyMap<string, string>;
}): string[] | null {
  const { activeKey, renderedOrder, leafIdByThreadKey } = input;
  const index = renderedOrder.indexOf(activeKey);
  const leafId = leafIdByThreadKey.get(activeKey);
  if (index === -1 || leafId === undefined) return null;
  const sameGroup = (key: string | undefined) =>
    key !== undefined && leafIdByThreadKey.get(key) === leafId;
  const previous = renderedOrder[index - 1];
  const next = renderedOrder[index + 1];
  const flat = input.flatOrder.filter((key) => key !== activeKey);
  const anchor = sameGroup(previous)
    ? flat.indexOf(previous!) + 1
    : sameGroup(next)
      ? flat.indexOf(next!)
      : -1;
  if (anchor === -1) return null;
  flat.splice(anchor, 0, activeKey);
  return flat;
}

/**
 * Moves a group header among its siblings. The moved group and every sibling below it
 * become arranged; siblings above keep ordering themselves.
 */
export function reorderSidebarViewGroups(input: {
  readonly siblingOrderIds: readonly string[];
  readonly movedId: string;
  readonly targetId: string;
  readonly position: "before" | "after";
  readonly groupOrder: readonly string[];
}): string[] {
  const { movedId, targetId, groupOrder } = input;
  if (movedId === targetId || !input.siblingOrderIds.includes(targetId)) return [...groupOrder];
  const siblings = input.siblingOrderIds.filter((id) => id !== movedId);
  siblings.splice(siblings.indexOf(targetId) + (input.position === "after" ? 1 : 0), 0, movedId);
  const arranged = new Set(groupOrder);
  const firstArranged = siblings.findIndex((id) => id === movedId || arranged.has(id));
  const block = siblings.slice(firstArranged);
  const inBlock = new Set(block);
  const anchorIndex = groupOrder.findIndex((id) => inBlock.has(id));
  const rest = groupOrder.filter((id) => !inBlock.has(id));
  const insertAt =
    anchorIndex === -1
      ? rest.length
      : groupOrder.slice(0, anchorIndex).filter((id) => !inBlock.has(id)).length;
  return [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)];
}
