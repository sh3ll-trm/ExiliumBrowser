import {
  CheckCircle2,
  ChevronRight,
  Database,
  ExternalLink,
  Fingerprint,
  Gauge,
  Globe2,
  KeyRound,
  LockKeyhole,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi
} from "lucide-react";
import { useEffect, useState } from "react";
import { hostname } from "../../lib";
import { useBrowserStore } from "../../store";
import type {
  AppSettings,
  PasswordStorageStatus,
  PermissionEntry,
  SecuritySnapshot,
  SettingsSection
} from "../../types";
import { ArchitectureCard, PanelHeader } from "./PanelPrimitives";

export function SecurityPanel() {
  const [snapshot, setSnapshot] = useState<SecuritySnapshot | null>(null);
  const { setPanel, setSettingsSection } = useBrowserStore();
  useEffect(() => {
    void window.exilium.data.security().then(setSnapshot);
  }, []);
  const enabledCoreProtections = [
    snapshot?.httpsOnly,
    snapshot?.trackerBlocking
  ].filter(Boolean).length;
  const openPrivacySettings = () => {
    setSettingsSection("privacy");
    setPanel("settings");
  };
  return (
    <>
      <PanelHeader
        icon={ShieldCheck}
        eyebrow="Privacy controls"
        title="Privacy center"
        description="Current profile settings and locally recorded protection activity."
      />
      <div className="security-hero">
        <div className="security-hero__copy">
          <span className="section-kicker">Current profile</span>
          <h2>{enabledCoreProtections} of 2 core protections enabled</h2>
          <p>HTTPS-only mode and tracker blocking can be changed at any time.</p>
        </div>
        <button className="secondary-button" onClick={openPrivacySettings}>
          <Settings size={15} />
          Manage settings
        </button>
      </div>
      <div className="security-metrics">
        <article>
          <ShieldCheck size={20} />
          <strong>{snapshot?.blockedRequests || 0}</strong>
          <span>Requests blocked</span>
        </article>
        <article>
          <LockKeyhole size={20} />
          <strong>{snapshot?.secureVisits || 0}</strong>
          <span>Secure visits</span>
        </article>
        <article>
          <Fingerprint size={20} />
          <strong>{snapshot?.permissions || 0}</strong>
          <span>Site decisions</span>
        </article>
        <article>
          <KeyRound size={20} />
          <strong>{snapshot?.savedPasswords || 0}</strong>
          <span>Encrypted logins</span>
        </article>
      </div>
      <div className="security-sections">
        <article>
          <div className="security-section-icon blue"><Wifi size={19} /></div>
          <div>
            <h3>HTTPS-only mode</h3>
            <p>Ordinary website addresses are upgraded to encrypted HTTPS when enabled.</p>
          </div>
          <span className={`status ${snapshot?.httpsOnly ? "status--completed" : ""}`}>
            {snapshot?.httpsOnly ? "Enabled" : "Off"}
          </span>
        </article>
        <article>
          <div className="security-section-icon violet"><Globe2 size={19} /></div>
          <div>
            <h3>Tracker blocking</h3>
            <p>Known cross-site analytics endpoints are stopped before loading when enabled.</p>
          </div>
          <span className={`status ${snapshot?.trackerBlocking ? "status--completed" : ""}`}>
            {snapshot?.trackerBlocking ? "Enabled" : "Off"}
          </span>
        </article>
        <article>
          <div className="security-section-icon green"><Database size={19} /></div>
          <div>
            <h3>Local data vault</h3>
            <p>History, notes, settings, and sessions stay in the selected profile.</p>
          </div>
          <span className="status status--completed">Local</span>
        </article>
      </div>
    </>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <label className="setting-row">
      <span><strong>{label}</strong><small>{description}</small></span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle-track"><span /></span>
    </label>
  );
}

export function SettingsPanel() {
  const {
    browser,
    settings,
    settingsSection: section,
    setSettings,
    setSettingsSection
  } = useBrowserStore();
  const [renderedSection, setRenderedSection] = useState(section);
  const [sectionPhase, setSectionPhase] = useState<"entering" | "visible" | "exiting">(
    "visible"
  );
  const active = browser.tabs.find((tab) => tab.id === browser.activeTabId);
  const hasWebPage = Boolean(active && !active.url.startsWith("exilium://"));
  useEffect(() => {
    if (!hasWebPage && section === "developer") setSettingsSection("appearance");
  }, [hasWebPage, section, setSettingsSection]);
  useEffect(() => {
    if (section === renderedSection) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRenderedSection(section);
      setSectionPhase("visible");
      return;
    }
    setSectionPhase("exiting");
    const swap = window.setTimeout(() => {
      setRenderedSection(section);
      setSectionPhase("entering");
    }, 60);
    return () => window.clearTimeout(swap);
  }, [renderedSection, section]);
  useEffect(() => {
    if (sectionPhase !== "entering") return;
    const finish = window.setTimeout(() => setSectionPhase("visible"), 60);
    return () => window.clearTimeout(finish);
  }, [sectionPhase]);
  const update = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings(await window.exilium.settings.set(key, value));
  };
  const sections: Array<[SettingsSection, typeof Sparkles, string]> = [
    ["appearance", Sparkles, "Appearance"],
    ["search", Search, "Search"],
    ["privacy", ShieldCheck, "Privacy & security"]
  ];
  if (hasWebPage) sections.push(["developer", Gauge, "Developer"]);
  return (
    <>
      <PanelHeader
        icon={Settings}
        eyebrow="Preferences"
        title="Settings"
        description="Browser appearance, search, privacy, and developer options."
      />
      <div className="settings-layout">
        <aside>
          {sections.map(([id, Icon, label]) => (
            <button
              key={id}
              className={section === id ? "active" : ""}
              onClick={() => setSettingsSection(id)}
            >
              <Icon size={16} />
              {label}
              <ChevronRight size={13} />
            </button>
          ))}
        </aside>
        <section
          key={renderedSection}
          className={`settings-content settings-content--${sectionPhase}`}
        >
          {renderedSection === "appearance" && (
            <>
              <div className="settings-section-title">
                <h2>Appearance</h2>
                <p>Choose a visual mode and tab arrangement.</p>
              </div>
              <div className="theme-picker">
                {(["light", "dark", "exilium"] as const).map((theme) => (
                  <button
                    key={theme}
                    className={settings.theme === theme ? "active" : ""}
                    onClick={() => void update("theme", theme)}
                  >
                    <span className={`theme-preview theme-preview--${theme}`}>
                      <i /><i /><i />
                    </span>
                    <strong>
                      {theme === "exilium"
                        ? "Exilium"
                        : theme[0].toUpperCase() + theme.slice(1)}
                    </strong>
                    {settings.theme === theme && <CheckCircle2 size={16} />}
                  </button>
                ))}
              </div>
              <div className="settings-card">
                <Toggle
                  checked={settings.verticalTabs}
                  onChange={(value) => void update("verticalTabs", value)}
                  label="Vertical tabs"
                  description="Move tabs into an expandable rail beside the page."
                />
                <Toggle
                  checked={settings.restoreSession}
                  onChange={(value) => void update("restoreSession", value)}
                  label="Restore the last session"
                  description="Reopen regular tabs when Exilium starts."
                />
              </div>
            </>
          )}
          {renderedSection === "search" && (
            <>
              <div className="settings-section-title">
                <h2>Search and startup</h2>
                <p>Set the engine behind the omnibox and choose your homepage.</p>
              </div>
              <label className="select-setting">
                <span>
                  <strong>Default search engine</strong>
                  <small>Used for text entered in the address bar.</small>
                </span>
                <select
                  value={settings.searchEngine}
                  onChange={(event) => void update("searchEngine", event.target.value)}
                >
                  <option value="duckduckgo">DuckDuckGo</option>
                  <option value="brave">Brave Search</option>
                  <option value="startpage">Startpage</option>
                  <option value="google">Google</option>
                  <option value="bing">Bing</option>
                </select>
              </label>
              <label className="text-setting">
                <span>
                  <strong>Homepage</strong>
                  <small>Opened by the Home button.</small>
                </span>
                <input
                  value={settings.homepage}
                  onChange={(event) => void update("homepage", event.target.value)}
                />
              </label>
            </>
          )}
          {renderedSection === "privacy" && (
            <>
              <div className="settings-section-title">
                <h2>Privacy and security</h2>
                <p>Secure defaults remain visible and reversible.</p>
              </div>
              <div className="settings-card">
                <Toggle
                  checked={settings.httpsOnly}
                  onChange={(value) => void update("httpsOnly", value)}
                  label="HTTPS-only mode"
                  description="Upgrade ordinary website addresses to encrypted HTTPS."
                />
                <Toggle
                  checked={settings.adBlock}
                  onChange={(value) => void update("adBlock", value)}
                  label="Ad blocker"
                  description="Block advertising networks, YouTube ad endpoints, overlays, and ad playback."
                />
                <Toggle
                  checked={settings.trackerBlock}
                  onChange={(value) => void update("trackerBlock", value)}
                  label="Tracker blocker"
                  description="Block common analytics endpoints and send Global Privacy Control."
                />
                <Toggle
                  checked={settings.dohEnabled}
                  onChange={(value) => void update("dohEnabled", value)}
                  label="Secure DNS"
                  description="Resolve hostnames through DNS-over-HTTPS. Applies after restart."
                />
              </div>
              <PasswordVault />
              <PermissionDecisions />
            </>
          )}
          {renderedSection === "developer" && (
            <>
              <ArchitectureCard
                icon={Gauge}
                title="Chromium developer platform"
                text="Element inspector, console, network tools, performance profiler, responsive mode, sources, and JavaScript debugging are provided by the active page's isolated Chromium DevTools."
              />
              <button
                className="primary-button wide-button"
                onClick={() => void window.exilium.browser.command("devtools")}
              >
                Open developer tools
                <ExternalLink size={14} />
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function PasswordVault() {
  const [items, setItems] = useState<Array<{
    id: number;
    origin: string;
    username: string;
    createdAt: string;
  }>>([]);
  const [status, setStatus] = useState<PasswordStorageStatus | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ origin: "", username: "", password: "" });
  const load = () => void window.exilium.data.listPasswords().then(setItems);
  useEffect(() => {
    load();
    void window.exilium.data.passwordStorageStatus().then(setStatus);
  }, []);
  const secure = status?.state === "secure";
  const description = secure
    ? "Credentials are encrypted through the operating system keychain."
    : status?.state === "insecure"
      ? "Credential saving is disabled because Linux selected the insecure basic_text backend."
      : "Credential saving is unavailable until an operating system keychain is available.";
  const save = async () => {
    setError("");
    try {
      await window.exilium.data.savePassword(form.origin, form.username, form.password);
      setForm({ origin: "", username: "", password: "" });
      load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Credential saving failed.");
    }
  };
  return (
    <div className="vault-card">
      <div className="vault-card__header">
        <span><KeyRound size={18} /></span>
        <div><h3>Password vault</h3><p>{description}</p></div>
      </div>
      <div className="vault-form">
        <input
          disabled={!secure}
          placeholder="Website"
          value={form.origin}
          onChange={(event) => setForm({ ...form, origin: event.target.value })}
        />
        <input
          disabled={!secure}
          placeholder="Username"
          value={form.username}
          onChange={(event) => setForm({ ...form, username: event.target.value })}
        />
        <input
          disabled={!secure}
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
        />
        <button
          disabled={!secure || !form.origin.trim() || !form.password}
          onClick={() => void save()}
        >
          <Plus size={14} />
          Add
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {items.map((item) => (
        <div className="vault-entry" key={item.id}>
          <span className="site-glyph">
            {hostname(item.origin).slice(0, 1).toUpperCase()}
          </span>
          <span><strong>{item.origin}</strong><small>{item.username}</small></span>
          <span>••••••••••</span>
          <button onClick={async () => {
            await window.exilium.data.deletePassword(item.id);
            load();
          }}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function PermissionDecisions() {
  const [items, setItems] = useState<PermissionEntry[]>([]);
  const load = () => void window.exilium.data.listPermissions().then(setItems);
  useEffect(load, []);
  if (items.length === 0) {
    return (
      <ArchitectureCard
        icon={Fingerprint}
        title="Site permissions"
        text="Camera, microphone, location, and notification choices appear here after a site asks."
      />
    );
  }
  return (
    <div className="permission-list">
      <h3>Site permissions</h3>
      {items.map((item) => (
        <article key={`${item.origin}-${item.permission}`}>
          <span><strong>{hostname(item.origin)}</strong><small>{item.permission}</small></span>
          <span className={`status ${item.decision === "allow" ? "status--completed" : ""}`}>
            {item.decision === "allow" ? "Allowed" : "Blocked"}
          </span>
          <button onClick={async () => {
            await window.exilium.data.revokePermission(item.origin, item.permission);
            load();
          }}>
            <Trash2 size={14} />
          </button>
        </article>
      ))}
    </div>
  );
}
