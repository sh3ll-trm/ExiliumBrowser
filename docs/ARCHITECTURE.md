# Exilium Browser Architecture

## Process boundaries

`electron/main.ts` owns the application lifecycle and secure shell window. The
main process is the only process allowed to open SQLite, access the operating
system credential service, manage downloads, configure sessions, or create
remote page views.

`electron/preload.cts` is a sandbox-compatible CommonJS bridge. It exposes
explicit browser, data, settings, and window methods through
`contextBridge`. No generic IPC sender is exposed.

`src/` is the trusted local React shell. Production assets are served from the
secure `app://shell` protocol with a strict CSP. The shell cannot navigate to
remote origins, create popups, or attach webviews.

`electron/tab-manager.ts` owns remote `WebContentsView` instances. Views are
positioned beneath the local chrome and are removed when an internal page,
settings screen, onboarding flow, or Reader Mode is active.

## Services

- `BrowserDatabase`: schema migrations and profile-scoped local data.
- `ipc`: sender authorization and runtime validation for the complete bridge.
- `TabManager`: navigation, view lifecycle, split-screen, Reader Mode, capture,
  find, zoom, DevTools, and session restore.
- `content-blocker`: tested ad/tracker rules and the scoped YouTube player shield.
- `PermissionService`: prompts for supported HTTPS main-frame permissions,
  persists regular-profile choices, and isolates private choices in memory.
- `configureSession`: HTTPS redirects, request blocking, privacy headers,
  downloads, and private-session teardown.
- `ExtensionService`: validates unpacked extensions and loads only the extensions
  explicitly enabled for the current profile.

## Storage

The SQLite database uses WAL mode and profile identifiers on all user-owned
records. Main tables are:

`profiles`, `settings`, `bookmarks`, `history`, `downloads`, `notes`,
`reading_list`, `permissions`, `passwords`, `workspaces`, `session_tabs`, and
`security_events`. `profile_extensions` stores per-profile opt-in state.

Profile web data is additionally isolated through Electron partitions named
`persist:exilium-{profileId}`. Private tabs use non-persistent partitions that
are cleared and released when their tab closes.

## Extensions

Extensions live under the application user-data `extensions/` directory. Each
folder must contain a bounded, valid Chromium Manifest V2 or V3
`manifest.json`. Existing and newly installed extensions remain disabled until
the user enables them for a profile. File access is disabled when Electron loads
an extension.

## Credentials and permissions

Credential saving requires an available `safeStorage` backend. Linux
`basic_text` is treated as insecure and rejected.

Only camera, microphone, geolocation, and notifications can be prompted. The
request must come from an HTTPS main frame whose current origin matches the
requesting origin. Unsupported permissions and cross-origin subframes are
denied.

## Release

`npm run dist` type-checks both process trees, creates a production renderer
bundle without source maps, compiles Electron sources, and produces AppImage and
Debian artifacts through electron-builder.
