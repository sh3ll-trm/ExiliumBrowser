import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  History,
  Library,
  NotebookPen,
  Plus,
  Search,
  Trash2
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatBytes, hostname, parseStoredDate, timeAgo } from "../../lib";
import { useBrowserStore } from "../../store";
import type {
  Bookmark as BookmarkType,
  DownloadEntry,
  HistoryEntry,
  Note,
  ReadingEntry
} from "../../types";
import { EmptyState, PanelHeader } from "./PanelPrimitives";

export function BookmarksPanel() {
  const [items, setItems] = useState<BookmarkType[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    void window.exilium.data.listBookmarks().then(setItems);
  }, []);
  const filtered = items.filter((item) =>
    `${item.title} ${item.url} ${item.folder}`.toLowerCase().includes(query.toLowerCase())
  );
  return (
    <>
      <PanelHeader
        icon={Bookmark}
        eyebrow="Library"
        title="Bookmarks"
        description="Pages saved in this profile."
      />
      <div className="panel-toolbar">
        <label className="panel-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search bookmarks"
          />
        </label>
        <span>{items.length} saved</span>
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No bookmarks here yet"
          text="Use the bookmark icon in the address bar to save the current page."
        />
      ) : (
        <div className="data-grid">
          {filtered.map((item) => (
            <article className="data-card" key={item.id}>
              <button
                className="data-card__main"
                onClick={() => void useBrowserStore.getState().createTab(item.url)}
              >
                <span className="site-glyph">
                  {hostname(item.url).slice(0, 1).toUpperCase()}
                </span>
                <span><strong>{item.title}</strong><small>{hostname(item.url)}</small></span>
              </button>
              <span className="tag">{item.folder}</span>
              <button
                className="danger-icon"
                onClick={async () => {
                  await window.exilium.data.removeBookmark(item.id);
                  setItems((current) => current.filter((candidate) => candidate.id !== item.id));
                }}
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export function HistoryPanel() {
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    void window.exilium.data.listHistory().then(setItems);
  }, []);
  const grouped = useMemo(() => {
    const filtered = items.filter((item) =>
      `${item.title} ${item.url}`.toLowerCase().includes(query.toLowerCase())
    );
    return filtered.reduce((groups, item) => {
      const date = parseStoredDate(item.visitedAt).toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric"
      });
      const entries = groups.get(date) || [];
      entries.push(item);
      groups.set(date, entries);
      return groups;
    }, new Map<string, HistoryEntry[]>());
  }, [items, query]);
  return (
    <>
      <PanelHeader
        icon={History}
        eyebrow="Activity"
        title="History"
        description="Pages visited in this profile. Private tabs are excluded."
        actions={(
          <button
            className="secondary-button"
            onClick={async () => {
              await window.exilium.data.clearHistory();
              setItems([]);
            }}
          >
            <Trash2 size={14} />
            Clear history
          </button>
        )}
      />
      <div className="panel-toolbar">
        <label className="panel-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search history"
          />
        </label>
        <span>{items.length} visits</span>
      </div>
      {items.length === 0 ? (
        <EmptyState
          icon={Clock3}
          title="Your timeline is clear"
          text="Visited pages will appear here, grouped by day."
        />
      ) : (
        <div className="history-list">
          {[...grouped.entries()].map(([date, entries]) => (
            <section key={date}>
              <h3>{date}</h3>
              {entries.map((item) => (
                <button
                  key={item.id}
                  onClick={() => void useBrowserStore.getState().createTab(item.url)}
                >
                  <span className="history-time">
                    {parseStoredDate(item.visitedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit"
                    })}
                  </span>
                  <span className="site-glyph">
                    {hostname(item.url).slice(0, 1).toUpperCase()}
                  </span>
                  <span><strong>{item.title}</strong><small>{hostname(item.url)}</small></span>
                  <ExternalLink size={14} />
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export function DownloadsPanel() {
  const [items, setItems] = useState<DownloadEntry[]>([]);
  useEffect(() => {
    const load = () => void window.exilium.data.listDownloads().then(setItems);
    load();
    return window.exilium.data.onDownloadsUpdated(load);
  }, []);
  return (
    <>
      <PanelHeader
        icon={Download}
        eyebrow="Files"
        title="Downloads"
        description="Downloaded files, progress, and source details."
      />
      <div className="metric-strip">
        <div><Download size={17} /><span><strong>{items.length}</strong> total files</span></div>
        <div>
          <HardDrive size={17} />
          <span>
            <strong>{formatBytes(items.reduce((sum, item) => sum + item.receivedBytes, 0))}</strong>
            {" downloaded"}
          </span>
        </div>
        <div>
          <CheckCircle2 size={17} />
          <span>
            <strong>{items.filter((item) => item.state === "completed").length}</strong>
            {" complete"}
          </span>
        </div>
      </div>
      {items.length === 0 ? (
        <EmptyState
          icon={Download}
          title="Nothing downloaded yet"
          text="Your downloads will appear here with live progress."
        />
      ) : (
        <div className="download-list">
          {items.map((item) => {
            const progress = item.totalBytes
              ? Math.round(item.receivedBytes / item.totalBytes * 100)
              : 0;
            return (
              <article key={item.id}>
                <span className="file-icon"><FileText size={20} /></span>
                <div>
                  <strong>{item.filename}</strong>
                  <small>
                    {hostname(item.url)} · {formatBytes(item.receivedBytes)} /{" "}
                    {formatBytes(item.totalBytes)}
                  </small>
                  <progress
                    className="progress-track"
                    value={item.state === "completed" ? 100 : progress}
                    max={100}
                  />
                </div>
                <span className={`status status--${item.state}`}>{item.state}</span>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export function NotesPanel() {
  const [items, setItems] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Partial<Note>>({
    title: "Untitled note",
    body: ""
  });
  useEffect(() => {
    void window.exilium.data.listNotes().then((notes) => {
      setItems(notes);
      if (notes[0]) {
        setActiveId(notes[0].id);
        setDraft(notes[0]);
      }
    });
  }, []);
  const save = async () => {
    const saved = await window.exilium.data.saveNote({
      ...draft,
      id: activeId || undefined
    });
    setActiveId(saved.id);
    setDraft(saved);
    setItems((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
  };
  const createNote = () => {
    setActiveId(null);
    setDraft({ title: "Untitled note", body: "" });
  };
  return (
    <>
      <PanelHeader
        icon={NotebookPen}
        eyebrow="Workspace"
        title="Notes"
        description="Notes stored with the current profile."
        actions={(
          <button className="primary-button" onClick={createNote}>
            <Plus size={14} />
            New note
          </button>
        )}
      />
      <div className="notes-layout">
        <aside>
          {items.map((note) => (
            <button
              key={note.id}
              className={activeId === note.id ? "active" : ""}
              onClick={() => {
                setActiveId(note.id);
                setDraft(note);
              }}
            >
              <strong>{note.title}</strong>
              <span>{note.body.slice(0, 70) || "Empty note"}</span>
              <small>{timeAgo(note.updatedAt)} ago</small>
            </button>
          ))}
        </aside>
        <section className="note-editor">
          <input
            value={draft.title || ""}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="Note title"
          />
          <textarea
            value={draft.body || ""}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
            placeholder="Write freely. Markdown-friendly notes stay on this device."
          />
          <div className="note-editor__footer">
            <span>{(draft.body || "").length} characters · Saved locally</span>
            <div>
              {activeId && (
                <button
                  className="danger-button"
                  onClick={async () => {
                    await window.exilium.data.deleteNote(activeId);
                    setItems((current) => current.filter((item) => item.id !== activeId));
                    createNote();
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
              <button className="primary-button" onClick={() => void save()}>
                <Check size={14} />
                Save note
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export function ReadingPanel() {
  const [items, setItems] = useState<ReadingEntry[]>([]);
  const active = useBrowserStore((state) =>
    state.browser.tabs.find((tab) => tab.id === state.browser.activeTabId)
  );
  const hasWebPage = Boolean(active && !active.url.startsWith("exilium://"));
  const load = () => void window.exilium.data.listReadingList().then(setItems);
  useEffect(load, []);
  const addCurrent = async () => {
    if (!active || active.url.startsWith("exilium://")) return;
    await window.exilium.data.addReadingItem(active.title, active.url);
    load();
  };
  return (
    <>
      <PanelHeader
        icon={Library}
        eyebrow="Library"
        title="Reading list"
        description="Pages saved to read later."
        actions={hasWebPage ? (
          <button className="primary-button" onClick={() => void addCurrent()}>
            <Plus size={14} />
            Add current page
          </button>
        ) : undefined}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={Library}
          title="No saved pages"
          text={hasWebPage
            ? "Add the current page to read it later."
            : "Open a web page to add it to this list."}
        />
      ) : (
        <div className="reading-grid">
          {items.map((item) => (
            <article key={item.id} className={item.read ? "read" : ""}>
              <span className="reading-domain">{hostname(item.url)}</span>
              <h3>{item.title}</h3>
              <p>Saved {timeAgo(item.createdAt)} ago</p>
              <div>
                <button onClick={() => void useBrowserStore.getState().createTab(item.url)}>
                  Read <ArrowRight size={14} />
                </button>
                <button onClick={async () => {
                  await window.exilium.data.toggleReadingItem(item.id);
                  load();
                }}>
                  {item.read ? "Unread" : "Done"}
                </button>
                <button onClick={async () => {
                  await window.exilium.data.removeReadingItem(item.id);
                  load();
                }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
