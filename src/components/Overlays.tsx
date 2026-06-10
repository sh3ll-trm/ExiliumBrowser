import {
  ArrowRight,
  BookOpenText,
  Camera,
  Check,
  Command,
  Download,
  EyeOff,
  Globe2,
  History,
  LayoutPanelTop,
  MonitorUp,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SplitSquareHorizontal,
  X
} from "lucide-react";
import { KeyboardEvent, MouseEvent, useEffect, useMemo, useState } from "react";
import { hostname } from "../lib";
import { useBrowserStore } from "../store";
import type { PermissionPrompt, ReaderArticle } from "../types";
import { sanitizeReaderHtml } from "../../electron/reader-sanitizer";
import { Brand } from "./Brand";
import { usePresence } from "./Presence";

const commands = [
  { label: "New tab", hint: "Ctrl T", icon: Plus, action: "new-tab" },
  { label: "New private tab", hint: "Ctrl Shift N", icon: EyeOff, action: "new-private-tab" },
  { label: "Find in page", hint: "Ctrl F", icon: Search, action: "find", pageOnly: true },
  { label: "Capture page", hint: "Ctrl Shift S", icon: Camera, action: () => window.exilium.browser.screenshot(), pageOnly: true },
  { label: "Open downloads", hint: "Ctrl J", icon: Download, action: "downloads" },
  { label: "Open history", hint: "Ctrl H", icon: History, action: "history" },
  { label: "Open settings", hint: "Ctrl ,", icon: Settings, action: "settings" },
  { label: "Developer tools", hint: "F12", icon: MonitorUp, action: () => window.exilium.browser.command("devtools"), pageOnly: true },
  { label: "Toggle fullscreen", hint: "F11", icon: LayoutPanelTop, action: () => window.exilium.browser.command("fullscreen") }
] as const;

export function CommandPalette() {
  const { browser, commandOpen, setCommandOpen, setFindOpen, setPanel, createTab } = useBrowserStore();
  const presence = usePresence(commandOpen, 150);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const active = browser.tabs.find((tab) => tab.id === browser.activeTabId);
  const hasWebPage = Boolean(active && !active.url.startsWith("exilium://"));
  const filtered = useMemo(
    () => commands.filter((command) =>
      (!("pageOnly" in command) || !command.pageOnly || hasWebPage) &&
      command.label.toLowerCase().includes(query.toLowerCase())
    ),
    [hasWebPage, query]
  );
  useEffect(() => { if (commandOpen) { setQuery(""); setSelected(0); } }, [commandOpen]);
  if (!presence.mounted) return null;
  const execute = (command: typeof commands[number]) => {
    setCommandOpen(false);
    if (command.action === "new-tab") void createTab();
    else if (command.action === "new-private-tab") void createTab("exilium://private", { private: true });
    else if (typeof command.action === "function") void command.action();
    else if (command.action === "find") setFindOpen(true);
    else setPanel(command.action);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) {
      if (event.key === "Escape") setCommandOpen(false);
      return;
    }
    if (event.key === "ArrowDown") { event.preventDefault(); setSelected((selected + 1) % filtered.length); }
    if (event.key === "ArrowUp") { event.preventDefault(); setSelected((selected - 1 + filtered.length) % filtered.length); }
    if (event.key === "Enter" && filtered[selected]) execute(filtered[selected]);
    if (event.key === "Escape") setCommandOpen(false);
  };
  return (
    <div className={`overlay-backdrop presence presence--${presence.phase}`} onMouseDown={() => setCommandOpen(false)}>
      <div className="command-palette surface-panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="command-search"><Command size={18} /><input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setSelected(0); }} onKeyDown={onKeyDown} placeholder="Type a command or search Exilium…" /><kbd>ESC</kbd></div>
        <span className="command-label">Commands</span>
        <div className="command-results">
          {filtered.map((command, index) => (
            <button key={command.label} className={index === selected ? "active" : ""} onMouseEnter={() => setSelected(index)} onClick={() => execute(command)}>
              <span><command.icon size={16} /></span>
              <strong>{command.label}</strong>
              <kbd>{command.hint}</kbd>
            </button>
          ))}
        </div>
        <footer><span>↑↓ Navigate</span><span>↵ Run command</span><span>Browser commands</span></footer>
      </div>
    </div>
  );
}

export function TabSearch() {
  const { tabSearchOpen, setTabSearchOpen, browser } = useBrowserStore();
  const presence = usePresence(tabSearchOpen, 150);
  const [query, setQuery] = useState("");
  if (!presence.mounted) return null;
  const tabs = browser.tabs.filter((tab) => `${tab.title} ${tab.url}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className={`overlay-backdrop presence presence--${presence.phase}`} onMouseDown={() => setTabSearchOpen(false)}>
      <div className="tab-search surface-panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="tab-search__header"><Search size={17} /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search open tabs" /><button onClick={() => setTabSearchOpen(false)}><X size={15} /></button></div>
        <div className="tab-search__results">
          {tabs.map((tab) => (
            <button key={tab.id} onClick={() => { void window.exilium.browser.activateTab(tab.id); setTabSearchOpen(false); }}>
              <span className="site-glyph">{hostname(tab.url).slice(0, 1).toUpperCase()}</span>
              <span><strong>{tab.title}</strong><small>{hostname(tab.url)}</small></span>
              {tab.id === browser.activeTabId && <span className="tag">Active</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReaderOverlay({ article, phase }: { article: ReaderArticle; phase: string }) {
  const { setReader, createTab } = useBrowserStore();
  const content = useMemo(
    () => sanitizeReaderHtml(window, article.content),
    [article.content]
  );
  const openReaderLink = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;
    event.preventDefault();
    void createTab(link.href);
  };
  return (
    <main className={`reader-overlay presence presence--${phase}`}>
      <header>
        <div><BookOpenText size={18} /><span>Exilium Reader</span></div>
        <button onClick={() => setReader(null)} aria-label="Close Reader"><X size={17} /></button>
      </header>
      <article>
        <span className="reader-source">{hostname(article.source)}</span>
        <h1>{article.title}</h1>
        {article.byline && <p className="reader-byline">{article.byline}</p>}
        <div
          className="reader-content"
          onClick={openReaderLink}
          dangerouslySetInnerHTML={{ __html: content }}
        />
      </article>
    </main>
  );
}

export function PermissionPromptOverlay() {
  const [prompts, setPrompts] = useState<PermissionPrompt[]>([]);
  useEffect(() => {
    const removePrompt = window.exilium.data.onPermissionPrompt((prompt) => {
      setPrompts((current) => current.some((item) => item.id === prompt.id)
        ? current
        : [...current, prompt]);
    });
    const removeCancellation = window.exilium.data.onPermissionCancelled((id) => {
      setPrompts((current) => current.filter((prompt) => prompt.id !== id));
    });
    return () => {
      removePrompt();
      removeCancellation();
    };
  }, []);
  const prompt = prompts[0];
  if (!prompt) return null;
  const decide = async (decision: "allow" | "deny") => {
    await window.exilium.data.respondPermission(prompt.id, decision);
    setPrompts((current) => current.filter((item) => item.id !== prompt.id));
  };
  const permissionNames = prompt.permissions.map((permission) => {
    if (permission === "camera") return "camera";
    if (permission === "microphone") return "microphone";
    if (permission === "geolocation") return "location";
    return "notifications";
  });
  return (
    <div className="permission-prompt surface-panel" role="dialog" aria-modal="true">
      <span className="permission-prompt__icon"><ShieldCheck size={19} /></span>
      <div>
        <strong>{hostname(prompt.origin)} wants access</strong>
        <p>{permissionNames.join(" and ")}{prompt.private ? " for this private tab only" : ""}.</p>
      </div>
      <button className="secondary-button" onClick={() => void decide("deny")}>Block</button>
      <button className="primary-button" onClick={() => void decide("allow")}>Allow</button>
    </div>
  );
}

export function SidebarApps() {
  const { sidebarOpen, toggleSidebar, setPanel, createTab } = useBrowserStore();
  const presence = usePresence(sidebarOpen, 150);
  if (!presence.mounted) return null;
  return (
    <aside className={`sidebar-apps surface-panel presence presence--${presence.phase}`}>
      <div className="sidebar-apps__header"><span>Sidebar apps</span><button onClick={toggleSidebar}><X size={15} /></button></div>
      <button onClick={() => void createTab("https://mail.proton.me")}><span className="app-icon violet">M</span><span><strong>Mail</strong><small>Proton Mail</small></span><ArrowRight size={14} /></button>
      <button onClick={() => void createTab("https://calendar.proton.me")}><span className="app-icon blue">31</span><span><strong>Calendar</strong><small>Your schedule</small></span><ArrowRight size={14} /></button>
      <button onClick={() => setPanel("notes")}><span className="app-icon amber">N</span><span><strong>Notes</strong><small>Local notebook</small></span><ArrowRight size={14} /></button>
      <button onClick={() => setPanel("reading")}><span className="app-icon green">R</span><span><strong>Reading</strong><small>Saved for later</small></span><ArrowRight size={14} /></button>
      <div className="sidebar-apps__split"><SplitSquareHorizontal size={17} /><div><strong>Split screen</strong><small>Open links in a second pane from the tab menu.</small></div></div>
    </aside>
  );
}

export function Onboarding() {
  const { settings, setSettings } = useBrowserStore();
  const presence = usePresence(!settings.onboardingComplete, 150);
  const [step, setStep] = useState(0);
  if (!presence.mounted) return null;
  const pages = [
    {
      kicker: "Welcome",
      title: "A browser built for desktop work.",
      text: "Use tabs, profiles, local notes, and saved pages from one restrained workstation interface.",
      icon: Globe2
    },
    {
      kicker: "Privacy",
      title: "Protection is enabled by default.",
      text: "HTTPS upgrades, tracker filtering, profile isolation, and operating-system credential encryption are available from first launch.",
      icon: ShieldCheck
    },
    {
      kicker: "Browser layout",
      title: "Keep related work together.",
      text: "Choose horizontal or vertical tabs, use split-screen browsing, and keep notes and reading lists in the active profile.",
      icon: LayoutPanelTop
    }
  ];
  const page = pages[step];
  const Icon = page.icon;
  const finish = async () => setSettings(await window.exilium.settings.set("onboardingComplete", true));
  return (
    <div className={`onboarding presence presence--${presence.phase}`}>
      <div className="onboarding__visual">
        <div className="onboarding-mark"><Brand compact /></div>
        <div className="onboarding-features">
          <span><ShieldCheck size={15} /> Privacy controls</span>
          <span><LayoutPanelTop size={15} /> Flexible tab layout</span>
          <span><SplitSquareHorizontal size={15} /> Split-screen browsing</span>
        </div>
      </div>
      <div className="onboarding__content">
        <Brand />
        <div className="onboarding-copy">
          <span className="eyebrow"><Icon size={14} /> {page.kicker}</span>
          <h1>{page.title}</h1>
          <p>{page.text}</p>
        </div>
        <div className="onboarding__footer">
          <div className="onboarding-dots">{pages.map((_, index) => <span key={index} className={index === step ? "active" : ""} />)}</div>
          <button onClick={() => step === pages.length - 1 ? void finish() : setStep(step + 1)}>
            {step === pages.length - 1 ? "Start browsing" : "Continue"} {step === pages.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
