// Music tab: one player UI for three sources.
//   1. Spotify in this browser (Web Playback SDK)
//   2. Spotify on another device you own (Spotify Connect, controlled through the Web API)
//   3. My Files: songs saved on this device that play offline (see library.js)
// Authentication lives in spotify.js and is reused as is.
import { getToken, login } from "./spotify.js";
import { listTracks, addFiles, removeTrack, createFilePlayer, artUrl, revokeArt } from "./library.js";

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
<input type="file" class="mu-file" accept="audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus" multiple hidden>`;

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
  const fileIn = $(".mu-file"), segBtns = [...root.querySelectorAll(".mu-seg button")];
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
  function refreshStatus() {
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
      artistEl.textContent = src === "files" ? (lib.length ? "Open Your Library to pick a song" : "Add songs from Your Library") : "Choose a playlist to start";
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
    Object.assign(o, data);
    if (o !== k) return;
    if (changed) paintTrack();
    sync();
  }
  function sync() {
    seek.max = k.dur || 1;
    durEl.textContent = fmt(k.dur);
    paintToggle(); paintModes(); paintControls(); paintList(); refreshStatus();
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
        await api(`/me/player/shuffle?state=${arg}&${q}`, { method: "PUT" });
        return remote && pollSoon(700);
      case "repeat":
        await api(`/me/player/repeat?state=${REPEAT[arg]}&${q}`, { method: "PUT" });
        return remote && pollSoon(700);
    }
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
  press(toggleBtn, () => (src === "files" ? files.toggle() : spCmd("toggle")));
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
    src = next;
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
    const sig = [src, navigator.onLine, listReady, items.length, selected, sp.ctx, lib.map((t) => t.id).join(","), fi.track && fi.track.key].join("|");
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
          { type: "button", className: "mu-item", onclick: () => choose(it) },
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
    closePanel(true);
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

  function paintLib() {
    const total = lib.reduce((n, t) => n + (t.size || 0), 0);
    const add = el("button", { type: "button", className: "mu-add", onclick: () => fileIn.click() }, el("span", { innerHTML: I.plus }), "Add songs");
    const head = el("div", { className: "mu-lhead" }, el("span", { textContent: lib.length ? `${lib.length} song${lib.length === 1 ? "" : "s"} · ${mb(total)}` : "No songs yet" }), add);
    const rows = lib.map((t) => {
      const thumb = el("span", { className: "mu-thumb" });
      const a = artUrl(t);
      if (a) thumb.append(el("img", { src: a, alt: "", loading: "lazy" })); else thumb.innerHTML = I.noteS;
      const b = el(
        "button",
        { type: "button", className: "mu-item", onclick: () => playLib(t) },
        thumb,
        el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: t.title }), el("small", { textContent: [t.artist || "Unknown artist", t.dur ? fmt(t.dur) : ""].filter(Boolean).join(" · ") })),
      );
      if (fi.track && fi.track.key === t.id) b.setAttribute("aria-current", "true");
      const del = el("button", { type: "button", className: "mu-del", onclick: () => remove(t).catch(fail) });
      del.innerHTML = I.x;
      del.setAttribute("aria-label", `Remove ${t.title}`);
      return el("div", { className: "mu-row" }, b, del);
    });
    const empty = lib.length ? [] : [el("p", { className: "mu-empty", textContent: "Add MP3, M4A or other audio files from this device. They're saved in the app and play offline." })];
    panel.replaceChildren(head, ...rows, ...empty);
  }
  async function playLib(t) {
    files.unlock();
    closePanel(true);
    files.setQueue(lib);
    try { await files.playId(t.id); } catch (e) { fail(e); }
  }
  async function remove(t) {
    if (!confirm(`Remove "${t.title}" from the app? The original file on your device isn't deleted.`)) return;
    await removeTrack(t.id);
    revokeArt(t.id);
    lib = lib.filter((x) => x.id !== t.id);
    files.setQueue(lib);
    paintList(); paintControls(); refreshStatus();
  }
  fileIn.addEventListener("change", async () => {
    const picked = [...fileIn.files];
    fileIn.value = "";
    if (!picked.length) return;
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch { /* ignore */ }
    try {
      const r = await addFiles(picked, (n, total) => setStatus("idle", `Adding songs… ${n} of ${total}`));
      lib = await listTracks();
      files.setQueue(lib);
      paintList(); paintControls();
      const bits = [`Added ${r.added} song${r.added === 1 ? "" : "s"}`];
      if (r.dupes) bits.push(`${r.dupes} already added`);
      if (r.failed) bits.push(`${r.failed} couldn't be read`);
      setStatus(r.added ? "ok" : "warn", bits.join(" · "));
    } catch (e) { fail(e); }
  });

  // ---- start -----------------------------------------------------------------------------------
  paintAll();
  listTracks().then((l) => { lib = l; files.setQueue(lib); paintList(); paintControls(); refreshStatus(); if (src === "files") paintTrack(); });
  if (connected) {
    loadSdk();
    if (navigator.onLine) {
      loadPlaylists().catch(fail);
      loadDevices().catch(() => {});
      sdkDone.then(() => loadDevices().catch(() => {}).then(initTarget));
    }
  }
}
