import { describe, expect, it } from "vite-plus/test";

import {
  assignSidebarViewFolder,
  buildSidebarViewTree,
  flattenSidebarViewTree,
  reorderSidebarViewGroups,
  resolveSidebarViewActiveOrder,
  sidebarViewLeafIds,
  sidebarViewThreadActivityMs,
  sidebarViewTimeBucket,
  toggleSidebarViewLevel,
  type SidebarViewFolder,
  type SidebarViewLevel,
} from "./sidebarView.logic";

const project = (projectKey: string) => ({
  projectKey,
  memberProjectRefs: [{ environmentId: "env", projectId: projectKey }],
});
const thread = (id: string, projectId: string, activityMs = 0) => ({
  id,
  environmentId: "env",
  projectId,
  activityMs,
});
type TestThread = ReturnType<typeof thread>;

const NOW = new Date(2026, 11, 4, 15, 0).getTime();
const daysAgo = (days: number) => new Date(2026, 11, 4 - days, 12, 0).getTime();

function outline(input: {
  levels: readonly SidebarViewLevel[];
  threads: readonly TestThread[];
  projects?: ReadonlyArray<ReturnType<typeof project>>;
  folders?: readonly SidebarViewFolder[];
  groupOrder?: readonly string[];
  collapsed?: readonly string[];
  routeThreadId?: string;
}) {
  const tree = buildSidebarViewTree({
    levels: input.levels,
    threads: input.threads,
    projects: input.projects ?? [project("a"), project("b"), project("c")],
    folders: input.folders ?? [],
    groupOrder: input.groupOrder ?? [],
    activityMs: (candidate) => candidate.activityMs,
    nowMs: NOW,
  });
  return flattenSidebarViewTree(
    tree,
    new Set(input.collapsed ?? []),
    (candidate) => candidate.id === input.routeThreadId,
  ).map((row) =>
    row.kind === "header" ? `${"#".repeat(row.node.depth + 1)} ${row.node.id}` : row.thread.id,
  );
}

describe("sidebarViewTimeBucket", () => {
  it("splits by calendar day, counting today as the first day", () => {
    expect(sidebarViewTimeBucket(new Date(2026, 11, 4, 0, 1).getTime(), NOW)).toBe("today");
    expect(sidebarViewTimeBucket(daysAgo(1), NOW)).toBe("last3Days");
    expect(sidebarViewTimeBucket(daysAgo(2), NOW)).toBe("last3Days");
    expect(sidebarViewTimeBucket(daysAgo(3), NOW)).toBe("lastWeek");
    expect(sidebarViewTimeBucket(daysAgo(6), NOW)).toBe("lastWeek");
    expect(sidebarViewTimeBucket(daysAgo(7), NOW)).toBe("lastMonth");
    expect(sidebarViewTimeBucket(daysAgo(29), NOW)).toBe("lastMonth");
    expect(sidebarViewTimeBucket(daysAgo(30), NOW)).toBe("older");
  });
});

describe("sidebarViewThreadActivityMs", () => {
  it("takes the latest of the user's message and the run's start and finish", () => {
    expect(
      sidebarViewThreadActivityMs({
        createdAt: "2026-12-01T00:00:00.000Z",
        latestUserAuthoredMessageAt: "2026-12-02T00:00:00.000Z",
        latestRun: {
          requestedAt: "2026-12-02T00:00:01.000Z",
          completedAt: "2026-12-03T00:00:00.000Z",
        },
      }),
    ).toBe(Date.parse("2026-12-03T00:00:00.000Z"));
    expect(
      sidebarViewThreadActivityMs({ createdAt: "2026-12-01T00:00:00.000Z", latestRun: null }),
    ).toBe(Date.parse("2026-12-01T00:00:00.000Z"));
  });
});

describe("buildSidebarViewTree", () => {
  const threads = [thread("t1", "b"), thread("t2", "a"), thread("t3", "b"), thread("t4", "a")];

  it("groups by project in project order and keeps each group's thread order", () => {
    expect(outline({ levels: ["project"], threads })).toEqual([
      "# project:a",
      "t2",
      "t4",
      "# project:b",
      "t1",
      "t3",
    ]);
  });

  it("puts arranged groups below the ones that order themselves", () => {
    expect(
      outline({
        levels: ["project"],
        threads: [...threads, thread("t5", "c")],
        groupOrder: ["project:c", "project:a"],
      }),
    ).toEqual(["# project:b", "t1", "t3", "# project:c", "t5", "# project:a", "t2", "t4"]);
  });

  it("shows a folder for its projects and leaves other projects beside it", () => {
    const folders = [{ id: "f", name: "Folder", projectKeys: ["b", "c"] }];
    expect(
      outline({ levels: ["folder", "project"], threads: [...threads, thread("t5", "c")], folders }),
    ).toEqual([
      "# project:a",
      "t2",
      "t4",
      "# folder:f",
      "## folder:f/project:b",
      "t1",
      "t3",
      "## folder:f/project:c",
      "t5",
    ]);
  });

  it("nests time under project and drops empty time groups", () => {
    expect(
      outline({
        levels: ["project", "time"],
        threads: [
          thread("t1", "a", daysAgo(0)),
          thread("t2", "a", daysAgo(10)),
          thread("t3", "b", daysAgo(1)),
        ],
      }),
    ).toEqual([
      "# project:a",
      "## project:a/time:today",
      "t1",
      "## project:a/time:lastMonth",
      "t2",
      "# project:b",
      "## project:b/time:last3Days",
      "t3",
    ]);
  });

  it("keeps threads of an unlisted project in a last group", () => {
    expect(
      outline({ levels: ["project"], threads: [thread("t1", "zzz"), thread("t2", "a")] }),
    ).toEqual(["# project:a", "t2", "# other", "t1"]);
  });

  it("lists only the open thread of a closed group", () => {
    expect(
      outline({
        levels: ["project"],
        threads,
        collapsed: ["project:a", "project:b"],
        routeThreadId: "t3",
      }),
    ).toEqual(["# project:a", "# project:b", "t3"]);
  });
});

describe("resolveSidebarViewActiveOrder", () => {
  const tree = buildSidebarViewTree({
    levels: ["project"],
    threads: [thread("a1", "a"), thread("b1", "b"), thread("a2", "a"), thread("b2", "b")],
    projects: [project("a"), project("b")],
    folders: [],
    groupOrder: [],
    activityMs: () => 0,
    nowMs: NOW,
  });
  const leafIdByThreadKey = sidebarViewLeafIds(tree, (candidate) => candidate.id);
  const flatOrder = ["a1", "b1", "a2", "b2"];

  it("moves a thread within its group without disturbing the other group", () => {
    expect(
      resolveSidebarViewActiveOrder({
        activeKey: "a2",
        renderedOrder: ["a2", "a1", "b1", "b2"],
        flatOrder,
        leafIdByThreadKey,
      }),
    ).toEqual(["a2", "a1", "b1", "b2"]);
    expect(
      resolveSidebarViewActiveOrder({
        activeKey: "a1",
        renderedOrder: ["a2", "a1", "b1", "b2"],
        flatOrder,
        leafIdByThreadKey,
      }),
    ).toEqual(["b1", "a2", "a1", "b2"]);
  });

  it("rejects a drop among another group's threads", () => {
    expect(
      resolveSidebarViewActiveOrder({
        activeKey: "a1",
        renderedOrder: ["a2", "b1", "a1", "b2"],
        flatOrder,
        leafIdByThreadKey,
      }),
    ).toBeNull();
  });
});

describe("reorderSidebarViewGroups", () => {
  it("arranges the moved group and those below it, leaving the ones above alone", () => {
    expect(
      reorderSidebarViewGroups({
        siblingOrderIds: ["a", "b", "c", "d"],
        movedId: "d",
        targetId: "b",
        position: "before",
        groupOrder: [],
      }),
    ).toEqual(["d", "b", "c"]);
  });

  it("keeps arranged groups that are not on screen in place", () => {
    expect(
      reorderSidebarViewGroups({
        siblingOrderIds: ["a", "c", "e"],
        movedId: "e",
        targetId: "c",
        position: "before",
        groupOrder: ["x", "c", "d", "e"],
      }),
    ).toEqual(["x", "e", "c", "d"]);
  });
});

describe("view settings helpers", () => {
  it("adds a level innermost and removes it on a second click", () => {
    expect(toggleSidebarViewLevel(["project"], "time")).toEqual(["project", "time"]);
    expect(toggleSidebarViewLevel(["project", "time"], "project")).toEqual(["time"]);
  });

  it("keeps a project in one folder at a time", () => {
    const folders = [
      { id: "f1", name: "One", projectKeys: ["a"] },
      { id: "f2", name: "Two", projectKeys: [] },
    ];
    expect(assignSidebarViewFolder(folders, "a", "f2")).toEqual([
      { id: "f1", name: "One", projectKeys: [] },
      { id: "f2", name: "Two", projectKeys: ["a"] },
    ]);
    expect(assignSidebarViewFolder(folders, "a", null)[0]?.projectKeys).toEqual([]);
  });
});
