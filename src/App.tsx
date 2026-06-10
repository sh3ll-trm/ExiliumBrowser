import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BrowserChrome } from "./components/BrowserChrome";
import { NewTabPage } from "./components/NewTabPage";
import { PanelHost } from "./components/PanelHost";
import {
  CommandPalette,
  Onboarding,
  PermissionPromptOverlay,
  ReaderOverlay,
  SidebarApps,
  TabSearch
} from "./components/Overlays";
import { SideRail } from "./components/SideRail";
import { PageLoadError } from "./components/PageLoadError";
import { usePresence, useRetainedValue } from "./components/Presence";
import { useBrowserStore } from "./store";

export default function App() {
  const {
    browser,
    settings,
    panel,
    renderedPanel,
    closingTabIds,
    sidebarOpen,
    commandOpen,
    tabSearchOpen,
    findOpen,
    chromeMenuOpen,
    reader,
    setBrowser,
    setSettings,
    setFindOpen,
    setCommandOpen,
    setTabSearchOpen,
    setChromeMenuOpen,
    setPanel,
    setReader
  } = useBrowserStore();
  const hostRef = useRef<HTMLDivElement>(null);
  const previousActiveTabId = useRef<string | null>(null);
  const activeTab = useMemo(
    () => browser.tabs.find((tab) => tab.id === browser.activeTabId),
    [browser]
  );
  const hasWebPage = Boolean(activeTab && !activeTab.url.startsWith("exilium://"));
  const readerPresence = usePresence(Boolean(reader), 150);
  const retainedReader = useRetainedValue(reader);
  const showInternalPage = Boolean(
    panel ||
    renderedPanel ||
    readerPresence.mounted ||
    !activeTab ||
    activeTab.url.startsWith("exilium://") ||
    Boolean(activeTab.loadError) ||
    !settings.onboardingComplete
  );
  const nativeViewRequested = !showInternalPage &&
    !commandOpen &&
    !tabSearchOpen &&
    !chromeMenuOpen &&
    !findOpen &&
    !closingTabIds.includes(activeTab?.id || "");
  const [nativeViewVisible, setNativeViewVisible] = useState(false);

  useEffect(() => {
    let timer = 0;
    if (!nativeViewRequested) {
      setNativeViewVisible(false);
    } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setNativeViewVisible(true);
    } else {
      timer = window.setTimeout(() => setNativeViewVisible(true), 160);
    }
    return () => window.clearTimeout(timer);
  }, [nativeViewRequested]);

  useEffect(() => {
    void Promise.all([
      window.exilium.browser.getState().then(setBrowser),
      window.exilium.settings.get().then(setSettings)
    ]);
    const removeStateListener = window.exilium.browser.onState(setBrowser);
    const removePanelListener = window.exilium.browser.onOpenPanel(setPanel);
    const removeReaderListener = window.exilium.browser.onOpenReader(setReader);
    return () => {
      removeStateListener();
      removePanelListener();
      removeReaderListener();
    };
  }, [setBrowser, setPanel, setReader, setSettings]);

  useEffect(() => {
    const previousId = previousActiveTabId.current;
    if (previousId && browser.activeTabId && previousId !== browser.activeTabId) {
      setPanel(null);
      setReader(null);
      setCommandOpen(false);
      setTabSearchOpen(false);
      setChromeMenuOpen(false);
      setFindOpen(false);
    }
    previousActiveTabId.current = browser.activeTabId;
  }, [
    browser.activeTabId,
    setCommandOpen,
    setChromeMenuOpen,
    setFindOpen,
    setPanel,
    setReader,
    setTabSearchOpen
  ]);

  useLayoutEffect(() => {
    const updateBounds = () => {
      if (!nativeViewVisible || !hostRef.current) {
        window.exilium.browser.setBounds({ x: 0, y: 0, width: 0, height: 0 }, false);
        return;
      }
      const rect = hostRef.current.getBoundingClientRect();
      window.exilium.browser.setBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      }, true);
    };
    updateBounds();
    const observer = new ResizeObserver(updateBounds);
    if (hostRef.current) observer.observe(hostRef.current);
    window.addEventListener("resize", updateBounds);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateBounds);
    };
  }, [nativeViewVisible, sidebarOpen, settings.verticalTabs]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const ctrl = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (ctrl && key === "l") {
        event.preventDefault();
        window.dispatchEvent(new Event("exilium:focus-address"));
      } else if (ctrl && key === "t") {
        event.preventDefault();
        void useBrowserStore.getState().createTab();
      } else if (ctrl && key === "w" && browser.activeTabId) {
        event.preventDefault();
        void useBrowserStore.getState().closeTab(browser.activeTabId);
      } else if (ctrl && event.shiftKey && key === "n") {
        event.preventDefault();
        void useBrowserStore.getState().createTab("exilium://private", { private: true });
      } else if (ctrl && key === "f" && hasWebPage) {
        event.preventDefault();
        setFindOpen(true);
      } else if (ctrl && key === "k") {
        event.preventDefault();
        setCommandOpen(true);
      } else if (ctrl && key === "h") {
        event.preventDefault();
        setPanel("history");
      } else if (ctrl && key === "j") {
        event.preventDefault();
        setPanel("downloads");
      } else if (ctrl && key === ",") {
        event.preventDefault();
        setPanel("settings");
      } else if (ctrl && event.shiftKey && key === "s" && hasWebPage) {
        event.preventDefault();
        void window.exilium.browser.screenshot();
      } else if (ctrl && (key === "+" || key === "=") && hasWebPage) {
        event.preventDefault();
        void window.exilium.browser.command("zoom-in");
      } else if (ctrl && key === "-" && hasWebPage) {
        event.preventDefault();
        void window.exilium.browser.command("zoom-out");
      } else if (ctrl && key === "0" && hasWebPage) {
        event.preventDefault();
        void window.exilium.browser.command("zoom-reset");
      } else if (event.key === "F11") {
        event.preventDefault();
        void window.exilium.browser.command("fullscreen");
      } else if (hasWebPage && (event.key === "F12" || (ctrl && event.shiftKey && key === "i"))) {
        event.preventDefault();
        void window.exilium.browser.command("devtools");
      } else if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        void window.exilium.browser.command("back");
      } else if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        void window.exilium.browser.command("forward");
      } else if (event.key === "Escape") {
        setCommandOpen(false);
        setTabSearchOpen(false);
        setChromeMenuOpen(false);
        setFindOpen(false);
        setReader(null);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [
    browser.activeTabId,
    hasWebPage,
    setCommandOpen,
    setChromeMenuOpen,
    setFindOpen,
    setPanel,
    setReader,
    setTabSearchOpen
  ]);

  return (
    <div className={`app theme-${settings.theme}`}>
      <BrowserChrome />
      <div className={`app-body ${settings.verticalTabs ? "app-body--vertical-tabs" : ""}`}>
        <SideRail />
        <div className="main-stage">
          {renderedPanel ? (
            <PanelHost />
          ) : readerPresence.mounted && retainedReader ? (
            <ReaderOverlay article={retainedReader} phase={readerPresence.phase} />
          ) : activeTab?.loadError ? (
            <PageLoadError tab={activeTab} />
          ) : activeTab?.url === "exilium://private" ? (
            <NewTabPage isPrivate />
          ) : activeTab?.url.startsWith("exilium://") || !activeTab ? (
            <NewTabPage />
          ) : (
            <div ref={hostRef} className="web-content-host" />
          )}
        </div>
        <SidebarApps />
      </div>
      <CommandPalette />
      <TabSearch />
      <Onboarding />
      <PermissionPromptOverlay />
    </div>
  );
}
