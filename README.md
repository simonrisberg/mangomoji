# 🥭 mangomoji

A single-page React app with a mango-gradient background and a grid of emojis.
Tap an emoji and mangomoji plays a random song in that genre through the
Spotify desktop app, showing the current song and artist on the page.

## How it works

- **Login** uses Spotify's Authorization Code flow with PKCE — no backend
  or client secret needed.
- **Playback** goes through the Spotify Web API to your desktop app. If the
  app isn't running, mangomoji tries to launch it via the `spotify:` URI
  scheme and waits for it to appear as a playback device.
- **Not installed / not logged in?** If no Spotify device shows up, the page
  prompts you to download Spotify or log into the app.
- **Now playing** is polled every 5 seconds and shown with album art.

> **Note:** Controlling playback via the Web API requires a **Spotify
> Premium** account (a Spotify limitation).

## Setup

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   and create an app:
   - **Redirect URI:** `http://127.0.0.1:5173/callback`
   - **API used:** Web API
2. Copy `.env.example` to `.env` and paste in your app's **Client ID**:

   ```
   VITE_SPOTIFY_CLIENT_ID=your_client_id_here
   ```

3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open **http://127.0.0.1:5173** (use `127.0.0.1`, not `localhost` — the
   Spotify redirect URI must match exactly), log in with Spotify, and tap
   an emoji.

## Emoji → genre map

🎸 Rock · 🤘 Metal · 🎷 Jazz · 🎻 Classical · 🔥 Hip-Hop · 🎧 Electronic ·
🤠 Country · 💃 Latin · 🕺 Disco · 🏝️ Reggae · 😢 Blues · ⭐ Pop
