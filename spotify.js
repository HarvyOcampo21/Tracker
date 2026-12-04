// Step 1: Spotify login (Authorization Code with PKCE). No client secret needed.
const CLIENT_ID = "fe0982f5b3e6463ea793504cf3d6a8cc";
const REDIRECT = location.origin + location.pathname; // must match the dashboard exactly
const SCOPES =
  "streaming user-read-email user-read-private user-library-read playlist-read-private user-read-playback-state user-modify-playback-state";
const KEY = "rt:spotify";

const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function login() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(64)));
  const state = b64(crypto.getRandomValues(new Uint8Array(16)));
  const challenge = b64(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  sessionStorage.setItem("sp:verifier", verifier);
  sessionStorage.setItem("sp:state", state);
  location.href =
    "https://accounts.spotify.com/authorize?" +
    new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: "code",
      redirect_uri: REDIRECT,
      scope: SCOPES,
      code_challenge_method: "S256",
      code_challenge: challenge,
      state,
    });
}

async function requestToken(params) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error);
  const old = read();
  const saved = {
    access: data.access_token,
    refresh: data.refresh_token || old?.refresh,
    expires: Date.now() + (data.expires_in - 60) * 1000,
  };
  localStorage.setItem(KEY, JSON.stringify(saved));
  return saved;
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

// Call once on page load: finishes the login after Spotify redirects back.
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  const expected = sessionStorage.getItem("sp:state");
  if (!expected || q.get("state") !== expected) return;
  sessionStorage.removeItem("sp:state");
  history.replaceState(null, "", REDIRECT);
  if (!q.get("code")) return; // login was cancelled
  await requestToken({
    grant_type: "authorization_code",
    code: q.get("code"),
    redirect_uri: REDIRECT,
    code_verifier: sessionStorage.getItem("sp:verifier"),
  });
}

// Returns a valid access token, or null if not connected.
export async function getToken() {
  let t = read();
  if (!t) return null;
  if (Date.now() > t.expires)
    t = await requestToken({
      grant_type: "refresh_token",
      refresh_token: t.refresh,
    });
  return t.access;
}
