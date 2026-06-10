# Exilium Browser

Exilium Browser is a privacy-focused Electron browser for ExiliumOS. Its React
shell is served from the secure `app://shell` origin and remains separate from
remote Chromium content. Local data uses SQLite and profile-scoped web
partitions.

## Run

Node 22 LTS is recommended for the current Electron packaging toolchain.

```bash
npm install
npm run dev
```

Production outputs:

```bash
npm run typecheck
npm run dist
```

Installable packages are written to `release/`.

## Included systems

- Real isolated `WebContentsView` tabs with pinning, groups, search, vertical
  layout, split-screen, session restore, PDF support, picture-in-picture, and
  Chromium DevTools.
- Omnibox URL/search resolution, selectable search engines, find-in-page, zoom,
  fullscreen, screenshots, Reader Mode, private partitions, and keyboard
  shortcuts.
- SQLite-backed bookmarks, history, downloads, notes, reading list, profiles,
  workspaces, explicit permission decisions, sessions, security events, and
  settings.
- Password encryption through Electron `safeStorage`. Saving is disabled when
  encryption is unavailable or Linux selects the insecure `basic_text` backend.
  Plaintext passwords are never written to SQLite.
- Categorized ad/tracker request filtering, YouTube player ad suppression,
  Global Privacy Control, HTTPS-only upgrades, DNS-over-HTTPS startup policy,
  prompted camera, microphone, location, and notification permissions, and a
  privacy dashboard.
- Per-profile, opt-in Chromium extensions. Installed extensions start disabled;
  malformed manifests, symbolic links, path escapes, and oversized manifests
  are rejected before loading.

## Security model

Remote websites never run in the React shell. Every page has Node integration
disabled, context isolation enabled, sandboxing enabled, web security enabled,
and insecure mixed content disabled. Shell navigation, popups, and webviews are
blocked. Every IPC request must come from the trusted shell main frame and pass
runtime validation.

Private tabs use temporary in-memory Electron session partitions. They are
excluded from history and session restore, and their storage and in-memory
permission decisions are cleared when the tab closes.

Reader Mode sanitizes extracted page HTML with DOMPurify and a strict
tag/attribute allowlist before rendering it in the shell.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for service boundaries and data
ownership.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+L` | Focus address bar |
| `Ctrl+T` / `Ctrl+W` | New / close tab |
| `Ctrl+Shift+N` | New private tab |
| `Ctrl+K` | Quick commands |
| `Ctrl+F` | Find in page |
| `Ctrl+H` / `Ctrl+J` | History / downloads |
| `Ctrl+Shift+S` | Capture page |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Zoom |
| `F11` / `F12` | Fullscreen / DevTools |
