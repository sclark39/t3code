// Fork-only: the sidebar View menu's grouped list.
import appCss from "../../index.css?inline";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { makeThreadFixture } from "../../test-fixtures";
import type { Project } from "../../types";
import Sidebar from "../Sidebar";
import { SidebarProvider } from "../ui/sidebar";
import { DEFAULT_SIDEBAR_VIEW_SETTINGS, type SidebarViewSettings } from "./sidebarView.logic";
import { updateSidebarViewSettings } from "./useSidebarViewSettings";

vi.mock("../../state/entities", { spy: true });
vi.mock("../../hooks/useHandleNewThread", { spy: true });
vi.mock("../../commandPaletteBus", () => ({
  openCommandPalette: vi.fn(),
  isCommandPaletteOpen: () => false,
}));
vi.mock("./SidebarChrome", () => ({
  SidebarChromeHeader: () => null,
  SidebarChromeFooter: () => null,
}));

const local = EnvironmentId.make("local");

function project(id: string): Project {
  return {
    id: ProjectId.make(id),
    environmentId: local,
    title: id,
    workspaceRoot: `/projects/${id}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
}

function thread(id: string, projectId: string) {
  return makeThreadFixture({
    environmentId: local,
    id: ThreadId.make(id),
    projectId: ProjectId.make(projectId),
    title: id,
  });
}

function setUp(view: Partial<SidebarViewSettings>) {
  const stack = new DisposableStack();
  // Popups layer by z-index, so the dialog's controls need the app stylesheet to be clickable.
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  stack.defer(() => style.remove());
  stack.defer(() => updateSidebarViewSettings(() => DEFAULT_SIDEBAR_VIEW_SETTINGS));
  updateSidebarViewSettings(() => ({ ...DEFAULT_SIDEBAR_VIEW_SETTINGS, ...view }));
  vi.mocked(useProjects).mockReturnValue([project("alpha"), project("beta")]);
  vi.mocked(useQuietThreadShells).mockReturnValue([
    thread("beta-1", "beta"),
    thread("alpha-1", "alpha"),
    thread("beta-2", "beta"),
  ]);
  vi.mocked(useHandleNewThread).mockReturnValue({
    activeDraftThread: null,
    activeThread: null,
    defaultProjectRef: null,
    defaultProjectFallbackReady: true,
    handleNewThread: vi.fn().mockResolvedValue(null),
    routeDraftId: null,
    routeThreadRef: null,
  });
  return stack;
}

/** Group headers and thread titles, top to bottom. */
function outline(container: Element): string[] {
  return [
    ...container.querySelectorAll('[data-testid="sidebar-view-group"], li[data-thread-item]'),
  ].map((row) =>
    row.matches("[data-thread-item]")
      ? (row.getAttribute("data-thread-item") ?? "").split(":").at(-1)!
      : `# ${row.querySelector('[data-testid="sidebar-view-group-label"]')?.textContent ?? ""}`,
  );
}

describe("sidebar view groups", () => {
  it("draws the list ungrouped until a grouping is chosen", async () => {
    using _ = setUp({});
    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );

    expect(screen.container.querySelector('[data-testid="sidebar-view-group"]')).toBeNull();
    expect(outline(screen.container)).toHaveLength(3);
  });

  it("puts each project's threads under its header and folds a clicked group", async () => {
    using _ = setUp({ groupBy: ["project"] });
    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );

    const grouped = outline(screen.container);
    expect(grouped.filter((row) => row.startsWith("# "))).toEqual(["# alpha", "# beta"]);
    expect(grouped.slice(grouped.indexOf("# alpha") + 1, grouped.indexOf("# beta"))).toEqual([
      "alpha-1",
    ]);
    expect(grouped.slice(grouped.indexOf("# beta") + 1).toSorted()).toEqual(["beta-1", "beta-2"]);

    await userEvent.click(screen.getByRole("button", { name: "beta", exact: true }));

    await expect.poll(() => outline(screen.container)).toEqual(["# alpha", "alpha-1", "# beta"]);
  });

  it("groups by folder, then project, with other projects beside the folder", async () => {
    using _ = setUp({
      groupBy: ["folder", "project"],
      folders: [{ id: "f", name: "Suite", projectKeys: [] }],
    });
    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );
    // Put beta in the folder from the dialog, as a user would.
    await userEvent.click(screen.getByRole("button", { name: "View", exact: true }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Project folders…" }));
    await userEvent.click(screen.getByRole("combobox", { name: "Folder for beta" }));
    await userEvent.click(screen.getByRole("option", { name: "Suite" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    await expect
      .poll(() => outline(screen.container).filter((row) => row.startsWith("# ")))
      .toEqual(["# alpha", "# Suite", "# beta"]);
  });

  it("keeps a dragged project header where it was dropped until the order is reset", async () => {
    using _ = setUp({ groupBy: ["project"] });
    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );
    const headers = () => outline(screen.container).filter((row) => row.startsWith("# "));
    expect(headers()).toEqual(["# alpha", "# beta"]);

    await userEvent.dragAndDrop(
      screen.getByRole("button", { name: "beta", exact: true }),
      screen.getByRole("button", { name: "alpha", exact: true }),
      { targetPosition: { x: 24, y: 2 } },
    );
    await expect.poll(headers).toEqual(["# beta", "# alpha"]);

    await userEvent.click(screen.getByRole("button", { name: "View", exact: true }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset group order" }));
    await expect.poll(headers).toEqual(["# alpha", "# beta"]);
  });

  it("turns grouping on from the View menu and can hide the Settled shelf", async () => {
    using _ = setUp({});
    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );
    await expect.element(screen.getByTestId("sidebar-settled-shelf-toggle")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "View", exact: true }));
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Project" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Hidden" }));

    await expect
      .poll(() => outline(screen.container).filter((row) => row.startsWith("# ")))
      .toEqual(["# alpha", "# beta"]);
    await expect
      .element(screen.getByTestId("sidebar-settled-shelf-toggle"))
      .not.toBeInTheDocument();
  });
});
