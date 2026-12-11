export type {
  ElementReference,
  ElementDecoration,
  ElementDecorationSource,
  ElementPropertiesContext,
  ElementPropertiesExtension,
} from "./host-extension.js";
export type { TextExtension } from "./properties.js";
export { DiagramEditor } from "./editor.js";
export type {
  DiagramEditorProps,
  DiagramAutoLayout,
  DiagramLayoutDirection,
} from "./editor.js";
export { DiagramWorkbench } from "./workbench.js";
export type { DiagramWorkbenchProps } from "./workbench.js";
export { exportDiagramSvg, exportDiagramPng } from "./image-export.js";

export { CollaborativeDiagramWorkbench } from "./collaboration.js";
export type {
  DiagramAccess,
  DiagramPresence,
  LocalPresence,
} from "./collaboration.js";

export type { RemoteDiagramInteraction } from "./collaboration.js";

export { AnimatedMenu } from "./animated-menu.js";

export type { DiagramViewportRequest } from "./viewport.js";

export { DiagramProvider, useDiagramEditor } from "./provider.js";
export type {
  DiagramProviderProps,
  DiagramController,
  DiagramMode,
} from "./provider.js";
export {
  DiagramCanvas,
  DiagramInspector,
  DiagramToolDock,
} from "./workbench.js";
export { DiagramToolbar, DiagramPalette } from "./controls.js";
export type { DiagramPaletteSize } from "./controls.js";
export { ShapeGlyph } from "./shape.js";
export { CollaborativeDiagramProvider } from "./collaboration.js";

export { DiagramColorPresets } from "./color-presets.js";

export type { DiagramInspectorPanel } from "./workbench.js";

export { AnimatedSurface } from "./animated-surface.js";

export {
  ModelingLocaleProvider,
  useModelingLocale,
  createModelingTranslator,
  resolveModelingLocale,
  modelingLocales,
  translateDiagnostic,
} from "./i18n.js";
export type {
  ModelingLocale,
  ModelingLocaleOptions,
  ModelingMessages,
  ModelingTranslator,
} from "./i18n.js";

export type {
  DiagramHistoryController,
  DiagramHistoryProps,
} from "./history.js";
export type { DiagramChangeContext } from "./provider.js";
