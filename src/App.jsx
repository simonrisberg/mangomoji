import { useCallback, useEffect, useRef, useState } from 'react'
import {
  exchangeCodeForToken,
  getDevices,
  getNowPlaying,
  hasClientId,
  isLoggedIn,
  logout,
  playTrack,
  redirectToLogin,
  searchTrackByGenre,
} from './spotify'
import './App.css'

const EMOJI_GENRES = [
  { emoji: '🎸', genre: 'rock', label: 'Rock' },
  { emoji: '🤘', genre: 'metal', label: 'Metal' },
  { emoji: '🎷', genre: 'jazz', label: 'Jazz' },
  { emoji: '🎻', genre: 'classical', label: 'Classical' },
  { emoji: '🔥', genre: 'hip-hop', label: 'Hip-Hop' },
  { emoji: '🎧', genre: 'electronic', label: 'Electronic' },
  { emoji: '🤠', genre: 'country', label: 'Country' },
  { emoji: '💃', genre: 'latin', label: 'Latin' },
  { emoji: '🕺', genre: 'disco', label: 'Disco' },
  { emoji: '🏝️', genre: 'reggae', label: 'Reggae' },
  { emoji: '😢', genre: 'blues', label: 'Blues' },
  { emoji: '⭐', genre: 'pop', label: 'Pop' },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function App() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn())
  const [status, setStatus] = useState(null) // { kind: 'info' | 'error', text, showDownload }
  const [busyGenre, setBusyGenre] = useState(null)
  const [nowPlaying, setNowPlaying] = useState(null)
  const pollRef = useRef(null)

  // Handle the OAuth redirect back from Spotify.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    if (window.location.pathname === '/callback' && code) {
      exchangeCodeForToken(code)
        .then(() => setLoggedIn(true))
        .catch(() =>
          setStatus({ kind: 'error', text: 'Spotify login failed. Try again.' })
        )
        .finally(() => window.history.replaceState({}, '', '/'))
    } else if (params.get('error')) {
      setStatus({ kind: 'error', text: 'Spotify login was cancelled.' })
      window.history.replaceState({}, '', '/')
    }
  }, [])

  // Poll what's currently playing.
  useEffect(() => {
    if (!loggedIn) return
    const poll = async () => {
      try {
        setNowPlaying(await getNowPlaying())
      } catch {
        // token expired or network hiccup — keep last known state
      }
    }
    poll()
    pollRef.current = setInterval(poll, 5000)
    return () => clearInterval(pollRef.current)
  }, [loggedIn])

  // Find the Spotify desktop app. If it isn't running, try to launch it via
  // the spotify: URI scheme and wait for it to show up as a device.
  const findDevice = useCallback(async () => {
    let devices = await getDevices()
    let device =
      devices.find((d) => d.type === 'Computer') ?? devices[0] ?? null
    if (device) return device

    setStatus({ kind: 'info', text: 'Opening the Spotify app…' })
    window.location.href = 'spotify:'

    for (let i = 0; i < 10; i++) {
      await sleep(1500)
      devices = await getDevices()
      device = devices.find((d) => d.type === 'Computer') ?? devices[0] ?? null
      if (device) return device
    }
    return null
  }, [])

  const handleEmojiClick = async ({ emoji, genre, label }) => {
    if (!loggedIn) {
      await redirectToLogin()
      return
    }
    setBusyGenre(genre)
    setStatus({ kind: 'info', text: `Finding some ${label.toLowerCase()}…` })
    try {
      const device = await findDevice()
      if (!device) {
        setStatus({
          kind: 'error',
          showDownload: true,
          text: `Couldn't find the Spotify app on this computer. If it's installed, open it and make sure you're logged in — otherwise download it below.`,
        })
        return
      }
      const track = await searchTrackByGenre(genre)
      await playTrack(device.id, track.uri)
      setStatus({
        kind: 'info',
        text: `${emoji} Playing ${label.toLowerCase()} on ${device.name}`,
      })
      await sleep(1000)
      setNowPlaying(await getNowPlaying())
    } catch (err) {
      if (err.message === 'not_logged_in' || err.status === 401) {
        logout()
        setLoggedIn(false)
        setStatus({
          kind: 'error',
          text: 'Your Spotify session expired. Please log in again.',
        })
      } else if (err.status === 403) {
        setStatus({
          kind: 'error',
          text: 'Spotify Premium is required to control playback from here.',
        })
      } else if (err.status === 404) {
        setStatus({
          kind: 'error',
          showDownload: true,
          text: 'Spotify app not reachable. Open it, log in, and try again.',
        })
      } else {
        setStatus({ kind: 'error', text: err.message })
      }
    } finally {
      setBusyGenre(null)
    }
  }

  if (!hasClientId()) {
    return (
      <div className="page">
        <div className="card setup">
          <h1>🥭 mangomoji</h1>
          <p>
            Missing Spotify credentials. Create an app at{' '}
            <a
              href="https://developer.spotify.com/dashboard"
              target="_blank"
              rel="noreferrer"
            >
              developer.spotify.com/dashboard
            </a>{' '}
            with redirect URI <code>http://127.0.0.1:5173/callback</code>, then
            put your client ID in <code>.env</code>:
          </p>
          <pre>VITE_SPOTIFY_CLIENT_ID=your_client_id</pre>
          <p>Restart the dev server and reload this page.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <header>
        <h1>🥭 mangomoji</h1>
        <p className="tagline">Tap an emoji, get a song.</p>
      </header>

      {!loggedIn && (
        <button className="login-btn" onClick={redirectToLogin}>
          Log in with Spotify
        </button>
      )}

      <div className="emoji-grid">
        {EMOJI_GENRES.map((item) => (
          <button
            key={item.genre}
            className={`emoji-btn ${busyGenre === item.genre ? 'busy' : ''}`}
            onClick={() => handleEmojiClick(item)}
            disabled={busyGenre !== null}
            title={item.label}
            aria-label={`Play ${item.label}`}
          >
            <span className="emoji">{item.emoji}</span>
            <span className="genre-label">{item.label}</span>
          </button>
        ))}
      </div>

      {status && (
        <div className={`card status ${status.kind}`}>
          <p>{status.text}</p>
          {status.showDownload && (
            <a
              className="download-btn"
              href="https://www.spotify.com/download"
              target="_blank"
              rel="noreferrer"
            >
              Download Spotify
            </a>
          )}
        </div>
      )}

      {nowPlaying && (
        <div className="card now-playing">
          {nowPlaying.albumArt && (
            <img src={nowPlaying.albumArt} alt="Album cover" />
          )}
          <div>
            <span className="np-label">
              {nowPlaying.isPlaying ? 'Now playing' : 'Paused'}
            </span>
            <strong>{nowPlaying.title}</strong>
            <span className="np-artist">{nowPlaying.artists}</span>
          </div>
        </div>
      )}

      {loggedIn && (
        <button
          className="logout-btn"
          onClick={() => {
            logout()
            setLoggedIn(false)
            setNowPlaying(null)
            setStatus(null)
          }}
        >
          Log out
        </button>
      )}
    </div>
  )
}
