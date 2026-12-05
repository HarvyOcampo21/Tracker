// Music tab: one player UI for three sources.
//   1. Spotify in this browser (Web Playback SDK)
//   2. Spotify on another device you own (Spotify Connect, controlled through the Web API)
//   3. My Files: songs saved on this device that play offline (see library.js)
// Authentication lives in spotify.js and is reused as is.
import { getToken, login } from "./spotify.js";
import { listTracks, addFiles, removeTrack, createFilePlayer, artUrl, revokeArt, listLists, saveList, deleteList } from "./library.js";

const API = "https://api.spotify.com/v1";
let player, deviceId;

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: { Authorization: "Bearer " + (await getToken()), "Content-Type": "application/json" },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Spotify ${res.status}: ${text.slice(0, 150)}`);
  try { return JSON.parse(text); } catch { return null; }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// ---- icons -----------------------------------------------------------------------------------
const line = (body, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const solid = (body, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;
const I = {
  back: line('<path d="M15 6l-6 6 6 6"/>'),
  note: line('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', 26),
  noteS: line('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', 22),
  grip: solid('<circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/>', 22),
  down: line('<path d="M6 9l6 6 6-6"/>', 18),
  up: line('<path d="M18 15l-6-6-6 6"/>', 20),
  shuffle: line('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>', 24),
  repeat: line('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>', 24),
  prev: solid('<path d="M6 5h2.5v14H6zM20 5v14L9.5 12z"/>', 28),
  next: solid('<path d="M15.5 5H18v14h-2.5zM4 5l10.5 7L4 19z"/>', 28),
  play: solid('<path d="M8 5v14l11-7z"/>', 32),
  pause: solid('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', 32),
  wave: line('<path d="M4 9v6M8 6v12M12 3v18M16 7v10M20 10v4"/>', 24),
  phone: line('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>', 22),
  laptop: line('<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 20h20"/>', 22),
  speaker: line('<rect x="6" y="2" width="12" height="20" rx="2"/><circle cx="12" cy="15" r="3"/><circle cx="12" cy="7" r="1"/>', 22),
  refresh: line('<path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/>', 18),
  x: line('<path d="M6 6l12 12M18 6L6 18"/>', 18),
  plus: line('<path d="M12 5v14M5 12h14"/>', 20),
  heart: line('<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>', 22),
  heartOn: solid('<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>', 22),
  heartS: solid('<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>', 14),
  more: solid('<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>', 22),
  addList: line('<path d="M3 6h13M3 12h13M3 18h8M18 14v6M15 17h6"/>', 22),
  trash: line('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', 22),
  ext: line('<path d="M14 4h6v6M10 14L20 4M18 14v6H4V6h6"/>', 22),
  pencil: line('<path d="M12 20h9M16.5 3.5l4 4L8 20l-5 1 1-5z"/>', 22),
  playS: solid('<path d="M8 5v14l11-7z"/>', 26),
  leaf: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 27C4 14 12 5 28 4c1 14-7 22-20 22z" fill="currentColor"/><path d="M5 27c5-8 11-14 18-18" fill="none" stroke-width="1.6" stroke-linecap="round" style="stroke:var(--acc)"/></svg>',
};
const deviceIcon = (type = "") => (/phone|tablet/i.test(type) ? I.phone : /computer/i.test(type) ? I.laptop : I.speaker);

const TEMPLATE = `
<div class="mu-top">
  <button type="button" class="mu-round mu-back" aria-label="Back to Today">${I.back}</button>
  <h2 class="mu-title">${I.note}<span>Music</span></h2>
  <div class="mu-pl">
    <button type="button" class="mu-plbtn" aria-expanded="false" aria-controls="mu-panel" disabled><span class="mu-pllabel">Your Playlists</span>${I.down}</button>
    <div class="mu-panel" id="mu-panel" hidden></div>
  </div>
</div>
<div class="mu-seg" role="group" aria-label="Music source">
  <button type="button" data-src="spotify" aria-pressed="true">Spotify</button>
  <button type="button" data-src="files" aria-pressed="false">My Files</button>
</div>
<div class="mu-connect">
  <div class="mu-cd" aria-hidden="true"></div>
  <h2>Music for your routine</h2>
  <p>Connect Spotify to play your playlists here, or switch to My Files to play songs saved on this device, even offline.</p>
  <button type="button" class="pri mu-conn">Connect Spotify</button>
</div>
<div class="mu-stage" data-state="idle">
  <span class="mu-arc" aria-hidden="true"></span><span class="mu-arc o" aria-hidden="true"></span>
  <div class="mu-disc" aria-hidden="true">
    <div class="mu-vinyl"><div class="mu-label">${I.leaf}</div></div>
    <div class="mu-gloss"></div>
  </div>
</div>
<div class="mu-now">
  <div class="mu-art"><span class="mu-noart">${I.note}</span><img alt="" hidden></div>
  <div class="mu-meta"><p class="mu-track">Nothing playing</p><p class="mu-artist">Choose a playlist to start</p></div>
  <button type="button" class="mu-heart" aria-label="Add to Favorites" aria-pressed="false" hidden>${I.heart}</button>
  <a class="mu-badge" href="https://open.spotify.com" target="_blank" rel="noopener" aria-label="Open in Spotify" hidden>${I.wave}</a>
</div>
<div class="mu-prog">
  <input type="range" class="mu-seek" min="0" max="1" step="1" value="0" disabled aria-label="Playback position">
  <div class="mu-times"><span class="mu-cur">0:00</span><span class="mu-durt">0:00</span></div>
</div>
<div class="mu-ctl">
  <button type="button" class="mu-sm mu-shuffle" aria-label="Shuffle" aria-pressed="false" disabled>${I.shuffle}</button>
  <button type="button" class="mu-md mu-prev" aria-label="Previous track" disabled>${I.prev}</button>
  <button type="button" class="mu-big mu-toggle" aria-label="Play" disabled>${I.play}</button>
  <button type="button" class="mu-md mu-next" aria-label="Next track" disabled>${I.next}</button>
  <button type="button" class="mu-sm mu-repeat" aria-label="Repeat: off" aria-pressed="false" disabled>${I.repeat}<b class="mu-one" hidden>1</b></button>
</div>
<div class="mu-status" data-kind="idle" data-playing="false">
  <button type="button" class="mu-sbar" aria-expanded="false" aria-controls="mu-sdet">
    <span class="mu-eq" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="mu-stext" role="status">Starting player…</span>
    <span class="mu-chev" aria-hidden="true">${I.up}</span>
  </button>
  <div class="mu-sdet" id="mu-sdet" hidden>
    <div class="mu-devs" hidden>
      <div class="mu-dhead"><span>Play on</span><button type="button" class="mu-dref" aria-label="Refresh devices">${I.refresh}</button></div>
      <div class="mu-dlist"></div>
      <p class="mu-dhint">Open Spotify on your phone or computer so it shows up here.</p>
    </div>
    <p class="mu-msg"></p>
    <button type="button" class="mu-re" hidden>Reconnect Spotify</button>
  </div>
</div>
<section class="mu-songs" aria-label="Songs">
  <div class="mu-shead">
    <div class="mu-stitle" tabindex="-1"><h3>Songs</h3><small></small></div>
    <button type="button" class="mu-add mu-done" hidden>Done</button>
    <button type="button" class="mu-smenu" aria-label="Playlist options" hidden>${I.more}</button>
    <button type="button" class="mu-playall" aria-label="Play" hidden>${I.playS}</button>
  </div>
  <ul class="mu-slist"></ul>
  <div class="mu-sempty" hidden></div>
</section>
<div class="mu-sheet" hidden>
  <div class="mu-sback"></div>
  <div class="mu-spanel" role="dialog" aria-modal="true" aria-label="Options">
    <p class="mu-shead2"></p>
    <div class="mu-sbtns"></div>
  </div>
</div>
<div class="mu-toast" role="status" hidden></div>
<input type="file" class="mu-file" accept="audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus" multiple hidden>
<input type="file" class="mu-dir" webkitdirectory multiple hidden>`;

const fmt = (ms) => {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const mb = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(n / 1e6)) + " MB");

const SPEED = 36; // vinyl degrees per second while playing (one turn every 10 s)
const TAU = 0.55; // seconds; how quickly the vinyl speeds up and winds down
const REPEAT = ["off", "context", "track"];
const REPEAT_LABEL = ["Repeat: off", "Repeat: playlist", "Repeat: this track"];

const bigArt = (imgs = []) => imgs.reduce((b, i) => ((i.height || 0) > (b?.height || 0) ? i : b), imgs[0])?.url || "";
const spLink = (uri = "") => {
  const [, type, id] = uri.split(":");
  return /^(track|episode)$/.test(type) && id ? `https://open.spotify.com/${type}/${id}` : "https://open.spotify.com";
};
const fromSdk = (t) =>
  t && { key: t.uri, name: t.name, artist: t.artists.map((a) => a.name).join(", "), album: t.album?.name || "", art: bigArt(t.album?.images), link: spLink(t.uri) };
const fromApi = (it) => {
  if (!it) return null;
  const alb = it.album || it.show || {};
  return {
    key: it.uri || it.id, name: it.name,
    artist: it.artists ? it.artists.map((a) => a.name).join(", ") : alb.publisher || "",
    album: alb.name || "", art: bigArt(alb.images), link: spLink(it.uri),
  };
};

export function initPlayer(root, opts = {}) {
  const connected = !!opts.connected;
  root.innerHTML = TEMPLATE;
  const $ = (s) => root.querySelector(s);
  const vinyl = $(".mu-vinyl"), stage = $(".mu-stage");
  const plBtn = $(".mu-plbtn"), plLabel = $(".mu-pllabel"), panel = $(".mu-panel");
  const titleEl = $(".mu-track"), artistEl = $(".mu-artist"), img = $(".mu-art img"), noArt = $(".mu-noart"), badge = $(".mu-badge");
  const seek = $(".mu-seek"), curEl = $(".mu-cur"), durEl = $(".mu-durt");
  const shuffleBtn = $(".mu-shuffle"), prevBtn = $(".mu-prev"), toggleBtn = $(".mu-toggle"), nextBtn = $(".mu-next"), repeatBtn = $(".mu-repeat"), one = $(".mu-one");
  const statusBox = $(".mu-status"), sbar = $(".mu-sbar"), stext = $(".mu-stext"), sdet = $(".mu-sdet"), msgEl = $(".mu-msg"), reBtn = $(".mu-re");
  const devsBox = $(".mu-devs"), devList = $(".mu-dlist"), devHint = $(".mu-dhint");
  const fileIn = $(".mu-file"), dirIn = $(".mu-dir"), segBtns = [...root.querySelectorAll(".mu-seg button")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // Each source keeps its own now-playing state; `k` points at the one on screen.
  const blank = () => ({ track: null, playing: false, pos: 0, dur: 0, stamp: 0, shuffle: false, rep: 0, ctx: "" });
  const sp = blank(), fi = blank();
  let src = "spotify";
  try { if (localStorage.getItem("rt:src") === "files") src = "files"; } catch { /* storage blocked */ }
  let k = src === "files" ? fi : sp;

  let items = [], listReady = false, selected = "";            // Spotify playlists
  let devices = [], devicesLoaded = false, target = null;       // Spotify Connect devices; target is the one we control
  let sdkNotice = "", sdkSettled = false, sdkRequested = false;
  let lib = [];                                                  // My Files
  let lists = [], favIds = [];                                   // My Files playlists, and Favorites (newest first)
  let view = "all";                                              // song list shown in My Files: "all", "fav" or a playlist id
  try { view = localStorage.getItem("rt:view") || "all"; } catch { /* storage blocked */ }
  let queueIds = null;                                           // ids being played (null = whole library)
  const spCache = new Map();                                     // Spotify collection uri -> { name, tracks, state, msg, more }
  let angle = 0, speed = 0, last = 0, raf = 0, visible = false, seeking = false;

  root.dataset.conn = connected ? "yes" : "no";

  // ---- status ----------------------------------------------------------------------------------
  function setExpanded(open) {
    sbar.setAttribute("aria-expanded", String(open));
    sdet.hidden = !open;
    if (open && src === "spotify" && connected && navigator.onLine) loadDevices().catch(() => {});
  }
  function setStatus(kind, text, o = {}) {
    statusBox.dataset.kind = kind;
    stext.textContent = text;
    msgEl.textContent = o.detail || "";
    msgEl.hidden = !o.detail;
    reBtn.hidden = !o.relogin;
    if (o.open ?? (o.detail || o.relogin)) setExpanded(true);
  }
  let holdUntil = 0; // keep an error visible for a few seconds so state updates don't wipe it
  function refreshStatus() {
    if (Date.now() < holdUntil && statusBox.dataset.kind === "err") return;
    const notice = src === "spotify" ? sdkNotice : "";
    if (src === "files") {
      const t = fi.track;
      return setStatus("ok", t ? (fi.playing ? "Playing from My Files" : "Paused · My Files") : lib.length ? "My Files · ready, works offline" : "My Files · add songs to play offline");
    }
    if (!connected) return setStatus("idle", "Spotify not connected");
    if (!navigator.onLine) return setStatus("warn", "Offline · Spotify needs internet", { detail: "Switch to My Files to play songs saved on this device.", open: false });
    if (!target) return setStatus("idle", devicesLoaded && sdkSettled ? "Pick a device to play on" : "Connecting to Spotify…", { detail: notice, open: false });
    const t = sp.track;
    setStatus("ok", t ? `${sp.playing ? "Now playing" : "Paused"} on ${target.name}` : `Connected · ${target.name}. Choose a playlist.`, { detail: notice, open: false });
  }
  const fail = (err) => {
    const m = err && err.name === "QuotaExceededError" ? "Not enough storage on this device." : (err && err.message) || String(err);
    holdUntil = Date.now() + 7000;
    setTimeout(refreshStatus, 7100);
    setStatus("err", m, { relogin: /authentication|Spotify 401|invalid_grant|refresh/i.test(m) });
  };
  sbar.addEventListener("click", () => setExpanded(sbar.getAttribute("aria-expanded") !== "true"));
  reBtn.addEventListener("click", () => login());
  $(".mu-conn").addEventListener("click", () => login());

  // ---- painting --------------------------------------------------------------------------------
  const nowMs = () =>
    src === "files" ? files.position() : k.playing ? Math.min(k.dur || Infinity, k.pos + performance.now() - k.stamp) : k.pos;

  function paintTimes(ms) {
    const t = fmt(ms);
    if (curEl.textContent !== t) {
      curEl.textContent = t;
      seek.setAttribute("aria-valuetext", `${t} of ${fmt(k.dur)}`);
    }
    seek.style.setProperty("--p", (k.dur ? Math.min(100, (ms / k.dur) * 100) : 0) + "%");
  }
  function paintToggle() {
    toggleBtn.innerHTML = k.playing ? I.pause : I.play;
    toggleBtn.setAttribute("aria-label", k.playing ? "Pause" : "Play");
    stage.dataset.state = k.track ? (k.playing ? "playing" : "paused") : "idle";
    statusBox.dataset.playing = String(k.playing);
  }
  function paintModes() {
    shuffleBtn.setAttribute("aria-pressed", String(k.shuffle));
    shuffleBtn.setAttribute("aria-label", k.shuffle ? "Shuffle: on" : "Shuffle: off");
    repeatBtn.setAttribute("aria-pressed", String(k.rep > 0));
    repeatBtn.setAttribute("aria-label", REPEAT_LABEL[k.rep]);
    one.hidden = k.rep !== 2;
  }
  function paintControls() {
    const on = src === "files" ? lib.length > 0 : connected && !!target;
    [prevBtn, toggleBtn, nextBtn, shuffleBtn, repeatBtn].forEach((c) => (c.disabled = !on));
    plBtn.disabled = src === "files" ? false : !connected;
    seek.disabled = !k.track;
  }
  function paintTrack() {
    const t = k.track;
    if (!t) {
      titleEl.textContent = "Nothing playing";
      artistEl.textContent = src === "files" ? (lib.length ? "Pick a song from the list below" : "Add songs to get started") : "Choose a playlist to start";
      img.hidden = true; img.removeAttribute("src"); noArt.hidden = false; badge.hidden = true;
      return;
    }
    titleEl.textContent = t.name;
    artistEl.textContent = t.artist;
    if (t.art) {
      img.alt = t.album ? `Album artwork for ${t.album}` : "Album artwork";
      img.src = t.art; img.hidden = false; noArt.hidden = true;
    } else {
      img.hidden = true; noArt.hidden = false;
    }
    badge.href = t.link || "https://open.spotify.com";
    badge.hidden = !t.link;
  }
  img.addEventListener("error", () => { img.hidden = true; noArt.hidden = false; });

  // Applies new state to one source and repaints if that source is on screen.
  function setNow(o, data) {
    const changed = (data.track && data.track.key) !== (o.track && o.track.key);
    if (o === sp && data.ctx && data.ctx !== o.ctx) selected = ""; // playback moved to another playlist: show that one
    Object.assign(o, data);
    if (o !== k) return;
    if (changed) paintTrack();
    sync();
  }
  function sync() {
    seek.max = k.dur || 1;
    durEl.textContent = fmt(k.dur);
    paintToggle(); paintModes(); paintControls(); paintList(); refreshStatus();
    if (src === "spotify" && connected && navigator.onLine && shownCtx()) loadSpTracks(shownCtx());
    paintSongs(); markNow(); paintHeart();
    paintTimes(nowMs());
    kick();
  }

  // ---- vinyl + progress loop (runs only while visible and playing or still winding down) ------
  function frame(ts) {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000));
    last = ts;
    const target_ = k.playing && !reduce.matches ? SPEED : 0;
    speed += (target_ - speed) * (1 - Math.exp(-dt / TAU));
    if (target_ === 0 && speed < 0.6) speed = 0;
    angle = (angle + speed * dt) % 360;
    vinyl.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    if (!seeking) {
      const ms = nowMs();
      seek.value = Math.round(ms);
      paintTimes(ms);
    }
    if (visible && (k.playing || speed > 0)) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (raf || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) { kick(); ensurePolling(); }
  }).observe(root);

  seek.addEventListener("input", () => { seeking = true; paintTimes(+seek.value); });
  seek.addEventListener("change", () => {
    const v = +seek.value;
    k.pos = v; k.stamp = performance.now(); seeking = false;
    paintTimes(v);
    Promise.resolve(src === "files" ? files.seek(v) : spCmd("seek", v)).catch(fail);
    kick();
  });

  // ---- Spotify commands (this browser or a remote device) --------------------------------------
  const isLocal = () => !!(target && target.local && player);

  async function ensureTarget() {
    if (target) return target;
    await loadDevices();
    const d = devices.find((x) => x.id === deviceId) || devices.find((x) => x.is_active) || devices[0];
    if (!d) { setExpanded(true); throw new Error("No Spotify device found. Open Spotify on your phone or computer, then tap refresh."); }
    setTarget(d);
    return target;
  }
  async function spCmd(kind, arg) {
    await ensureTarget();
    const q = "device_id=" + encodeURIComponent(target.id);
    const remote = !isLocal();
    switch (kind) {
      case "toggle":
        if (!remote) return player.togglePlay();
        setNow(sp, { playing: !sp.playing, pos: nowMs(), stamp: performance.now() });
        await api(`/me/player/${sp.playing ? "play" : "pause"}?${q}`, { method: "PUT" });
        return pollSoon(700);
      case "next":
        if (!remote) return player.nextTrack();
        await api(`/me/player/next?${q}`, { method: "POST" });
        return pollSoon(500);
      case "prev":
        if (!remote) return player.previousTrack();
        await api(`/me/player/previous?${q}`, { method: "POST" });
        return pollSoon(500);
      case "seek":
        if (!remote) return player.seek(arg);
        await api(`/me/player/seek?position_ms=${Math.round(arg)}&${q}`, { method: "PUT" });
        return pollSoon(500);
      case "shuffle":
        return modeCmd(`/me/player/shuffle?state=${arg}&${q}`);
      case "repeat":
        return modeCmd(`/me/player/repeat?state=${REPEAT[arg]}&${q}`);
    }
  }
  // Shuffle and repeat only work on an active device. If Spotify says the device is idle (404), wake it by
  // transferring playback to it (without starting music) and retry once. Then read back what Spotify applied.
  async function modeCmd(path) {
    const run = () => api(path, { method: "PUT" });
    try { await run(); }
    catch (e) {
      if (!/Spotify 404/.test(e.message)) throw e;
      await api("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [target.id], play: false }) });
      await new Promise((r) => setTimeout(r, 700));
      await run();
    }
    setTimeout(confirmModes, 900);
  }
  async function confirmModes() {
    try {
      const s = await api("/me/player");
      if (s && s.device && target && s.device.id === target.id)
        setNow(sp, { shuffle: !!s.shuffle_state, rep: Math.max(0, REPEAT.indexOf(s.repeat_state)) });
    } catch { /* the next poll or player event will correct it */ }
  }
  function pauseSpotify() {
    if (!sp.playing || !connected || !navigator.onLine || !target) return;
    if (isLocal()) player.pause().catch(() => {});
    else api(`/me/player/pause?device_id=${encodeURIComponent(target.id)}`, { method: "PUT" }).catch(() => {});
    setNow(sp, { playing: false, pos: nowMs(), stamp: performance.now() });
  }

  // ---- controls --------------------------------------------------------------------------------
  const press = (btn, action) =>
    btn.addEventListener("click", () => {
      if (src === "files") files.unlock();
      else if (player) player.activateElement();
      Promise.resolve().then(action).catch(fail);
    });
  press(prevBtn, () => (src === "files" ? files.prev() : spCmd("prev")));
  press(toggleBtn, () => (src === "files" ? (fi.track ? files.toggle() : playView()) : spCmd("toggle")));
  press(nextBtn, () => (src === "files" ? files.next() : spCmd("next")));
  press(shuffleBtn, async () => {
    if (src === "files") return files.setShuffle(!fi.shuffle);
    const on = !sp.shuffle;
    setNow(sp, { shuffle: on });
    try { await spCmd("shuffle", on); } catch (e) { setNow(sp, { shuffle: !on }); throw e; }
  });
  press(repeatBtn, async () => {
    if (src === "files") return files.setRepeat((fi.rep + 1) % 3);
    const before = sp.rep, nxt = (before + 1) % 3;
    setNow(sp, { rep: nxt });
    try { await spCmd("repeat", nxt); } catch (e) { setNow(sp, { rep: before }); throw e; }
  });
  $(".mu-back").addEventListener("click", () => opts.onBack && opts.onBack());

  // ---- source switch ---------------------------------------------------------------------------
  function setSource(next) {
    if (next === src) return;
    if (src === "files") files.pause(); else pauseSpotify();
    src = next; reorder = false;
    k = src === "files" ? fi : sp;
    try { localStorage.setItem("rt:src", src); } catch { /* storage blocked */ }
    closePanel();
    paintAll();
    ensurePolling();
  }
  function paintAll() {
    root.dataset.src = src;
    segBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.src === src)));
    plLabel.textContent = src === "files" ? "Your Library" : "Your Playlists";
    devsBox.hidden = !(src === "spotify" && connected);
    paintTrack(); paintDevices(); sync();
  }
  segBtns.forEach((b) => b.addEventListener("click", () => setSource(b.dataset.src)));

  // ---- playlist / library panel ----------------------------------------------------------------
  function closePanel(focus) {
    panel.hidden = true;
    plBtn.setAttribute("aria-expanded", "false");
    if (focus) plBtn.focus();
  }
  function openPanel() {
    panel.hidden = false;
    plBtn.setAttribute("aria-expanded", "true");
  }
  plBtn.addEventListener("click", () => (panel.hidden ? openPanel() : closePanel()));
  document.addEventListener("pointerdown", (e) => { if (!panel.hidden && !e.target.closest(".mu-pl")) closePanel(); });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) closePanel(true); });

  let listSig = "";
  function paintList() {
    // Skip identical repaints so polling never rebuilds the panel (which would drop keyboard focus).
    const sig = [src, navigator.onLine, listReady, items.length, selected, sp.ctx, lib.map((t) => t.id).join(","), fi.track && fi.track.key, view, favIds.length, lists.map((l) => l.id + l.name + l.ids.length).join(",")].join("|");
    if (sig === listSig) return;
    listSig = sig;
    if (src === "files") return paintLib();
    if (!items.length) {
      panel.replaceChildren(el("p", { className: "mu-empty", textContent: !navigator.onLine ? "Playlists need internet." : listReady ? "No playlists found." : "Loading playlists…" }));
      return;
    }
    panel.replaceChildren(
      ...items.map((it) => {
        const thumb = el("span", { className: "mu-thumb" });
        if (it.img) thumb.append(el("img", { src: it.img, alt: "", loading: "lazy" }));
        else thumb.innerHTML = it.uri === "liked" ? I.noteS : I.wave;
        const b = el(
          "button",
          { type: "button", className: "mu-item", onclick: () => openPlaylist(it) },
          thumb,
          el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: it.name }), el("small", { textContent: it.sub })),
        );
        if (it.uri === selected || (sp.ctx && it.uri === sp.ctx)) b.setAttribute("aria-current", "true");
        return el("div", { className: "mu-row" }, b);
      }),
    );
  }

  async function choose(it) {
    if (player) player.activateElement();
    closePanel();
    setStatus("idle", `Starting ${it.name}…`);
    try {
      await ensureTarget();
      let body = { context_uri: it.uri };
      if (it.uri === "liked") {
        const liked = await api("/me/tracks?limit=50");
        if (!liked.items.length) throw new Error("No liked songs found.");
        body = { uris: liked.items.map((i) => i.track.uri) };
      }
      await api("/me/player/play?device_id=" + encodeURIComponent(target.id), { method: "PUT", body: JSON.stringify(body) });
      selected = it.uri;
      paintList();
      refreshStatus();
      if (!isLocal()) pollSoon(900);
    } catch (e) { fail(e); }
  }

  async function loadPlaylists() {
    items = [{ name: "Liked Songs", sub: "Latest 50", uri: "liked", img: "" }];
    paintList();
    let path = "/me/playlists?limit=50";
    while (path) {
      const page = await api(path);
      page.items.filter(Boolean).forEach((p) => {
        const total = p.tracks?.total ?? p.items?.total;
        items.push({ name: p.name, uri: p.uri, img: p.images?.[0]?.url || "", sub: total != null ? `${total} songs` : "Playlist" });
      });
      path = page.next && page.next.replace(API, "");
      listReady = true;
      paintList();
    }
    listReady = true;
    paintList();
  }

  // ---- Spotify Connect devices -----------------------------------------------------------------
  function setTarget(d) {
    target = { id: d.id, name: d.id === deviceId ? "this browser" : d.name, type: d.type, local: d.id === deviceId && !!player };
    paintDevices(); paintControls(); refreshStatus();
    ensurePolling();
  }
  async function loadDevices() {
    if (!connected || !navigator.onLine) return;
    const r = await api("/me/player/devices");
    devices = r?.devices || [];
    devicesLoaded = true;
    paintDevices();
    refreshStatus();
  }
  function paintDevices() {
    devHint.hidden = devices.length > 0;
    devList.replaceChildren(
      ...devices.map((d) => {
        const here = d.id === deviceId;
        const b = el(
          "button",
          { type: "button", className: "mu-dev", onclick: () => selectDevice(d).catch(fail) },
          el("span", { className: "mu-dic", innerHTML: deviceIcon(d.type) }),
          el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: here ? "This browser" : d.name }), el("small", { textContent: here ? "Routine Tracker" : d.type })),
          d.is_active ? el("span", { className: "mu-act", textContent: "Active" }) : "",
        );
        if (target && d.id === target.id) b.setAttribute("aria-current", "true");
        return b;
      }),
    );
  }
  async function selectDevice(d) {
    if (target && d.id === target.id) return;
    const prev = target;
    setStatus("idle", `Switching to ${d.id === deviceId ? "this browser" : d.name}…`);
    setTarget(d);
    try {
      await api("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [d.id], play: sp.playing }) });
      if (!isLocal()) pollSoon(900);
    } catch (e) {
      if (prev) setTarget(prev); else { target = null; paintDevices(); paintControls(); }
      throw e;
    }
  }
  $(".mu-dref").addEventListener("click", () => loadDevices().catch(fail));

  // Picks the device to control once we know what exists: the active one, otherwise this browser.
  function initTarget() {
    if (target) return;
    const d = devices.find((x) => x.is_active && x.id !== deviceId) || devices.find((x) => x.id === deviceId) || devices.find((x) => x.is_active);
    if (d) setTarget(d); else refreshStatus();
  }

  // ---- polling a remote device -----------------------------------------------------------------
  let pt = 0, polling = false, pollDelay = 3000;
  const shouldPoll = () => src === "spotify" && connected && target && !target.local && visible && !document.hidden && navigator.onLine;
  function schedule(ms) {
    clearTimeout(pt); pt = 0;
    if (shouldPoll()) pt = setTimeout(run, ms);
  }
  const pollSoon = (ms) => schedule(ms);
  function ensurePolling() {
    if (shouldPoll()) { if (!pt && !polling) run(); }
    else { clearTimeout(pt); pt = 0; }
  }
  async function run() {
    pt = 0;
    if (!shouldPoll() || polling) return schedule(pollDelay);
    polling = true;
    try { await poll(); pollDelay = 3000; }
    catch (e) { pollDelay = /429/.test(e.message) ? 15000 : /Spotify 40[13]/.test(e.message) ? 30000 : 8000; fail(e); }
    finally { polling = false; schedule(pollDelay); }
  }
  async function poll() {
    const s = await api("/me/player?additional_types=episode");
    if (!s || !s.device) {
      setNow(sp, { track: null, playing: false, pos: 0, dur: 0 });
      return;
    }
    // Follow along if playback was moved to another device from the Spotify app.
    if (target && s.device.id !== target.id) setTarget({ id: s.device.id, name: s.device.name, type: s.device.type });
    setNow(sp, {
      track: fromApi(s.item), playing: !!s.is_playing, pos: s.progress_ms || 0, dur: s.item?.duration_ms || 0, stamp: performance.now(),
      shuffle: !!s.shuffle_state, rep: Math.max(0, REPEAT.indexOf(s.repeat_state)), ctx: s.context?.uri || "",
    });
  }
  document.addEventListener("visibilitychange", ensurePolling);
  addEventListener("offline", () => { ensurePolling(); sync(); });
  addEventListener("online", () => {
    if (!connected) return;
    loadSdk();
    if (!listReady || items.length < 2) loadPlaylists().catch(() => {});
    loadDevices().then(initTarget).catch(() => {});
    ensurePolling(); sync();
  });

  // ---- Spotify Web Playback SDK (this browser) -------------------------------------------------
  let settleSdk;
  const sdkDone = new Promise((r) => { settleSdk = () => { sdkSettled = true; r(); }; });
  function loadSdk() {
    if (sdkRequested || !connected || !navigator.onLine) return;
    sdkRequested = true;
    window.onSpotifyWebPlaybackSDKReady = () => {
      player = new Spotify.Player({
        name: "Routine Tracker",
        getOAuthToken: (cb) => getToken().then(cb).catch(fail),
        volume: 0.5,
      });
      player.addListener("ready", ({ device_id }) => {
        deviceId = device_id;
        paintDevices();
        settleSdk();
        loadDevices().then(initTarget).catch(() => initTarget());
      });
      player.addListener("not_ready", () => setStatus("warn", "This browser's player went offline."));
      player.addListener("player_state_changed", (state) => {
        if (target && !target.local) return; // another device is being controlled
        if (!state) { setNow(sp, { track: null, playing: false, pos: 0, dur: 0 }); return; }
        setNow(sp, {
          track: fromSdk(state.track_window.current_track), playing: !state.paused, pos: state.position, dur: state.duration, stamp: performance.now(),
          shuffle: !!state.shuffle, rep: state.repeat_mode || 0, ctx: state.context?.uri || "",
        });
      });
      player.addListener("authentication_error", ({ message }) => { settleSdk(); setStatus("err", message, { relogin: true }); });
      player.addListener("initialization_error", () => {
        sdkNotice = "Spotify's in-browser player isn't supported here (iPhone and iPad browsers don't support it). Pick a device above to control the Spotify app instead.";
        settleSdk(); refreshStatus(); setExpanded(true);
      });
      player.addListener("account_error", ({ message }) => {
        sdkNotice = "In-browser playback needs Spotify Premium. You can still control other devices.";
        settleSdk(); setStatus("err", message, { detail: sdkNotice });
      });
      player.addListener("playback_error", ({ message }) => setStatus("err", message));
      player.connect();
    };
    const s = el("script", { src: "https://sdk.scdn.co/spotify-player.js" });
    s.onerror = () => { sdkRequested = false; sdkNotice = "Spotify's player couldn't load. Check your internet connection."; settleSdk(); refreshStatus(); };
    document.head.append(s);
    // If the SDK never answers (older iPhones), carry on with remote control.
    setTimeout(() => { if (!sdkSettled) { settleSdk(); if (!target) loadDevices().then(initTarget).catch(() => {}); } }, 5000);
  }

  // ---- My Files --------------------------------------------------------------------------------
  const files = createFilePlayer(
    (s) =>
      setNow(fi, {
        track: s.track && { key: s.track.id, name: s.track.title, artist: s.track.artist || "My Files", album: s.track.album || "", art: artUrl(s.track), link: "" },
        playing: s.playing, dur: s.dur, shuffle: s.shuffle, rep: s.rep, pos: 0, stamp: performance.now(),
      }),
    fail,
  );

  // The dropdown lists the collections: All songs, Favorites and your playlists. The songs themselves are in the list below the player.
  function paintLib() {
    const total = lib.reduce((n, t) => n + (t.size || 0), 0);
    const add = el("button", { type: "button", className: "mu-add", onclick: () => fileIn.click() }, el("span", { innerHTML: I.plus }), "Add songs");
    // Folder upload only works where the browser hands over folder names (desktop). iPhone and iPad can't, so they only get "Add songs".
    const btns = el("div", { style: "display:flex;gap:6px" }, add);
    if (!IOS) btns.append(el("button", { type: "button", className: "mu-add", onclick: () => dirIn.click() }, el("span", { innerHTML: I.addList }), "Add folder"));
    const head = el("div", { className: "mu-lhead" }, el("span", { textContent: lib.length ? `${lib.length} song${lib.length === 1 ? "" : "s"} · ${mb(total)}` : "No songs yet" }), btns);
    const inLib = (ids) => ids.filter((id) => libById(id)).length;
    const coll = (id, name, n, icon) => {
      const thumb = el("span", { className: "mu-thumb", innerHTML: icon });
      const b = el("button", { type: "button", className: "mu-item", onclick: () => openView(id) }, thumb,
        el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: name }), el("small", { textContent: `${n} song${n === 1 ? "" : "s"}` })));
      if (view === id) b.setAttribute("aria-current", "true");
      return el("div", { className: "mu-row" }, b);
    };
    const mk = el("div", { className: "mu-row" }, el("button", { type: "button", className: "mu-item", onclick: () => { closePanel(); createList().then((l) => l && openView(l.id)).catch(fail); } },
      el("span", { className: "mu-thumb", innerHTML: I.plus }), el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: "New playlist" }))));
    panel.replaceChildren(head, coll("all", "All songs", lib.length, I.noteS), coll("fav", "Favorites", inLib(favIds), I.heartOn),
      ...lists.map((l) => coll(l.id, l.name, inLib(l.ids), I.addList)), mk);
  }
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const AUDIO_NAME = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|weba|mp4)$/i;

  // Adds the picked files, then turns them into a playlist. folder = the folder's name when a whole folder was picked.
  async function addPicked(picked, folder) {
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch { /* ignore */ }
    try {
      const r = await addFiles(picked, (n, total) => setStatus("idle", `Adding songs… ${n} of ${total}`));
      lib = await listTracks();
      applyQueue();
      paintList(); paintSongs(); paintControls();
      const bits = [`Added ${r.added} song${r.added === 1 ? "" : "s"}`];
      if (r.dupes) bits.push(`${r.dupes} already added`);
      if (r.failed) bits.push(`${r.failed} couldn't be read`);
      setStatus(r.added ? "ok" : "warn", bits.join(" · "));
      await offerPlaylist(r.ids, folder);
    } catch (e) { fail(e); }
  }

  // Folder picks make a playlist named after the folder. Other picks of 2+ songs ask first, suggesting the album name.
  async function offerPlaylist(ids, folder) {
    if (!ids.length || (!folder && ids.length < 2)) return;
    let name = folder;
    if (!name) {
      const albums = new Set(ids.map((id) => libById(id)?.album || ""));
      const guess = albums.size === 1 ? [...albums][0] : "";
      const asked = prompt(`Make a playlist from these ${ids.length} songs? Give it a name, or cancel to skip.`, guess);
      name = (asked || "").trim();
    }
    name = (name || "").trim().slice(0, 60);
    if (!name) return;
    const same = lists.find((l) => l.name.toLowerCase() === name.toLowerCase());
    if (same) {
      const next = { ...same, ids: [...same.ids, ...ids.filter((id) => !same.ids.includes(id))] };
      await saveList(next);
      lists = lists.map((x) => (x.id === same.id ? next : x));
    } else {
      const l = { id: "pl" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, ids: [...new Set(ids)], created: Date.now() };
      await saveList(l);
      lists.push(l);
    }
    paintList(); paintSongs();
    toast(`${same ? "Updated" : "Created"} playlist "${name}"`);
  }

  fileIn.addEventListener("change", () => {
    const picked = [...fileIn.files];
    fileIn.value = "";
    if (picked.length) addPicked(picked, "");
  });
  dirIn.addEventListener("change", () => {
    const all = [...dirIn.files];
    dirIn.value = "";
    const picked = all.filter((f) => (f.type || "").startsWith("audio/") || AUDIO_NAME.test(f.name)); // skip cover.jpg and the like
    if (!picked.length) { setStatus("warn", "No songs found in that folder"); return; }
    const folder = (picked[0].webkitRelativePath || "").split("/")[0];
    addPicked(picked, folder);
  });

  // ---- song list under the controls --------------------------------------------------------------
  const songsEl = $(".mu-songs"), sTitle = $(".mu-stitle h3"), sSub = $(".mu-stitle small"), sHead = $(".mu-stitle");
  const doneBtn = $(".mu-done"), playAll = $(".mu-playall"), sMenu = $(".mu-smenu"), sList = $(".mu-slist"), sEmpty = $(".mu-sempty"), heartBtn = $(".mu-heart");
  const sheet = $(".mu-sheet"), sheetTitle = $(".mu-shead2"), sheetBtns = $(".mu-sbtns"), toastEl = $(".mu-toast");

  const libById = (id) => lib.find((t) => t.id === id);
  const isFav = (id) => favIds.includes(id);
  const curList = () => lists.find((l) => l.id === view);
  const viewTracks = () => (view === "fav" ? favIds.map(libById).filter(Boolean) : curList() ? curList().ids.map(libById).filter(Boolean) : lib);
  const viewName = () => (view === "fav" ? "Favorites" : curList() ? curList().name : "All songs");
  const queueRecs = () => (queueIds ? queueIds.map(libById).filter(Boolean) : lib);
  const applyQueue = () => files.setQueue(queueRecs());
  const shownCtx = () => selected || sp.ctx;
  const nameFor = (uri) => items.find((x) => x.uri === uri)?.name || spCache.get(uri)?.name || "Songs";
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  let toastT = 0;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (toastEl.hidden = true), 2400);
  }
  const scrollToSongs = () => {
    sHead.focus({ preventScroll: true });
    songsEl.scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "start" });
  };

  // Spotify: songs of the playlist, album or Liked Songs that is open
  const smallArt = (imgs = []) => (imgs.filter((i) => (i.height || 0) >= 120).pop() || imgs[0] || {}).url || "";
  const spTrack = (t, fallbackArt = "") =>
    t && t.uri ? { uri: t.uri, name: t.name, artist: (t.artists || []).map((a) => a.name).join(", ") || t.show?.publisher || "", art: smallArt(t.album?.images || t.images) || fallbackArt, dur: t.duration_ms || 0 } : null;

  async function fetchPlaylist(id) {
    const fields = encodeURIComponent("items(track(uri,name,duration_ms,artists(name),album(images)),item(uri,name,duration_ms,artists(name),album(images))),next");
    let path = `/playlists/${id}/tracks?limit=100&additional_types=track,episode&fields=${fields}`;
    const out = [];
    let retried = false, n = 0;
    while (path && n < 5) {
      let page;
      try { page = await api(path); }
      catch (e) {
        // Spotify has been renaming this endpoint; try the newer name once.
        if (!retried && n === 0 && /Spotify (400|403|404)/.test(e.message)) { retried = true; path = path.replace("/tracks?", "/items?"); continue; }
        throw e;
      }
      (page.items || []).forEach((x) => { const t = spTrack(x.track || x.item); if (t) out.push(t); });
      path = page.next && page.next.replace(API, "");
      n++;
    }
    return { tracks: out, more: !!path };
  }
  function loadSpTracks(uri) {
    if (!uri || spCache.has(uri)) return;
    const c = { name: "", tracks: [], state: "loading", msg: "", more: false };
    spCache.set(uri, c);
    (async () => {
      try {
        if (uri === "liked") {
          const r = await api("/me/tracks?limit=50");
          c.tracks = r.items.map((x) => spTrack(x.track)).filter(Boolean);
        } else {
          const [, type, id] = uri.split(":");
          if (type === "playlist") Object.assign(c, await fetchPlaylist(id));
          else if (type === "album") {
            const a = await api(`/albums/${id}`);
            c.name = a.name;
            const art = smallArt(a.images);
            c.tracks = (a.tracks?.items || []).map((x) => spTrack(x, art)).filter(Boolean);
            c.more = !!a.tracks?.next;
          } else throw new Error("unsupported");
        }
        c.state = "ok";
      } catch (e) {
        c.state = "err";
        c.msg = /unsupported/.test(e.message) ? "Songs can't be listed for this kind of collection. You can still press play."
          : /Spotify (403|404)/.test(e.message) ? "Spotify didn't let this app read that playlist's songs. You can still press play."
          : e.message;
      }
      paintSongs();
    })();
  }

  function filesModel() {
    const ts = viewTracks();
    const rows = ts.map((t) => ({
      key: t.id, name: t.title, art: artUrl(t), fav: isFav(t.id),
      sub: [t.artist || "Unknown artist", t.dur ? fmt(t.dur) : ""].filter(Boolean).join(" · "),
      play: () => playView(t.id), menu: () => trackMenu(t),
    }));
    const empty = lib.length === 0 ? "No songs yet. Add MP3, M4A or other audio files from this device. They play offline."
      : view === "fav" ? "No favorites yet. Tap the heart on a song to add it here."
      : curList() ? "This playlist is empty. Use the ⋯ menu on any song and choose Add to playlist."
      : "";
    return { title: viewName(), sub: plural(ts.length, "song"), rows, empty, canPlay: ts.length > 0, canEdit: !!curList() || view === "fav", canReorder: (!!curList() || view === "fav") && ts.length > 1,
      action: lib.length === 0 ? { label: "Add songs", run: () => fileIn.click() } : null };
  }
  function spModel() {
    const uri = shownCtx();
    if (!connected) return { title: "Songs", sub: "", rows: [], empty: "Connect Spotify to browse your playlists.", canPlay: false };
    if (!uri) return { title: "Songs", sub: "", rows: [], empty: "Choose a playlist above to see its songs.", canPlay: false };
    const title = nameFor(uri), c = spCache.get(uri);
    if (!navigator.onLine && !(c && c.state === "ok")) return { title, sub: "", rows: [], empty: "Songs need internet.", canPlay: false };
    if (!c || c.state === "loading") return { title, sub: "Loading…", rows: [], empty: "", canPlay: true };
    if (c.state === "err") return { title, sub: "", rows: [], empty: c.msg, canPlay: true,
      action: { label: "Try again", run: () => { spCache.delete(uri); loadSpTracks(uri); paintSongs(); } } };
    const rows = c.tracks.map((t) => ({ key: t.uri, name: t.name, art: t.art, fav: false, sub: t.artist, play: () => playSpTrack(t, uri), menu: () => spTrackMenu(t) }));
    return { title: c.name || title, sub: plural(c.tracks.length, "song") + (c.more ? " (first " + c.tracks.length + " shown)" : ""), rows, empty: c.tracks.length ? "" : "No songs in here yet.", canPlay: true };
  }

  // Reorder mode: Favorites and playlists get up/down arrows on every song until Done is tapped.
  let reorder = false;
  doneBtn.addEventListener("click", () => { reorder = false; paintSongs(); });
  // The list is reordered in place (rows move in the DOM) and nothing is rebuilt, so the page never jumps.
  let saving = Promise.resolve();
  function commitOrder() {
    const keys = [...sList.children].map((li) => li.dataset.key);
    const ids = viewTracks().map((t) => t.id);
    if (keys.length !== ids.length || keys.every((k, i) => k === ids[i])) return;
    const l = curList(), prevLists = lists, prevFav = favIds;
    if (l) lists = lists.map((x) => (x.id === l.id ? { ...l, ids: keys } : x)); else favIds = keys;
    // If this list is what's playing, keep the play order in step (the current song keeps playing).
    if (queueIds && queueIds.length === ids.length && ids.every((x) => queueIds.includes(x))) { queueIds = keys; applyQueue(); }
    songsSig = sigOf(filesModel(), true);
    saving = saving.then(() => saveList(l ? { ...l, ids: keys } : { id: "fav", name: "Favorites", ids: keys, created: 0 })).catch((e) => {
      lists = prevLists; favIds = prevFav; songsSig = ""; paintSongs(); fail(e);
    });
  }
  // Dragging: the held row follows the finger and the rows around it slide aside with transforms.
  // Nothing is moved in the DOM until the finger lifts (moving the held row would make the browser drop the drag).
  function scroller(node) {
    for (let n = node.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  let drag = null;
  function place() {
    const d = drag, shift = d.sc0 - d.sc.scrollTop;          // how far the page has scrolled since the drag began
    const top = d.top0 + shift, dy = d.y - d.grab - top;      // held row's offset from its own slot
    d.li.style.transform = `translateY(${dy}px)`;
    const center = d.y - d.grab + d.h / 2;
    let to = 0;
    d.rows.forEach((r, j) => { if (j !== d.from && r.mid + shift < center) to++; });
    d.to = to;
    d.rows.forEach((r, j) => {
      if (j === d.from) return;
      const s = d.from < to && j > d.from && j <= to ? -d.h : d.from > to && j >= to && j < d.from ? d.h : 0;
      r.li.style.transform = s ? `translateY(${s}px)` : "";
    });
  }
  function tick() {
    if (!drag) return;
    const edge = 90, h = window.innerHeight, y = drag.y;
    const dy = y < edge ? -Math.ceil((edge - y) / 5) : y > h - edge ? Math.ceil((y - (h - edge)) / 5) : 0;
    if (dy) { drag.sc.scrollTop += dy; place(); }
    drag.raf = requestAnimationFrame(tick);
  }
  function endDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    cancelAnimationFrame(d.raf);
    sList.classList.add("no-anim");
    d.rows.forEach((r) => { r.li.style.transform = ""; });
    d.li.classList.remove("is-drag");
    root.classList.remove("is-dragging");
    if (d.to !== d.from) {
      const after = d.rows.filter((r, j) => j !== d.from)[d.to];
      sList.insertBefore(d.li, after ? after.li : null);
    }
    requestAnimationFrame(() => sList.classList.remove("no-anim"));
    commitOrder();
  }
  sList.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(".mu-grip");
    if (!grip || drag || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    const li = grip.closest(".mu-song");
    const rows = [...sList.children].map((x) => { const r = x.getBoundingClientRect(); return { li: x, mid: r.top + r.height / 2 }; });
    const from = rows.findIndex((r) => r.li === li), rect = li.getBoundingClientRect(), sc = scroller(sList);
    grip.setPointerCapture(e.pointerId);
    drag = { li, rows, from, to: from, y: e.clientY, grab: e.clientY - rect.top, top0: rect.top, h: rect.height, sc, sc0: sc.scrollTop, raf: 0 };
    li.classList.add("is-drag");
    root.classList.add("is-dragging");
    drag.raf = requestAnimationFrame(tick);
    place();
  });
  sList.addEventListener("pointermove", (e) => { if (drag) { drag.y = e.clientY; place(); } });
  sList.addEventListener("pointerup", endDrag);
  sList.addEventListener("pointercancel", endDrag);
  sList.addEventListener("lostpointercapture", endDrag);
  sList.addEventListener("contextmenu", (e) => { if (e.target.closest(".mu-grip")) e.preventDefault(); });
  // Keyboard: arrow keys on the handle move the song one place.
  sList.addEventListener("keydown", (e) => {
    const grip = e.target.closest && e.target.closest(".mu-grip");
    if (!grip || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const li = grip.closest(".mu-song"), up = e.key === "ArrowUp";
    const other = up ? li.previousElementSibling : li.nextElementSibling;
    if (!other) return;
    if (up) sList.insertBefore(li, other); else sList.insertBefore(other, li);
    grip.focus({ preventScroll: true });
    li.scrollIntoView({ block: "nearest" });
    commitOrder();
  });

  let songsSig = "";
  const sigOf = (m, ro) => [src, ro, m.title, m.sub, m.empty, m.canPlay, m.canEdit, m.rows.map((r) => r.key + r.name + r.sub + r.fav).join(",")].join("|");
  function paintSongs() {
    const m = src === "files" ? filesModel() : spModel();
    if (!m.canReorder) reorder = false;
    const ro = reorder && !!m.canReorder;
    const sig = sigOf(m, ro);
    if (sig === songsSig) return;
    songsSig = sig;
    sTitle.textContent = m.title;
    sSub.textContent = ro ? "Drag the handle to move songs" : m.sub;
    doneBtn.hidden = !ro;
    playAll.hidden = !m.canPlay || ro;
    playAll.setAttribute("aria-label", `Play ${m.title}`);
    sMenu.hidden = !m.canEdit || ro;
    sList.replaceChildren(...m.rows.map((r, i) => {
      const thumb = el("span", { className: "mu-thumb" });
      if (r.art) thumb.append(el("img", { src: r.art, alt: "", loading: "lazy" })); else thumb.innerHTML = I.noteS;
      const name = el("span", { className: "mu-iname" }, el("span", { className: "mu-eqm", innerHTML: "<i></i><i></i><i></i>" }), r.name);
      const sub = el("small", {}, ...(r.fav ? [el("span", { className: "mu-favm", innerHTML: I.heartS })] : []), r.sub);
      const main = el("button", { type: "button", className: "mu-srow", onclick: () => Promise.resolve(r.play()).catch(fail) }, thumb, el("span", { className: "tx" }, name, sub));
      let li;
      if (ro) {
        const grip = el("button", { type: "button", className: "mu-more mu-grip" });
        grip.innerHTML = I.grip;
        grip.setAttribute("aria-label", `Move ${r.name}. Drag, or use the up and down arrow keys.`);
        main.onclick = null; main.tabIndex = -1;
        li = el("li", { className: "mu-song" }, main, grip);
      } else {
        const more = el("button", { type: "button", className: "mu-more", onclick: () => r.menu() });
        more.innerHTML = I.more;
        more.setAttribute("aria-label", `More options for ${r.name}`);
        li = el("li", { className: "mu-song" }, main, more);
      }
      li.dataset.key = r.key;
      return li;
    }));
    sEmpty.hidden = !m.empty;
    sEmpty.replaceChildren(el("span", { textContent: m.empty || "" }), ...(m.action ? [el("button", { type: "button", className: "mu-retry", textContent: m.action.label, onclick: m.action.run })] : []));
    markNow();
  }
  // Highlights the playing song without rebuilding the list.
  function markNow() {
    const key = k.track && k.track.key;
    root.dataset.playing = String(k.playing);
    sList.querySelectorAll(".mu-song").forEach((li) => {
      const on = li.dataset.key === key;
      li.classList.toggle("is-now", on);
      const b = li.firstChild;
      if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
  }
  function paintHeart() {
    const show = src === "files" && !!fi.track;
    heartBtn.hidden = !show;
    if (!show) return;
    const fav = isFav(fi.track.key);
    heartBtn.innerHTML = fav ? I.heartOn : I.heart;
    heartBtn.setAttribute("aria-pressed", String(fav));
    heartBtn.setAttribute("aria-label", fav ? "Remove from Favorites" : "Add to Favorites");
  }
  heartBtn.addEventListener("click", () => fi.track && toggleFav(fi.track.key).catch(fail));

  // Playing from the list
  async function playView(startId) {
    const ts = viewTracks();
    if (!ts.length) return;
    files.unlock();
    queueIds = ts.map((t) => t.id);
    applyQueue();
    const id = startId || (fi.shuffle ? ts[Math.floor(Math.random() * ts.length)].id : ts[0].id);
    await files.playId(id);
  }
  async function playSpTrack(t, uri) {
    if (player) player.activateElement();
    setStatus("idle", `Starting ${t.name}…`);
    try {
      await ensureTarget();
      const c = spCache.get(uri);
      const body = /^spotify:(playlist|album):/.test(uri) ? { context_uri: uri, offset: { uri: t.uri } } : { uris: c.tracks.map((x) => x.uri).slice(0, 100), offset: { uri: t.uri } };
      await api("/me/player/play?device_id=" + encodeURIComponent(target.id), { method: "PUT", body: JSON.stringify(body) });
      refreshStatus();
      if (!isLocal()) pollSoon(900);
    } catch (e) { fail(e); }
  }
  playAll.addEventListener("click", () => {
    if (src === "files") { playView().catch(fail); return; }
    if (player) player.activateElement();
    const u = shownCtx();
    if (u) choose(items.find((x) => x.uri === u) || { uri: u, name: nameFor(u) });
  });

  function openPlaylist(it) {
    selected = it.uri;
    if (navigator.onLine) loadSpTracks(it.uri);
    closePanel();
    paintList(); paintSongs();
    scrollToSongs();
  }
  function openView(id) {
    view = id; reorder = false;
    try { localStorage.setItem("rt:view", view); } catch { /* storage blocked */ }
    closePanel();
    paintList(); paintSongs();
    scrollToSongs();
  }

  // Bottom sheet menu
  let sheetReturn = null;
  function openSheet(title, actions, keepReturn) {
    if (!keepReturn) sheetReturn = document.activeElement;
    sheetTitle.textContent = title;
    sheetBtns.replaceChildren(...actions.map((a) => {
      const b = el("button", { type: "button", className: "mu-sbtn" + (a.danger ? " danger" : ""),
        onclick: () => { closeSheet(false); Promise.resolve().then(a.run).catch(fail); } },
        el("span", { className: "mu-sic", innerHTML: a.icon || "" }), el("span", { textContent: a.label }));
      return b;
    }));
    sheet.hidden = false;
    sheetBtns.firstChild && sheetBtns.firstChild.focus();
  }
  function closeSheet(restore = true) {
    sheet.hidden = true;
    if (restore && sheetReturn && sheetReturn.focus) sheetReturn.focus({ preventScroll: true });
  }
  $(".mu-sback").addEventListener("click", () => closeSheet());
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

  function trackMenu(t) {
    const acts = [
      { label: isFav(t.id) ? "Remove from Favorites" : "Add to Favorites", icon: isFav(t.id) ? I.heartOn : I.heart, run: () => toggleFav(t.id) },
      { label: "Add to playlist…", icon: I.addList, run: () => playlistPicker(t) },
    ];
    const l = curList();
    if (l) acts.push({ label: `Remove from ${l.name}`, icon: I.x, run: () => removeFromList(l, t.id) });
    acts.push({ label: "Delete from app…", icon: I.trash, danger: true, run: () => remove(t) });
    openSheet(t.title, acts);
  }
  function playlistPicker(t) {
    openSheet("Add to playlist", [
      { label: "New playlist…", icon: I.plus, run: async () => { const l = await createList(); if (l) await addToList(l, t.id); } },
      ...lists.map((l) => ({ label: l.ids.includes(t.id) ? `${l.name} (added)` : l.name, icon: I.addList, run: () => addToList(l, t.id) })),
    ], true);
  }
  sMenu.addEventListener("click", () => {
    const l = curList();
    if (!l) { if (view === "fav") openSheet("Favorites", [{ label: "Reorder songs", icon: I.addList, run: startReorder }]); return; }
    openSheet(l.name, [
      { label: "Reorder songs", icon: I.addList, run: startReorder },
      { label: "Rename playlist", icon: I.pencil, run: () => renameList(l) },
      { label: "Delete playlist…", icon: I.trash, danger: true, run: () => dropList(l) },
    ]);
  });
  function startReorder() {
    if (viewTracks().length < 2) { toast("Add at least two songs to reorder"); return; }
    reorder = true; paintSongs();
  }
  function spTrackMenu(t) {
    openSheet(t.name, [
      { label: "Add to queue", icon: I.addList, run: async () => {
          await ensureTarget();
          await api(`/me/player/queue?uri=${encodeURIComponent(t.uri)}&device_id=${encodeURIComponent(target.id)}`, { method: "POST" });
          toast("Added to queue");
        } },
      { label: "Open in Spotify", icon: I.ext, run: () => window.open(spLink(t.uri), "_blank", "noopener") },
    ]);
  }

  // Favorites and playlists (stored on this device)
  async function toggleFav(id) {
    const before = favIds, on = !isFav(id);
    favIds = on ? [id, ...favIds] : favIds.filter((x) => x !== id);
    try { await saveList({ id: "fav", name: "Favorites", ids: favIds, created: 0 }); }
    catch (e) { favIds = before; paintSongs(); paintHeart(); throw e; }
    toast(on ? "Added to Favorites" : "Removed from Favorites");
    paintSongs(); paintHeart(); paintList();
  }
  async function createList() {
    const name = (prompt("Name your playlist", "") || "").trim().slice(0, 60);
    if (!name) return null;
    const l = { id: "pl" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, ids: [], created: Date.now() };
    await saveList(l);
    lists.push(l);
    paintList();
    return l;
  }
  async function addToList(l, id) {
    if (l.ids.includes(id)) { toast(`Already in ${l.name}`); return; }
    const next = { ...l, ids: [...l.ids, id] };
    await saveList(next);
    lists = lists.map((x) => (x.id === l.id ? next : x));
    toast(`Added to ${l.name}`);
    paintList(); paintSongs();
  }
  async function removeFromList(l, id) {
    const next = { ...l, ids: l.ids.filter((x) => x !== id) };
    await saveList(next);
    lists = lists.map((x) => (x.id === l.id ? next : x));
    toast(`Removed from ${l.name}`);
    paintList(); paintSongs();
  }
  async function renameList(l) {
    const name = (prompt("Rename playlist", l.name) || "").trim().slice(0, 60);
    if (!name || name === l.name) return;
    const next = { ...l, name };
    await saveList(next);
    lists = lists.map((x) => (x.id === l.id ? next : x));
    paintList(); paintSongs();
  }
  async function dropList(l) {
    if (!confirm(`Delete the playlist "${l.name}"? Your songs stay in the app.`)) return;
    await deleteList(l.id);
    lists = lists.filter((x) => x.id !== l.id);
    if (view === l.id) openView("all"); else { paintList(); paintSongs(); }
  }
  async function remove(t) {
    if (!confirm(`Remove "${t.title}" from the app? The original file on your device isn't deleted.`)) return;
    await removeTrack(t.id);
    revokeArt(t.id);
    lib = lib.filter((x) => x.id !== t.id);
    favIds = favIds.filter((x) => x !== t.id);
    lists = lists.map((l) => ({ ...l, ids: l.ids.filter((x) => x !== t.id) }));
    if (queueIds) queueIds = queueIds.filter((x) => x !== t.id);
    applyQueue();
    paintList(); paintSongs(); paintControls(); paintHeart(); refreshStatus();
  }

  // Settings > Music storage can wipe the library. Stop playback and empty every list.
  window.addEventListener("rt-music-cleared", () => {
    lib = []; lists = []; favIds = []; queueIds = null; reorder = false; view = "all";
    try { localStorage.removeItem("rt:view"); } catch { /* storage blocked */ }
    applyQueue();
    paintList(); paintSongs(); paintControls(); paintHeart(); refreshStatus();
    if (src === "files") paintTrack();
  });

  // ---- start -----------------------------------------------------------------------------------
  paintAll();
  Promise.all([listTracks(), listLists()]).then(([l, all]) => {
    lib = l;
    const fav = all.find((x) => x.id === "fav");
    favIds = fav ? fav.ids.filter((id) => libById(id)) : [];
    lists = all.filter((x) => x.id !== "fav");
    if (view !== "all" && view !== "fav" && !lists.some((x) => x.id === view)) view = "all";
    applyQueue();
    paintList(); paintSongs(); paintControls(); paintHeart(); refreshStatus();
    if (src === "files") paintTrack();
  });
  if (connected) {
    loadSdk();
    if (navigator.onLine) {
      loadPlaylists().catch(fail);
      loadDevices().catch(() => {});
      sdkDone.then(() => loadDevices().catch(() => {}).then(initTarget));
    }
  }
}
