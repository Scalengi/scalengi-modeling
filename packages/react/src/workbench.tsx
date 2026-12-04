import { useModelingLocale } from "./i18n.js";
import { CanvasNotice } from "./canvas-notice.js";
import type { ReactNode } from "react";
import { EditorCanvas } from "./editor.js";
import {
  DiagramProvider,
  useEditorContext,
  type DiagramProviderProps,
} from "./provider.js";
import { InspectorPanel, ElementPropertiesContent } from "./properties.js";
import { DiagramPalette, DiagramToolbar } from "./controls.js";

export type DiagramWorkbenchProps = Omit<DiagramProviderProps, "children"> & {
  inspector?: ReactNode;
};
/** Default composition; custom hosts use these same public components and controller. */
export function DiagramWorkbench({
  inspector,
  ...props
}: DiagramWorkbenchProps) {
  return (
    <DiagramProvider {...props}>
      <DiagramCanvas>
        <DiagramToolDock>
          <DiagramPalette />
          <DiagramToolbar />
        </DiagramToolDock>
      </DiagramCanvas>
      <DiagramInspector inspector={inspector} />
    </DiagramProvider>
  );
}
export function DiagramCanvas({ children }: { children?: ReactNode }) {
  const { props, controller, access, change } = useEditorContext();
  return (
    <div className="sd-canvas-area">
      <CanvasNotice
        message={controller.notice}
        onClose={controller.dismissNotice}
      />
      <EditorCanvas
        document={props.document}
        registry={props.registry}
        onChange={change}
        access={access}
        mode={controller.mode}
        selectedElementIds={controller.selectedElementIds}
        onSelectionChange={controller.select}
        paletteLibraryIds={props.paletteLibraryIds}
        renderShape={props.renderShape}
        decorations={props.decorations}
        presence={props.presence}
        interactions={props.interactions}
        onInteractionChange={props.onInteractionChange}
        onPresenceChange={props.onPresenceChange}
        viewportRequest={props.viewportRequest}
        controls={props.controls}
        minimap={props.minimap}
        background={props.background}
        bpmnGuidance={props.bpmnGuidance}
        quickAdd={props.quickAdd}
        alignmentGuides={controller.alignmentGuides}
      />
      {children}
    </div>
  );
}
export type DiagramInspectorPanel = {
  title: ReactNode;
  content: ReactNode;
  onClose: () => void;
  label: string;
  closeLabel: string;
  id?: string;
};
/** One persistent frame for native properties and host business content. */
export function DiagramInspector({
  inspector,
  panel,
  topInset,
}: {
  inspector?: ReactNode;
  panel?: DiagramInspectorPanel;
  /** Space reserved for a host toolbar at the top of the viewport. */
  topInset?: number;
}) {
  const { t } = useModelingLocale();
  const { props, controller, change } = useEditorContext();
  const id = controller.selectedElementIds[0];
  if (inspector !== null && inspector !== undefined) return inspector;
  const element =
    props.document.nodes.find((node) => node.id === id) ??
    props.document.edges.find((edge) => edge.id === id);
  if (!panel && !element) return null;
  return (
    <InspectorPanel
      {...(topInset !== undefined ? { topInset } : {})}
      title={
        panel?.title ??
        (element && "shapeId" in element
          ? t("Propriétés")
          : t("Propriétés du lien"))
      }
      label={panel?.label ?? t("Propriétés de l’élément")}
      closeLabel={panel?.closeLabel ?? t("Fermer les propriétés")}
      {...(panel?.id ? { id: panel.id } : {})}
      onClose={panel?.onClose ?? (() => controller.select([]))}
    >
      {panel
        ? panel.content
        : id && (
            <ElementPropertiesContent
              document={props.document}
              registry={props.registry}
              id={id}
              onChange={change}
              readOnly={!controller.canEdit(id)}
              renderTextProperties={props.renderTextProperties}
              renderElementProperties={props.renderElementProperties}
            />
          )}
    </InspectorPanel>
  );
}

export function DiagramToolDock({ children }: { children: ReactNode }) {
  return <div className="sd-toolbar-anchor">{children}</div>;
}
