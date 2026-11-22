import { useAtomValue } from "@effect/atom-react";
import {
  providerInstanceLookKey,
  providerInstanceLooks,
} from "@t3tools/client-runtime/state/provider-instance-display";
import * as Atom from "effect/reactivity/Atom";
import { msg, type Msg } from "gt-react";
import {
  BriefcaseIcon,
  BugIcon,
  Building2Icon,
  CoffeeIcon,
  CrownIcon,
  FlameIcon,
  FlaskConicalIcon,
  Gamepad2Icon,
  GemIcon,
  GhostIcon,
  GlobeIcon,
  HeartIcon,
  HouseIcon,
  LeafIcon,
  type LucideIcon,
  MoonIcon,
  RocketIcon,
  ShieldIcon,
  StarIcon,
  TerminalIcon,
  UserIcon,
  ZapIcon,
} from "lucide-react";

import { environmentPresentations } from "~/state/presentation";

/** The `icon` value that keeps the provider's logo and draws it in the accent color. */
export const TINTED_PROVIDER_LOGO = "tinted";

export const PROVIDER_INSTANCE_GLYPHS: ReadonlyMap<
  string,
  { readonly label: string | Msg; readonly Icon: LucideIcon }
> = new Map([
  ["user", { label: msg({ context: "icon name" })`Person`, Icon: UserIcon }],
  ["briefcase", { label: msg({ context: "icon name" })`Briefcase`, Icon: BriefcaseIcon }],
  ["house", { label: msg({ context: "icon name" })`House`, Icon: HouseIcon }],
  ["building", { label: msg({ context: "icon name" })`Building`, Icon: Building2Icon }],
  ["star", { label: msg({ context: "icon name" })`Star`, Icon: StarIcon }],
  ["heart", { label: msg({ context: "icon name" })`Heart`, Icon: HeartIcon }],
  ["zap", { label: msg({ context: "icon name" })`Bolt`, Icon: ZapIcon }],
  ["rocket", { label: msg({ context: "icon name" })`Rocket`, Icon: RocketIcon }],
  ["flask", { label: msg({ context: "icon name" })`Flask`, Icon: FlaskConicalIcon }],
  ["bug", { label: msg({ context: "icon name" })`Bug`, Icon: BugIcon }],
  ["terminal", { label: msg({ context: "icon name" })`Terminal`, Icon: TerminalIcon }],
  ["globe", { label: msg({ context: "icon name" })`Globe`, Icon: GlobeIcon }],
  ["shield", { label: msg({ context: "icon name" })`Shield`, Icon: ShieldIcon }],
  ["flame", { label: msg({ context: "icon name" })`Flame`, Icon: FlameIcon }],
  ["leaf", { label: msg({ context: "icon name" })`Leaf`, Icon: LeafIcon }],
  ["moon", { label: msg({ context: "icon name" })`Moon`, Icon: MoonIcon }],
  ["gem", { label: msg({ context: "icon name" })`Gem`, Icon: GemIcon }],
  ["crown", { label: msg({ context: "icon name" })`Crown`, Icon: CrownIcon }],
  ["ghost", { label: msg({ context: "icon name" })`Ghost`, Icon: GhostIcon }],
  ["coffee", { label: msg({ context: "icon name" })`Coffee`, Icon: CoffeeIcon }],
  ["gamepad", { label: msg({ context: "icon name" })`Gamepad`, Icon: Gamepad2Icon }],
]);

const providerInstanceLooksAtom = Atom.make((get) =>
  providerInstanceLooks(
    [...get(environmentPresentations.providersByEnvironmentAtom).values()].flat(),
  ),
).pipe(Atom.withLabel("provider-instance-looks"));

/** Provider statuses change on every push, so each part is read on its own to stay stable. */
export function useProviderInstanceLook(driverKind: string, displayName: string) {
  const key = providerInstanceLookKey(driverKind, displayName);
  const initials = useAtomValue(providerInstanceLooksAtom, (looks) => looks.get(key)?.initials);
  const icon = useAtomValue(providerInstanceLooksAtom, (looks) => looks.get(key)?.icon);
  return { initials, icon };
}
