import {
  ArrowUpRight,
  BookOpenText,
  Command,
  Github,
  History,
  Library,
  Mail,
  NotebookPen,
  Search,
  ShieldCheck,
  Youtube
} from "lucide-react";
import { FormEvent, useState } from "react";
import { useBrowserStore } from "../store";

const links = [
  { label: "GitHub", url: "https://github.com", icon: Github },
  { label: "YouTube", url: "https://youtube.com", icon: Youtube },
  { label: "Mail", url: "https://mail.proton.me", icon: Mail },
  { label: "Docs", url: "https://developer.mozilla.org", icon: BookOpenText }
];

export function NewTabPage({ isPrivate = false }: { isPrivate?: boolean }) {
  const { browser, settings, setCommandOpen, setPanel } = useBrowserStore();
  const [query, setQuery] = useState("");
  const createTab = useBrowserStore((state) => state.createTab);
  const enabledProtections = [
    settings.httpsOnly,
    settings.adBlock,
    settings.trackerBlock
  ].filter(Boolean).length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (browser.activeTabId && query.trim()) {
      void window.exilium.browser.navigate(browser.activeTabId, query);
    }
  };

  return (
    <main className={`new-tab-page ${isPrivate ? "new-tab-page--private" : ""}`}>
      <section className="new-tab-hero">
        <div className="eyebrow">
          <ShieldCheck size={14} />
          {isPrivate ? "Private browsing" : "New tab"}
        </div>
        <h1>
          {isPrivate ? "Private tab" : "Search or enter an address"}
          <span>{isPrivate ? "History, cookies, and session data are removed when this tab closes." : "Open a site, continue recent work, or use a saved page."}</span>
        </h1>
        <form className="new-tab-search" onSubmit={submit}>
          <div className="new-tab-search__icon">
            <Search size={21} />
          </div>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={isPrivate ? "Search privately or enter an address" : "Search the web or enter an address"}
          />
          <button type="submit" className="search-submit" disabled={!query.trim()}>
            <ArrowUpRight size={18} />
          </button>
        </form>
        <div className="search-hints">
          <span><kbd>Ctrl</kbd><kbd>L</kbd> Address</span>
          <span><kbd>Ctrl</kbd><kbd>K</kbd> Commands</span>
          <button onClick={() => setCommandOpen(true)}><Command size={13} /> Commands</button>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="quick-links surface-card reveal-item reveal-item--one">
          <div className="card-heading">
            <div>
              <span className="section-kicker">Shortcuts</span>
              <h2>Frequently used</h2>
            </div>
          </div>
          <div className="quick-links__grid">
            {links.map(({ label, url, icon: Icon }) => (
              <button key={label} onClick={() => void window.exilium.browser.navigate(browser.activeTabId || "", url)}>
                <span><Icon size={20} /></span>
                {label}
              </button>
            ))}
          </div>
        </div>

        <button className="privacy-card surface-card reveal-item reveal-item--two" onClick={() => setPanel("security")}>
          <div className="privacy-summary-icon">
            <ShieldCheck size={28} />
          </div>
          <div>
            <span className="section-kicker">Shield status</span>
            <h2>{enabledProtections} of 3 protections enabled</h2>
            <p>{browser.blockedRequests} requests blocked in this session.</p>
          </div>
          <ArrowUpRight size={18} />
        </button>

        <div className="workspace-card surface-card reveal-item reveal-item--three">
          <div className="card-heading">
            <div>
              <span className="section-kicker">This profile</span>
              <h2>Local tools</h2>
            </div>
            <NotebookPen size={18} />
          </div>
          <div className="collection-stack">
            <button onClick={() => setPanel("notes")}>
              <span className="collection-icon collection-icon--blue"><NotebookPen size={17} /></span>
              <span><strong>Notes</strong><small>Write and edit local notes</small></span>
              <ArrowUpRight size={15} />
            </button>
            <button onClick={() => setPanel("reading")}>
              <span className="collection-icon collection-icon--violet"><Library size={17} /></span>
              <span><strong>Reading list</strong><small>Open pages saved for later</small></span>
              <ArrowUpRight size={15} />
            </button>
            <button onClick={() => setPanel("history")}>
              <span className="collection-icon collection-icon--green"><History size={17} /></span>
              <span><strong>History</strong><small>Review pages from this profile</small></span>
              <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      </section>

      <footer className="new-tab-footer reveal-item reveal-item--four">
        <span>
          <span className={`status-mark ${enabledProtections === 0 ? "status-mark--off" : ""}`} />
          {enabledProtections === 0 ? "Privacy protections disabled" : "Privacy settings applied"}
        </span>
        <button onClick={() => void createTab("exilium://newtab")}>Open another tab</button>
      </footer>
    </main>
  );
}
