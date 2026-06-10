export interface ContentBlockerSettings {
  adBlock: boolean;
  trackerBlock: boolean;
}

export interface BlockableRequest {
  url: string;
  resourceType?: string;
  referrer?: string;
}

export type BlockCategory = "ad" | "tracker";

export interface BlockDecision {
  blocked: boolean;
  category?: BlockCategory;
  rule?: string;
}

const AD_HOSTS = [
  "2mdn.net",
  "adform.net",
  "adnxs.com",
  "adsrvr.org",
  "amazon-adsystem.com",
  "casalemedia.com",
  "criteo.com",
  "doubleclick.net",
  "googleadservices.com",
  "googlesyndication.com",
  "imasdk.googleapis.com",
  "indexww.com",
  "media.net",
  "openx.net",
  "outbrain.com",
  "pubmatic.com",
  "rubiconproject.com",
  "smartadserver.com",
  "taboola.com",
  "yieldmo.com"
] as const;

const TRACKER_HOSTS = [
  "analytics.google.com",
  "bat.bing.com",
  "clarity.ms",
  "connect.facebook.net",
  "demdex.net",
  "fullstory.com",
  "google-analytics.com",
  "hotjar.com",
  "mixpanel.com",
  "quantserve.com",
  "scorecardresearch.com",
  "segment.io"
] as const;

const YOUTUBE_HOSTS = [
  "youtube.com",
  "youtube-nocookie.com"
] as const;

const YOUTUBE_AD_PATHS = [
  /^\/ad_data_204(?:\/|$)/,
  /^\/api\/stats\/ads(?:\/|$)/,
  /^\/get_midroll_info(?:\/|$)/,
  /^\/pagead(?:\/|$)/,
  /^\/pcs\/activeview(?:\/|$)/,
  /^\/ptracking(?:\/|$)/
] as const;

function matchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function matchesAnyDomain(hostname: string, domains: readonly string[]): string | undefined {
  return domains.find((domain) => matchesDomain(hostname, domain));
}

function isGoogleAdService(hostname: string): boolean {
  return /^adservice\.google\.[a-z.]+$/i.test(hostname);
}

function isYouTubeHost(hostname: string): boolean {
  return Boolean(matchesAnyDomain(hostname, YOUTUBE_HOSTS));
}

export function shouldBlockRequest(
  request: BlockableRequest,
  settings: ContentBlockerSettings
): BlockDecision {
  if (!settings.adBlock && !settings.trackerBlock) return { blocked: false };
  if (request.resourceType === "mainFrame") return { blocked: false };

  let parsed: URL;
  try {
    parsed = new URL(request.url);
  } catch {
    return { blocked: false };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { blocked: false };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (settings.adBlock) {
    const adDomain = matchesAnyDomain(hostname, AD_HOSTS);
    if (adDomain) return { blocked: true, category: "ad", rule: adDomain };
    if (isGoogleAdService(hostname)) {
      return { blocked: true, category: "ad", rule: "adservice.google.*" };
    }
    if (isYouTubeHost(hostname)) {
      const pathRule = YOUTUBE_AD_PATHS.find((rule) => rule.test(parsed.pathname));
      if (pathRule) {
        return { blocked: true, category: "ad", rule: `youtube:${pathRule.source}` };
      }
    }
  }

  if (settings.trackerBlock) {
    const trackerDomain = matchesAnyDomain(hostname, TRACKER_HOSTS);
    if (trackerDomain) {
      return { blocked: true, category: "tracker", rule: trackerDomain };
    }
  }

  return { blocked: false };
}

export function isYouTubePage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      isYouTubeHost(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function youtubePlayerShieldScript(enabled: boolean): string {
  return `
    (() => {
      const key = "__exiliumYouTubeAdShield";
      const existing = window[key];
      if (!${JSON.stringify(enabled)}) {
        if (existing && typeof existing.destroy === "function") existing.destroy();
        delete window[key];
        return;
      }
      if (existing && typeof existing.scan === "function") {
        existing.scan();
        return;
      }

      const style = document.createElement("style");
      style.dataset.exiliumAdShield = "true";
      style.textContent = [
        "#player-ads",
        "#masthead-ad",
        ".video-ads",
        ".ytp-ad-module",
        ".ytp-ad-overlay-container",
        ".ytp-ad-player-overlay",
        ".ytp-ad-progress-list",
        "ytd-ad-slot-renderer",
        "ytd-action-companion-ad-renderer",
        "ytd-banner-promo-renderer",
        "ytd-compact-promoted-video-renderer",
        "ytd-companion-slot-renderer",
        "ytd-display-ad-renderer",
        "ytd-in-feed-ad-layout-renderer",
        "ytd-player-legacy-desktop-watch-ads-renderer",
        "ytd-promoted-sparkles-web-renderer",
        "ytd-promoted-video-renderer",
        "ytd-search-pyv-renderer",
        "ytd-video-masthead-ad-v3-renderer"
      ].join(",") + "{display:none!important;visibility:hidden!important}";
      (document.head || document.documentElement).appendChild(style);

      const skipSelectors = [
        ".ytp-ad-skip-button-modern",
        ".ytp-ad-skip-button",
        ".ytp-ad-skip-button-container button",
        ".ytp-ad-overlay-close-button",
        ".ytp-skip-ad-button",
        "button[id^='skip-button']"
      ];
      let savedVideo = null;
      let savedMuted = false;
      let savedRate = 1;

      const restoreVideo = () => {
        if (!savedVideo || !savedVideo.isConnected) {
          savedVideo = null;
          return;
        }
        savedVideo.muted = savedMuted;
        savedVideo.playbackRate = savedRate;
        savedVideo = null;
      };

      const scan = () => {
        for (const selector of skipSelectors) {
          const button = document.querySelector(selector);
          if (button && !button.disabled) {
            button.click();
            break;
          }
        }

        const player = document.querySelector("#movie_player, .html5-video-player");
        const adActive = Boolean(
          player &&
          (player.classList.contains("ad-showing") ||
            player.classList.contains("ad-interrupting"))
        );
        if (!adActive) {
          restoreVideo();
          return;
        }

        const video = document.querySelector("video.html5-main-video, video");
        if (!video) return;
        if (savedVideo !== video) {
          restoreVideo();
          savedVideo = video;
          savedMuted = video.muted;
          savedRate = video.playbackRate;
        }
        video.muted = true;
        video.playbackRate = 16;
        if (Number.isFinite(video.duration) && video.duration > 0.25) {
          try {
            video.currentTime = Math.max(video.currentTime, video.duration - 0.1);
          } catch {}
        }
      };

      const observer = new MutationObserver(scan);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
      });
      const timer = window.setInterval(scan, 300);
      const onNavigate = () => window.setTimeout(scan, 0);
      window.addEventListener("yt-navigate-finish", onNavigate);
      window[key] = {
        scan,
        destroy() {
          observer.disconnect();
          window.clearInterval(timer);
          window.removeEventListener("yt-navigate-finish", onNavigate);
          style.remove();
          restoreVideo();
        }
      };
      scan();
    })()
  `;
}
