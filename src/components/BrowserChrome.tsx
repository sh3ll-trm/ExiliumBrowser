import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
  Circle,
  Command,
  Download,
  Home,
  LockKeyhole,
  Layers3,
  Maximize2,
  Menu,
  Minimize2,
  MoreHorizontal,
  PanelRight,
  Pin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SplitSquareHorizontal,
  Square,
  X
} from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { hostname } from "../lib";
import { useBrowserStore } from "../store";
import type { BrowserTab } from "../types";
import { Brand } from "./Brand";
import { usePresence } from "./Presence";

function Tab({
  tab,
  active,
  entering,
  closing,
  onActivate,
  onClose,
  onContextMenu
}: {
  tab: BrowserTab;
  active: boolean;
  entering: boolean;
  closing: boolean;
  onActivate: () => void;
  onClose: () => void;
  onContextMenu: () => void;
}) {
  return (
    <div
      className={`tab ${active ? "tab--active" : ""} ${tab.pinned ? "tab--pinned" : ""} ${tab.groupId ? "tab--grouped" : ""} ${entering ? "tab--entering" : ""} ${closing ? "tab--closing" : ""}`}
      title={tab.title}
      onMouseDown={(event) => {
        if (event.button !== 2) return;
        event.preventDefault();
        event.stopPropagation();
        onContextMenu();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <button className="tab__activate" onClick={onActivate}>
        <span className="tab__favicon">
          {tab.loading ? (
            <span className="spinner" />
          ) : tab.favicon ? (
            <img src={tab.favicon} alt="" />
          ) : tab.private ? (
            <ShieldCheck size={14} />
          ) : (
            <Circle size={10} fill="currentColor" />
          )}
        </span>
        {!tab.pinned && <span className="tab__title">{tab.title || hostname(tab.url)}</span>}
      </button>
      {!tab.pinned && (
        <button
          type="button"
          className="tab__close"
          onClick={onClose}
          aria-label={`Close ${tab.title || "tab"}`}
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export function BrowserChrome() {
  const {
    browser,
    settings,
    findOpen,
    setFindOpen,
    setCommandOpen,
    setTabSearchOpen,
    toggleSidebar,
    setPanel,
    setReader,
    createTab,
    closeTab,
    enteringTabIds,
    closingTabIds
  } = useBrowserStore();
  const active = useMemo(
    () => browser.tabs.find((tab) => tab.id === browser.activeTabId),
    [browser]
  );
  const hasWebPage = Boolean(active && !active.url.startsWith("exilium://"));
  const [address, setAddress] = useState("");
  const [addressFocused, setAddressFocused] = useState(false);
  const [findText, setFindText] = useState("");
  const [findResult, setFindResult] = useState("0 / 0");
  const menuOpen = useBrowserStore((state) => state.chromeMenuOpen);
  const setMenuOpen = useBrowserStore((state) => state.setChromeMenuOpen);
  const menuPresence = usePresence(menuOpen, 140);
  const findPresence = usePresence(findOpen, 140);
  const addressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!addressFocused) setAddress(active?.url.startsWith("exilium://") ? "" : active?.url || "");
  }, [active?.url, addressFocused]);

  useEffect(
    () =>
      window.exilium.browser.onFindResult((result) => {
        setFindResult(`${result.activeMatchOrdinal || 0} / ${result.matches || 0}`);
      }),
    []
  );

  useEffect(() => {
    const focusAddress = () => {
      addressRef.current?.focus();
      addressRef.current?.select();
    };
    window.addEventListener("exilium:focus-address", focusAddress);
    return () => window.removeEventListener("exilium:focus-address", focusAddress);
  }, []);

  const submitAddress = (event: FormEvent) => {
    event.preventDefault();
    if (active) void window.exilium.browser.navigate(active.id, address);
    setAddressFocused(false);
    addressRef.current?.blur();
  };

  const handleAddressKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setAddress(active?.url.startsWith("exilium://") ? "" : active?.url || "");
      addressRef.current?.blur();
    }
  };

  const addBookmark = async () => {
    if (!active || active.url.startsWith("exilium://")) return;
    await window.exilium.data.addBookmark(active.title, active.url);
  };

  const enterReader = async () => {
    setMenuOpen(false);
    setReader(await window.exilium.browser.reader());
  };

  return (
    <header className="browser-chrome">
      <div className="titlebar">
        <div className="titlebar__drag">
          <Brand />
        </div>
        <div className="titlebar__actions">
          <button className="icon-button" onClick={() => setCommandOpen(true)} title="Quick commands">
            <Command size={15} />
          </button>
          <button className="icon-button" onClick={() => setTabSearchOpen(true)} title="Search tabs">
            <Search size={15} />
          </button>
          <div className="window-controls">
            <button onClick={() => window.exilium.window.minimize()} aria-label="Minimize">
              <Minimize2 size={14} />
            </button>
            <button onClick={() => window.exilium.window.maximize()} aria-label="Maximize">
              <Square size={12} />
            </button>
            <button className="window-close" onClick={() => window.exilium.window.close()} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </div>
      </div>

      {!settings.verticalTabs && (
        <div className="tab-ribbon">
          <div className="tab-ribbon__tabs">
            {browser.tabs.map((tab) => (
              <Tab
                key={tab.id}
                tab={tab}
                active={tab.id === browser.activeTabId}
                entering={enteringTabIds.includes(tab.id)}
                closing={closingTabIds.includes(tab.id)}
                onActivate={() => void window.exilium.browser.activateTab(tab.id)}
                onClose={() => void closeTab(tab.id)}
                onContextMenu={() => void window.exilium.browser.showTabContextMenu(tab.id)}
              />
            ))}
          </div>
          <button
            className="new-tab-button"
            onClick={() => void createTab()}
            title="New tab"
          >
            <Plus size={16} />
          </button>
        </div>
      )}

      <div className="navigation-bar">
        <button
          className="icon-button nav-button"
          disabled={!active?.canGoBack}
          onClick={() => void window.exilium.browser.command("back")}
          title="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <button
          className="icon-button nav-button"
          disabled={!active?.canGoForward}
          onClick={() => void window.exilium.browser.command("forward")}
          title="Forward"
        >
          <ArrowRight size={18} />
        </button>
        <button
          className="icon-button nav-button"
          disabled={!hasWebPage}
          onClick={() => void window.exilium.browser.command(active?.loading ? "stop" : "reload")}
          title={active?.loading ? "Stop" : "Reload"}
        >
          {active?.loading ? <X size={17} /> : <RefreshCw size={17} />}
        </button>
        <button
          className="icon-button nav-button"
          onClick={() => void window.exilium.browser.command("home")}
          title="Home"
        >
          <Home size={16} />
        </button>

        <form
          className={`address-bar ${addressFocused ? "address-bar--focused" : ""}`}
          onSubmit={submitAddress}
        >
          <span className="address-bar__security">
            {active?.private ? (
              <ShieldCheck size={15} />
            ) : active?.url.startsWith("https://") ? (
              <LockKeyhole size={14} />
            ) : (
              <Search size={14} />
            )}
          </span>
          <input
            ref={addressRef}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            onFocus={() => {
              setAddressFocused(true);
              requestAnimationFrame(() => addressRef.current?.select());
            }}
            onBlur={() => setAddressFocused(false)}
            onKeyDown={handleAddressKey}
            placeholder="Search the open web or enter an address"
            aria-label="Address and search"
          />
          {!addressFocused && active && !active.url.startsWith("exilium://") && (
            <span className="address-bar__domain">{hostname(active.url)}</span>
          )}
          {hasWebPage && (
            <button type="button" onClick={addBookmark} title="Bookmark this page">
              <Bookmark size={15} />
            </button>
          )}
          <span className="privacy-count" title="Blocked trackers and ads">
            <ShieldCheck size={13} />
            {browser.blockedRequests}
          </span>
        </form>

        <button
          className="icon-button chrome-action"
          onClick={() => setPanel("downloads")}
          title="Downloads"
        >
          <Download size={18} />
        </button>
        <button className="icon-button chrome-action" onClick={toggleSidebar} title="Sidebar apps">
          <PanelRight size={18} />
        </button>
        <div className="menu-anchor">
          <button
            className="icon-button chrome-action"
            onClick={() => setMenuOpen(!menuOpen)}
            title="Exilium menu"
          >
            <MoreHorizontal size={19} />
          </button>
          {menuPresence.mounted && (
            <div className={`browser-menu surface-panel presence presence--${menuPresence.phase}`}>
              <div className="browser-menu__profile">
                <span className="profile-avatar">EX</span>
                <div>
                  <strong>Local profile</strong>
                  <span>Stored on this device</span>
                </div>
              </div>
              <button onClick={() => { setMenuOpen(false); setPanel("bookmarks"); }}>
                <Bookmark size={16} /> Bookmarks
              </button>
              {hasWebPage && (
                <>
                  <button onClick={() => { setMenuOpen(false); setFindOpen(true); }}>
                    <Search size={16} /> Find in page <kbd>Ctrl F</kbd>
                  </button>
                  <button onClick={enterReader}>
                    <Menu size={16} /> Reader mode
                  </button>
                  <button onClick={() => void window.exilium.browser.screenshot()}>
                    <Camera size={16} /> Capture page
                  </button>
                </>
              )}
              <button onClick={() => void window.exilium.browser.togglePin(active?.id || "")}>
                <Pin size={16} /> {active?.pinned ? "Unpin tab" : "Pin tab"}
              </button>
              <button onClick={() => void window.exilium.browser.setGroup(active?.id || "", active?.groupId ? undefined : "focus")}>
                <Layers3 size={16} /> {active?.groupId ? "Remove from group" : "Add to Focus group"}
              </button>
              <button onClick={() => { setMenuOpen(false); void window.exilium.browser.toggleSplit(); }}>
                <SplitSquareHorizontal size={16} /> {browser.splitTabId ? "Close split screen" : "Open split screen"}
              </button>
              {hasWebPage && (
                <div className="menu-row">
                  <span>Zoom</span>
                  <button onClick={() => void window.exilium.browser.command("zoom-out")}>−</button>
                  <button onClick={() => void window.exilium.browser.command("zoom-reset")}>100%</button>
                  <button onClick={() => void window.exilium.browser.command("zoom-in")}>+</button>
                </div>
              )}
              <button onClick={() => void window.exilium.browser.command("fullscreen")}>
                <Maximize2 size={16} /> Fullscreen
              </button>
              <button onClick={() => { setMenuOpen(false); setPanel("settings"); }}>
                <Menu size={16} /> Settings
              </button>
            </div>
          )}
        </div>
      </div>

      {findPresence.mounted && (
        <div className={`find-bar surface-panel presence presence--${findPresence.phase}`}>
          <Search size={15} />
          <input
            autoFocus
            value={findText}
            onChange={(event) => {
              setFindText(event.target.value);
              void window.exilium.browser.find(event.target.value);
            }}
            placeholder="Find in page"
          />
          <span>{findResult}</span>
          <button disabled={!findText} onClick={() => void window.exilium.browser.find(findText, false)}>↑</button>
          <button disabled={!findText} onClick={() => void window.exilium.browser.find(findText, true)}>↓</button>
          <button onClick={() => { setFindOpen(false); setFindText(""); void window.exilium.browser.find(""); }}>
            <X size={14} />
          </button>
        </div>
      )}
    </header>
  );
}
