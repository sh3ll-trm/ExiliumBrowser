import {
  Bookmark,
  Boxes,
  Clock3,
  Download,
  Gauge,
  History,
  LayoutGrid,
  Library,
  LockKeyhole,
  NotebookPen,
  Plus,
  Settings,
  ShieldCheck,
  UserRound,
  X
} from "lucide-react";
import { useBrowserStore } from "../store";
import type { PanelName } from "../types";

const upperItems: Array<{ panel: PanelName; label: string; icon: typeof Bookmark }> = [
  { panel: "bookmarks", label: "Bookmarks", icon: Bookmark },
  { panel: "history", label: "History", icon: History },
  { panel: "downloads", label: "Downloads", icon: Download },
  { panel: "reading", label: "Reading list", icon: Library },
  { panel: "notes", label: "Notes", icon: NotebookPen },
  { panel: "security", label: "Privacy center", icon: ShieldCheck }
];

export function SideRail() {
  const { panel, setPanel, settings, browser, createTab } = useBrowserStore();
  return (
    <aside className="side-rail">
      <div className="side-rail__top">
        <button
          className="rail-button rail-button--primary"
          title="New tab"
          onClick={() => void createTab()}
        >
          <Plus size={20} />
        </button>
        <span className="rail-separator" />
        {upperItems.map(({ panel: target, label, icon: Icon }) => (
          <button
            key={target}
            className={`rail-button ${panel === target ? "rail-button--active" : ""}`}
            title={label}
            onClick={() => setPanel(panel === target ? null : target)}
          >
            <Icon size={18} />
          </button>
        ))}
      </div>
      <div className="side-rail__bottom">
        <button
          className={`rail-button ${panel === "startup" ? "rail-button--active" : ""}`}
          title="Startup dashboard"
          onClick={() => setPanel(panel === "startup" ? null : "startup")}
        >
          <Gauge size={18} />
        </button>
        <button
          className={`rail-button ${panel === "extensions" ? "rail-button--active" : ""}`}
          title="Extensions"
          onClick={() => setPanel(panel === "extensions" ? null : "extensions")}
        >
          <Boxes size={18} />
        </button>
        <button
          className={`rail-button ${panel === "profiles" ? "rail-button--active" : ""}`}
          title="Profiles"
          onClick={() => setPanel(panel === "profiles" ? null : "profiles")}
        >
          <UserRound size={18} />
        </button>
        <button
          className={`rail-button ${panel === "settings" ? "rail-button--active" : ""}`}
          title="Settings"
          onClick={() => setPanel(panel === "settings" ? null : "settings")}
        >
          <Settings size={18} />
        </button>
        <div className="rail-status" title={`${browser.blockedRequests} requests blocked`}>
          <LockKeyhole size={12} />
          <span>{browser.blockedRequests}</span>
        </div>
      </div>

      {settings.verticalTabs && <VerticalTabs />}
    </aside>
  );
}

function VerticalTabs() {
  const { browser, createTab, closeTab, enteringTabIds, closingTabIds } = useBrowserStore();
  return (
    <div className="vertical-tabs surface-panel">
      <div className="vertical-tabs__header">
        <span><LayoutGrid size={14} /> Tabs</span>
      </div>
      <div className="vertical-tabs__list">
        {browser.tabs.map((tab) => (
          <div
            key={tab.id}
            className={`${tab.id === browser.activeTabId ? "active" : ""} ${enteringTabIds.includes(tab.id) ? "tab--entering" : ""} ${closingTabIds.includes(tab.id) ? "tab--closing" : ""}`}
            onMouseDown={(event) => {
              if (event.button !== 2) return;
              event.preventDefault();
              event.stopPropagation();
              void window.exilium.browser.showTabContextMenu(tab.id);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <button onClick={() => void window.exilium.browser.activateTab(tab.id)}>
              <span className="vertical-tabs__icon">
                {tab.favicon ? <img src={tab.favicon} alt="" /> : <Clock3 size={13} />}
              </span>
              <span>{tab.title}</span>
            </button>
            <button
              className="vertical-tabs__close"
              onClick={() => void closeTab(tab.id)}
              aria-label={`Close ${tab.title || "tab"}`}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
      <button className="vertical-tabs__new" onClick={() => void createTab()}>
        <Plus size={15} /> New tab
      </button>
    </div>
  );
}
