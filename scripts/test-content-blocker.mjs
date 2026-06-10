import assert from "node:assert/strict";
import {
  isYouTubePage,
  shouldBlockRequest,
  youtubePlayerShieldScript
} from "../dist-electron/content-blocker.js";

const allEnabled = { adBlock: true, trackerBlock: true };
const adsOnly = { adBlock: true, trackerBlock: false };
const trackersOnly = { adBlock: false, trackerBlock: true };
const disabled = { adBlock: false, trackerBlock: false };

function blocked(url, settings = allEnabled, resourceType = "script") {
  return shouldBlockRequest({ url, resourceType }, settings).blocked;
}

assert.equal(blocked("https://googleads.g.doubleclick.net/pagead/id"), true);
assert.equal(blocked("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"), true);
assert.equal(blocked("https://adservice.google.co.uk/adsid/integrator.js"), true);
assert.equal(blocked("https://imasdk.googleapis.com/js/sdkloader/ima3.js"), true);
assert.equal(blocked("https://cdn.segment.io/analytics.js/v1/key/analytics.min.js"), true);
assert.equal(blocked("https://cdn.segment.io/analytics.js/v1/key/analytics.min.js", adsOnly), false);
assert.equal(blocked("https://googleads.g.doubleclick.net/pagead/id", trackersOnly), false);
assert.equal(blocked("https://www.youtube.com/api/stats/ads?ver=2", adsOnly, "xhr"), true);
assert.equal(blocked("https://www.youtube.com/pagead/paralleladview?ai=1", adsOnly, "xhr"), true);
assert.equal(blocked("https://www.youtube.com/ptracking?pltype=content", adsOnly, "ping"), true);
assert.equal(blocked("https://www.youtube.com/pcs/activeview?xai=1", adsOnly, "ping"), true);
assert.equal(blocked("https://www.youtube.com/youtubei/v1/player", adsOnly, "xhr"), false);
assert.equal(blocked("https://rr3---sn.example.googlevideo.com/videoplayback?id=normal", adsOnly, "media"), false);
assert.equal(blocked("https://i.ytimg.com/vi/example/hqdefault.jpg", adsOnly, "image"), false);
assert.equal(blocked("https://notdoubleclick.net/app.js", allEnabled), false);
assert.equal(blocked("https://example.com/doubleclick.net/app.js", allEnabled), false);
assert.equal(blocked("https://doubleclick.net/", allEnabled, "mainFrame"), false);
assert.equal(blocked("not a url", allEnabled), false);
assert.equal(blocked("https://doubleclick.net/ad.js", disabled), false);

assert.equal(isYouTubePage("https://www.youtube.com/watch?v=abc"), true);
assert.equal(isYouTubePage("https://music.youtube.com/watch?v=abc"), true);
assert.equal(isYouTubePage("https://www.youtube-nocookie.com/embed/abc"), true);
assert.equal(isYouTubePage("https://youtube.example.com/watch?v=abc"), false);

const enabledShield = youtubePlayerShieldScript(true);
const disabledShield = youtubePlayerShieldScript(false);
assert.match(enabledShield, /ytp-ad-skip-button/);
assert.match(enabledShield, /ad-showing/);
assert.match(enabledShield, /MutationObserver/);
assert.match(disabledShield, /destroy/);
assert.doesNotThrow(() => new Function(enabledShield));
assert.doesNotThrow(() => new Function(disabledShield));

console.log("Content blocker regression tests passed.");
