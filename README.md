# Hi360 (web app, phase 1)

Music streaming web app that reads your Google Sheet catalog through the read-only
Hi360 Apps Script API. Built with Vite + React + TypeScript. No backend of its own.

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # production build in dist/
```

The catalog URL is set in `src/config.ts` (default is your Hi360 API). To change it
without editing code, set `VITE_API_URL` (and optionally `VITE_LYRICS_BASE`) in the
build environment, for example in Vercel's project settings.

## Deploy

- **Vercel:** import the GitHub repo. Framework: Vite. Build command `npm run build`,
  output directory `dist`. No other settings are needed.
- **GitHub Actions:** `.github/workflows/web-build.yml` builds the app on every push
  and uploads `dist/` as an artifact. After the first `npm install`, commit the
  generated `package-lock.json`.

## How it is organised

```
src/
  config.ts            API + lyrics URLs
  data/                catalog API client, album/artist/genre index, search
  state/               catalog, player, library (favorites, playlists), downloads, settings
  audio/               AudioEngine interface, web engine (HTML audio + equalizer), quality picker
  lyrics/              LRCLIB client, LRC parser, on-device cache
  components/          Now Playing, player bar, sidebar, mini player, nav, rows, cards, action sheets
  screens/             Home, Explore, Search, Library, Album, Artist, Settings, Equalizer
```

Key ideas:

- **One catalog sync, then local.** The catalog is saved in IndexedDB. On start the app
  shows the saved copy at once, then asks the API whether anything changed.
- **Albums and artists are built in the app** from the Tracks tab (not from the sheet's
  formula tabs). The Artists tab only supplies image and bio.
- **`AudioEngine` interface.** The web player implements it today. Phase 2 adds a native
  Android implementation (bit-perfect, USB DAC, background playback) without touching the UI.
- **Quality picker.** Auto = FLAC 16-bit on Wi-Fi, AAC 256 on mobile data. If a file fails
  or the browser can't play it, the player falls back to the next quality. Tapping the quality
  label in Now Playing (or "Change audio quality" in the ⋯ menu) lets you pick the quality of the
  current song by hand; the next song goes back to the Settings choice.
- **Video / audio.** The Song | Video switch at the top of Now Playing, or "Convert to Video" /
  "Convert to Audio" in the ⋯ menu (disabled when the song has no Video URL in the sheet), switch
  between the two at the same timestamp. The video has no browser controls: it uses the same seek
  bar and buttons as the audio, and it is shown at its own aspect ratio. Tap the video for the
  full-screen button (phones follow the device orientation, desktops go landscape; key V on desktop).
  On Wi-Fi the current song's video is preloaded in the background (Settings → Preload music videos),
  and the next song's video starts loading shortly after a video starts. For the fastest start encode
  the videos with the MP4 "faststart" flag (`ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4`)
  and make sure the host answers Range requests.
- **Desktop layout** (window 900 px wide or more, which includes landscape tablets): sidebar,
  player bar at the bottom, two-column Now Playing (artwork left, lyrics / queue right), keyboard
  shortcuts (listed in Settings), right-click on a song for its menu, hover play buttons and
  carousel arrows. Narrower screens keep the phone layout with the bottom dock.
- **Video keeps playing in the mini player.** Closing Now Playing no longer switches to audio: the
  same video shows as a small thumbnail in the mini player (phones) or player bar (desktop) and keeps
  its position. On phones, when the page goes to the background the app hands over to the audio at the
  same position (browsers stop video there) and returns to the video when you come back.
- **Artist page.** Full-bleed artist photo with a page colour taken from it, name, shuffle / play /
  add-to-queue, latest release card, Top songs (swipe columns of four), Albums, Singles & EPs,
  Videos (tap to watch), Featured on, "Fans might also like" (artists that share genres) and About
  with the artist's bio and counts. "Show all" opens a grid for each section. The artist photo and
  bio come from the Artists tab of the sheet; without a photo the newest cover is used.
- **PWA.** `public/manifest.webmanifest` + `public/sw.js` make the site installable and keep the
  app shell available offline (audio, covers and the catalog API always use the network).
  Settings shows an Install button when the browser offers it. `vercel.json` stops the service
  worker and manifest from being cached by Vercel's CDN.
- **Lyrics** come from LRCLIB, one request at a time, cached on the device (including
  "not found" for 7 days), and preloaded for the current and next songs.
- **Covers:** `src/lib/covers.ts` is the single place that decides image sizes. Replace it
  when covers move to your own hosting.

## Sheet columns the app understands

Tracks: ID, Title, Artist, Featured Artists, Album, Album Artist, Cover Art URL, Track No,
Disc No, Year, Genre, Duration (sec), AAC 96 kbps URL, AAC 256 kbps URL, FLAC 16-bit (CD) URL,
FLAC 24-bit URL, Video URL, Date Added. Optional extras (no script change needed):
`Cover Thumb URL`, `Top Rank` (1 = top song of that artist).

## Not in the web app (by design)

Offline downloads and the Downloads folder, local device music, bit-perfect / USB DAC output
(all Android app only: the files live in the app's protected folder, which a website cannot read);
crossfade, skip silence and spatial audio (later phases); sync of favorites across devices.
Older web versions stored downloaded songs in the browser; the app clears them on first start.
