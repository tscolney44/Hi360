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
  components/          Now Playing, mini player, nav, rows, cards, action sheets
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
  or the browser can't play it, the player falls back to the next quality.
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

Bit-perfect/USB DAC output, FLAC downloads, local device music (Android app, phase 2/3);
crossfade, skip silence and spatial audio (later phases); sync of favorites across devices.
