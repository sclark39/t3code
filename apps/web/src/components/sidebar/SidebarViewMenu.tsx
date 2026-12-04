// Fork-only: the View button beside the sidebar's Projects picker, and its folders dialog.
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { T, useGT } from "gt-react";
import { ListTreeIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { randomUUID } from "~/lib/utils";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../ui/menu";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";
import {
  SIDEBAR_VIEW_LEVELS,
  assignSidebarViewFolder,
  toggleSidebarViewLevel,
  type SidebarViewLevel,
} from "./sidebarView.logic";
import { updateSidebarViewSettings, useSidebarViewSettings } from "./useSidebarViewSettings";

const NO_FOLDER = "none";

export function SidebarViewMenu(props: { projects: readonly SidebarProjectSnapshot[] }) {
  const gt = useGT();
  const view = useSidebarViewSettings();
  const [foldersOpen, setFoldersOpen] = useState(false);
  const levelLabel = (level: SidebarViewLevel) =>
    level === "folder"
      ? gt({ context: "sidebar grouping level" })`Folder`
      : level === "project"
        ? gt({ context: "sidebar grouping level" })`Project`
        : gt({ context: "sidebar grouping level" })`Time`;

  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <SidebarHeaderIconButton
              label={gt({ context: "sidebar view options button" })`View`}
              data-testid="sidebar-view-menu"
            />
          }
        >
          <ListTreeIcon className="size-4" />
        </MenuTrigger>
        <MenuPopup align="start" className="w-56">
          <MenuGroup>
            <MenuGroupLabel>
              <T>Group active threads by</T>
            </MenuGroupLabel>
            {SIDEBAR_VIEW_LEVELS.map((level) => {
              const position = view.groupBy.indexOf(level);
              return (
                <MenuCheckboxItem
                  key={level}
                  checked={position !== -1}
                  onCheckedChange={() =>
                    updateSidebarViewSettings((current) => ({
                      ...current,
                      groupBy: toggleSidebarViewLevel(current.groupBy, level),
                    }))
                  }
                >
                  <span className="flex items-center justify-between gap-3">
                    {levelLabel(level)}
                    {position !== -1 && view.groupBy.length > 1 ? (
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {position + 1}
                      </span>
                    ) : null}
                  </span>
                </MenuCheckboxItem>
              );
            })}
          </MenuGroup>
          <MenuSeparator />
          <MenuGroup>
            <MenuGroupLabel>
              <T>Settled threads</T>
            </MenuGroupLabel>
            <MenuRadioGroup
              value={view.settled}
              onValueChange={(value) =>
                updateSidebarViewSettings((current) => ({
                  ...current,
                  settled: value === "hidden" ? "hidden" : "shelf",
                }))
              }
            >
              <MenuRadioItem value="shelf">
                <T>Shelf at the bottom</T>
              </MenuRadioItem>
              <MenuRadioItem value="hidden">
                <T>Hidden</T>
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
          <MenuSeparator />
          <MenuItem onClick={() => setFoldersOpen(true)}>
            <T>Project folders…</T>
          </MenuItem>
          <MenuItem
            disabled={view.groupOrder.length === 0}
            onClick={() => updateSidebarViewSettings((current) => ({ ...current, groupOrder: [] }))}
          >
            <T>Reset group order</T>
          </MenuItem>
        </MenuPopup>
      </Menu>
      {foldersOpen ? (
        <SidebarViewFoldersDialog projects={props.projects} onClose={() => setFoldersOpen(false)} />
      ) : null}
    </>
  );
}

function SidebarViewFoldersDialog(props: {
  projects: readonly SidebarProjectSnapshot[];
  onClose: () => void;
}) {
  const gt = useGT();
  const { folders } = useSidebarViewSettings();
  const folderIdByProjectKey = new Map(
    folders.flatMap((folder) => folder.projectKeys.map((key) => [key, folder.id] as const)),
  );
  const folderItems = [
    { value: NO_FOLDER, label: gt({ context: "project is in no folder" })`No folder` },
    ...folders.map((folder) => ({
      value: folder.id,
      label: folder.name.trim() || gt`Untitled folder`,
    })),
  ];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <T>Project folders</T>
          </DialogTitle>
          <DialogDescription>
            <T>
              A folder is a named set of projects. Group the sidebar by Folder to see them together,
              or pick a folder in the Projects menu to show only its projects. Folders are saved on
              this device.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              {folders.map((folder) => (
                <div key={folder.id} className="flex items-center gap-1.5">
                  <Input
                    aria-label={gt`Folder name`}
                    placeholder={gt`Folder name`}
                    value={folder.name}
                    onChange={(event) => {
                      const name = event.currentTarget.value;
                      updateSidebarViewSettings((current) => ({
                        ...current,
                        folders: current.folders.map((candidate) =>
                          candidate.id === folder.id ? { ...candidate, name } : candidate,
                        ),
                      }));
                    }}
                  />
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost-muted"
                    aria-label={gt`Delete folder ${{ name: folder.name }}`}
                    onClick={() =>
                      updateSidebarViewSettings((current) => ({
                        ...current,
                        folders: current.folders.filter((candidate) => candidate.id !== folder.id),
                        groupOrder: current.groupOrder.filter((id) => id !== `folder:${folder.id}`),
                      }))
                    }
                  >
                    <Trash2Icon aria-hidden />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() =>
                  updateSidebarViewSettings((current) => ({
                    ...current,
                    folders: [...current.folders, { id: randomUUID(), name: "", projectKeys: [] }],
                  }))
                }
              >
                <PlusIcon aria-hidden />
                <T>New folder</T>
              </Button>
            </div>
            {folders.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {props.projects.map((project) => (
                  <div key={project.projectKey} className="flex items-center gap-2">
                    <ProjectFavicon
                      project={project}
                      fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                      className="size-4 shrink-0"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{project.displayName}</span>
                    <Select
                      value={folderIdByProjectKey.get(project.projectKey) ?? NO_FOLDER}
                      onValueChange={(value) => {
                        if (value === null) return;
                        updateSidebarViewSettings((current) => ({
                          ...current,
                          folders: assignSidebarViewFolder(
                            current.folders,
                            project.projectKey,
                            value === NO_FOLDER ? null : value,
                          ),
                        }));
                      }}
                      items={folderItems}
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-44 shrink-0"
                        aria-label={gt`Folder for ${{ project: project.displayName }}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectPopup>
                        {folderItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectPopup>
                    </Select>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button type="button" onClick={props.onClose}>
            <T>Done</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
