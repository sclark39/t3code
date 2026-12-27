// Fork-only: the View button beside the sidebar's Projects picker.
import { T, useGT } from "gt-react";
import { ListTreeIcon } from "lucide-react";

import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";
import { SIDEBAR_TIME_LEVEL } from "./sidebarTimeGroups.logic";
import { setSidebarTimeGrouping, useSidebarViewSettings } from "./useSidebarViewSettings";

export function SidebarViewMenu() {
  const gt = useGT();
  const view = useSidebarViewSettings();
  return (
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
        <MenuCheckboxItem
          checked={view.groupBy.includes(SIDEBAR_TIME_LEVEL)}
          onCheckedChange={(checked) => setSidebarTimeGrouping(checked)}
        >
          <T>Group active threads by time</T>
        </MenuCheckboxItem>
      </MenuPopup>
    </Menu>
  );
}
