import {
  Blocks,
  Box,
  Boxes,
  Columns3,
  GitFork,
  Layers,
  Rows3,
  Shapes,
  SquareSplitVertical,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  core: Shapes,
  flowchart: GitFork,
  bpmn: Workflow,
  archimate: Layers,
  // Three bands: the name, attribute and operation compartments of a class.
  uml: Rows3,
  organization: Users,
  capabilities: Blocks,
  sipoc: Columns3,
  c4: Boxes,
  grafcet: SquareSplitVertical,
};

/** Host-registered libraries have no bundled pictogram and keep the generic one. */
export function LibraryIcon({ id, size }: { id: string; size: number }) {
  const Icon = icons[id] ?? Box;
  return <Icon size={size} data-library-icon={id} />;
}
