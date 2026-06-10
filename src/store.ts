import { create } from "zustand";
import type {
  AppSettings,
  BrowserState,
  PanelName,
  ReaderArticle,
  SettingsSection
} from "./types";

const defaultSettings: AppSettings = {
  theme: "exilium",
  searchEngine: "duckduckgo",
  homepage: "exilium://newtab",
  verticalTabs: false,
  restoreSession: true,
  httpsOnly: true,
  adBlock: true,
  trackerBlock: true,
  dohEnabled: true,
  dohProvider: "https://cloudflare-dns.com/dns-query",
  onboardingComplete: false
};

interface UiState {
  browser: BrowserState;
  settings: AppSettings;
  settingsSection: SettingsSection;
  panel: PanelName;
  renderedPanel: PanelName;
  panelPhase: "entering" | "visible" | "exiting";
  enteringTabIds: string[];
  closingTabIds: string[];
  sidebarOpen: boolean;
  commandOpen: boolean;
  tabSearchOpen: boolean;
  findOpen: boolean;
  chromeMenuOpen: boolean;
  reader: ReaderArticle | null;
  setBrowser: (browser: BrowserState) => void;
  setSettings: (settings: AppSettings) => void;
  setSettingsSection: (section: SettingsSection) => void;
  setPanel: (panel: PanelName) => void;
  toggleSidebar: () => void;
  setCommandOpen: (open: boolean) => void;
  setTabSearchOpen: (open: boolean) => void;
  setFindOpen: (open: boolean) => void;
  setChromeMenuOpen: (open: boolean) => void;
  setReader: (reader: ReaderArticle | null) => void;
  createTab: (url?: string, options?: { private?: boolean }) => Promise<void>;
  closeTab: (id: string) => Promise<void>;
}

let browserHydrated = false;
let panelTimer = 0;
const tabEntryTimers = new Map<string, number>();
const tabCloseTimers = new Map<string, number>();

function reducedMotion(): boolean {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const useBrowserStore = create<UiState>((set, get) => ({
  browser: {
    tabs: [],
    activeTabId: null,
    splitTabId: null,
    profileId: "default",
    blockedRequests: 0
  },
  settings: defaultSettings,
  settingsSection: "appearance",
  panel: null,
  renderedPanel: null,
  panelPhase: "visible",
  enteringTabIds: [],
  closingTabIds: [],
  sidebarOpen: false,
  commandOpen: false,
  tabSearchOpen: false,
  findOpen: false,
  chromeMenuOpen: false,
  reader: null,
  setBrowser: (browser) => {
    const previousIds = new Set(get().browser.tabs.map((tab) => tab.id));
    const nextIds = new Set(browser.tabs.map((tab) => tab.id));
    const added = browserHydrated
      ? browser.tabs.filter((tab) => !previousIds.has(tab.id)).map((tab) => tab.id)
      : [];
    browserHydrated = true;

    set((state) => ({
      browser,
      enteringTabIds: [...new Set([...state.enteringTabIds, ...added])]
        .filter((id) => nextIds.has(id)),
      closingTabIds: state.closingTabIds.filter((id) => nextIds.has(id))
    }));

    for (const id of added) {
      window.clearTimeout(tabEntryTimers.get(id));
      if (reducedMotion()) {
        set((state) => ({
          enteringTabIds: state.enteringTabIds.filter((candidate) => candidate !== id)
        }));
        continue;
      }
      tabEntryTimers.set(id, window.setTimeout(() => {
        set((state) => ({
          enteringTabIds: state.enteringTabIds.filter((candidate) => candidate !== id)
        }));
        tabEntryTimers.delete(id);
      }, 160));
    }
  },
  setSettings: (settings) => set({ settings }),
  setSettingsSection: (settingsSection) => set({ settingsSection }),
  setPanel: (panel) => {
    window.clearTimeout(panelTimer);
    const current = get().renderedPanel;
    const base = {
      panel,
      chromeMenuOpen: false,
      commandOpen: false,
      tabSearchOpen: false
    };

    if (reducedMotion()) {
      set({ ...base, renderedPanel: panel, panelPhase: "visible" });
      return;
    }

    if (!panel) {
      set({ ...base, panelPhase: current ? "exiting" : "visible" });
      if (current) {
        panelTimer = window.setTimeout(() => {
          if (get().panel === null) set({ renderedPanel: null, panelPhase: "visible" });
        }, 150);
      }
      return;
    }

    if (!current) {
      set({ ...base, renderedPanel: panel, panelPhase: "entering" });
      panelTimer = window.setTimeout(() => {
        if (get().renderedPanel === panel) set({ panelPhase: "visible" });
      }, 150);
      return;
    }

    if (current === panel) {
      set({ ...base, panelPhase: "visible" });
      return;
    }

    set({ ...base, panelPhase: "exiting" });
    panelTimer = window.setTimeout(() => {
      if (get().panel !== panel) return;
      set({ renderedPanel: panel, panelPhase: "entering" });
      panelTimer = window.setTimeout(() => {
        if (get().renderedPanel === panel) set({ panelPhase: "visible" });
      }, 150);
    }, 120);
  },
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setCommandOpen: (commandOpen) => set(
    commandOpen
      ? { commandOpen: true, tabSearchOpen: false, chromeMenuOpen: false }
      : { commandOpen: false }
  ),
  setTabSearchOpen: (tabSearchOpen) => set(
    tabSearchOpen
      ? { tabSearchOpen: true, commandOpen: false, chromeMenuOpen: false }
      : { tabSearchOpen: false }
  ),
  setFindOpen: (findOpen) => set(
    findOpen
      ? { findOpen: true, chromeMenuOpen: false }
      : { findOpen: false }
  ),
  setChromeMenuOpen: (chromeMenuOpen) => set(
    chromeMenuOpen
      ? {
          chromeMenuOpen: true,
          commandOpen: false,
          tabSearchOpen: false,
          findOpen: false
        }
      : { chromeMenuOpen: false }
  ),
  setReader: (reader) => set(
    reader
      ? { reader, panel: null, chromeMenuOpen: false }
      : { reader: null, chromeMenuOpen: false }
  ),
  createTab: async (url, options) => {
    await window.exilium.browser.createTab(url, options);
  },
  closeTab: async (id) => {
    if (!get().browser.tabs.some((tab) => tab.id === id)) return;
    if (get().closingTabIds.includes(id)) return;
    set((state) => ({ closingTabIds: [...state.closingTabIds, id] }));

    const finish = async () => {
      tabCloseTimers.delete(id);
      try {
        await window.exilium.browser.closeTab(id);
      } catch {
        set((state) => ({
          closingTabIds: state.closingTabIds.filter((candidate) => candidate !== id)
        }));
      }
    };

    if (reducedMotion()) {
      await finish();
      return;
    }
    tabCloseTimers.set(id, window.setTimeout(() => void finish(), 140));
  }
}));
