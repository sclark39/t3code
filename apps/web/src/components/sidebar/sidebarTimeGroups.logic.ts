// Fork-only: groups the sidebar's Active threads by when they were last worked on.
import * as Schema from "effect/Schema";

const SIDEBAR_TIME_BUCKETS = ["today", "last3Days", "lastWeek", "lastMonth", "older"] as const;
export type SidebarTimeBucket = (typeof SIDEBAR_TIME_BUCKETS)[number];

// Stored values written by the older View menu also hold folders and other levels; they are ignored.
export const SidebarViewSettingsSchema = Schema.Struct({
  groupBy: Schema.Array(Schema.String),
  collapsed: Schema.Array(Schema.String),
});
export type SidebarViewSettings = typeof SidebarViewSettingsSchema.Type;

export const SIDEBAR_VIEW_STORAGE_KEY = "t3code:sidebar:view";

export const DEFAULT_SIDEBAR_VIEW_SETTINGS: SidebarViewSettings = { groupBy: [], collapsed: [] };

export const SIDEBAR_TIME_LEVEL = "time";

export const sidebarTimeGroupId = (bucket: SidebarTimeBucket) => `time:${bucket}`;

export function sidebarTimeBucket(activityMs: number, nowMs: number): SidebarTimeBucket {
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
function sidebarThreadActivityMs(thread: ThreadActivityInput): number {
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

export type SidebarTimeGroupRow<TThread> =
  | {
      readonly kind: "header";
      readonly bucket: SidebarTimeBucket;
      readonly collapsed: boolean;
      /** Threads the closed group keeps out of the list. */
      readonly hiddenThreads: readonly TThread[];
    }
  | { readonly kind: "thread"; readonly thread: TThread; readonly bucket: SidebarTimeBucket };

/**
 * The rows to draw, top to bottom: each time group's header, then its threads in the order they
 * were given. A closed group lists only the open thread.
 */
export function groupSidebarThreadsByTime<TThread extends ThreadActivityInput>(input: {
  readonly threads: readonly TThread[];
  readonly nowMs: number;
  readonly collapsedIds: ReadonlySet<string>;
  readonly isRouteThread: (thread: TThread) => boolean;
}): Array<SidebarTimeGroupRow<TThread>> {
  const byBucket = new Map<SidebarTimeBucket, TThread[]>();
  for (const thread of input.threads) {
    const bucket = sidebarTimeBucket(sidebarThreadActivityMs(thread), input.nowMs);
    const group = byBucket.get(bucket);
    if (group) group.push(thread);
    else byBucket.set(bucket, [thread]);
  }
  const rows: Array<SidebarTimeGroupRow<TThread>> = [];
  for (const bucket of SIDEBAR_TIME_BUCKETS) {
    const threads = byBucket.get(bucket);
    if (threads === undefined) continue;
    const collapsed = input.collapsedIds.has(sidebarTimeGroupId(bucket));
    const listed = collapsed ? threads.filter(input.isRouteThread) : threads;
    rows.push({
      kind: "header",
      bucket,
      collapsed,
      hiddenThreads: collapsed ? threads.filter((thread) => !input.isRouteThread(thread)) : [],
    });
    for (const thread of listed) rows.push({ kind: "thread", thread, bucket });
  }
  return rows;
}

/**
 * Turns a drop in the grouped list into the ungrouped Active order the planner writes keys for.
 * A thread moves beside a neighbor of its own time group. A thread dragged in from another
 * section has no place to keep, so it lands beside whichever neighbor it was dropped on.
 * Null rejects the drop.
 */
export function resolveSidebarTimeGroupActiveOrder(input: {
  readonly activeKey: string;
  /** The Active rows as drawn, after the move. */
  readonly renderedOrder: readonly string[];
  /** Every Active thread in ungrouped order, before the move. */
  readonly flatOrder: readonly string[];
  readonly bucketByThreadKey: ReadonlyMap<string, SidebarTimeBucket>;
  readonly fromOtherSection: boolean;
}): string[] | null {
  const { activeKey, renderedOrder, bucketByThreadKey } = input;
  const index = renderedOrder.indexOf(activeKey);
  if (index === -1) return null;
  const bucket = bucketByThreadKey.get(activeKey);
  const flat = input.flatOrder.filter((key) => key !== activeKey);
  const isNeighbor = (key: string | undefined): key is string =>
    key !== undefined &&
    flat.includes(key) &&
    (input.fromOtherSection || (bucket !== undefined && bucketByThreadKey.get(key) === bucket));
  const previous = renderedOrder[index - 1];
  const next = renderedOrder[index + 1];
  const anchor = isNeighbor(previous)
    ? flat.indexOf(previous) + 1
    : isNeighbor(next)
      ? flat.indexOf(next)
      : input.fromOtherSection && flat.length === 0
        ? 0
        : -1;
  if (anchor === -1) return null;
  flat.splice(anchor, 0, activeKey);
  return flat;
}
