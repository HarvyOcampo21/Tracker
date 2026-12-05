// "My Files": songs the user adds from their own device. Stored in IndexedDB so they play offline.
// Independent of Spotify; nothing here touches spotify.js or the Spotify player.

// ---- storage -----------------------------------------------------------------------------------
const DB = "rt-music", ST = "tracks", LS = "lists";
let dbp;
const db = () =>
  (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(ST)) d.createObjectStore(ST, { keyPath: "id" });
      if (!d.objectStoreNames.contains(LS)) d.createObjectStore(LS, { keyPath: "id" }); // playlists + favorites
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const store = async (mode) => (await db()).transaction(ST, mode).objectStore(ST);
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

export async function listTracks() {
  try {
    const all = await wrap((await store("readonly")).getAll());
    return all.map(({ blob, ...meta }) => meta).sort((a, b) => a.added - b.added);
  } catch { return []; }
}
export async function getTrack(id) { return wrap((await store("readonly")).get(id)); }
export async function removeTrack(id) {
  const d = await db(), tx = d.transaction(ST, "readwrite");
  tx.objectStore(ST).delete(id);
  await done(tx);
  // A deleted song also leaves every playlist and Favorites.
  for (const l of await listLists()) if (l.ids.includes(id)) await saveList({ ...l, ids: l.ids.filter((x) => x !== id) });
}

// Playlists and Favorites. Favorites is a list with the fixed id "fav".
export async function listLists() {
  try { return (await wrap((await db()).transaction(LS).objectStore(LS).getAll())).sort((a, b) => (a.created || 0) - (b.created || 0)); }
  catch { return []; }
}
export async function saveList(list) {
  const d = await db(), tx = d.transaction(LS, "readwrite");
  tx.objectStore(LS).put(list);
  await done(tx);
}
export async function deleteList(id) {
  const d = await db(), tx = d.transaction(LS, "readwrite");
  tx.objectStore(LS).delete(id);
  await done(tx);
}
// Deletes every uploaded song, playlist and Favorites from this browser. Original files on the device are untouched.
export async function clearLibrary() {
  const d = await db(), tx = d.transaction([ST, LS], "readwrite");
  tx.objectStore(ST).clear();
  tx.objectStore(LS).clear();
  await done(tx);
  for (const id of [...arts.keys()]) revokeArt(id);
}
async function putTrack(rec) {
  const d = await db(), tx = d.transaction(ST, "readwrite");
  tx.objectStore(ST).put(rec);
  await done(tx);
}

// Artwork object URLs, created on demand and cached per track.
const arts = new Map();
export function artUrl(rec) {
  if (!rec || !rec.art) return "";
  if (!arts.has(rec.id)) arts.set(rec.id, URL.createObjectURL(rec.art));
  return arts.get(rec.id);
}
export function revokeArt(id) {
  if (arts.has(id)) { URL.revokeObjectURL(arts.get(id)); arts.delete(id); }
}

// ---- reading song info -------------------------------------------------------------------------
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|weba|mp4)$/i;
const isAudio = (f) => (f.type || "").startsWith("audio/") || AUDIO_EXT.test(f.name);

const ascii = (b, s, n) => String.fromCharCode(...b.subarray(s, s + n));
const be32 = (b, s) => ((b[s] << 24) | (b[s + 1] << 16) | (b[s + 2] << 8) | b[s + 3]) >>> 0;
const syncsafe = (b, s) => (b[s] << 21) | (b[s + 1] << 14) | (b[s + 2] << 7) | b[s + 3];

function decodeText(body) {
  if (!body.length) return "";
  const enc = body[0], data = body.subarray(1);
  const label = enc === 1 ? "utf-16" : enc === 2 ? "utf-16be" : enc === 3 ? "utf-8" : "windows-1252";
  let s = "";
  try { s = new TextDecoder(label).decode(data); } catch { s = ""; }
  return s.replace(/\0[\s\S]*$/, "").trim();
}

// Reads title, artist, album and cover art from an MP3's ID3v2 tag. Other formats fall back to the file name.
async function readTags(file) {
  const out = {};
  try {
    if (!/\.mp3$/i.test(file.name) && file.type !== "audio/mpeg") return out;
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (ascii(head, 0, 3) !== "ID3" || head[3] < 3) return out;
    const ver = head[3], size = syncsafe(head, 6);
    const buf = new Uint8Array(await file.slice(10, 10 + Math.min(size, 8e6)).arrayBuffer());
    let p = 0;
    if (head[5] & 0x40) p = ver === 4 ? syncsafe(buf, 0) : be32(buf, 0) + 4;
    while (p + 10 <= buf.length) {
      const id = ascii(buf, p, 4);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const len = ver === 4 ? syncsafe(buf, p + 4) : be32(buf, p + 4);
      const body = buf.subarray(p + 10, p + 10 + len);
      p += 10 + len;
      if (!len) continue;
      if (id === "TIT2") out.title = decodeText(body);
      else if (id === "TPE1") out.artist = decodeText(body);
      else if (id === "TALB") out.album = decodeText(body);
      else if (id === "APIC" && !out.art) {
        const enc = body[0];
        let q = 1;
        while (q < body.length && body[q] !== 0) q++;
        let mime = ascii(body, 1, q - 1).toLowerCase();
        q += 2; // end of mime, picture type
        if (enc === 1 || enc === 2) { while (q + 1 < body.length && !(body[q] === 0 && body[q + 1] === 0)) q += 2; q += 2; }
        else { while (q < body.length && body[q] !== 0) q++; q += 1; }
        if (q < body.length) {
          if (!mime.includes("/")) mime = mime === "png" ? "image/png" : "image/jpeg";
          out.art = new Blob([body.slice(q)], { type: mime });
        }
      }
    }
  } catch { /* unreadable tag: use the file name */ }
  return out;
}

function fromName(name) {
  const base = name.replace(/\.[^.]+$/, "").replace(/_/g, " ").trim();
  const m = base.match(/^(.+?)\s+-\s+(.+)$/);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: "", title: base };
}

// Resolves to the length in ms, or null if the browser cannot play the file.
function duration(file) {
  return new Promise((res) => {
    const u = URL.createObjectURL(file), a = new Audio();
    let finished = false;
    const end = (v) => { if (finished) return; finished = true; URL.revokeObjectURL(u); a.removeAttribute("src"); res(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => end(isFinite(a.duration) ? Math.round(a.duration * 1000) : 0);
    a.onerror = () => end(null);
    setTimeout(() => end(0), 8000);
    a.src = u;
  });
}

export async function addFiles(files, onProgress) {
  const res = { added: 0, dupes: 0, failed: 0, ids: [] }; // ids: every song from this pick that is now in the library, new or already there
  const existing = await listTracks();
  const list = [...files];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    onProgress && onProgress(i + 1, list.length);
    if (!isAudio(f)) { res.failed++; continue; }
    const dup = existing.find((t) => t.file === f.name && t.size === f.size);
    if (dup) { res.dupes++; res.ids.push(dup.id); continue; }
    const dur = await duration(f);
    if (dur === null) { res.failed++; continue; }
    const tags = await readTags(f), guess = fromName(f.name);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await putTrack({
      id,
      file: f.name,
      title: tags.title || guess.title,
      artist: tags.artist || guess.artist,
      album: tags.album || "",
      dur,
      size: f.size,
      type: f.type,
      blob: f,
      art: tags.art || null,
      added: Date.now() + i,
    });
    res.added++;
    res.ids.push(id);
  }
  return res;
}

// ---- playback engine ---------------------------------------------------------------------------
// One <audio> element plus a queue. Also drives the lock-screen and Bluetooth controls (Media Session).
function silence() {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}

export function createFilePlayer(onChange, onError) {
  const a = new Audio();
  a.preload = "auto";
  a.setAttribute("playsinline", "");
  let queue = [], idx = -1, shuffle = false, rep = 0, url = "", playing = false, switching = false, unlocked = false, token = 0, sil = "";
  const hist = [];

  const snapshot = () => ({
    track: queue[idx] || null,
    playing,
    shuffle,
    rep,
    dur: a.duration && isFinite(a.duration) ? a.duration * 1000 : queue[idx]?.dur || 0,
  });
  const emit = () => onChange(snapshot());
  const fail = (e) => onError && onError(e);

  function session() {
    if (!("mediaSession" in navigator)) return;
    const t = queue[idx];
    if (!t) return;
    try {
      const art = artUrl(t);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title, artist: t.artist || "My Files", album: t.album || "",
        artwork: art ? [{ src: art, sizes: "512x512", type: t.art?.type || "image/jpeg" }] : [],
      });
    } catch { /* ignore */ }
  }
  function handlers() {
    if (!("mediaSession" in navigator)) return;
    const set = (n, f) => { try { navigator.mediaSession.setActionHandler(n, f); } catch { /* unsupported */ } };
    set("play", () => api.toggle(true));
    set("pause", () => api.pause());
    set("previoustrack", () => api.prev());
    set("nexttrack", () => api.next());
    set("seekto", (d) => d.seekTime != null && api.seek(d.seekTime * 1000));
    set("seekbackward", (d) => api.seek(Math.max(0, a.currentTime - (d.seekOffset || 10)) * 1000));
    set("seekforward", (d) => api.seek((a.currentTime + (d.seekOffset || 10)) * 1000));
  }
  let lastPos = 0;
  function position() {
    if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState || !isFinite(a.duration)) return;
    const now = Date.now();
    if (now - lastPos < 1000) return;
    lastPos = now;
    try { navigator.mediaSession.setPositionState({ duration: a.duration, playbackRate: a.playbackRate, position: Math.min(a.currentTime, a.duration) }); } catch { /* ignore */ }
  }

  async function load(i, autoplay = true) {
    const me = ++token, rec = queue[i];
    if (!rec) return;
    idx = i;
    switching = true;
    const full = await getTrack(rec.id);
    if (me !== token) return;
    if (!full) { switching = false; fail(new Error("That song is no longer stored on this device.")); return; }
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(full.blob);
    a.src = url;
    emit();
    session();
    handlers();
    if (autoplay) {
      try { await a.play(); }
      catch (e) {
        switching = false; playing = false; emit();
        if (e && e.name !== "AbortError") fail(e.name === "NotAllowedError" ? new Error("Tap play to start the song.") : e);
        return;
      }
    }
    switching = false;
    emit();
  }

  const quiet = () => sil && a.src === sil; // the silent unlock clip must not trigger player events
  a.addEventListener("play", () => { if (quiet()) return; playing = true; if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing"; emit(); });
  a.addEventListener("pause", () => {
    if (switching || a.ended || quiet()) return;
    playing = false;
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
    emit();
  });
  a.addEventListener("loadedmetadata", emit);
  a.addEventListener("durationchange", emit);
  a.addEventListener("timeupdate", position);
  a.addEventListener("ended", () => { if (!quiet() && idx >= 0) api.next(true); });
  a.addEventListener("error", () => { if (a.src && !quiet() && idx >= 0) fail(new Error("This file can't be played on this device.")); });

  const api = {
    // Call from inside a tap or click so iPhone allows later playback.
    unlock() {
      if (unlocked) return;
      unlocked = true;
      try { sil = silence(); a.src = sil; a.play().catch(() => {}); } catch { /* ignore */ }
    },
    setQueue(q) {
      const cur = queue[idx]?.id;
      queue = q.slice();
      hist.length = 0;
      const i = cur ? queue.findIndex((t) => t.id === cur) : -1;
      if (i >= 0) idx = i;
      else if (cur) {
        token++; switching = false;
        a.pause(); a.removeAttribute("src"); a.load();
        if (url) { URL.revokeObjectURL(url); url = ""; }
        idx = -1; playing = false;
        emit();
      }
    },
    async playId(id) {
      const i = queue.findIndex((t) => t.id === id);
      if (i < 0) return;
      hist.length = 0;
      await load(i);
    },
    async toggle(forcePlay) {
      if (idx < 0) { if (queue.length) await load(0); return; }
      if (a.paused || forcePlay) { try { await a.play(); } catch (e) { fail(e); } }
      else a.pause();
    },
    pause() { if (!a.paused) a.pause(); },
    async next(auto = false) {
      if (!queue.length) return;
      if (auto && rep === 2 && idx >= 0) { a.currentTime = 0; try { await a.play(); } catch (e) { fail(e); } return; }
      let n;
      if (shuffle && queue.length > 1) {
        do n = Math.floor(Math.random() * queue.length); while (n === idx);
        if (idx >= 0) hist.push(idx);
      } else {
        n = idx + 1;
        if (n >= queue.length) {
          if (auto && rep !== 1) { a.pause(); a.currentTime = 0; playing = false; emit(); return; }
          n = 0;
        }
        if (idx >= 0) hist.push(idx);
      }
      await load(n);
    },
    async prev() {
      if (!queue.length) return;
      if (idx >= 0 && (a.currentTime > 3 || (!hist.length && idx === 0))) { a.currentTime = 0; return; }
      const p = hist.length ? hist.pop() : idx - 1;
      await load(p < 0 ? queue.length - 1 : p);
    },
    seek(ms) { if (idx >= 0) { a.currentTime = Math.max(0, ms / 1000); position(); } },
    setShuffle(on) { shuffle = !!on; emit(); },
    setRepeat(r) { rep = r; emit(); },
    position: () => (idx >= 0 ? a.currentTime * 1000 : 0),
    snapshot,
  };
  return api;
}
