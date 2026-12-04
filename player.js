// Steps 2 and 3: in-browser Spotify player, playlists and liked songs.
import { getToken } from "./spotify.js";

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

export function initPlayer(root) {
  const status = el("p", { className: "hint", textContent: "Starting player…" });
  status.setAttribute("role", "status");
  const track = el("p", { textContent: "Nothing playing" });
  const fail = (err) => { status.textContent = err.message; };

  const control = (label, action) =>
    el("button", {
      type: "button", textContent: label, disabled: true,
      onclick: () => { player.activateElement(); action().catch(fail); },
    });
  const prev = control("⏮ Previous", () => player.previousTrack());
  const toggle = control("⏯ Play / Pause", () => player.togglePlay());
  const next = control("⏭ Next", () => player.nextTrack());

  const list = el("select", { disabled: true });
  list.setAttribute("aria-label", "Choose music");
  const play = control("Play selected", async () => {
    let body = { context_uri: list.value };
    if (list.value === "liked") {
      const liked = await api("/me/tracks?limit=50");
      body = { uris: liked.items.map((i) => i.track.uri) };
    }
    await api("/me/player/play?device_id=" + deviceId, { method: "PUT", body: JSON.stringify(body) });
    status.textContent = "";
  });

  const row = (...c) => el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;margin:8px 0" }, ...c);
  root.replaceChildren(track, row(prev, toggle, next), row(list, play), status);

  async function loadPlaylists() {
    list.replaceChildren(new Option("Liked Songs (latest 50)", "liked"));
    let path = "/me/playlists?limit=50";
    while (path) {
      const page = await api(path);
      page.items.filter(Boolean).forEach((p) => list.add(new Option(p.name, p.uri)));
      path = page.next && page.next.replace(API, "");
    }
  }

  window.onSpotifyWebPlaybackSDKReady = () => {
    player = new Spotify.Player({
      name: "Routine Tracker",
      getOAuthToken: (cb) => getToken().then(cb).catch(fail),
      volume: 0.5,
    });
    player.addListener("ready", ({ device_id }) => {
      deviceId = device_id;
      [prev, toggle, next, play, list].forEach((c) => (c.disabled = false));
      status.textContent = "Ready. Choose something to play.";
      loadPlaylists().catch(fail);
    });
    player.addListener("not_ready", () => { status.textContent = "Player went offline."; });
    player.addListener("player_state_changed", (state) => {
      const t = state?.track_window.current_track;
      track.textContent = t
        ? `${state.paused ? "Paused" : "Playing"}: ${t.name} by ${t.artists.map((a) => a.name).join(", ")}`
        : "Nothing playing";
    });
    ["initialization_error", "authentication_error", "account_error", "playback_error"].forEach((name) =>
      player.addListener(name, ({ message }) => { status.textContent = message; }),
    );
    player.connect();
  };
  document.head.append(el("script", { src: "https://sdk.scdn.co/spotify-player.js" }));
}
