import { ConfigProvider } from "antd";
import type { CSSProperties, ReactNode } from "react";

// Filters, search and alerts use 12px (ui/style.md → 글꼴과 크기).
const SMALL = { token: { fontSize: 12 } };

// Page building blocks from docs/ui/style.md → 레이아웃·컴포넌트. Sizes and responsive rules live in
// styles/page.css (`reg-*` classes).

type PageHeaderProps = { title: ReactNode; description?: ReactNode; actions?: ReactNode };

/** Title (28px), a one-line description and the page's main actions on the right. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="reg-heading">
      <div>
        <h1 className="reg-title">{title}</h1>
        {description && <p className="reg-subtitle">{description}</p>}
      </div>
      {actions && <div className="reg-heading-actions">{actions}</div>}
    </div>
  );
}

export type StatItem = {
  key: string;
  label: ReactNode;
  value: ReactNode;
  foot?: ReactNode;
  /** Colour of the label (and of the figure with `toneValue`). */
  tone?: string;
  toneValue?: boolean;
};

type StatPanelProps = {
  label: string;
  items: StatItem[];
  /** With `onSelect` the cells are buttons that filter; `selected` is pressed. */
  selected?: string | null;
  onSelect?: (key: string) => void;
};

/** One white panel split into cells by thin lines (not separate cards). */
export function StatPanel({ label, items, selected, onSelect }: StatPanelProps) {
  return (
    <section
      aria-label={label}
      className="reg-stats"
      style={{ "--reg-cols": items.length } as CSSProperties}
    >
      {items.map((it) => {
        const body = (
          <>
            <div className="reg-stat-label" style={it.tone ? { color: it.tone } : undefined}>
              {it.label}
            </div>
            <div
              className="reg-stat-num"
              style={it.tone && it.toneValue ? { color: it.tone } : undefined}
            >
              {it.value}
            </div>
            {it.foot && <div className="reg-stat-foot">{it.foot}</div>}
          </>
        );
        return onSelect ? (
          <button
            key={it.key}
            type="button"
            className="reg-stat"
            aria-pressed={selected === it.key}
            onClick={() => onSelect(it.key)}
          >
            {body}
          </button>
        ) : (
          <div key={it.key} className="reg-stat">
            {body}
          </div>
        );
      })}
    </section>
  );
}

type PanelProps = {
  label: string;
  tabs?: { key: string; label: ReactNode }[];
  tab?: string;
  onTab?: (key: string) => void;
  /** Small text on the right of the tab row. */
  meta?: ReactNode;
  filters?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

/** The data panel: underline tabs, a filter row, the table and a result line. */
export function Panel({ label, tabs, tab, onTab, meta, filters, footer, children }: PanelProps) {
  return (
    <section aria-label={label} className="reg-panel">
      {(tabs || meta) && (
        <div className="reg-panel-top">
          <div role="tablist" className="reg-tabs">
            {tabs?.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={t.key === tab}
                onClick={() => onTab?.(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {meta && <div className="reg-panel-meta">{meta}</div>}
        </div>
      )}
      {filters && <FilterRow>{filters}</FilterRow>}
      {children}
      {footer && <div className="reg-panel-bottom">{footer}</div>}
    </section>
  );
}

/** A filter row in small controls; Panel draws one under its tabs, S1 a second above its table. */
export function FilterRow({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider theme={SMALL}>
      <div className="reg-filters">{children}</div>
    </ConfigProvider>
  );
}

type NoticeProps = {
  tone: "warn" | "error";
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

/** A low banner: small icon, a short sentence, a text shortcut on the right. */
export function Notice({ tone, icon, action, children }: NoticeProps) {
  return (
    <div role="status" className={`reg-notice reg-notice-${tone}`}>
      {icon && <span aria-hidden>{icon}</span>}
      <div className="reg-notice-body">{children}</div>
      {action && <div className="reg-notice-action">{action}</div>}
    </div>
  );
}
