import { ConnectionMode, type AriaLabelConfig } from "@xyflow/react";
import type { ModelingTranslator } from "./i18n.js";

/** React Flow's built-in announcements and control names, in the active language. */
export function flowAriaLabels(
  t: ModelingTranslator,
): Partial<AriaLabelConfig> {
  return {
    "node.a11yDescription.default": t(
      "Sélectionner un nœud. Utilisez les flèches pour le déplacer. Suppr pour l’effacer et Échap pour annuler.",
    ),
    "node.a11yDescription.keyboardDisabled": t(
      "Sélectionner un nœud. Utilisez les flèches pour le déplacer. Suppr pour l’effacer et Échap pour annuler.",
    ),
    "node.a11yDescription.ariaLiveMessage": ({ x, y }) =>
      t("Nœud déplacé vers x : {0}, y : {1}", { 0: x, 1: y }),
    "edge.a11yDescription.default": t(
      "Sélectionner un lien. Suppr pour l’effacer et Échap pour annuler.",
    ),
    "controls.ariaLabel": t("Outils de l’éditeur"),
    "controls.zoomIn.ariaLabel": t("Zoom avant"),
    "controls.zoomOut.ariaLabel": t("Zoom arrière"),
    "controls.fitView.ariaLabel": t("Ajuster le diagramme"),
    "controls.interactive.ariaLabel": t("Activer les interactions"),
    "minimap.ariaLabel": t("Mini-carte"),
    "handle.ariaLabel": t("Lien"),
  };
}

/** How the canvas reacts to the pointer, the trackpad and the keyboard. */
export function flowBehaviour(
  mode: "select" | "pan" | "connect",
  readOnly: boolean,
) {
  return {
    fitView: true,
    fitViewOptions: { padding: 0.3 },
    minZoom: 0.15,
    maxZoom: 3,
    // Two fingers on a trackpad pan, pinch or Ctrl + wheel zoom; Space or
    // the middle button pan from any tool.
    panOnDrag: mode === "pan" ? true : [1],
    panOnScroll: true,
    zoomOnScroll: false,
    selectionOnDrag: mode === "select",
    nodesDraggable: !readOnly && mode === "select",
    nodesConnectable: false,
    connectionMode: ConnectionMode.Loose,
    elevateEdgesOnSelect: true,
    deleteKeyCode: readOnly ? null : ["Backspace", "Delete"],
  };
}
