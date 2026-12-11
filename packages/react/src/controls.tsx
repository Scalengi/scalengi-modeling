import { useModelingLocale } from "./i18n.js";
import { useMemo, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronsUpDown,
  MoveDown,
  MoveRight,
  Network,
  Expand,
  Maximize,
  Share2,
  Shrink,
  Star,
  Undo2,
  Redo2,
} from "lucide-react";
import { AnimatedSurface } from "./animated-surface.js";
import { AnimatedMenu } from "./animated-menu.js";
import { useMenuButton } from "./menu-keyboard.js";
import { LibraryIcon } from "./library-icon.js";
import { ShapeGlyph } from "./shape.js";
import { paletteLibraries } from "./palette.js";
import { useEditorContext } from "./provider.js";
import type { DiagramLayoutDirection } from "./editor.js";
export type DiagramPaletteSize = "compact" | "large";
/** Palette entry listing the starred shapes of every library. */
const FAVORITES = "favorites";
/** The generic starter shapes stay for existing diagrams; favourites replace them in the palette. */
const RETIRED = new Set(["core"]);
/**
 * The palette stays open while shapes are added, so a series of elements needs
 * one opening. `size` may be controlled by the host (to remember a viewer's
 * choice); otherwise the palette keeps it for the editor's lifetime.
 */
export function DiagramPalette({
  alwaysOpen = false,
  size: controlledSize,
  defaultSize = "compact",
  onSizeChange,
}: {
  alwaysOpen?: boolean;
  size?: DiagramPaletteSize;
  defaultSize?: DiagramPaletteSize;
  onSizeChange?: (size: DiagramPaletteSize) => void;
}) {
  const { t } = useModelingLocale();
  const [localSize, setLocalSize] = useState<DiagramPaletteSize>(defaultSize);
  const size = controlledSize ?? localSize;
  const toggleSize = () => {
    const next = size === "large" ? "compact" : "large";
    setLocalSize(next);
    onSizeChange?.(next);
  };
  const { props, controller, libraryOpen: opened } = useEditorContext();
  const { registry, paletteLibraryIds } = props;
  const access = { readOnly: controller.readOnly };
  const libraryOpen = !controller.readOnly && (alwaysOpen || opened);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcher = useMenuButton(switcherOpen, setSwitcherOpen);
  const shapes = useMemo(() => [...registry.values()], [registry]);
  const allowed = paletteLibraries(registry, paletteLibraryIds);
  const families = allowed.filter((id) => !RETIRED.has(id));
  const libraries = families.length ? [FAVORITES, ...families] : [];
  const favorites = controller.favoriteShapeIds;
  const favoriteShapes = favorites.flatMap((id) => {
    const shape = registry.get(id);
    return shape && allowed.includes(id.split(":")[0] ?? "") ? [shape] : [];
  });
  const [library, setLibrary] = useState(() =>
    favoriteShapes.length ? FAVORITES : (families[0] ?? ""),
  );
  const [category, setCategory] = useState("");
  const activeLibrary = libraries.includes(library)
    ? library
    : (libraries[0] ?? "");
  const libraryShapes =
    activeLibrary === FAVORITES
      ? favoriteShapes
      : shapes.filter(
          (shape) =>
            !shape.paletteHidden && shape.id.startsWith(`${activeLibrary}:`),
        );
  const categories = [...new Set(libraryShapes.map((shape) => shape.category))];
  const grouped = libraryShapes.length > 24 && categories.length > 1;
  const activeCategory = grouped
    ? categories.includes(category)
      ? category
      : categories[0]
    : "";
  const visibleShapes = grouped
    ? libraryShapes.filter((shape) => shape.category === activeCategory)
    : libraryShapes;
  const libraryTitle = (id: string) =>
    id === FAVORITES
      ? t("Favoris")
      : (shapes.find((s) => s.id.startsWith(`${id}:`))?.libraryTitle ?? id);
  const handleDragStart = controller.startShapeDrag;
  const addFromPalette = (id: string) => {
    controller.addShape(id);
  };
  return (
    <AnimatedSurface
      open={libraryOpen}
      layoutKey={`${size}:${activeLibrary}:${activeCategory}`}
      className="sd-library-content"
      data-size={size}
    >
      <div className="sd-library-switcher">
        <button
          type="button"
          className="sd-library-current"
          aria-label={t("Choisir une bibliothèque")}
          aria-description={t("Bibliothèque active : {0}", {
            "0": t(libraryTitle(activeLibrary)),
          })}
          title={t("Changer de bibliothèque")}
          {...switcher.triggerProps}
          disabled={libraries.length < 2}
        >
          {activeLibrary === FAVORITES ? (
            <Star size={16} />
          ) : (
            <LibraryIcon id={activeLibrary} size={16} />
          )}
          <span className="sd-library-name">
            {t(libraryTitle(activeLibrary))}
          </span>
          {libraries.length > 1 && (
            <ChevronsUpDown size={12} className="sd-chevron" />
          )}
        </button>
        {switcherOpen && libraries.length > 1 && (
          <AnimatedMenu className="sd-library-options" {...switcher.menuProps}>
            {libraries.map((id) => (
              <button
                key={id}
                data-menu-item=""
                type="button"
                role="menuitemradio"
                aria-checked={activeLibrary === id}
                tabIndex={-1}
                onClick={() => {
                  setLibrary(id);
                  setCategory("");
                  switcher.close(true);
                }}
              >
                {id === FAVORITES ? (
                  <Star size={14} />
                ) : (
                  <LibraryIcon id={id} size={14} />
                )}
                {t(libraryTitle(id))}
                <Check
                  size={14}
                  className={activeLibrary === id ? "" : "is-hidden"}
                />
              </button>
            ))}
          </AnimatedMenu>
        )}
      </div>
      <LayoutButton libraryId={activeLibrary} />
      {grouped && (
        <select
          className="sd-library-category"
          aria-label={t("Domaine de la bibliothèque")}
          value={activeCategory}
          onChange={(event) => setCategory(event.target.value)}
        >
          {categories.map((name) => (
            <option key={name} value={name}>
              {t(name.replace(/^ArchiMate · /, ""))}
            </option>
          ))}
        </select>
      )}
      <span className="sd-toolbar-separator" />
      {activeLibrary === FAVORITES && !favoriteShapes.length ? (
        <div className="sd-favorites-empty">
          <span>{t("Aucun favori : marquez des éléments avec ☆")}</span>
          <button
            type="button"
            onClick={() => {
              setLibrary(families[0] ?? "");
              if (size !== "large") toggleSize();
            }}
          >
            {t("Parcourir les bibliothèques")}
          </button>
        </div>
      ) : (
        <AnimatedMenu className="sd-shape-tools">
          {visibleShapes.map((shape) => {
            const favorite = favorites.includes(shape.id);
            return (
              <span key={shape.id} className="sd-shape-item">
                <button
                  data-menu-item=""
                  type="button"
                  draggable={!access?.readOnly}
                  disabled={access?.readOnly}
                  title={t(shape.title)}
                  aria-label={t("Ajouter {0}", { "0": t(shape.title) })}
                  onDragStart={(event) => handleDragStart(event, shape.id)}
                  onClick={() => addFromPalette(shape.id)}
                >
                  <ShapeGlyph shape={shape} />
                  {size === "large" && (
                    <span className="sd-shape-title">{t(shape.title)}</span>
                  )}
                </button>
                {/* Starring is done in the large library, where shapes have room. */}
                {size === "large" && (
                  <button
                    type="button"
                    className={`sd-favorite${favorite ? " is-favorite" : ""}`}
                    aria-label={
                      favorite
                        ? t("Retirer {0} des favoris", { "0": t(shape.title) })
                        : t("Ajouter {0} aux favoris", { "0": t(shape.title) })
                    }
                    aria-pressed={favorite}
                    title={
                      favorite
                        ? t("Retirer des favoris")
                        : t("Mettre en favori")
                    }
                    onClick={() => controller.toggleFavoriteShape(shape.id)}
                  >
                    <Star size={10} fill={favorite ? "currentColor" : "none"} />
                  </button>
                )}
              </span>
            );
          })}
        </AnimatedMenu>
      )}
      <span className="sd-toolbar-separator" />
      <button
        type="button"
        className="sd-library-size"
        aria-label={
          size === "large"
            ? t("Réduire la bibliothèque")
            : t("Agrandir la bibliothèque")
        }
        title={
          size === "large"
            ? t("Bibliothèque compacte")
            : t("Grande bibliothèque")
        }
        aria-pressed={size === "large"}
        onClick={toggleSize}
      >
        {size === "large" ? <Shrink size={15} /> : <Expand size={15} />}
      </button>
    </AnimatedSurface>
  );
}
/**
 * « Mettre en forme », next to the library choice: shown only when the host
 * gave the active library a layout engine that handles this diagram.
 */
function LayoutButton({ libraryId }: { libraryId: string }) {
  const { t } = useModelingLocale();
  const { controller } = useEditorContext();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const menu = useMenuButton(open, setOpen);
  if (!controller.canAutoLayout(libraryId)) return null;
  const run = (direction: DiagramLayoutDirection) => {
    menu.close(true);
    setBusy(true);
    void controller
      .autoLayout(libraryId, direction)
      .finally(() => setBusy(false));
  };
  return (
    <div className="sd-layout-menu">
      <button
        type="button"
        className="sd-layout-trigger"
        aria-label={t("Mettre en forme")}
        title={t("Mettre en forme")}
        disabled={controller.readOnly || busy}
        aria-busy={busy}
        {...menu.triggerProps}
      >
        <Network size={16} />
      </button>
      {open && (
        <AnimatedMenu className="sd-library-options" {...menu.menuProps}>
          <button
            data-menu-item=""
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => run("horizontal")}
          >
            <MoveRight size={14} />
            {t("De gauche à droite")}
          </button>
          <button
            data-menu-item=""
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => run("vertical")}
          >
            <MoveDown size={14} />
            {t("De haut en bas")}
          </button>
        </AnimatedMenu>
      )}
    </div>
  );
}
export function DiagramToolbar() {
  const { t } = useModelingLocale();
  const { props, controller, libraryOpen, setLibraryOpen } = useEditorContext();
  const { document, onShare } = props;
  return (
    <AnimatedMenu
      className="sd-editor-toolbar"
      role="toolbar"
      aria-label={t("Outils de l’éditeur")}
    >
      <button
        data-menu-item=""
        type="button"
        aria-label={t("Annuler l’action")}
        title={t("Annuler l’action") + " (Ctrl/Cmd+Z)"}
        disabled={!controller.canUndo}
        onClick={() => controller.undo()}
      >
        <Undo2 size={16} />
      </button>
      <button
        data-menu-item=""
        type="button"
        aria-label={t("Rétablir l’action")}
        title={t("Rétablir l’action") + " (Ctrl+Y / Cmd+Shift+Z)"}
        disabled={!controller.canRedo}
        onClick={() => controller.redo()}
      >
        <Redo2 size={16} />
      </button>
      <span className="sd-toolbar-separator" />
      <button
        data-menu-item=""
        type="button"
        aria-label={t("Ajuster le diagramme")}
        title={t("Ajuster le diagramme")}
        onClick={() => {
          controller.fitView();
        }}
      >
        <Maximize size={16} />
      </button>
      <span className="sd-toolbar-separator" />
      <button
        data-menu-item=""
        type="button"
        className={libraryOpen ? "is-active" : ""}
        aria-label={t("Bibliothèque")}
        title={t("Bibliothèque")}
        onClick={() => setLibraryOpen(!libraryOpen)}
      >
        {libraryOpen ? <BookOpen size={16} /> : <BookMarked size={16} />}
      </button>
      {onShare && (
        <button
          data-menu-item=""
          type="button"
          aria-label={t("Partager")}
          title={t("Partager")}
          onClick={() => onShare(document)}
        >
          <Share2 size={16} />
        </button>
      )}
    </AnimatedMenu>
  );
}
