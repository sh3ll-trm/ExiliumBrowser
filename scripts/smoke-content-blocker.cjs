const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { app, BrowserWindow } = require("electron");

app.commandLine.appendSwitch("disable-gpu");

app.whenReady().then(async () => {
  const moduleUrl = pathToFileURL(
    path.join(__dirname, "../dist-electron/content-blocker.js")
  ).href;
  const { youtubePlayerShieldScript } = await import(moduleUrl);
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const html = `
    <!doctype html>
    <html>
      <head></head>
      <body>
        <div id="movie_player" class="html5-video-player ad-showing">
          <video class="html5-main-video"></video>
          <button class="ytp-ad-skip-button-modern" onclick="globalThis.skipClicked = true">
            Skip
          </button>
        </div>
        <div id="player-ads">Sponsored placement</div>
        <script>
          const video = document.querySelector("video");
          Object.defineProperty(video, "duration", { configurable: true, value: 30 });
        </script>
      </body>
    </html>
  `;
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await window.webContents.executeJavaScript(youtubePlayerShieldScript(true), true);

  const active = await window.webContents.executeJavaScript(`
    (() => {
      const video = document.querySelector("video");
      return {
        skipClicked: globalThis.skipClicked === true,
        muted: video.muted,
        playbackRate: video.playbackRate,
        styleInstalled: Boolean(document.querySelector("style[data-exilium-ad-shield]"))
      };
    })()
  `, true);
  assert.deepEqual(active, {
    skipClicked: true,
    muted: true,
    playbackRate: 16,
    styleInstalled: true
  });

  const restored = await window.webContents.executeJavaScript(`
    (() => {
      document.querySelector("#movie_player").classList.remove("ad-showing");
      globalThis.__exiliumYouTubeAdShield.scan();
      const video = document.querySelector("video");
      return { muted: video.muted, playbackRate: video.playbackRate };
    })()
  `, true);
  assert.deepEqual(restored, { muted: false, playbackRate: 1 });

  await window.webContents.executeJavaScript(youtubePlayerShieldScript(false), true);
  const disabled = await window.webContents.executeJavaScript(`
    ({
      controllerRemoved: !globalThis.__exiliumYouTubeAdShield,
      styleRemoved: !document.querySelector("style[data-exilium-ad-shield]")
    })
  `, true);
  assert.deepEqual(disabled, { controllerRemoved: true, styleRemoved: true });

  window.destroy();
  console.log("YouTube player shield smoke test passed.");
  app.quit();
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
