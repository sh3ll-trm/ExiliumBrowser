import type {
  AppSettings,
  Bookmark,
  BrowserCommand,
  BrowserState,
  BrowserTab,
  DownloadEntry,
  ExtensionInfo,
  HistoryEntry,
  Note,
  PanelName,
  PasswordStorageStatus,
  PermissionDecision,
  PermissionEntry,
  PermissionKind,
  PermissionPrompt,
  Profile,
  ReadingEntry,
  ReaderArticle,
  SecuritySnapshot,
  Workspace
} from "./types";

declare global {
  interface Window {
    exilium: {
      browser: {
        getState(): Promise<BrowserState>;
        createTab(url?: string, options?: { private?: boolean }): Promise<BrowserTab>;
        closeTab(id: string): Promise<void>;
        activateTab(id: string): Promise<void>;
        navigate(id: string, input: string): Promise<void>;
        command(action: BrowserCommand): Promise<void>;
        setBounds(
          bounds: { x: number; y: number; width: number; height: number },
          visible?: boolean
        ): void;
        find(text: string, forward?: boolean): Promise<void>;
        togglePin(id: string): Promise<void>;
        setGroup(id: string, groupId?: string): Promise<void>;
        toggleSplit(id?: string): Promise<void>;
        screenshot(): Promise<string | null>;
        reader(): Promise<ReaderArticle | null>;
        showTabContextMenu(id: string): Promise<void>;
        onState(callback: (state: BrowserState) => void): () => void;
        onFindResult(callback: (result: { activeMatchOrdinal?: number; matches?: number }) => void): () => void;
        onOpenPanel(callback: (panel: PanelName) => void): () => void;
        onOpenReader(callback: (article: ReaderArticle) => void): () => void;
      };
      data: {
        listBookmarks(): Promise<Bookmark[]>;
        addBookmark(title: string, url: string, folder?: string): Promise<Bookmark>;
        removeBookmark(id: number): Promise<void>;
        listHistory(): Promise<HistoryEntry[]>;
        clearHistory(): Promise<void>;
        listDownloads(): Promise<DownloadEntry[]>;
        listNotes(): Promise<Note[]>;
        saveNote(note: Partial<Note>): Promise<Note>;
        deleteNote(id: number): Promise<void>;
        listReadingList(): Promise<ReadingEntry[]>;
        addReadingItem(title: string, url: string): Promise<ReadingEntry>;
        toggleReadingItem(id: number): Promise<void>;
        removeReadingItem(id: number): Promise<void>;
        listProfiles(): Promise<Profile[]>;
        createProfile(name: string, color: string): Promise<Profile>;
        switchProfile(id: string): Promise<AppSettings>;
        listWorkspaces(): Promise<Workspace[]>;
        security(): Promise<SecuritySnapshot>;
        listPermissions(): Promise<PermissionEntry[]>;
        respondPermission(id: string, decision: PermissionDecision): Promise<void>;
        revokePermission(origin: string, permission: PermissionKind): Promise<void>;
        passwordStorageStatus(): Promise<PasswordStorageStatus>;
        listPasswords(): Promise<Array<{ id: number; origin: string; username: string; createdAt: string }>>;
        savePassword(origin: string, username: string, password: string): Promise<void>;
        deletePassword(id: number): Promise<void>;
        listExtensions(): Promise<ExtensionInfo[]>;
        setExtensionEnabled(id: string, enabled: boolean): Promise<ExtensionInfo[]>;
        onDownloadsUpdated(callback: () => void): () => void;
        onPermissionPrompt(callback: (prompt: PermissionPrompt) => void): () => void;
        onPermissionCancelled(callback: (id: string) => void): () => void;
      };
      settings: {
        get(): Promise<AppSettings>;
        set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<AppSettings>;
      };
      window: {
        minimize(): void;
        maximize(): void;
        close(): void;
      };
    };
  }
}

export {};
