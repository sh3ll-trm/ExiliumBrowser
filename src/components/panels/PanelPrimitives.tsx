import { Bookmark, X } from "lucide-react";
import type { ReactNode } from "react";
import { useBrowserStore } from "../../store";

interface PanelHeaderProps {
  icon: typeof Bookmark;
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function PanelHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions
}: PanelHeaderProps) {
  const setPanel = useBrowserStore((state) => state.setPanel);
  return (
    <div className="panel-header">
      <div className="panel-header__icon">
        <Icon size={20} />
      </div>
      <div className="panel-header__copy">
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="panel-header__actions">{actions}</div>
      <button className="panel-close" onClick={() => setPanel(null)}>
        <X size={18} />
      </button>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text
}: {
  icon: typeof Bookmark;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-state">
      <span><Icon size={25} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export function ArchitectureCard({
  icon: Icon,
  title,
  text
}: {
  icon: typeof Bookmark;
  title: string;
  text: string;
}) {
  return (
    <div className="architecture-card">
      <span><Icon size={22} /></span>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
