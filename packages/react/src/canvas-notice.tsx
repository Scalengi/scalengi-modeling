import { translateDiagnostic, useModelingLocale } from "./i18n.js";
import { useCallback, useEffect, useState } from "react";
import {
  isModelingDiagnostic,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";

/** A French interface message, or an engine diagnostic translated when shown. */
export type CanvasNoticeMessage = string | ModelingDiagnostic;
/** Keeps the diagnostic of a refusal so it is shown in the active language. */
export function noticeOf(
  error: unknown,
  fallback: string,
): CanvasNoticeMessage {
  if (isModelingDiagnostic(error)) return error;
  return error instanceof Error ? error.message : fallback;
}
import { X } from "lucide-react";
export function useCanvasNotice() {
  const [notice, setNotice] = useState<{
    message: CanvasNoticeMessage;
    sequence: number;
  }>({ message: "", sequence: 0 });
  // Stable, so effects and memoised projections can depend on it.
  const show = useCallback(
    (message: CanvasNoticeMessage) =>
      setNotice((current) => ({ message, sequence: current.sequence + 1 })),
    [],
  );
  useEffect(() => {
    if (!notice.message) return;
    const timer = setTimeout(
      () => setNotice((current) => ({ ...current, message: "" })),
      6500,
    );
    return () => clearTimeout(timer);
  }, [notice]);
  return [notice.message, show] as const;
}
/** Guidance stays beside the drawing tools and never changes the canvas layout. */
export function CanvasNotice({
  message,
  onClose,
  detail,
}: {
  message: CanvasNoticeMessage;
  onClose: () => void;
  detail?: string;
}) {
  const { t } = useModelingLocale();
  if (!message) return null;
  return (
    <div className="sd-canvas-notice" role="status" aria-live="polite">
      <div>
        <span>
          {isModelingDiagnostic(message)
            ? translateDiagnostic(t, message)
            : t(message)}
        </span>
        {detail && (
          <details>
            <summary>{t("Voir le détail")}</summary>
            {t(detail)}
          </details>
        )}
      </div>
      <button
        type="button"
        aria-label={t("Fermer le conseil")}
        onClick={onClose}
      >
        <X size={14} />
      </button>
    </div>
  );
}
