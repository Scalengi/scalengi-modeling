import type { ShapeDefinition } from "@scalengi/modeling-core";
import {
  BadgeCheck,
  BookOpen,
  Boxes,
  BriefcaseBusiness,
  Building2,
  Code2,
  Compass,
  Component,
  Database,
  FileText,
  Flag,
  Gem,
  GitFork,
  Hexagon,
  Layers3,
  ListChecks,
  MapPin,
  MessageSquare,
  Monitor,
  Network,
  Package,
  PanelTop,
  Route,
  ScanSearch,
  Server,
  Settings2,
  Sparkles,
  Target,
  UserRound,
  UsersRound,
  Workflow,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** Generic icon vocabulary; a pack only declares a key and never imports a React renderer. */
const icons: Record<string, LucideIcon> = {
  badge: BadgeCheck,
  book: BookOpen,
  boxes: Boxes,
  briefcase: BriefcaseBusiness,
  building: Building2,
  code: Code2,
  compass: Compass,
  component: Component,
  database: Database,
  file: FileText,
  flag: Flag,
  gem: Gem,
  gitfork: GitFork,
  hexagon: Hexagon,
  layers: Layers3,
  list: ListChecks,
  pin: MapPin,
  message: MessageSquare,
  monitor: Monitor,
  network: Network,
  package: Package,
  panel: PanelTop,
  route: Route,
  scan: ScanSearch,
  server: Server,
  settings: Settings2,
  sparkles: Sparkles,
  target: Target,
  user: UserRound,
  users: UsersRound,
  workflow: Workflow,
  wrench: Wrench,
  zap: Zap,
};

export function ShapeConceptIcon({
  shape,
  size = 16,
}: {
  shape: ShapeDefinition;
  size?: number;
}) {
  const Icon = shape.visual?.icon && icons[shape.visual.icon];
  return Icon ? (
    <Icon size={size} strokeWidth={1.8} aria-hidden="true" />
  ) : null;
}
