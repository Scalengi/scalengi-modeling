import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  Download,
  FilePlus2,
  Upload,
  ChevronDown,
  ShieldCheck,
  Info,
} from "lucide-react";
import {
  createDocument,
  exportDocument,
  projectForCodec,
  type DiagramCodec,
  type DiagramDocument,
} from "@scalengi/modeling-core";
import {
  DiagramProvider,
  DiagramCanvas,
  DiagramInspector,
  DiagramPalette,
  DiagramToolbar,
  DiagramToolDock,
  exportDiagramSvg,
  exportDiagramPng,
  ModelingLocaleProvider,
  useModelingLocale,
  modelingLocales,
  type ModelingLocale,
  type ModelingTranslator,
  type DiagramAutoLayout,
  translateDiagnostic,
} from "@scalengi/modeling-react";
import { exampleDocument, registry } from "./document";
/** The layout engine loads on first use, so the preview opens as fast as before. */
const bpmnLayout: DiagramAutoLayout = {
  canLayout: (document) =>
    document.nodes.some((node) => node.shapeId.startsWith("bpmn:")),
  layout: async (document, shapes, options) =>
    (await import("@scalengi/modeling-layout")).layoutDiagram(
      document,
      shapes,
      options,
    ),
};
import { download, importFile, fileCodecs } from "./files";
import {
  AUTOSAVE_DELAY_MS,
  forgetDocument,
  restoreDocument,
  saveDocument,
} from "./autosave";
import logo from "./logo-scalengi.png";

type Format = "json" | "bpmn" | "diagram-xml" | "svg" | "png";
type Confirmation = {
  title: string;
  content: (t: ModelingTranslator) => ReactNode;
  action: () => void;
};

function Confirm({ value, close }: { value: Confirmation; close: () => void }) {
  const { t } = useModelingLocale();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={close}>
      <h2 id="confirm-title">{t(value.title)}</h2>
      <div>{value.content(t)}</div>
      <div className="confirm-actions">
        <button onClick={close} autoFocus>
          {t("Annuler")}
        </button>
        <button
          className="primary"
          onClick={() => {
            close();
            value.action();
          }}
        >
          {t("Continuer")}
        </button>
      </div>
    </dialog>
  );
}

/** `?lang=` first, then the browser languages; French when none is offered. */
function initialLocale(): ModelingLocale {
  const offered = new Set<string>(modelingLocales.map(({ code }) => code));
  const requested = new URLSearchParams(window.location.search).get("lang");
  for (const candidate of [requested, ...(navigator.languages ?? [])]) {
    const language = candidate?.toLowerCase().split(/[-_]/)[0];
    if (language && offered.has(language)) return language as ModelingLocale;
  }
  return "fr";
}

export function Demo() {
  const [locale, setLocale] = useState<ModelingLocale>(initialLocale);
  useEffect(() => {
    // Screen readers and the browser's own translation follow the chosen language.
    window.document.documentElement.lang = locale;
  }, [locale]);
  return (
    <ModelingLocaleProvider locale={locale}>
      <DemoContent locale={locale} onLocaleChange={setLocale} />
    </ModelingLocaleProvider>
  );
}
function DemoContent({
  locale,
  onLocaleChange,
}: {
  locale: ModelingLocale;
  onLocaleChange: (locale: ModelingLocale) => void;
}) {
  const { t } = useModelingLocale();
  // A copy saved in this browser wins over the sample; an unusable one is dropped.
  const [initial] = useState(() => {
    const restored = restoreDocument();
    return {
      document:
        restored.status === "restored"
          ? restored.document
          : exampleDocument(locale),
      restored: restored.status === "restored",
      invalid: restored.status === "invalid",
    };
  });
  const [diagram, setDiagram] = useState(initial.document);
  useEffect(() => {
    window.document.title = t("Scalengi Modeling — Aperçu");
  }, [t]);
  const [historyKey, setHistoryKey] = useState(0);
  const [favorites, setFavorites] = useState<readonly string[]>([]);
  const [showHint, setShowHint] = useState(true);
  const [dirty, setDirty] = useState(false);
  // Replacing a restored copy also asks first: it is the user's earlier work.
  const dirtyRef = useRef(initial.restored);
  /** Whether the open document should be kept in this browser. */
  const persistRef = useRef(false);
  const saveFailedRef = useRef(false);
  const [format, setFormat] = useState<Format>("json");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<readonly string[]>(() =>
    initial.invalid
      ? [
          "La copie enregistrée dans ce navigateur n’a pas pu être ouverte. Le diagramme d’exemple est affiché.",
        ]
      : [],
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showHint) return;
    const dismiss = () => setShowHint(false);
    const actions = ["pointerdown", "keydown", "wheel"] as const;
    for (const action of actions)
      window.addEventListener(action, dismiss, {
        capture: true,
        passive: true,
        once: true,
      });
    return () => {
      for (const action of actions)
        window.removeEventListener(action, dismiss, { capture: true });
    };
  }, [showHint]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!persistRef.current) return;
    const write = () => {
      if (!persistRef.current) return;
      if (saveDocument(diagram)) saveFailedRef.current = false;
      else if (!saveFailedRef.current) {
        // Said once: the editor keeps working, only the browser copy is missing.
        saveFailedRef.current = true;
        setMessages([
          "Ce diagramme n’a pas pu être enregistré dans ce navigateur. Exportez-le pour le conserver.",
        ]);
      }
    };
    const timer = window.setTimeout(write, AUTOSAVE_DELAY_MS);
    // Leaving the page writes at once instead of losing the last change.
    const flush = () => {
      window.clearTimeout(timer);
      write();
    };
    const hidden = () => {
      if (window.document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    window.document.addEventListener("visibilitychange", hidden);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      window.document.removeEventListener("visibilitychange", hidden);
    };
  }, [diagram]);

  function change(next: DiagramDocument) {
    persistRef.current = true;
    setDiagram(next);
    setDirty(true);
    dirtyRef.current = true;
  }
  function replace(
    next: DiagramDocument,
    warnings: string[] = [],
    persist = true,
  ) {
    const action = () => {
      persistRef.current = persist;
      // A new blank document starts without a browser copy.
      if (!persist) forgetDocument();
      setDiagram(next);
      setHistoryKey((key) => key + 1);
      setDirty(false);
      dirtyRef.current = false;
      setMessages(warnings);
    };
    if (dirtyRef.current)
      setConfirmation({
        title: "Remplacer le document ?",
        content: (t) => (
          <p>
            {t(
              "Le document actuel et sa copie enregistrée dans ce navigateur seront remplacés. Exportez-le avant si vous souhaitez le conserver.",
            )}
          </p>
        ),
        action,
      });
    else action();
  }
  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setShowHint(false);
    setBusy(true);
    setMessages([]);
    try {
      const result = await importFile(file);
      replace(
        result.value,
        result.warnings.map((warning) => translateDiagnostic(t, warning)),
      );
    } catch (error) {
      setMessages([translateDiagnostic(t, error, "Import impossible.")]);
    } finally {
      setBusy(false);
    }
  }
  async function save(allowPartial = false) {
    setBusy(true);
    setMessages([]);
    let objectUrl: string | undefined;
    try {
      if (format === "svg" || format === "png") {
        const url = await (
          format === "svg" ? exportDiagramSvg : exportDiagramPng
        )(canvasRef.current!, diagram);
        download(url, diagram.title, format);
        setMessages(["Image exportée."]);
        return;
      }
      let content: string;
      let warnings: string[] = [];
      if (format === "json") content = exportDocument(diagram, registry);
      else {
        const codec: DiagramCodec = fileCodecs[format];
        const projection = projectForCodec(diagram, registry, codec);
        const nodes = projection.excludedNodeIds.length;
        const edges = projection.excludedEdgeIds.length;
        if (!projection.document.nodes.length)
          throw new Error(
            "Ce document ne contient aucun élément exportable dans ce format. Choisissez JSON pour conserver tout le document.",
          );
        if ((nodes || edges) && !allowPartial) {
          setConfirmation({
            title: "Exporter une partie du document ?",
            content: (t) => (
              <p>
                {t(
                  "Ce format exclura {0} forme(s) et {1} lien(s). Votre document reste intact. Le format JSON conserve tous les éléments.",
                  { 0: nodes, 1: edges },
                )}
              </p>
            ),
            action: () => {
              void save(true);
            },
          });
          return;
        }
        const result = await codec.encode!(projection.document, registry);
        content = result.value;
        warnings = result.warnings.map((warning) =>
          translateDiagnostic(t, warning),
        );
      }
      objectUrl = URL.createObjectURL(
        new Blob([content], {
          type: format === "json" ? "application/json" : "application/xml",
        }),
      );
      download(
        objectUrl,
        diagram.title,
        format === "json"
          ? "scalengi.json"
          : format === "bpmn"
            ? "bpmn"
            : "xml",
      );
      if (format === "json") {
        setDirty(false);
        dirtyRef.current = false;
      }
      setMessages(["Fichier exporté.", ...warnings]);
    } catch (error) {
      setMessages([translateDiagnostic(t, error, "Export impossible.")]);
    } finally {
      if (objectUrl) {
        const url = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setBusy(false);
    }
  }
  return (
    <div className="demo-shell" data-motion="full" lang={locale}>
      <header className="demo-header">
        <a
          className="demo-brand"
          href="https://scalengi.com"
          aria-label={t("Scalengi, site de présentation")}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src={logo} width="32" height="32" alt="" />
          <span>
            Scalengi <strong>Modeling</strong>
          </span>
        </a>
        <span className="preview-label">{t("Aperçu")}</span>
        <div className="document-name">
          <input
            aria-label={t("Nom du document")}
            maxLength={300}
            disabled={busy}
            value={diagram.title}
            onChange={(event) =>
              change({ ...diagram, title: event.target.value })
            }
          />
        </div>
        <nav className="file-actions" aria-label={t("Document")}>
          <button
            disabled={busy}
            onClick={() =>
              replace(createDocument(t("Nouveau diagramme")), [], false)
            }
          >
            <FilePlus2 size={17} />
            <span>{t("Nouveau")}</span>
          </button>
          <button disabled={busy} onClick={() => fileRef.current?.click()}>
            <Upload size={17} />
            <span>{t("Importer")}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.bpmn,.xml,application/json,application/xml"
            hidden
            onChange={(event) => {
              void open(event);
            }}
          />
          <label className="format-control">
            <span className="sr-only">{t("Format d’export")}</span>
            <select
              value={format}
              disabled={busy}
              onChange={(event) => setFormat(event.target.value as Format)}
            >
              <option value="json">{t("JSON natif")}</option>
              <option value="bpmn">BPMN 2.0</option>
              <option value="diagram-xml">{t("XML simple")}</option>
              <option value="svg">SVG</option>
              <option value="png">PNG</option>
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              void save();
            }}
          >
            <Download size={17} />
            <span>{busy ? t("Préparation…") : t("Exporter")}</span>
          </button>
        </nav>
      </header>
      <main className="demo-main" aria-label={t("Éditeur de diagramme")}>
        <div ref={canvasRef} className="demo-canvas">
          <DiagramProvider
            document={diagram}
            historyKey={historyKey}
            access={{ readOnly: busy }}
            registry={registry}
            onChange={change}
            autoLayout={{ bpmn: bpmnLayout }}
            favoriteShapeIds={favorites}
            onFavoriteShapeIdsChange={setFavorites}
            bpmnGuidance={false}
            minimap={false}
            controls={false}
            paletteLibraryIds={["bpmn", "flowchart"]}
          >
            <DiagramCanvas>
              <DiagramToolDock>
                <DiagramPalette />
                <DiagramToolbar />
              </DiagramToolDock>
            </DiagramCanvas>
            <DiagramInspector topInset={12} />
          </DiagramProvider>
          {showHint && (
            <aside
              className="demo-hint"
              role="note"
              aria-label={t("Prise en main")}
            >
              <Info size={18} aria-hidden="true" />
              <p>
                {t(
                  "Ouvrez la bibliothèque pour ajouter un élément. Double-cliquez sur un libellé pour le modifier.",
                )}
              </p>
            </aside>
          )}
        </div>
        <div className="demo-status" role="status" aria-live="polite">
          {messages.map((message) => t(message)).join(" ")}
        </div>
      </main>
      <footer className="demo-footer">
        <p>
          <ShieldCheck size={16} aria-hidden="true" />
          <span>
            {t(
              "Enregistré dans ce navigateur uniquement. Exportez votre diagramme pour le conserver.",
            )}
          </span>
        </p>
        <div className="demo-footer-links">
          <select
            aria-label={t("Langue")}
            value={locale}
            onChange={(event) =>
              onLocaleChange(event.target.value as ModelingLocale)
            }
          >
            {modelingLocales.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <a
            href="https://scalengi.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Scalengi
          </a>
        </div>
      </footer>
      {confirmation && (
        <Confirm value={confirmation} close={() => setConfirmation(null)} />
      )}
    </div>
  );
}
