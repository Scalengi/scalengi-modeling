import { useModelingLocale } from "./i18n.js";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export function PropertySection({
  title,
  children,
  defaultOpen = true,
  status,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  status?: string;
}) {
  const { t } = useModelingLocale();
  return (
    <details className="sd-property-section" open={defaultOpen}>
      <summary>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{t(title)}</span>
        {status && (
          <span className="sd-property-section-status">{t(status)}</span>
        )}
      </summary>
      <div className="sd-property-section-content">{children}</div>
    </details>
  );
}
