import { useBrowserStore } from "../store";
import {
  BookmarksPanel,
  DownloadsPanel,
  HistoryPanel,
  NotesPanel,
  ReadingPanel
} from "./panels/LibraryPanels";
import {
  SecurityPanel,
  SettingsPanel
} from "./panels/PrivacyPanels";
import {
  ExtensionsPanel,
  ProfilesPanel,
  StartupPanel
} from "./panels/SystemPanels";

const panels = {
  bookmarks: BookmarksPanel,
  history: HistoryPanel,
  downloads: DownloadsPanel,
  notes: NotesPanel,
  reading: ReadingPanel,
  security: SecurityPanel,
  settings: SettingsPanel,
  profiles: ProfilesPanel,
  extensions: ExtensionsPanel,
  startup: StartupPanel
};

export function PanelHost() {
  const panel = useBrowserStore((state) => state.renderedPanel);
  const phase = useBrowserStore((state) => state.panelPhase);
  if (!panel) return null;
  const Panel = panels[panel];
  return (
    <main key={panel} className={`app-panel presence presence--${phase}`}>
      <Panel />
    </main>
  );
}
