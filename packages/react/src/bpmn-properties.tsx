import { useModelingLocale, translateDiagnostic } from "./i18n.js";
import type { ReactNode } from "react";
import { Columns3, Rows3, RotateCcw, Minus } from "lucide-react";
import {
  isVerticalContainer,
  setPoolOrientation,
  type DiagramDocument,
  type DiagramNode,
  type DiagramEdge,
  type ShapeRegistry,
  type ShapeDefinition,
  type PropertyField,
  type PropertyValue,
} from "@scalengi/modeling-core";
import { ShapeGlyph } from "./shape.js";
import { DomainField } from "./property-field.js";
import { PropertySection } from "./property-section.js";
import { PropertyChoices, type PropertyChoice } from "./property-choices.js";

export function bpmnElementTitle(definition: ShapeDefinition): string {
  return definition.family === "activity"
    ? "Activité"
    : definition.family === "event"
      ? "Événement"
      : definition.family === "gateway"
        ? "Passerelle"
        : definition.semanticType === "bpmn:Participant"
          ? "Pool"
          : definition.semanticType === "bpmn:Lane"
            ? "Couloir"
            : definition.title;
}
const shortNames: Record<string, string> = {
  "bpmn:task": "Tâche",
  "bpmn:user-task": "Utilisateur",
  "bpmn:service-task": "Service",
  "bpmn:manual-task": "Manuelle",
  "bpmn:send-task": "Envoi",
  "bpmn:receive-task": "Réception",
  "bpmn:script-task": "Script",
  "bpmn:business-rule-task": "Règle métier",
  "bpmn:sub-process": "Sous-processus",
  "bpmn:expanded-sub-process": "Sous-processus déplié",
  "bpmn:call-activity": "Appel",
  "bpmn:exclusive-gateway": "Exclusive",
  "bpmn:parallel-gateway": "Parallèle",
  "bpmn:inclusive-gateway": "Inclusive",
  "bpmn:event-based-gateway": "Événementielle",
  "bpmn:complex-gateway": "Complexe",
};
const descriptions: Record<string, string> = {
  "bpmn:task": "Une tâche sans spécialisation.",
  "bpmn:user-task": "Une personne réalise la tâche avec un outil.",
  "bpmn:service-task": "Un service ou un système réalise la tâche.",
  "bpmn:manual-task": "Une personne réalise la tâche sans moteur de processus.",
  "bpmn:send-task": "Envoi d’un message.",
  "bpmn:receive-task": "Attente d’un message.",
  "bpmn:script-task":
    "Une tâche décrite par un script. Le script n’est jamais exécuté dans l’éditeur.",
  "bpmn:business-rule-task": "Évaluation d’une règle métier.",
  "bpmn:sub-process":
    "Une activité composée de plusieurs étapes, affichée repliée.",
  "bpmn:expanded-sub-process":
    "Un cadre contenant les étapes du sous-processus.",
  "bpmn:call-activity": "Appel d’un processus réutilisable.",
  "bpmn:exclusive-gateway":
    "Un seul chemin est choisi selon les conditions des flux.",
  "bpmn:parallel-gateway": "Tous les chemins sont lancés ou synchronisés.",
  "bpmn:inclusive-gateway":
    "Un ou plusieurs chemins sont suivis selon leurs conditions.",
  "bpmn:event-based-gateway":
    "L’événement qui se produit détermine le chemin suivi.",
  "bpmn:complex-gateway": "Combinaison de règles de passage particulières.",
};
const phases = [
  ["bpmn:StartEvent", "Début", "Déclenche le processus."],
  [
    "bpmn:IntermediateCatchEvent",
    "Attente",
    "Événement intermédiaire de réception.",
  ],
  [
    "bpmn:IntermediateThrowEvent",
    "Émission",
    "Événement intermédiaire d’émission.",
  ],
  ["bpmn:EndEvent", "Fin", "Termine un chemin du processus."],
] as const;
const triggers: Record<string, [string, string]> = {
  "bpmn:MessageEventDefinition": ["Message", "Un message reçu ou envoyé."],
  "bpmn:TimerEventDefinition": [
    "Minuterie",
    "Une date, une durée ou un cycle.",
  ],
  "bpmn:SignalEventDefinition": [
    "Signal",
    "Un signal diffusé dans le processus.",
  ],
  "bpmn:ConditionalEventDefinition": [
    "Condition",
    "Une condition devient vraie.",
  ],
  "bpmn:ErrorEventDefinition": [
    "Erreur",
    "Une erreur interrompt le déroulement normal.",
  ],
  "bpmn:EscalationEventDefinition": [
    "Escalade",
    "Transmission d’un problème à un niveau supérieur.",
  ],
  "bpmn:CompensateEventDefinition": [
    "Compensation",
    "Annulation métier des effets d’une activité.",
  ],
  "bpmn:LinkEventDefinition": [
    "Lien",
    "Renvoi vers une autre partie du processus.",
  ],
  "bpmn:TerminateEventDefinition": [
    "Terminaison",
    "Arrêt des activités du processus concerné.",
  ],
};
const hasValue = (value: PropertyValue | undefined) =>
  value !== undefined &&
  value !== null &&
  value !== false &&
  String(value).trim() !== "";

export function BpmnProperties({
  document,
  element,
  fields,
  registry,
  variants,
  changeType,
  patch,
  onChange,
  container,
  onError,
}: {
  document: DiagramDocument;
  element: DiagramNode | DiagramEdge;
  fields: readonly PropertyField[];
  registry: ShapeRegistry;
  variants: readonly ShapeDefinition[];
  changeType: (id: string) => void;
  patch: (key: string, value: PropertyValue) => void;
  onChange: (doc: DiagramDocument) => void;
  container?: ReactNode;
  onError: (message: string) => void;
}) {
  const { t } = useModelingLocale();
  const node = "shapeId" in element ? element : undefined;
  const definition = node && registry.get(node.shapeId);
  const triggerFields =
    definition?.family === "event"
      ? fields.filter((f) =>
          ["bpmn:timerKind", "bpmn:expression", "bpmn:linkName"].includes(
            f.key,
          ),
        )
      : [];
  const [docs, advanced] = [
    fields.filter((f) => f.key === "bpmn:documentation"),
    fields.filter(
      (f) =>
        ![
          "bpmn:documentation",
          "bpmn:loop",
          "bpmn:loopExpression",
          "bpmn:testBefore",
        ].includes(f.key) && !triggerFields.includes(f),
    ),
  ];
  const renderField = (field: PropertyField) => (
    <DomainField
      key={field.key}
      field={field}
      value={element.properties[field.key]}
      onChange={(value) => patch(field.key, value)}
    />
  );
  const renderSetting = (field: PropertyField) => {
    const value = String(
      element.properties[field.key] ?? field.options?.[0]?.value ?? "",
    );
    if (field.type === "select")
      return (
        <div key={field.key} className="sd-property-choice-field">
          <span>{t(field.label)}</span>
          <PropertyChoices
            label={t(field.label)}
            compact
            value={value}
            options={(field.options ?? []).map((o) => ({
              value: o.value,
              label:
                (
                  {
                    Unspecified: t("Non précisée"),
                    Converging: t("Réunion"),
                    Diverging: t("Séparation"),
                    Mixed: t("Mixte"),
                  } as Record<string, string>
                )[o.value] ?? o.label,
              description:
                (
                  {
                    Unspecified: t("Aucune contrainte de direction déclarée."),
                    Converging: t("Plusieurs entrées, au plus une sortie."),
                    Diverging: t("Au plus une entrée, plusieurs sorties."),
                    Mixed: t("Plusieurs entrées et plusieurs sorties."),
                  } as Record<string, string>
                )[o.value] ?? o.label,
            }))}
            onChange={(v) => patch(field.key, v)}
          />
        </div>
      );
    if (field.key === "bpmn:processDocumentation")
      return (
        <PropertySection
          key={field.key}
          title={t("Documentation du processus")}
          defaultOpen={false}
          status={
            hasValue(element.properties[field.key])
              ? t("Renseignée")
              : undefined
          }
        >
          {renderField(field)}
        </PropertySection>
      );
    return renderField(field);
  };
  const choice = (s: ShapeDefinition): PropertyChoice => ({
    value: s.id,
    label: shortNames[s.id] ?? s.title,
    description: descriptions[s.id] ?? s.title,
    glyph: <ShapeGlyph shape={s} />,
  });
  const section = (
    title: string,
    children: ReactNode,
    items: readonly PropertyField[],
  ) => (
    <PropertySection
      title={title}
      defaultOpen={false}
      status={
        items.some((f) => hasValue(element.properties[f.key]))
          ? t("Renseignée")
          : undefined
      }
    >
      {children}
    </PropertySection>
  );
  const loop = String(element.properties["bpmn:loop"] ?? "");
  return (
    <div className="sd-bpmn-properties">
      {node && definition?.family === "event" && (
        <>
          {node.attachedToId ? (
            <p className="sd-property-context">
              {t("Événement attaché à l’activité")}
            </p>
          ) : (
            <div className="sd-property-choice-field">
              <span>{t("Position dans le processus")}</span>
              <PropertyChoices
                columns={4}
                label={t("Position de l’événement")}
                value={definition.semanticType ?? ""}
                options={phases.flatMap(([type, label, description]) => {
                  const options = variants.filter(
                    (s) => s.semanticType === type,
                  );
                  const sample =
                    options.find(
                      (s) => s.eventDefinition === definition.eventDefinition,
                    ) ??
                    options.find((s) => !s.eventDefinition) ??
                    options[0];
                  return sample
                    ? [
                        {
                          value: type,
                          label,
                          description,
                          glyph: <ShapeGlyph shape={sample} />,
                        },
                      ]
                    : [];
                })}
                onChange={(type) => {
                  const options = variants.filter(
                    (s) => s.semanticType === type,
                  );
                  const target =
                    options.find(
                      (s) => s.eventDefinition === definition.eventDefinition,
                    ) ??
                    options.find((s) => !s.eventDefinition) ??
                    options[0];
                  if (target) changeType(target.id);
                }}
              />
            </div>
          )}
          <div className="sd-property-choice-field">
            <div className="sd-property-choice-heading">
              <span>{t("Déclencheur")}</span>
              <span>
                {t(triggers[definition.eventDefinition ?? ""]?.[0] ?? "Simple")}
              </span>
            </div>
            <PropertyChoices
              label={t("Déclencheur")}
              iconOnly
              columns={4}
              value={node.shapeId}
              options={variants
                .filter((s) => s.semanticType === definition.semanticType)
                .map((s) => {
                  const trigger = triggers[s.eventDefinition ?? ""] ?? [
                    t("Simple"),
                    t("Sans déclencheur particulier."),
                  ];
                  return {
                    value: s.id,
                    label: trigger[0]!,
                    description: trigger[1]!,
                    glyph: <ShapeGlyph shape={s} />,
                  };
                })}
              onChange={changeType}
            />
          </div>
        </>
      )}
      {node &&
        definition?.family &&
        definition.family !== "event" &&
        variants.length > 1 && (
          <div className="sd-property-choice-field">
            <div className="sd-property-choice-heading">
              <span>
                {definition.family === "gateway"
                  ? t("Type de passerelle")
                  : t("Type d’activité")}
              </span>
              <span>{t(shortNames[node.shapeId] ?? definition.title)}</span>
            </div>
            <PropertyChoices
              label={t("Type de l’élément")}
              value={node.shapeId}
              options={variants.map(choice)}
              iconOnly
              columns={4}
              onChange={changeType}
            />
          </div>
        )}
      {node && definition?.container?.partitionShapeId && (
        <div className="sd-property-choice-row">
          <span>{t("Orientation")}</span>
          <PropertyChoices
            compact
            label={t("Orientation")}
            value={
              isVerticalContainer(document, registry, node)
                ? "vertical"
                : "horizontal"
            }
            options={[
              {
                value: "horizontal",
                label: t("Horizontale"),
                description: t("Titre sur le côté, couloirs empilés."),
                glyph: <Rows3 size={18} />,
              },
              {
                value: "vertical",
                label: t("Verticale"),
                description: t("Titre en haut, couloirs côte à côte."),
                glyph: <Columns3 size={18} />,
              },
            ]}
            onChange={(value) => {
              try {
                onChange(
                  setPoolOrientation(
                    document,
                    registry,
                    node.id,
                    value as "horizontal" | "vertical",
                  ),
                );
                onError("");
              } catch (e) {
                onError(
                  translateDiagnostic(
                    t,
                    e,
                    "Changement d’orientation impossible",
                  ),
                );
              }
            }}
          />
        </div>
      )}
      {node && definition?.semanticType === "bpmn:Lane" && (
        <p className="sd-property-context">
          {t("Orientation")}{" "}
          {isVerticalContainer(document, registry, node)
            ? t("verticale")
            : t("horizontale")}{" "}
          {t("· héritée de la pool")}
        </p>
      )}
      {fields.some((f) => f.key === "bpmn:loop") && (
        <>
          <div className="sd-property-choice-field">
            <div className="sd-property-choice-heading">
              <span>{t("Répétition")}</span>
              <span>
                {{
                  standard: t("Boucle"),
                  sequential: t("En série"),
                  parallel: t("En parallèle"),
                }[loop] ?? t("Unique")}
              </span>
            </div>
            <PropertyChoices
              iconOnly
              columns={4}
              label={t("Répétition")}
              value={loop}
              options={[
                {
                  value: "",
                  label: t("Unique"),
                  description: t("L’activité est réalisée une seule fois."),
                  glyph: <Minus size={18} />,
                },
                {
                  value: "standard",
                  label: t("Boucle"),
                  description: t(
                    "L’activité recommence tant que la condition reste vraie.",
                  ),
                  glyph: <RotateCcw size={18} />,
                },
                {
                  value: "sequential",
                  label: t("En série"),
                  description: t(
                    "Plusieurs instances réalisées les unes après les autres.",
                  ),
                  glyph: <Rows3 size={18} />,
                },
                {
                  value: "parallel",
                  label: t("En parallèle"),
                  description: t(
                    "Plusieurs instances réalisées en même temps.",
                  ),
                  glyph: <Columns3 size={18} />,
                },
              ]}
              onChange={(value) => patch("bpmn:loop", value)}
            />
          </div>
          {["standard", "parallel", "sequential"].includes(loop) &&
            section(
              t("Paramètres de répétition"),
              <>
                <DomainField
                  field={{
                    key: "bpmn:loopExpression",
                    label:
                      loop === "standard"
                        ? t("Répéter tant que")
                        : t("Nombre d’instances"),
                    type: "text",
                  }}
                  value={element.properties["bpmn:loopExpression"]}
                  onChange={(value) => patch("bpmn:loopExpression", value)}
                />
                {loop === "standard" && (
                  <div className="sd-property-choice-field">
                    <span>{t("Vérifier la condition")}</span>
                    <PropertyChoices
                      compact
                      label={t("Vérifier la condition")}
                      value={
                        element.properties["bpmn:testBefore"] === true
                          ? "before"
                          : "after"
                      }
                      options={[
                        {
                          value: "before",
                          label: t("Avant l’activité"),
                          description: t(
                            "L’activité peut ne jamais être réalisée si la condition est fausse.",
                          ),
                        },
                        {
                          value: "after",
                          label: t("Après l’activité"),
                          description: t(
                            "L’activité est réalisée au moins une fois.",
                          ),
                        },
                      ]}
                      onChange={(value) =>
                        patch("bpmn:testBefore", value === "before")
                      }
                    />
                  </div>
                )}
              </>,
              fields.filter((f) =>
                ["bpmn:loopExpression", "bpmn:testBefore"].includes(f.key),
              ),
            )}
        </>
      )}
      {triggerFields.length > 0 &&
        section(
          definition?.eventDefinition === "bpmn:TimerEventDefinition"
            ? t("Paramètres de la minuterie")
            : definition?.eventDefinition === "bpmn:ConditionalEventDefinition"
              ? t("Paramètres de la condition")
              : t("Paramètres du lien"),
          triggerFields.map(renderSetting),
          triggerFields,
        )}
      {container && (
        <PropertySection title={t("Pool / couloir")} defaultOpen={false}>
          {container}
        </PropertySection>
      )}
      {docs.length > 0 &&
        section(
          t("Documentation"),
          docs.map((f) => renderField({ ...f, label: t("Commentaire") })),
          docs,
        )}
      {advanced.length > 0 &&
        section(t("Options avancées"), advanced.map(renderSetting), advanced)}
    </div>
  );
}
