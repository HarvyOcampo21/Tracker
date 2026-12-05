// Spotify Web Playback SDK player and the Music tab UI.
// Authentication lives in spotify.js and is reused as is; this module only renders the player and sends commands.
import { getToken, login } from "./spotify.js";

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
  down: line('<path d="M6 9l6 6 6-6"/>', 18),
  up: line('<path d="M18 15l-6-6-6 6"/>', 20),
  shuffle: line('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>', 24),
  repeat: line('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>', 24),
  prev: solid('<path d="M6 5h2.5v14H6zM20 5v14L9.5 12z"/>', 28),
  next: solid('<path d="M15.5 5H18v14h-2.5zM4 5l10.5 7L4 19z"/>', 28),
  play: solid('<path d="M8 5v14l11-7z"/>', 32),
  pause: solid('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', 32),
  wave: line('<path d="M4 9v6M8 6v12M12 3v18M16 7v10M20 10v4"/>', 24),
  leaf: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 27C4 14 12 5 28 4c1 14-7 22-20 22z" fill="currentColor"/><path d="M5 27c5-8 11-14 18-18" fill="none" stroke-width="1.6" stroke-linecap="round" style="stroke:var(--acc)"/></svg>',
};

const TEMPLATE = `
<div class="mu-top">
  <button type="button" class="mu-round mu-back" aria-label="Back to Today">${I.back}</button>
  <h2 class="mu-title">${I.note}<span>Music</span></h2>
  <div class="mu-pl">
    <button type="button" class="mu-plbtn" aria-expanded="false" aria-controls="mu-panel" disabled><span>Your Playlists</span>${I.down}</button>
    <div class="mu-panel" id="mu-panel" hidden></div>
  </div>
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
    <p class="mu-dev"></p>
    <p class="mu-msg"></p>
    <button type="button" class="mu-re" hidden>Reconnect Spotify</button>
  </div>
</div>`;

const fmt = (ms) => {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const SPEED = 36; // vinyl degrees per second while playing (one turn every 10 s)
const TAU = 0.55; // seconds; how quickly the vinyl speeds up and winds down
const REPEAT = ["off", "context", "track"];
const REPEAT_LABEL = ["Repeat: off", "Repeat: playlist", "Repeat: this track"];

export function initPlayer(root, opts = {}) {
  root.innerHTML = TEMPLATE;
  const $ = (s) => root.querySelector(s);
  const vinyl = $(".mu-vinyl"), stage = $(".mu-stage");
  const plBtn = $(".mu-plbtn"), panel = $(".mu-panel");
  const titleEl = $(".mu-track"), artistEl = $(".mu-artist"), img = $(".mu-art img"), noArt = $(".mu-noart"), badge = $(".mu-badge");
  const seek = $(".mu-seek"), curEl = $(".mu-cur"), durEl = $(".mu-durt");
  const shuffleBtn = $(".mu-shuffle"), prevBtn = $(".mu-prev"), toggleBtn = $(".mu-toggle"), nextBtn = $(".mu-next"), repeatBtn = $(".mu-repeat"), one = $(".mu-one");
  const statusBox = $(".mu-status"), sbar = $(".mu-sbar"), stext = $(".mu-stext"), sdet = $(".mu-sdet"), devEl = $(".mu-dev"), msgEl = $(".mu-msg"), reBtn = $(".mu-re");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  let track = null, playing = false, pos = 0, dur = 0, stamp = 0;
  let shuffle = false, rep = 0, ctxUri = "", selected = "";
  let items = [], ready = false;
  let angle = 0, speed = 0, last = 0, raf = 0, visible = false, seeking = false;

  // ---- status ----------------------------------------------------------------------------------
  function setExpanded(open) {
    sbar.setAttribute("aria-expanded", String(open));
    sdet.hidden = !open;
  }
  function setStatus(kind, text, detail = "", relogin = false) {
    statusBox.dataset.kind = kind;
    stext.textContent = text;
    msgEl.textContent = detail;
    msgEl.hidden = !detail;
    reBtn.hidden = !relogin;
    if (detail || relogin) setExpanded(true);
  }
  const okStatus = () =>
    setStatus("ok", track ? (playing ? "Now playing on Spotify" : "Paused on Spotify") : "Connected to Spotify. Choose a playlist.");
  const fail = (err) => {
    const m = (err && err.message) || String(err);
    setStatus("err", m, "", /authentication|Spotify 401|invalid_grant|refresh/i.test(m));
  };
  sbar.addEventListener("click", () => setExpanded(sbar.getAttribute("aria-expanded") !== "true"));
  reBtn.addEventListener("click", () => login());

  // ---- painting --------------------------------------------------------------------------------
  const nowMs = () => (playing ? Math.min(dur || Infinity, pos + performance.now() - stamp) : pos);

  function paintTimes(ms) {
    const t = fmt(ms);
    if (curEl.textContent !== t) {
      curEl.textContent = t;
      seek.setAttribute("aria-valuetext", `${t} of ${fmt(dur)}`);
    }
    seek.style.setProperty("--p", (dur ? Math.min(100, (ms / dur) * 100) : 0) + "%");
  }

  function paintToggle() {
    toggleBtn.innerHTML = playing ? I.pause : I.play;
    toggleBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    stage.dataset.state = track ? (playing ? "playing" : "paused") : "idle";
    statusBox.dataset.playing = String(playing);
  }

  function paintModes() {
    shuffleBtn.setAttribute("aria-pressed", String(shuffle));
    shuffleBtn.setAttribute("aria-label", shuffle ? "Shuffle: on" : "Shuffle: off");
    repeatBtn.setAttribute("aria-pressed", String(rep > 0));
    repeatBtn.setAttribute("aria-label", REPEAT_LABEL[rep]);
    one.hidden = rep !== 2;
  }

  function paintTrack() {
    if (!track) {
      titleEl.textContent = "Nothing playing";
      artistEl.textContent = "Choose a playlist to start";
      img.hidden = true; img.removeAttribute("src"); noArt.hidden = false; badge.hidden = true;
      seek.disabled = true; seek.value = 0; durEl.textContent = "0:00";
      return;
    }
    titleEl.textContent = track.name;
    artistEl.textContent = track.artists.map((a) => a.name).join(", ");
    const imgs = track.album?.images || [];
    const art = imgs.reduce((b, i) => ((i.height || 0) > (b?.height || 0) ? i : b), imgs[0]);
    if (art?.url) {
      img.alt = `Album artwork for ${track.album.name}`;
      img.src = art.url; img.hidden = false; noArt.hidden = true;
    } else {
      img.hidden = true; noArt.hidden = false;
    }
    const id = (track.uri || "").split(":")[2];
    badge.href = id && track.uri.startsWith("spotify:track:") ? "https://open.spotify.com/track/" + id : "https://open.spotify.com";
    badge.hidden = false;
    seek.disabled = false;
  }
  img.addEventListener("error", () => { img.hidden = true; noArt.hidden = false; });

  // ---- vinyl + progress loop (runs only while visible and playing or still winding down) ------
  function frame(ts) {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000));
    last = ts;
    const target = playing && !reduce.matches ? SPEED : 0;
    speed += (target - speed) * (1 - Math.exp(-dt / TAU));
    if (target === 0 && speed < 0.15) speed = 0;
    angle = (angle + speed * dt) % 360;
    vinyl.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    if (!seeking) {
      const ms = nowMs();
      seek.value = Math.round(ms);
      paintTimes(ms);
    }
    if (visible && (playing || speed > 0)) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (raf || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) kick();
  }).observe(root);

  seek.addEventListener("input", () => { seeking = true; paintTimes(+seek.value); });
  seek.addEventListener("change", () => {
    const v = +seek.value;
    pos = v; stamp = performance.now(); seeking = false;
    paintTimes(v);
    player.seek(v).catch(fail);
    kick();
  });

  // ---- controls --------------------------------------------------------------------------------
  const press = (btn, action) =>
    btn.addEventListener("click", () => { player.activateElement(); Promise.resolve().then(action).catch(fail); });
  press(prevBtn, () => player.previousTrack());
  press(toggleBtn, () => player.togglePlay());
  press(nextBtn, () => player.nextTrack());

  press(shuffleBtn, async () => {
    const on = !shuffle;
    shuffle = on; paintModes();
    try { await api(`/me/player/shuffle?state=${on}&device_id=${deviceId}`, { method: "PUT" }); }
    catch (e) { shuffle = !on; paintModes(); throw e; }
  });
  press(repeatBtn, async () => {
    const before = rep;
    rep = (rep + 1) % 3; paintModes();
    try { await api(`/me/player/repeat?state=${REPEAT[rep]}&device_id=${deviceId}`, { method: "PUT" }); }
    catch (e) { rep = before; paintModes(); throw e; }
  });
  $(".mu-back").addEventListener("click", () => opts.onBack && opts.onBack());

  // ---- playlists -------------------------------------------------------------------------------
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

  function paintList() {
    if (!items.length) {
      panel.replaceChildren(el("p", { className: "mu-empty", textContent: ready ? "No playlists found." : "Loading playlists…" }));
      return;
    }
    panel.replaceChildren(
      ...items.map((it) => {
        const thumb = el("span", { className: "mu-thumb" });
        if (it.img) thumb.append(el("img", { src: it.img, alt: "", loading: "lazy" }));
        else thumb.innerHTML = it.uri === "liked" ? I.note : I.wave;
        const b = el(
          "button",
          { type: "button", className: "mu-item", onclick: () => choose(it) },
          thumb,
          el("span", { className: "tx" }, el("span", { className: "mu-iname", textContent: it.name }), el("small", { textContent: it.sub })),
        );
        const on = it.uri === selected || (ctxUri && it.uri === ctxUri);
        if (on) b.setAttribute("aria-current", "true");
        return b;
      }),
    );
  }

  async function choose(it) {
    player.activateElement();
    closePanel(true);
    setStatus("idle", `Starting ${it.name}…`);
    try {
      let body = { context_uri: it.uri };
      if (it.uri === "liked") {
        const liked = await api("/me/tracks?limit=50");
        if (!liked.items.length) throw new Error("No liked songs found.");
        body = { uris: liked.items.map((i) => i.track.uri) };
      }
      await api("/me/player/play?device_id=" + deviceId, { method: "PUT", body: JSON.stringify(body) });
      selected = it.uri;
      paintList();
      okStatus();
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
      paintList();
    }
  }

  // ---- Spotify Web Playback SDK ----------------------------------------------------------------
  window.onSpotifyWebPlaybackSDKReady = () => {
    player = new Spotify.Player({
      name: "Routine Tracker",
      getOAuthToken: (cb) => getToken().then(cb).catch(fail),
      volume: 0.5,
    });
    player.addListener("ready", ({ device_id }) => {
      deviceId = device_id;
      ready = true;
      [prevBtn, toggleBtn, nextBtn, shuffleBtn, repeatBtn, plBtn].forEach((c) => (c.disabled = false));
      devEl.textContent = "Device: Routine Tracker (this browser)";
      okStatus();
      loadPlaylists().catch(fail);
    });
    player.addListener("not_ready", () => { ready = false; setStatus("warn", "Player went offline."); });
    player.addListener("player_state_changed", (state) => {
      if (!state) {
        track = null; playing = false; dur = 0; pos = 0;
      } else {
        const t = state.track_window.current_track;
        const changed = (t && t.uri) !== (track && track.uri);
        track = t || null;
        playing = !state.paused;
        pos = state.position; dur = state.duration; stamp = performance.now();
        shuffle = !!state.shuffle; rep = state.repeat_mode || 0;
        ctxUri = state.context?.uri || "";
        seek.max = dur || 1;
        durEl.textContent = fmt(dur);
        if (changed) paintTrack();
      }
      if (!track) paintTrack();
      paintToggle(); paintModes(); paintList();
      if (ready) okStatus();
      kick();
    });
    player.addListener("authentication_error", ({ message }) => setStatus("err", message, "", true));
    player.addListener("initialization_error", ({ message }) =>
      setStatus("err", message, "Spotify's in-browser player runs on desktop browsers. It is not supported on iPhone or iPad browsers."));
    player.addListener("account_error", ({ message }) =>
      setStatus("err", message, "In-browser playback needs a Spotify Premium account."));
    player.addListener("playback_error", ({ message }) => setStatus("err", message));
    player.connect();
  };
  document.head.append(el("script", { src: "https://sdk.scdn.co/spotify-player.js" }));

  paintTrack(); paintToggle(); paintModes(); paintList();
}
