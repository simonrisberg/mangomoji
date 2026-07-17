// Spotify Web API helper — Authorization Code flow with PKCE (no backend needed).

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID
const REDIRECT_URI = 'http://127.0.0.1:5173/callback'
const SCOPES =
  'user-read-playback-state user-modify-playback-state user-read-currently-playing'

export const hasClientId = () => Boolean(CLIENT_ID)

// ---------- PKCE helpers ----------

function randomString(length) {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const values = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(values, (v) => chars[v % chars.length]).join('')
}

async function sha256base64url(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  )
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

// ---------- Auth ----------

export async function redirectToLogin() {
  const verifier = randomString(64)
  localStorage.setItem('spotify_verifier', verifier)
  const challenge = await sha256base64url(verifier)

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  })
  window.location.href = `https://accounts.spotify.com/authorize?${params}`
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  })
  if (!res.ok) throw new Error(`Token request failed (${res.status})`)
  const data = await res.json()
  localStorage.setItem('spotify_access_token', data.access_token)
  localStorage.setItem(
    'spotify_expires_at',
    String(Date.now() + data.expires_in * 1000)
  )
  if (data.refresh_token) {
    localStorage.setItem('spotify_refresh_token', data.refresh_token)
  }
  return data.access_token
}

export async function exchangeCodeForToken(code) {
  return tokenRequest({
    client_id: CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: localStorage.getItem('spotify_verifier'),
  })
}

export function isLoggedIn() {
  return Boolean(localStorage.getItem('spotify_refresh_token'))
}

export function logout() {
  for (const key of [
    'spotify_access_token',
    'spotify_refresh_token',
    'spotify_expires_at',
    'spotify_verifier',
  ]) {
    localStorage.removeItem(key)
  }
}

async function getAccessToken() {
  const expiresAt = Number(localStorage.getItem('spotify_expires_at') || 0)
  const token = localStorage.getItem('spotify_access_token')
  if (token && Date.now() < expiresAt - 60_000) return token

  const refreshToken = localStorage.getItem('spotify_refresh_token')
  if (!refreshToken) throw new Error('not_logged_in')
  return tokenRequest({
    client_id: CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  })
}

// ---------- API ----------

async function api(path, options = {}) {
  const token = await getAccessToken()
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  if (res.status === 204) return null
  if (!res.ok) {
    const error = new Error(`Spotify API error (${res.status})`)
    error.status = res.status
    throw error
  }
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

export async function getDevices() {
  const data = await api('/me/player/devices')
  return data?.devices ?? []
}

export async function searchTrackByGenre(genre) {
  // Development-mode apps are capped at limit=10 since the Feb 2026 API changes.
  const search = async (offset) => {
    const params = new URLSearchParams({
      q: `genre:"${genre}"`,
      type: 'track',
      limit: '10',
      offset: String(offset),
    })
    const data = await api(`/search?${params}`)
    return data?.tracks?.items ?? []
  }

  let tracks = await search(Math.floor(Math.random() * 50))
  if (!tracks.length) tracks = await search(0)
  if (!tracks.length) throw new Error(`No tracks found for genre "${genre}"`)
  return tracks[Math.floor(Math.random() * tracks.length)]
}

export async function playTrack(deviceId, trackUri) {
  await api(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify({ uris: [trackUri] }),
  })
}

export async function getNowPlaying() {
  const data = await api('/me/player/currently-playing')
  if (!data?.item) return null
  return {
    title: data.item.name,
    artists: data.item.artists.map((a) => a.name).join(', '),
    albumArt: data.item.album?.images?.[1]?.url ?? null,
    isPlaying: data.is_playing,
  }
}
