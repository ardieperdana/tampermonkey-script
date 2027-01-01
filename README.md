# Tampermonkey Scripts

A personal userscript collection. Every script here has `@updateURL` /
`@downloadURL` pointing at the `main` branch, so Tampermonkey auto-updates from
this repo (as long as `@version` is bumped on every change). Every
GitHub-facing `@namespace` uses `https://github.com/ardieperdana`.

The full Indonesian notes live in [`z_readme.md`](z_readme.md) (named with a
`z_` prefix so it sorts to the bottom of the file list).

## Scripts

| File | Version | What it does |
|---|---|---|
| `4play.to-quick.user.js` | 9.1 | One-click unlock (API) + anti-adblock for 4play.to |
| `heavenlydistrict-quick.user.js` | 7.0 | One-click unlock (API) + auto-like + anti-adblock |
| `instmod-redirect.user.js` | 1.6 | Shows the real download links (Mediafire/Drive) inline on `instmod.com` without countdown/ads + one-click 🚀 panel grouped per APK version, with a loose-anchor fallback if the site layout changes |
| `subautoextract.user.js` | 1.5 | Extracts subtitles from Subsource/SubDL without ZIP |
| `twitterdomainguard.user.js` | 4.6 | Blocks "gocek" domains from X/Twitter |
| `videojumpguard.user.js` | 2.2 | **Combined**: video jump controls + redirect guard + HLS fallback (hls.js) in one script |
| `yt-ytmusic-premium.user.js` | 3.2 | Premium logo on YouTube & YouTube Music |

### Removed scripts (superseded by `videojumpguard`)

`universalvideojump.user.js` (last: 11.1) and `redirectguard.user.js`
(last: 2.1) were removed from this repo. Everything they did now lives in
`videojumpguard.user.js`:

- jump buttons, volume, 0.5x/1x/2x speed, ± menu, button size
- redirect guard with the same Firebase `adBlockDomains/` list
- the "ADS crossed out" button that registers the current site
- instant cross-tab sync of the guard list

If you still have them installed in Tampermonkey, delete/disable them in the
dashboard and keep only `videojumpguard.user.js` (otherwise two panels appear
on video pages). Old copies are still in git history if ever needed.

## Auto-update & notifications

There is no push server. Tampermonkey **polls** `@updateURL` on its own
(default every **24 hours**, from the internal
`scriptUpdateCheckPeriod = 86400000`) and only notifies you when the `@version`
on GitHub is higher than the installed one.

Requirements for other devices to get the notification:

1. The script was installed from the GitHub URL (not a local file or
   copy-paste). If it was installed manually the `@updateURL` is still stored —
   check the script's **Settings** tab and make sure the Update URL is
   `raw.githubusercontent.com/...`.
2. Set **Settings → Update Interval** lower on each device if you want faster
   updates (e.g. 1–6 hours).
3. Keep **Settings → Show update notification** enabled (it is by default).
4. Do not edit the script in the dashboard — Tampermonkey marks it as "local
   modifications" and disables auto-update for that script.
5. Bump the version in the repo on every commit (required — if `@version` is
   the same, Tampermonkey sees no update).

Manual check (no need to wait 24 hours):

- Tampermonkey icon → **Check for userscripts updates**, or
- Dashboard → click the script → **Trigger Update**, or
- open the raw `@downloadURL` and Install/Reinstall.

Note: changing `@namespace` on an already installed script may make
Tampermonkey offer the update as a new entry. If you end up with two entries
with the same name after updating, just delete the old one once.

## Fix log v8/v6/v1.x/v4/v9/v3.x

### `videojumpguard` → 2.2
- **HLS fallback (hls.js) for browsers without native HLS** — Firefox desktop,
  Firefox Android, desktop Chrome/Chromium. When a `<video>` (or its `<source>`)
  points at an `.m3u8`, the script loads hls.js (jsDelivr → unpkg → cdnjs
  fallback) and attaches it with `loadSource` + `attachMedia`, so `.m3u8`-only
  players (e.g. `xapd.online` `stream.php`) actually play instead of hanging at
  `readyState 0`.
- Browsers with real native HLS (Safari/iOS, Chrome Android) are left alone
  (`canPlayType('application/vnd.apple.mpegurl') === 'probably'`).
- Works for videos added later (iframes, SPA) via `loadstart`/`error` capture
  listeners, the 800 ms loop, and a `boot()` scan; one hls.js instance per
  video (`WeakMap`/`WeakSet` guard).
- New grants/connects: `@grant unsafeWindow`, `@connect cdn.jsdelivr.net`,
  `@connect unpkg.com`, `@connect cdnjs.cloudflare.com`.

### `videojumpguard` → 2.0
- **Instant cross-tab / cross-tab-device sync** of the guarded-site list.
  `GM_addValueChangeListener` now watches the shared cache (`dayAdBlockCache`)
  and, in local mode, the local list (`dayAdBlockDomains`). When another tab
  adds a site with the ADS button (or refreshes the Firebase list), every open
  tab re-evaluates `guarded`, installs/tears down guards and updates the ADS
  button color **without reload** and without waiting for the cache TTL.
- New `@grant GM_addValueChangeListener` (requires Tampermonkey 4.14+; older
  managers are detected and skipped safely).
- `applyListUpdate()` centralizes list updates; `addToGuardList()` now also
  writes the cache so other tabs get the new list immediately.
- List watcher is wired in `watchListChanges()` before the initial
  `refreshList({ force: true })`.

### `redirectguard` → 2.1 (deprecated)
- Same `GM_addValueChangeListener` cross-tab sync as `videojumpguard` 2.0
  (cache `dayAdBlockCache` + local `dayAdBlockDomains`).
- Kept for existing installs only — use `videojumpguard` instead.

### `universalvideojump` → 11.1 (deprecated)
- New `@grant GM_addValueChangeListener`.
- When adding a site (cloud or local mode) it also writes the shared cache
  (`dayAdBlockCache`) so `redirectguard` / `videojumpguard` in other tabs
  switch immediately via the value-change listener.
- Kept for existing installs only — use `videojumpguard` instead.

### `yt-ytmusic-premium` → 3.2
- Fixed the "double/stacked logo" on YouTube: the real logo SVG lives **inside
  `<ytd-logo>`**, not as a direct child of `#logo`, so the old selector
  (`#logo > svg`) matched nothing and the original 93×20 logo still showed on
  top of the 98×24 premium logo. Selectors now target
  `ytd-logo svg/img` + `#logo-container svg/img` (verified in headless
  Chromium against the live DOM: original logo `display: none`, only the
  premium logo remains).

### `instmod-redirect` → 1.4
- Added missing `@updateURL` / `@downloadURL` metadata so Tampermonkey can
  auto-update the script from this repo like the others.

### `instmod-redirect` → 1.3
- No redirect to `instamod.app` anymore (that page was slow to load) — link muncul langsung di halaman `instmod.com`.
- Fetches the `instamod.app` HTML with `GM_xmlhttpRequest` (CORS-free), parses `.app_l details`, strips the `do.fantastindents.com` ad segment from the comma-separated `href`, and renders the real Mediafire/Drive URLs into `#MirrorLinks` on the current page.
- Countdown (`generate`/`generate2`/`generate3`) and the 8s `_DL` cookie gate are never triggered.
- On `instamod.app` itself, the script still unlocks `.app_l` instantly (cookies `_DL`/`_DLo` + `onDL onDLo` body classes, `<details>` opened, href rewritten to the real link).

### `instmod-redirect` → 1.2
- No more countdown: `instmod.com` is redirected straight to `instamod.app` at `document-start`.
- On `instamod.app`: force-sets the `_DL` / `_DLo` cookies and adds the `onDL onDLo` body classes so `.app_l` is visible immediately.
- Every `.app_l a[href]` has its comma-separated href rewritten to the real target (ad segment `do.fantastindents.com` stripped) → Mediafire / Drive link.
- Opens all `<details>` and prints the real URL as copyable text under each link.

### `instmod-redirect` → 1.1
- Removed the junk `@match` for `raw.githubusercontent.com`.
- Apex `instmod.com` is now matched too (previously only `*.instmod.com`).
- Only the **hostname** is swapped; path/query/hash stay untouched.
- Loop guard: if the resulting URL equals the current URL, no redirect.

### `yt-ytmusic-premium` → 3.1
- The SVG is stored **once** (the light version is derived from the dark one).
  15.8 KB → 8.3 KB.
- YouTube uses **CSS-only** (hide the original logo + background), so it works
  for both `<img>` and `<svg>` logos and handles light/dark themes.
- YouTube Music no longer only runs on `load`: it is re-mounted via
  `yt-navigate-finish` + MutationObserver + retry, so it does not fail when
  the `<ytmusic-logo>` element does not exist yet at load time.

### `subautoextract` → 1.5
- `@namespace` unified to `https://github.com/ardieperdana`.
- Downloads use `GM_download` (chrome.downloads) → no longer hits the
  "automatic multiple downloads" block when there is more than one subtitle.
- Layered fallback: if `GM_download` fails → anchor. In Firefox `GM_download`
  often rejects `blob:` URLs from a content script, so this fallback matters.
- Fetching the ZIP: `fetch()` first; if CORS rejects it (subsource.net →
  api.subsource.net, subdl.com → dl.subdl.com are different origins), retry
  via `GM_xmlhttpRequest` (`@connect api.subsource.net`,
  `@connect dl.subdl.com`). Previously it was CORS-only fetch, so the whole
  feature could die without a fallback.
- JSZip: if the cdnjs `@require` fails, load the backup from unpkg.
- MutationObserver is throttled (250 ms), no longer running on every DOM
  mutation.
- `alert()` replaced with a toast (does not block the UI).
- File names are sanitized; `credentials` fixed for SubDL.

### `4play.to-quick` → 9.1
- **Fix: script skipped commenting and just copied preview links** (e.g.
  imagebam/telegram) when the thread was still `reply2see locked`. Post #1
  always contains links outside the gate, so `linksFrom()` returned 4 links
  from the preview block and the "already unlocked, skip comment" check
  passed → no comment was ever posted.
- `linksFrom()` now extracts only the `<div class="reply2see locked|unlocked">`
  block (nested divs balanced) and returns `[]` while it is still `locked`.
  No more fallback to the whole post HTML.
- `run()` now detects the lock explicitly (`reply2see locked`) → comments once,
  polls post #1 (10×, 500 ms) until the block becomes
  `reply2see unlocked`, then shows only the real collection link(s).
- API GET uses `cache: 'no-store'` so the re-read is never a cached `locked`
  response.
- `&amp;` in hrefs is decoded before showing/copying.
- UI/messages/panel unchanged from 9.0.

### `4play.to-quick` → 9.0
- No more UI clicking: unlocks straight through the `/api/posts` endpoint
  (comment once, then re-read the first post) → no reload, no scroll dance.
- Reads the hidden link from `contentHtml` of post #1, which the server only
  unlocks after your comment.
- Result panel shows every link with a copy button; first link is copied
  automatically.
- Skips posting when the thread is already unlocked.
- Ad-overlay nuking kept, still MutationObserver + debounce.

### `heavenlydistrict-quick` → 7.0
- No more UI clicking: unlocks through the Flarum API (comment once, like
  post #1 via `/api/posts/<id>/likes`, then re-read the first post).
- `bb-hide` gate detected in `contentHtml`, polled until it disappears.
- Result panel with every link + copy button; first link auto-copied.
- Already-unlocked threads are skipped (no comment, no like).
- `@match` widened to the whole site so the button follows SPA navigation.
- Ad-overlay nuking kept, still observer + debounce.

### `twitterdomainguard` → 4.4
- **Firebase is no longer wide open.** There are two modes:
  - `CFG.apiKey` empty → **local** storage (`GM_setValue`). No data leaves the
    device, and nobody can read your list.
  - `CFG.apiKey` filled → **anonymous auth** + `auth != null` rules (see
    `z_firebase-rules.json`).
- Domain matching uses exact/suffix matching, not free substring matching.
- The trap no longer false-positives: it checks `document.referrer` (must come
  from X or be empty), an 8-second window (down from 15), and it is one-shot.
- Marketplaces (Shopee/Tokped/TikTok/etc.) and `t.co`/`x.com` are in
  `NEVER_BLOCK` — they will never be blocked.
- `highlight()` only scans new nodes (300 ms debounce), not the whole timeline
  on every mutation.
- `alert()` replaced with a toast; the domain input accepts multiple values
  (comma/space/semicolon separated, deduplicated).
- **⬆ Paste list** button was removed in 4.6 — the list is cloud-backed now, so
  a manual import is no longer the way in.
### `twitterdomainguard` → 4.6
- New green **Unblock** button: removes every domain currently blocking a link
  on the page and restores the original `href` / `style` / `title` / `aria`.
  It only shows on pages that have at least one blocked link.
- Hooks `history.pushState` / `replaceState` / `popstate` so the button updates
  on SPA navigations, not just full loads.
- `removeDomain()` writes a `DELETE` to Firebase (or removes it from local
  storage in local mode).
- Removed: **⬆ Paste list** (manual import) and its `parseImport()`.
- `@connect` fixed to `test-36da0.firebaseio.com`. It used to point at
  `shitlink-517a6-...` (leftover from the old project) → `GM_xmlhttpRequest`
  to the new database would be blocked by Tampermonkey because the domain was
  not in `@connect`.

### `universalvideojump` → 9.3
- **The loop only runs when a video exists.** It used to run
  `setInterval(800)` on every site; now it is triggered by
  `play`/`loadedmetadata` events and stops by itself after 4 seconds without a
  video.
- `video.currentTime` is wrapped in `try/catch` → DRM video
  (Netflix/Disney+) no longer spams the console, just shows a toast.
- The useless `dispatchEvent(new Event('timeupdate'))` is gone.
- `position: relative` is only applied when the parent really is `static`, and
  it is restored when the controls are removed (the site layout does not
  change).
- Keyboard shortcuts do not hijack when `defaultPrevented` or when
  Ctrl/Alt/Meta is held.
- Notes are stored under **`videos/`**, separate from pure notes in `notes/`.
  Previously both kinds of data were mixed in one `notes/` node and the web app
  had to guess from the `type` field.
- Button mode (−5/+5, all, etc.) now persists across reloads.

### `videojumpguard` → 1.9
- **Sort A-Z/Z-A dihapus** dari menu ± (daftar balik ke urutan default script).
- **Blur background panel dihapus** (`backdrop-filter`): panel jadi flat transparan
  hitam 15%, render lebih ringan.
- Reset tetap: checklist semua + ukuran balik default.

### `videojumpguard` → 1.8
- **Menu ± sekarang full English** (label, tooltips, toast). "Tampilkan semua"
  diganti tombol **Reset** yang mengembalikan checklist semua, sort A-Z, dan
  ukuran tombol ke default.
- **Sort daftar tombol**: tombol `A-Z ↓` / `Z-A ↑` di header menu (disimpan per
  browser, key `jumpBtnSort`).
- **Menu tidak lagi menutupi panel**: saat menu terbuka, panel digeser ke kiri
  (`menu-open`), jadi tombol-tombol panel tetap kelihatan.
- **ADS flash**: kalau guard memblokir redirect iklan (window.open, `_blank`,
  navigasi, submit, meta refresh), badge "ads coret" kecil menyala di pojok
  tombol ADS selama 3 detik. Dari iframe dikirim lewat `postMessage` ke frame
  utama supaya badge muncul di panel.
- Test logika menu di `tools/test-vjg-menu.js` (sort, clamp ukuran, default vis).

### `videojumpguard` → 1.7
- Menu ±: tombol **"Tampilkan semua" dihapus**, diganti pengatur **ukuran tombol**
  (−/+ per 4px, rentang **30–70px**, default 44px). Ukuran ikut menyimpan per
  browser (`GM_setValue` key `jumpBtnSize`).
- Ukuran tombol jadi CSS variable `--jump-btn-size`; font tombol, ikon ADS, dan
  tombol speed menyesuaikan otomatis. Di mobile ukuran pilihan user tetap dipakai.

### `videojumpguard` → 1.6
- **Mode/switch ⇄ dihapus.** Semua tombol tampil di awal: `ADS | -30 -5 +5 +30 2x | ♫- ♫ ♫+ 1x`.
- **Menu ± baru** (klik ikon ± di pojok kanan atas panel): daftar centang per tombol
  (ADS, -30, -5, +5, +30, 2x, volume -, mute, volume +, speed). Baris yang semua
  tombolnya dimatikan ikut hilang. Ada tombol "Tampilkan semua" untuk reset.
- Pilihan tombol **disimpan per browser** (`GM_setValue` key `jumpBtnVis`), jadi tiap
  mesin/instalasi bisa beda susunan tombolnya tanpa mengubah script.

### `videojumpguard` → 1.5
- **Speed siklus kini hanya 3 nilai: 0.5 → 1 → 2** (0.75/1.25/1.5 dihapus).
- **Warna tombol speed**: 0.5x = merah, 1x = netral, 2x = hijau.
  Berlaku di mode Full (tombol speed) dan mode Standar (tombol 2x).

### `videojumpguard` → 1.4
- **Mode Standar tidak lagi menampilkan tombol ADS** — hanya `-30 -5 +5 +30 2x`.
- **Tombol 2x baru di mode Standar**: klik = toggle kecepatan 2x (menyala,
  diklik lagi mati, kecepatan balik ke normal); **tahan = 2x sementara**,
  lepas = balik ke kecepatan sebelum ditekan. Keluar dari mode Standar
  otomatis mematikan boost.
- Tombol ADS (gaya UJ lama) sekarang **hanya muncul di mode Full (mode 1)**.

### `videojumpguard` → 1.3
- **Tombol ADS pakai ikon SVG gaya `universalvideojump` lama**: teks "ADS"
  putih + garis coret merah, bukan lagi kotak kosong / teks biasa yang bisa
  kena gaya teks situs.
- **Mode Minimal (mode 2) tidak lagi menampilkan tombol ADS.**

### `videojumpguard` → 1.2
- **Panel kini jalan di semua frame, bukan cuma frame utama.** Situs seperti
  `viyde.com` menaruh `<video>` di iframe `.../v/...`, dan sekarang panel
  otomatis terpasang di frame yang benar-benar berisi `<video>`. Frame
  pembungkus tanpa video tetap tanpa panel (logika 1.1 masih berlaku).

### `videojumpguard` → 1.1
- **Panel no longer attached to `document.body`.** In 1.0 the panel appeared on
  every site with a body, including pages without any video, because `boot()`
  appended it unconditionally. Now the panel is only created and attached by
  `updatePosition()`, which returns early when `getActiveVideo()` is `null` —
  the exact same logic as `universalvideojump`.
- If the page has no `<video>` yet, a one-shot `MutationObserver` waits for the
  first one and then starts the loop. So a video that appears later still gets
  a panel; a page that never gets a video never gets one.

### `videojumpguard` → 1.0 (new)
One script replacing the pair `universalvideojump` + `redirectguard`. The old
two are **not deleted**, they can be disabled in the Tampermonkey dashboard.
- **Guard side:** `@match *://*/*`, `@run-at document-start`, active only when
  the hostname is in Firebase `adBlockDomains/` (or in `SEED_HOSTS` while the
  list cannot be read). Blocks `window.open`, `a[target=_blank]`, Navigation
  API redirects, outbound `meta refresh`, cross-origin form submits, and
  `timeupdate`/`ended` media events.
- **Fixed a real hole:** `ontimeupdate` / `onended` live on
  `HTMLElement.prototype` (GlobalEventHandlers), **not** on
  `HTMLMediaElement.prototype`. Patching the latter did nothing, so
  `video.ontimeupdate = fn` still fired on guarded sites. The script now walks
  the prototype chain to find the real descriptor and only swallows the setter
  for `VIDEO`/`AUDIO` nodes.
- **UI side** (top frame only; guard still runs in iframes):
  | Mode | Buttons |
  |---|---|
  | 0 Standar | `ADS` + `-30 -5 +5 +30` |
  | 1 Full | `ADS` + `-30 -5 +5 +30` + `♫- ♫ ♫+ 1x` |
  | 2 Minimal | `ADS` + `-5 +5` |
- **`ADS` button** is a monochrome crossed-out text label (no colored icon, to
  match the `♫` style). It turns **green and becomes unclickable** when the
  current host is already guarded.
- **Volume feedback:** every ♫ click shows `♫ 60%` in a toast for 2 s. The `♫`
  button doubles as mute toggle and gets a strikethrough while muted.
- **Speed:** cycles 0.5 / 0.75 / 1 / 1.25 / 1.5 / 2x, `preservesPitch` on, value
  persisted in `GM_setValue`. A `ratechange` listener re-applies the chosen rate
  if the site tries to reset it.
- **Position HUD:** any jump button shows `⏱ 02:15 / 45:30` for 2 s.
- Panel state (open/hidden) persists via `jumpHidden`.

### `universalvideojump` → 11.0
- **Notes feature removed entirely.** The ✎ button, the title/link prompts,
  `pushLocalNote` / `pushCloudNote`, the `SYNC` config and its
  `@connect daysignature.my.id` are gone. Notes live only in the notes web app
  (`/var/www/html/apps/notes`, MySQL).
- **New "ADS crossed out" button** (first button of the top row, inline SVG so
  it stays sharp at any size and on any theme). One click writes the current
  page's hostname to Firebase `adBlockDomains/`, which is the list
  `redirectguard` reads. Toast tells you if the site was already there.
- Keeps the jump buttons, volume, mode switch, drag, fullscreen re-attach and
  the lazy video loop from 9.3.

### `redirectguard` → 2.0
- **No more hardcoded `@match` per site.** It now runs on every site
  (`@match *://*/*`) but only activates when the hostname is in Firebase
  `adBlockDomains/`. Register sites with the "ADS crossed out" button in
  `universalvideojump`.
- The list is cached in `GM_setValue` (`dayAdBlockCache`, 1 h when the host is
  guarded / 5 min otherwise) so the decision can be made **synchronously** at
  `document-start`; a background Firebase refresh can switch the guard on or
  off afterwards.
- Every guard now checks the `guarded` flag at call time, so overridden
  `window.open`, the `addEventListener` patch and the rest are inert on sites
  that are not in the list.
- Mute set is dynamic (`nowMuted`): `timeupdate`/`ended` are only swallowed
  while the host is guarded, and the `on<event>` properties forward to the
  native getter/setter otherwise.
- `SEED_HOSTS` keeps `aaceimg.com` / `acezimg.com` / `slicedrive.my.id` /
  `slicedrive.cloud` guarded if the Firebase list cannot be read yet.
- Still blocks every foreign origin inside a guarded site; Back/Forward is
  untouched.
- Utility: `tools/seed-adblock.mjs` writes the existing guard list to Firebase.

### `redirectguard` → 1.2 (new)

The replacement for `aceimg no-redirect`, which only covered a single site.
Now one script for every player of the same family.

**1.2:** `@namespace` unified to `https://github.com/ardieperdana`; no
behavior change.

**1.1:** the domains turned out to rotate. The link `t.co/ITZFt5Jgnz` landed on
**`cdn2.acezimg.com`** (not `aaceimg.com`), with the same script content: a
`timeupdate` listener → `location.href` to `boodka.org/4/...` at seconds 8 and
40, then a popunder to `cardiaccrystaleternity.com` from there. That is why
`hosts` now uses the parent domains (`aaceimg.com`, `acezimg.com`) + apex and
wildcard `@match`, so every subdomain (`cdn`, `cdn2`, etc.) is covered
automatically.

- **Main guard: Navigation API.** `window.location` cannot be
  `defineProperty`-ed (its properties are *unforgeable*), so redirects are
  stopped through the `navigate` event + `preventDefault()` — this covers
  `location.href`, `assign()`, `replace()`, form submits, and timer redirects.
- **Media event muting** (`timeupdate`/`ended`) at the
  `HTMLMediaElement.prototype` level, including the
  `video.ontimeupdate = ...` path. This kills the "jump to Shopee at second 8"
  trigger.
- **`window.open` replaced with a stub** (no-op Proxy), so popunders do not
  open new tabs and `window.open(...).focus()` does not throw.
- **Backup layers:** outbound `<meta http-equiv="refresh">` is removed, and
  cross-origin form submits are cancelled.
- Only cross-origin is blocked; in-site navigation (e.g. the `hcdn` challenge
  reload, changing `?param`) still works. Back/Forward is not touched.
- Per-site `@match`, config in the `SITES` array. No `setInterval`, and no
  removing the page's `<script>` tags like the old version did.

Tested in Chromium against the real `t.co/ITZFt5Jgnz` link: the video plays to
second 15+ without redirecting, and the tab count stays 1. Also tested with
`muteMediaEvents: []` (muting off) — the redirect is still stopped by the
Navigation API.

**Honest note:** the Navigation API is Chromium-only. In Firefox/Safari a
redirect via `location.href` can still slip through; the only protection there
is media event muting + `window.open` (enough for the aaceimg pattern, not
necessarily for other sites). If you find a site that gets through, add a
`sites[].block` rule (ad path) or report the redirect pattern.

How to add a new site (without touching the code):

```js
// 1) header
// @match        *://cdn.newsite.com/*

// 2) in SITES
{ id: 'newsite', hosts: ['newsite.com'] },   // parent domain = all subdomains

// 3) bump @version
```

If the site has a JS progress bar and muting `timeupdate` breaks it, set
`muteMediaEvents: []` — redirects are still stopped by the Navigation API.

## Firebase setup (one project for everything)

Every tool uses **one** Firebase project, split by path:

| Path | Used by | Contents |
|---|---|---|
| `notes/` | notes web app (`/var/www/html/apps/notes`) | manual notes (`type: manual_note`) |
| `videos/` | `universalvideojump` + notes web app (Video tab) | video links (`type: tampermonkey_video`) |
| `blockedDomains/` | `twitterdomainguard` | blocked domain list |
| `adBlockDomains/` | `universalvideojump` (write) + `redirectguard` (read) | sites that `redirectguard` must guard |

Note: `test-36da0` is a Firebase **project ID** — permanent, it cannot be
renamed. What can be changed freely are the **path** names above (`notes/`,
`videos/`, `blockedDomains/`, `adBlockDomains/`), because those are just keys
inside the database.

Steps:

1. Create a new project (e.g. `day-tools`) → enable **Realtime Database**
   (region `asia-southeast1`) → save its URL:
   `https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app`
2. **Authentication → Sign-in method → Anonymous → Enable.**
3. **Project settings → General → Your apps → Add app → Web (`</>`)** →
   take the `apiKey` (`AIza...`) from the `firebaseConfig` snippet.
   *The Web API key only appears when an app is registered.*
4. **Realtime Database → Rules** → paste the contents of
   `z_firebase-rules.json` → Publish.
5. Fill `FIREBASE.apiKey` + `FIREBASE.dbUrl` in:
   - `twitterdomainguard.user.js`
   - `universalvideojump.user.js`
   - `app.js` in the notes web app (+ load `firebase-auth.js` and
     `signInAnonymously()` before reading the DB)

   **Status of this repo: already filled** for project `test-36da0`
   (`https://test-36da0.firebaseio.com`). A Firebase project ID cannot be
   renamed, so that name is permanent — renaming the project means creating a
   new project and migrating again.

6. Bump `@version` of both scripts → reinstall in Tampermonkey.

> The Firebase API key is **not a secret** (it is designed to ship in client
> code). The Rules protect the data. But because this script is public, anyone
> who installs it can anonymous-auth and write to the allowed paths. If that
> bothers you, use local mode (leave `apiKey` empty).

If you do not want the cloud at all: leave `apiKey`/`dbUrl` empty. Both scripts
run 100% locally (`GM_setValue`): `universalvideojump` writes the guard list to
`dayAdBlockDomains`, and `redirectguard` reads the same key — no data leaves the
device.

**Honest note:** because this userscript is public, the API key is public too.
With anonymous auth, anyone using this script can *still* write to the allowed
paths (with validated format + length limits). What is closed off: access
without auth, free scraping, and junk writes without auth. Total privacy is
only achieved when the rules are locked to `false` and all data is local.

## Migration from the old project

Backups & migration tools live in `~/backups/firebase/` (not part of the repo):

```bash
cd ~/backups/firebase

# 1. preview what will be uploaded (writes nothing)
node migrate.mjs --api-key "AIza..." \
  --db-url "https://xxx-default-rtdb.asia-southeast1.firebasedatabase.app" --dry-run

# 2. do it for real
node migrate.mjs --api-key "AIza..." \
  --db-url "https://xxx-default-rtdb.asia-southeast1.firebasedatabase.app"
```

Data sources:

- `notes-test-36da0-*.json` — backup of 36 notes from `test-36da0`
  (15 `tampermonkey_video`, 9 `manual_note`, 12 without `type`).
- `blockedDomains-export.json` — unused; the domain list starts empty and
  builds itself through the trap on X.

The migration script is idempotent: notes are checked by `timestamp|content`
so running it twice does not duplicate anything.

## `notes/` → `videos/` split

Manual notes and video links used to pile up in one `notes/` node, separated
only by a `type` field. They are now split into two paths, and the migration is
done by `db-split.mjs`:

```bash
cd ~/backups/firebase
node db-split.mjs --dry-run   # see the plan
node db-split.mjs             # run it
```

How it works: back up all of `notes/` first, then for every entry with
`type: tampermonkey_video` → `PUT videos/<same key>` → verify → only then
`DELETE notes/<key>`. If `videos/` is not allowed by the rules, the script
stops **without** deleting anything.

## Old project notes

The `shitlink-517a6` project (used by the old version of
`twitterdomainguard`) is no longer in use — its rules return 401, and the
script's `@connect` has moved to `test-36da0.firebaseio.com`. That project can
be deleted from the Firebase Console without affecting anything in this repo.

## Install

```bash
cd ~/userscripts && python3 -m http.server 8899 --bind 127.0.0.1
```

Open `http://127.0.0.1:8899/` in a browser, click a file, press **Install**.
