import {
  CheckCircle2,
  ChevronRight,
  Gauge,
  PackageOpen,
  Plus,
  UserRound
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useBrowserStore } from "../../store";
import type { ExtensionInfo, Profile } from "../../types";
import {
  ArchitectureCard,
  EmptyState,
  PanelHeader
} from "./PanelPrimitives";

function profileColorClass(color: string): string {
  const palette = ["cyan", "violet", "amber", "green", "rose"];
  const score = [...color].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return `profile-color--${palette[score % palette.length]}`;
}

export function ProfilesPanel() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [name, setName] = useState("");
  const { browser, setSettings } = useBrowserStore();
  const load = () => {
    void window.exilium.data.listProfiles().then(setProfiles);
  };
  useEffect(load, [browser.profileId]);
  const activeProfile = profiles.find((profile) => profile.id === browser.profileId);
  return (
    <>
      <PanelHeader
        icon={UserRound}
        eyebrow="Identity"
        title="Profiles"
        description="Separate cookies, sessions, history, and settings by profile."
      />
      <div className="profile-hero">
        <span className="profile-avatar profile-avatar--large">
          {(activeProfile?.name || "Local profile").slice(0, 2).toUpperCase()}
        </span>
        <div>
          <span className="section-kicker">Active profile</span>
          <h2>{activeProfile?.name || "Local profile"}</h2>
          <p>Stored on this device</p>
        </div>
      </div>
      <div className="profile-grid">
        {profiles.map((profile) => {
          const content = (
            <>
              <span className={`profile-color ${profileColorClass(profile.color)}`}>
                {profile.name.slice(0, 2).toUpperCase()}
              </span>
              <span>
                <strong>{profile.name}</strong>
                <small>
                  {profile.id === browser.profileId ? "Active now" : "Open profile"}
                </small>
              </span>
              {profile.id === browser.profileId
                ? <CheckCircle2 size={17} />
                : <ChevronRight size={15} />}
            </>
          );
          return profile.id === browser.profileId ? (
            <article key={profile.id} className="active">{content}</article>
          ) : (
            <button
              key={profile.id}
              onClick={async () => {
                setSettings(await window.exilium.data.switchProfile(profile.id));
              }}
            >
              {content}
            </button>
          );
        })}
        <div className="new-profile-form">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="New profile name"
          />
          <button
            disabled={!name.trim()}
            aria-label="Create profile"
            onClick={async () => {
              await window.exilium.data.createProfile(name.trim(), "#a78bfa");
              setName("");
              load();
            }}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
    </>
  );
}

export function ExtensionsPanel() {
  const [items, setItems] = useState<ExtensionInfo[]>([]);
  const load = () => void window.exilium.data.listExtensions().then(setItems);
  useEffect(load, []);
  return (
    <>
      <PanelHeader
        icon={PackageOpen}
        eyebrow="Modular platform"
        title="Extensions"
        description="Installed add-ons remain disabled until enabled for this profile."
      />
      <ArchitectureCard
        icon={PackageOpen}
        title="Extension architecture"
        text="Exilium rejects symbolic links, path escapes, oversized manifests, and malformed manifests before an extension can be enabled."
      />
      {items.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          title="No extensions installed"
          text="Add a validated unpacked Chromium extension to the application extension directory."
        />
      ) : (
        <div className="extension-list">
          {items.map((item) => (
            <article key={item.id}>
              <span><PackageOpen size={20} /></span>
              <div>
                <strong>{item.name}</strong>
                <small>
                  Version {item.version} · Manifest {item.manifestVersion || "invalid"}
                  {item.loadError ? ` · ${item.loadError}` : ""}
                </small>
              </div>
              <button
                className={`status ${item.enabled ? "status--completed" : ""}`}
                disabled={Boolean(item.loadError)}
                onClick={async () => setItems(
                  await window.exilium.data.setExtensionEnabled(
                    item.id,
                    !item.profileEnabled
                  )
                )}
              >
                {item.loadError
                  ? "Rejected"
                  : item.enabled
                    ? "Enabled"
                    : item.profileEnabled
                      ? "Failed"
                      : "Disabled"}
              </button>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export function StartupPanel() {
  const metrics = useMemo(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    return {
      interactive: Math.round(navigation?.domInteractive || performance.now()),
      loaded: Math.round(navigation?.loadEventEnd || performance.now()),
      heap: "Isolated",
      processes: "Sandboxed"
    };
  }, []);
  return (
    <>
      <PanelHeader
        icon={Gauge}
        eyebrow="Performance"
        title="Startup dashboard"
        description="A lightweight view of shell readiness and runtime isolation."
      />
      <div className="startup-score">
        <div><Gauge size={30} /><span>Ready</span></div>
        <h2>Exilium started cleanly</h2>
        <p>The browser shell is interactive and remote content remains out of the privileged renderer.</p>
      </div>
      <div className="startup-grid">
        <article>
          <span>DOM interactive</span>
          <strong>{metrics.interactive} ms</strong>
          <small>React shell ready</small>
        </article>
        <article>
          <span>Window loaded</span>
          <strong>{metrics.loaded} ms</strong>
          <small>Local assets complete</small>
        </article>
        <article>
          <span>Memory model</span>
          <strong>{metrics.heap}</strong>
          <small>Pages use dedicated views</small>
        </article>
        <article>
          <span>Renderer model</span>
          <strong>{metrics.processes}</strong>
          <small>Node disabled remotely</small>
        </article>
      </div>
      <div className="performance-timeline">
        <div>
          <span className="complete" />
          <strong>Database migration</strong>
          <small>SQLite WAL enabled</small>
        </div>
        <div>
          <span className="complete" />
          <strong>Profile session</strong>
          <small>Persistent partition attached</small>
        </div>
        <div>
          <span className="complete" />
          <strong>Privacy policy</strong>
          <small>Profile settings loaded</small>
        </div>
        <div>
          <span className="complete" />
          <strong>Browser shell</strong>
          <small>Ready for navigation</small>
        </div>
      </div>
    </>
  );
}
