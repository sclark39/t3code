import { describe, expect, it } from "vite-plus/test";

import {
  groupSidebarThreadsByTime,
  resolveSidebarTimeGroupActiveOrder,
  sidebarTimeBucket,
  type SidebarTimeBucket,
} from "./sidebarTimeGroups.logic";

const NOW = new Date(2026, 11, 27, 15, 0).getTime();
const daysAgo = (days: number, hour = 12) => new Date(2026, 11, 27 - days, hour).getTime();

const thread = (id: string, activityMs: number) => ({
  id,
  createdAt: new Date(activityMs - 1_000).toISOString(),
  latestUserAuthoredMessageAt: new Date(activityMs).toISOString(),
  latestRun: null,
});

describe("sidebarTimeBucket", () => {
  it("counts whole calendar days back from today", () => {
    expect(sidebarTimeBucket(daysAgo(0, 0), NOW)).toBe("today");
    expect(sidebarTimeBucket(daysAgo(1, 23), NOW)).toBe("last3Days");
    expect(sidebarTimeBucket(daysAgo(2, 0), NOW)).toBe("last3Days");
    expect(sidebarTimeBucket(daysAgo(3, 23), NOW)).toBe("lastWeek");
    expect(sidebarTimeBucket(daysAgo(6, 0), NOW)).toBe("lastWeek");
    expect(sidebarTimeBucket(daysAgo(7, 23), NOW)).toBe("lastMonth");
    expect(sidebarTimeBucket(daysAgo(29, 0), NOW)).toBe("lastMonth");
    expect(sidebarTimeBucket(daysAgo(30, 23), NOW)).toBe("older");
  });
});

describe("groupSidebarThreadsByTime", () => {
  const threads = [
    thread("old-1", daysAgo(40)),
    thread("today-1", daysAgo(0)),
    thread("old-2", daysAgo(50)),
    thread("today-2", daysAgo(0, 1)),
  ];
  const rows = (collapsed: string[], route: string | null = null) =>
    groupSidebarThreadsByTime({
      threads,
      nowMs: NOW,
      collapsedIds: new Set(collapsed),
      isRouteThread: (candidate) => candidate.id === route,
    }).map((row) => (row.kind === "header" ? `[${row.bucket}]` : row.thread.id));

  it("lists newer groups first and keeps the given order inside each", () => {
    expect(rows([])).toEqual(["[today]", "today-1", "today-2", "[older]", "old-1", "old-2"]);
  });

  it("keeps only the open thread of a closed group", () => {
    expect(rows(["time:older"])).toEqual(["[today]", "today-1", "today-2", "[older]"]);
    expect(rows(["time:older"], "old-2")).toEqual([
      "[today]",
      "today-1",
      "today-2",
      "[older]",
      "old-2",
    ]);
  });
});

describe("resolveSidebarTimeGroupActiveOrder", () => {
  const bucketByThreadKey = new Map<string, SidebarTimeBucket>([
    ["a", "today"],
    ["b", "older"],
    ["c", "today"],
    ["d", "older"],
    ["e", "today"],
  ]);
  const flatOrder = ["a", "b", "c", "d", "e"];
  const resolve = (renderedOrder: string[], activeKey: string, fromOtherSection = false) =>
    resolveSidebarTimeGroupActiveOrder({
      activeKey,
      renderedOrder,
      flatOrder,
      bucketByThreadKey,
      fromOtherSection,
    });

  it("moves a thread beside its new neighbor without moving other groups' threads", () => {
    expect(resolve(["e", "a", "c", "b", "d"], "e")).toEqual(["e", "a", "b", "c", "d"]);
    expect(resolve(["a", "e", "c", "b", "d"], "e")).toEqual(["a", "e", "b", "c", "d"]);
    expect(resolve(["c", "e", "a", "b", "d"], "a")).toEqual(["b", "c", "d", "e", "a"]);
  });

  it("rejects a drop among another group's threads", () => {
    expect(resolve(["a", "c", "b", "e", "d"], "e")).toBeNull();
  });

  it("places a thread from another section beside the row it was dropped on", () => {
    expect(resolve(["a", "c", "e", "b", "x", "d"], "x", true)).toEqual([
      "a",
      "b",
      "x",
      "c",
      "d",
      "e",
    ]);
  });
});
