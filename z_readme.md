# Tampermonkey Scripts

> Catatan lengkap versi Bahasa Indonesia. File ini sengaja diberi prefix `z_`
> supaya muncul paling bawah di daftar file GitHub. Versi Inggrisnya ada di
> `README.md`.

Kumpulan userscript pribadi. Semua script di repo ini punya `@updateURL` /
`@downloadURL` yang menunjuk ke branch `main`, jadi Tampermonkey akan
auto-update dari sini (asalkan `@version` dinaikkan setiap ada perubahan).
Semua `@namespace` yang menunjuk GitHub memakai `https://github.com/ardieperdana`.

## Daftar script

| File | Versi | Fungsi |
|---|---|---|
| `4play.to-quick.user.js` | 9.1 | Unlock sekali klik (API) + anti-adblock untuk 4play.to |
| `heavenlydistrict-quick.user.js` | 7.0 | Unlock sekali klik (API) + auto-like + anti-adblock |
| `instmod-redirect.user.js` | 1.6 | Menampilkan link download asli (Mediafire/Drive) langsung di `instmod.com` tanpa countdown/iklan + tombol 🚀 panel hasil |
| `subautoextract.user.js` | 1.5 | Ekstrak subtitle dari Subsource/SubDL tanpa ZIP |
| `twitterdomainguard.user.js` | 4.6 | Blokir domain "gocek" dari X/Twitter |
| `videojumpguard.user.js` | 2.2 | **Gabungan**: kontrol jump video + redirect guard + HLS fallback (hls.js) dalam satu script |
| `yt-ytmusic-premium.user.js` | 3.2 | Logo premium di YouTube & YouTube Music |

### Script yang sudah dihapus (digantikan `videojumpguard`)

`universalvideojump.user.js` (terakhir: 11.1) dan `redirectguard.user.js`
(terakhir: 2.1) sudah dihapus dari repo ini. Semua fiturnya sekarang ada di
`videojumpguard.user.js`:

- tombol lompat, volume, speed 0.5x/1x/2x, menu ±, ukuran tombol
- redirect guard dengan daftar Firebase `adBlockDomains/` yang sama
- tombol "ADS dicoret" untuk mendaftarkan situs yang sedang dibuka
- sinkron daftar guard instan antar-tab

Kalau masih terpasang di Tampermonkey, hapus/nonaktifkan keduanya di dashboard
dan pakai `videojumpguard.user.js` saja (kalau tidak, panel muncul dobel di
halaman video). Salinan lama tetap ada di riwayat git kalau suatu saat perlu.

## Auto-update & notifikasi

Tidak ada server push. Tampermonkey **mengecek sendiri** ke `@updateURL` secara
berkala (default tiap **24 jam**, dari setting internal
`scriptUpdateCheckPeriod = 86400000`) dan baru kasih notifikasi kalau `@version`
di GitHub lebih tinggi dari yang terpasang.

Syarat supaya device lain ikut dapat notifikasi:

1. Script dipasang dari URL GitHub (bukan file lokal / copy-paste).
   Kalau dipasang manual, `@updateURL` tetap tersimpan kok — cek di tab
   **Settings** script, pastikan Update URL-nya `raw.githubusercontent.com/...`.
2. **Settings → Update Interval** diset lebih cepat kalau mau cepat (mis. 1–6
   jam). Nilai ini per-device.
3. **Settings → Show update notification** aktif (default aktif).
4. Jangan edit script langsung di dashboard — TM menandai "local
   modifications" dan auto-update dimatikan untuk script itu.
5. Versi di repo dinaikkan setiap commit (wajib — kalau `@version` sama, TM
   menganggap tidak ada update).

Cek manual (tidak perlu nunggu 24 jam):

- ikon Tampermonkey → **Check for userscripts updates**, atau
- Dashboard → klik script → **Trigger Update**, atau
- buka URL `@downloadURL` mentah lalu Install/Reinstall.

Catatan: ganti `@namespace` pada script yang sudah terpasang bisa membuat TM
menawarkan update sebagai entri baru. Kalau setelah update ada dua entri
dengan nama sama, hapus yang lama sekali saja.

## Perbaikan v8/v6/v1.x/v4/v9/v3.x

### `videojumpguard` → 2.2
- **Fallback HLS (hls.js) untuk browser tanpa HLS native** — Firefox desktop,
  Firefox Android, Chrome/Chromium desktop. Kalau `<video>` (atau `<source>`-nya)
  menunjuk ke file `.m3u8`, script memuat hls.js (jsDelivr → unpkg → cdnjs)
  lalu memasangnya via `loadSource` + `attachMedia`, sehingga player yang
  hanya menyediakan `.m3u8` (mis. `xapd.online` `stream.php`) bisa diputar
  dan tidak menggantung di `readyState 0`.
- Browser dengan HLS native beneran (Safari/iOS, Chrome Android) tidak
  diganggu (`canPlayType('application/vnd.apple.mpegurl') === 'probably'`).
- Video yang muncul belakangan (iframe, SPA) juga ditangani lewat listener
  `loadstart`/`error`, loop 800 ms, dan scan di `boot()`; satu instance hls.js
  per video (`WeakMap`/`WeakSet`).
- Grant/connect baru: `@grant unsafeWindow`, `@connect cdn.jsdelivr.net`,
  `@connect unpkg.com`, `@connect cdnjs.cloudflare.com`.

### `videojumpguard` → 2.0
- **Sinkron daftar situs dijaga antar-tab (instan).**
  `GM_addValueChangeListener` sekarang memantau cache bersama
  (`dayAdBlockCache`) dan, di mode lokal, daftar lokal (`dayAdBlockDomains`).
  Saat tab lain menambah situs lewat tombol ADS (atau refresh daftar
  Firebase), semua tab yang terbuka langsung mengevaluasi ulang `guarded`,
  memasang/melepas guard, dan memperbarui warna tombol ADS **tanpa reload**
  dan tanpa menunggu TTL cache.
- `@grant GM_addValueChangeListener` baru (butuh Tampermonkey 4.14+; manager
  lama dideteksi lalu dilewati dengan aman).
- `applyListUpdate()` memusatkan pembaruan daftar; `addToGuardList()` sekarang
  juga menulis cache supaya tab lain langsung dapat daftar terbaru.
- Watcher daftar dipasang lewat `watchListChanges()` sebelum
  `refreshList({ force: true })` pertama.

### `redirectguard` → 2.1 (deprecated)
- Sinkron antar-tab `GM_addValueChangeListener` yang sama seperti
  `videojumpguard` 2.0 (cache `dayAdBlockCache` + lokal `dayAdBlockDomains`).
- Hanya untuk instalasi lama — pakai `videojumpguard` sebagai gantinya.

### `universalvideojump` → 11.1 (deprecated)
- `@grant GM_addValueChangeListener` baru.
- Saat menambah situs (mode cloud maupun lokal), cache bersama
  (`dayAdBlockCache`) ikut ditulis sehingga `redirectguard` / `videojumpguard`
  di tab lain langsung berubah lewat value-change listener.
- Hanya untuk instalasi lama — pakai `videojumpguard` sebagai gantinya.

### `yt-ytmusic-premium` → 3.2
- Perbaikan "logo numpuk" di YouTube: SVG logo asli ada **di dalam
  `<ytd-logo>`**, bukan anak langsung `#logo`, jadi selector lama
  (`#logo > svg`) tidak kena apa-apa dan logo asli 93×20 tetap tampil
  menumpuk di atas logo premium 98×24. Selector sekarang menyasar
  `ytd-logo svg/img` + `#logo-container svg/img` (sudah diverifikasi di
  Chromium headless dengan DOM asli: logo asli `display: none`, hanya logo
  premium yang tersisa).

### `instmod-redirect` → 1.6
- Fallback `collectLoose`: kalau struktur `.app_l details` berubah, semua anchor
  yang berisi link asli tetap diambil (judul/summary dipakai sebagai grup).
- Panel hasil dikelompokkan per versi/judul APK, bisa di-scroll (`max-height: 60vh`),
  menampilkan nama server, tombol copy per link, dan auto-copy link pertama.
### `instmod-redirect` → 1.5
- Tombol `🚀 INSTAMOD` (gaya sama dengan 4play/HD) + panel hasil gelap di kanan bawah.
### `instmod-redirect` → 1.4
- Menambahkan metadata `@updateURL` / `@downloadURL` yang belum ada, supaya
  Tampermonkey bisa auto-update dari repo ini seperti script lain.

### `instmod-redirect` → 1.3
- Tidak redirect ke `instamod.app` lagi (halaman itu lambat dimuat) — link muncul
  langsung di halaman `instmod.com`.
- Mengambil HTML `instamod.app` dengan `GM_xmlhttpRequest` (bebas CORS), mem-parse
  `.app_l details`, membuang segmen iklan `do.fantastindents.com` dari `href`
  yang dipisah koma, lalu menampilkan URL Mediafire/Drive asli ke
  `#MirrorLinks` di halaman sekarang.
- Countdown (`generate`/`generate2`/`generate3`) dan gate cookie `_DL` 8 detik
  tidak pernah terpicu.

### `instmod-redirect` → 1.2
- Tanpa countdown: `instmod.com` langsung di-redirect ke `instamod.app` saat
  `document-start`.
- Di `instamod.app`: cookie `_DL` / `_DLo` dipaksa di-set dan class body
  `onDL onDLo` ditambahkan supaya `.app_l` langsung tampil.
- Setiap `.app_l a[href]` diubah ke target aslinya (segmen iklan
  `do.fantastindents.com` dibuang) → link Mediafire / Drive.
- Semua `<details>` dibuka dan URL asli dicetak sebagai teks yang bisa di-copy
  di bawah tiap link.

### `instmod-redirect` → 1.1
- `@match` sampah ke `raw.githubusercontent.com` dihapus.
- Apex `instmod.com` sekarang ikut ter-match (sebelumnya hanya `*.instmod.com`).
- Penggantian domain hanya pada **hostname**; path/query/hash tidak ikut berubah.
- Loop dicegah: kalau URL hasil sama dengan URL sekarang, tidak redirect.

### `yt-ytmusic-premium` → 3.1
- SVG disimpan **sekali** (versi terang diturunkan dari versi gelap). 15.8 KB → 8.3 KB.
- YouTube pakai **CSS-only** (sembunyikan logo asli + background), jadi tetap
  jalan untuk logo `<img>` maupun `<svg>` dan menangani tema terang/gelap.
- YouTube Music tidak lagi cuma saat `load`: dipasang ulang lewat
  `yt-navigate-finish` + MutationObserver + retry, jadi tidak gagal kalau
  elemen `<ytmusic-logo>` belum ada saat load.

### `subautoextract` → 1.5
- `@namespace` diseragamkan ke `https://github.com/ardieperdana`.
- Download pakai `GM_download` (chrome.downloads) → tidak lagi kena blok
  "automatic multiple downloads" saat ada >1 subtitle.
- Fallback berlapis: `GM_download` gagal → anchor. Di Firefox `GM_download`
  sering menolak `blob:` URL dari content script, jadi fallback ini penting.
- Ambil ZIP: `fetch()` dulu; kalau CORS menolak (subsource.net →
  api.subsource.net, subdl.com → dl.subdl.com beda origin), ulang lewat
  `GM_xmlhttpRequest` (`@connect api.subsource.net`, `@connect dl.subdl.com`).
  Sebelumnya fetch CORS-only → seluruh fitur bisa mati tanpa fallback.
- JSZip: kalau `@require` cdnjs gagal, ambil cadangan dari unpkg.
- MutationObserver di-throttle (250 ms), tidak lagi jalan tiap mutasi DOM.
- `alert()` diganti toast (tidak memblok UI).
- Nama file disanitasi; `credentials` diperbaiki untuk SubDL.

### `4play.to-quick` → 9.1
- **Fix: script tidak komentar dan cuma menyalin link preview** (mis.
  imagebam/telegram) padahal thread masih `reply2see locked`. Post #1 selalu
  punya link di luar gate (blok preview), jadi `linksFrom()` mengembalikan 4
  link dan pengecekan "sudah unlock, skip komentar" ikut lolos → komentar
  tidak pernah dikirim.
- `linksFrom()` sekarang hanya mengambil isi
  `<div class="reply2see locked|unlocked">` (div bersarang dihitung
  seimbang) dan mengembalikan `[]` selama masih `locked`. Tidak ada lagi
  fallback ke seluruh HTML post.
- `run()` mendeteksi kunci secara eksplisit (`reply2see locked`) → komentar
  sekali, lalu poll post #1 (10×, 500 ms) sampai blok berubah jadi
  `reply2see unlocked`, baru menampilkan link koleksi aslinya saja.
- GET API pakai `cache: 'no-store'` supaya pembacaan ulang tidak kena cache
  jawaban `locked`.
- `&amp;` di href didecode sebelum ditampilkan/dicopy.
- UI/pesan/panel tidak berubah dari 9.0.

### `4play.to-quick` → 9.0
- Tidak lagi klik UI: unlock langsung lewat endpoint `/api/posts`
  (komentar sekali, lalu baca ulang post pertama) → tanpa reload, tanpa scroll.
- Link tersembunyi dibaca dari `contentHtml` post #1, yang baru dibuka server
  setelah komentar.
- Panel hasil menampilkan semua link + tombol copy; link pertama otomatis
  dicopy.
- Kalau thread sudah terbuka, tidak komentar lagi.
- Nuke overlay iklan tetap, masih MutationObserver + debounce.

### `heavenlydistrict-quick` → 7.0
- Tidak lagi klik UI: unlock lewat API Flarum (komentar sekali, like post #1
  via `/api/posts/<id>/likes`, lalu baca ulang post pertama).
- Gate `bb-hide` dideteksi di `contentHtml`, dipoll sampai hilang.
- Panel hasil berisi semua link + tombol copy; link pertama otomatis dicopy.
- Thread yang sudah terbuka dilewati (tanpa komentar/like).
- `@match` diperluas ke seluruh situs supaya tombol ikut navigasi SPA.
- Nuke overlay iklan tetap, masih observer + debounce.

### `twitterdomainguard` → 4.4
- **Firebase tidak lagi terbuka.** Ada dua mode:
  - `CFG.apiKey` kosong → penyimpanan **lokal** (`GM_setValue`). Tidak ada
    data keluar, tidak ada yang bisa membaca daftar kamu.
  - `CFG.apiKey` diisi → **anonymous auth** + rules `auth != null`
    (lihat `z_firebase-rules.json`).
- Domain matching pakai exact/akhiran, bukan substring bebas.
- Jebakan tidak lagi false-positive: dicek `document.referrer` (harus dari X
  atau kosong), jendela 8 detik (dari 15), dan one-shot.
- Marketplace (Shopee/Tokped/TikTok/dll) dan `t.co`/`x.com` masuk
  `NEVER_BLOCK` — tidak akan pernah ikut ter-block.
- `highlight()` hanya memindai node baru (debounce 300 ms), bukan seluruh
  timeline tiap mutasi.
- `alert()` diganti toast; input domain bisa multiple (pisah koma/spasi/titik-koma,
  otomatis di-dedupe).
- Tombol **⬆ Paste list** dihapus di 4.6 — daftar sekarang di cloud, jadi
  import manual bukan lagi jalur masuk.

### `twitterdomainguard` → 4.6
- Tombol hijau **Unblock**: menghapus semua domain yang sedang memblokir link
  di halaman itu, lalu mengembalikan `href` / `style` / `title` / `aria` asli.
  Tombol cuma muncul kalau ada minimal satu link terblokir.
- `history.pushState` / `replaceState` / `popstate` dipantau, jadi tombol ikut
  update saat navigasi SPA, bukan cuma saat halaman dimuat penuh.
- `removeDomain()` mengirim `DELETE` ke Firebase (atau menghapus dari
  penyimpanan lokal saat mode lokal).
- Dihapus: **⬆ Paste list** dan `parseImport()`.
- `@connect` sudah ke `test-36da0.firebaseio.com` (sebelumnya
  `shitlink-517a6-...`, sisa project lama → `GM_xmlhttpRequest` diblokir
  Tampermonkey).

### `universalvideojump` → 9.3
- **Loop hanya hidup kalau ada video.** Dulu `setInterval(800)` jalan terus
  di semua situs; sekarang dipicu oleh event `play`/`loadedmetadata` dan
  berhenti sendiri setelah 4 detik tanpa video.
- `video.currentTime` dibungkus `try/catch` → video DRM (Netflix/Disney+)
  tidak lagi spam error di console, cuma muncul toast.
- `dispatchEvent(new Event('timeupdate'))` yang tidak berguna dihapus.
- `position: relative` hanya dipasang kalau parent memang `static`, dan
  dikembalikan saat kontrol dilepas (tata letak situs tidak berubah).
- Shortcut keyboard tidak membajak kalau `defaultPrevented` atau ada
  Ctrl/Alt/Meta.
- Note disimpan ke **`videos/`**, terpisah dari catatan murni di `notes/`.
  Sebelumnya dua jenis data itu nyampur di satu node `notes/` dan web app
  harus menebak dari field `type`.
- Mode tombol (−5/+5, semua, dll) sekarang tersimpan antar reload.

### `videojumpguard` → 1.9
- **Sort A-Z/Z-A di menu ± dihapus** (daftar balik ke urutan default script).
- **Blur background panel dihapus** (`backdrop-filter`): panel jadi flat
  transparan hitam 15%, render lebih ringan.
- Reset tetap: checklist semua + ukuran balik default.

### `videojumpguard` → 1.8
- **Menu ± sekarang full English** (label, tooltip, toast). "Tampilkan semua"
  diganti tombol **Reset** yang mengembalikan checklist semua, sort A-Z, dan
  ukuran tombol ke default.
- **Sort daftar tombol**: tombol `A-Z ↓` / `Z-A ↑` di header menu (disimpan
  per browser, key `jumpBtnSort`).
- **Menu tidak lagi menutupi panel**: saat menu terbuka, panel digeser ke kiri
  (`menu-open`), jadi tombol-tombol panel tetap kelihatan.
- **ADS flash**: kalau guard memblokir redirect iklan (window.open, `_blank`,
  navigasi, submit, meta refresh), badge "ads coret" kecil menyala di pojok
  tombol ADS selama 3 detik.
- Test logika menu di `tools/test-vjg-menu.js` (sort, clamp ukuran, default vis).

### `videojumpguard` → 1.7
- Menu ±: tombol **"Tampilkan semua" dihapus**, diganti pengatur **ukuran
  tombol** (−/+ per 4px, rentang **30–70px**, default 44px). Ukuran ikut
  tersimpan per browser (`GM_setValue` key `jumpBtnSize`).
- Ukuran tombol jadi CSS variable `--jump-btn-size`; font tombol, ikon ADS, dan
  tombol speed menyesuaikan otomatis. Di mobile ukuran pilihan user tetap dipakai.

### `videojumpguard` → 1.6
- **Mode/switch ⇄ dihapus.** Semua tombol tampil di awal:
  `ADS | -30 -5 +5 +30 2x | ♫- ♫ ♫+ 1x`.
- **Menu ± baru** (klik ikon ± di pojok kanan atas panel): daftar centang per
  tombol (ADS, -30, -5, +5, +30, 2x, volume -, mute, volume +, speed). Baris
  yang semua tombolnya dimatikan ikut hilang.
- Pilihan tombol **disimpan per browser** (`GM_setValue` key `jumpBtnVis`).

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
- **Tombol ADS memakai ikon SVG gaya `universalvideojump` lama**: teks "ADS"
  putih + garis coret merah, bukan lagi kotak kosong / teks biasa yang bisa
  kena gaya teks situs.
- **Mode Minimal (mode 2) tidak lagi menampilkan tombol ADS.**

### `videojumpguard` → 1.2
- **Panel sekarang jalan di semua frame, bukan cuma frame utama.** Situs
  seperti `viyde.com` menaruh `<video>` di iframe `.../v/...`, dan sekarang
  panel otomatis terpasang di frame yang benar-benar berisi `<video>`.
  Frame pembungkus tanpa video tetap tanpa panel (logika 1.1 masih berlaku).

### `videojumpguard` → 1.1
- **Panel tidak lagi ditempel ke `document.body`.** Di 1.0 panel muncul di
  semua situs yang punya body, termasuk halaman tanpa video, karena `boot()`
  menempelkannya tanpa syarat. Sekarang panel hanya dibuat dan ditempel oleh
  `updatePosition()`, yang berhenti duluan kalau `getActiveVideo()` bernilai
  `null` — persis logika `universalvideojump`.
- Kalau halaman belum punya `<video>`, `MutationObserver` sekali pakai menunggu
  video pertama lalu menyalakan loop. Jadi video yang muncul belakangan tetap
  dapat panel; halaman yang memang tidak pernah punya video tidak dapat panel.

### `videojumpguard` → 1.0 (baru)
Satu script pengganti pasangan `universalvideojump` + `redirectguard`. Dua
script lama **tidak dihapus**, tinggal dimatikan di dashboard Tampermonkey.
- **Sisi guard:** `@match *://*/*`, `@run-at document-start`, aktif hanya kalau
  hostname ada di Firebase `adBlockDomains/` (atau di `SEED_HOSTS` selama
  daftar belum bisa dibaca). Memblokir `window.open`, `a[target=_blank]`,
  redirect lewat Navigation API, `meta refresh` keluar, submit form
  cross-origin, dan event media `timeupdate`/`ended`.
- **Lubang nyata yang diperbaiki:** `ontimeupdate` / `onended` berada di
  `HTMLElement.prototype` (GlobalEventHandlers), **bukan** di
  `HTMLMediaElement.prototype`. Menimpa yang kedua tidak berefek apa-apa, jadi
  `video.ontimeupdate = fn` masih jalan di situs yang dijaga. Sekarang script
  menelusuri rantai prototype untuk menemukan descriptor aslinya, dan hanya
  menelan setter untuk node `VIDEO`/`AUDIO`.
- **Sisi UI** (hanya frame utama; guard tetap jalan di iframe):
  | Mode | Tombol |
  |---|---|
  | 0 Standar | `ADS` + `-30 -5 +5 +30` |
  | 1 Full | `ADS` + `-30 -5 +5 +30` + `♫- ♫ ♫+ 1x` |
  | 2 Minimal | `ADS` + `-5 +5` |
- **Tombol `ADS`** berupa teks dicoret monokrom (bukan ikon berwarna, biar sama
  gayanya dengan `♫`). Berubah **hijau dan tidak bisa diklik** kalau host ini
  sudah dijaga.
- **Feedback volume:** tiap klik ♫ menampilkan `♫ 60%` selama 2 detik. Tombol
  `♫` sekaligus mute toggle dan diberi coretan saat muted.
- **Speed:** siklus 0.5 / 0.75 / 1 / 1.25 / 1.5 / 2x, `preservesPitch` aktif,
  nilai disimpan di `GM_setValue`. Listener `ratechange` memasang ulang rate
  pilihan kalau situs mencoba menimpanya.
- **HUD posisi:** tiap tombol jump menampilkan `⏱ 02:15 / 45:30` selama 2 detik.
- Status panel (terbuka/tertutup) diingat lewat `jumpHidden`.

### `universalvideojump` → 11.0
- **Fitur note dihapus total.** Tombol ✎, prompt judul/link,
  `pushLocalNote` / `pushCloudNote`, config `SYNC`, dan
  `@connect daysignature.my.id` semuanya dibuang. Catatan sekarang hanya di
  notes web app (`/var/www/html/apps/notes`, MySQL).
- **Tombol baru "ADS dicoret"** (tombol pertama baris atas, SVG inline supaya
  tetap tajam di semua ukuran & tema). Sekali klik, hostname halaman yang
  sedang dibuka ditulis ke Firebase `adBlockDomains/` — daftar yang dibaca
  `redirectguard`. Toast memberi tahu kalau situsnya sudah terdaftar.
- Tombol lompat, volume, ganti mode, drag, re-attach fullscreen, dan loop
  video lazy dari 9.3 tetap ada.

### `redirectguard` → 2.0
- **`@match` per situs dihapus.** Sekarang jalan di semua situs
  (`@match *://*/*`) tapi hanya aktif kalau hostname ada di Firebase
  `adBlockDomains/`. Daftarkan situs lewat tombol "ADS dicoret" di
  `universalvideojump`.
- Daftar di-cache di `GM_setValue` (`dayAdBlockCache`: 1 jam kalau host sedang
  dijaga, 5 menit kalau belum) supaya keputusan bisa diambil **sinkron** di
  `document-start`; refresh Firebase di background bisa menyalakan atau
  mematikan guard setelahnya.
- Semua guard sekarang mengecek flag `guarded` saat dipanggil, jadi
  `window.open` yang ditimpa, patch `addEventListener`, dan lainnya tidak
  berefek di situs yang tidak ada di daftar.
- Set mute dinamis (`nowMuted`): `timeupdate`/`ended` hanya ditelan saat host
  sedang dijaga; properti `on<event>` tetap meneruskan ke getter/setter asli
  kalau tidak dijaga.
- `SEED_HOSTS` menjaga `aaceimg.com` / `acezimg.com` / `slicedrive.my.id` /
  `slicedrive.cloud` kalau daftar Firebase belum bisa dibaca.
- Di dalam situs yang dijaga, semua origin lain tetap diblokir; Back/Forward
  tidak diganggu.
- Utilitas: `tools/seed-adblock.mjs` untuk menulis daftar guard ke Firebase.

### `redirectguard` → 1.2 (baru)

Pengganti `aceimg no-redirect` yang tadinya cuma untuk satu situs. Sekarang
satu script untuk semua player sejenis.

**1.2:** `@namespace` diseragamkan ke `https://github.com/ardieperdana`;
tidak ada perubahan perilaku.

**1.1:** domainnya ternyata rotasi. Link `t.co/ITZFt5Jgnz` mendarat di
**`cdn2.acezimg.com`** (bukan `aaceimg.com`), isi skripnya sama: listener
`timeupdate` → `location.href` ke `boodka.org/4/...` di detik 8 dan 40, lalu
dari sana popunder ke `cardiaccrystaleternity.com`. Karena itu `hosts` sekarang
memakai domain induk (`aaceimg.com`, `acezimg.com`) + `@match` apex & wildcard,
jadi semua subdomain (`cdn`, `cdn2`, dst.) otomatis ikut.

- **Penjaga utama: Navigation API.** `window.location` tidak bisa
  di-`defineProperty` (propertinya *unforgeable*), jadi redirect ditahan lewat
  event `navigate` + `preventDefault()` — berlaku untuk `location.href`,
  `assign()`, `replace()`, submit form, dan redirect dari timer.
- **Mute event media** (`timeupdate`/`ended`) di level
  `HTMLMediaElement.prototype`, termasuk jalur `video.ontimeupdate = ...`.
  Ini yang mematikan pemicu "detik ke-8 pindah ke Shopee".
- **`window.open` diganti stub** (Proxy no-op), jadi popunder tidak membuka
  tab baru dan `window.open(...).focus()` tidak bikin error.
- **Lapisan cadangan:** `<meta http-equiv="refresh">` ke luar dihapus, submit
  form ke origin lain dibatalkan.
- Hanya luar-origin yang diblokir; navigasi di dalam situs (mis. reload
  challenge `hcdn`, ganti `?param`) tetap jalan. Tombol Back/Forward tidak
  diganggu.
- `@match` per situs, config di array `SITES`. Tidak ada `setInterval` dan
  tidak menghapus `<script>` halaman seperti versi lama.

Diuji di Chromium dengan link asli `t.co/ITZFt5Jgnz`: video jalan sampai
detik 15+ tanpa redirect, tab tetap 1. Dites juga dengan
`muteMediaEvents: []` (mute dimatikan) — redirect tetap ditahan Navigation API.

**Catatan jujur:** Navigation API baru ada di Chromium. Di Firefox/Safari
redirect lewat `location.href` masih bisa lolos; yang menahan di sana cuma
mute event media + `window.open` (cukup untuk pola aaceimg, belum tentu untuk
situs lain). Kalau nanti ketemu situs yang lolos, tambahkan aturan
`sites[].block` (path iklan) atau laporkan pola redirect-nya.

Cara menambah situs baru (tanpa bongkar kode):

```js
// 1) header
// @match        *://cdn.situsbaru.com/*

// 2) di SITES
{ id: 'situsbaru', hosts: ['situsbaru.com'] },   // domain induk = semua subdomain ikut

// 3) naikkan @version
```

Kalau situsnya punya progress bar berbasis JS dan mute `timeupdate` bikin
rusak, isi `muteMediaEvents: []` — redirect tetap ditahan Navigation API.

## Setup Firebase (satu project untuk semua)

Semua tool memakai **satu** Firebase project, dipisah per path:

| Path | Dipakai oleh | Isi |
|---|---|---|
| `notes/` | notes web app (`/var/www/html/apps/notes`) | catatan manual (`type: manual_note`) |
| `videos/` | `universalvideojump` + notes web app (tab Video) | link video (`type: tampermonkey_video`) |
| `blockedDomains/` | `twitterdomainguard` | daftar domain yang diblokir |
| `adBlockDomains/` | `universalvideojump` (tulis) + `redirectguard` (baca) | daftar situs yang harus dijaga `redirectguard` |

Catatan: `test-36da0` adalah **project ID** Firebase — permanen, tidak bisa
di-rename. Yang bisa diganti bebas adalah nama **path** di atas (`notes/`,
`videos/`, `blockedDomains/`, `adBlockDomains/`), karena itu cuma key di dalam
database.

Langkah:

1. Buat project baru (mis. `day-tools`) → aktifkan **Realtime Database**
   (region `asia-southeast1`) → simpan URL-nya:
   `https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app`
2. **Authentication → Sign-in method → Anonymous → Enable.**
3. **Project settings → General → Your apps → Add app → Web (`</>`)** →
   dari snippet `firebaseConfig` ambil `apiKey` (`AIza...`).
   *Web API key hanya muncul kalau ada app terdaftar.*
4. **Realtime Database → Rules** → tempel isi `z_firebase-rules.json` → Publish.
5. Isi `FIREBASE.apiKey` + `FIREBASE.dbUrl` di:
   - `twitterdomainguard.user.js`
   - `universalvideojump.user.js`
   - `app.js` di notes web app (+ muat `firebase-auth.js` dan
     `signInAnonymously()` sebelum baca DB)

   **Status repo ini: sudah terisi** untuk project `test-36da0`
   (`https://test-36da0.firebaseio.com`). Project ID Firebase tidak bisa
   di-rename, jadi nama itu permanen — ganti nama project berarti bikin
   project baru dan migrasi ulang.

6. Naikkan `@version` kedua script → install ulang di Tampermonkey.

> API key Firebase **bukan rahasia** (memang dirancang ikut di kode client).
> Yang menjaga data adalah Rules. Tapi karena script ini publik, siapa pun
> yang memasangnya bisa anonymous-auth dan menulis ke path yang diizinkan.
> Kalau itu mengganggu, pakai mode lokal (kosongkan `apiKey`).

Kalau tidak mau cloud sama sekali: biarkan `apiKey`/`dbUrl` kosong. Kedua
script jalan 100% lokal (`GM_setValue`): `universalvideojump` menulis daftar
guard ke `dayAdBlockDomains`, dan `redirectguard` membaca key yang sama — tidak
ada data keluar dari perangkat.

**Catatan jujur:** karena userscript ini publik, API key juga ikut publik.
Dengan anonymous auth, siapa pun yang memakai script ini *tetap* bisa menulis
ke path yang diizinkan (dengan format tervalidasi + batas panjang). Yang
tertutup: akses tanpa auth, scraping bebas, dan penulisan sampah tanpa auth.
Privasi total hanya didapat kalau rules dikunci `false` dan semua data lokal.

## Migrasi dari project lama

Backup & alat migrasi ada di `~/backups/firebase/` (tidak ikut repo):

```bash
cd ~/backups/firebase

# 1. cek dulu apa yang akan diunggah (tidak menulis apa pun)
node migrate.mjs --api-key "AIza..." \
  --db-url "https://xxx-default-rtdb.asia-southeast1.firebasedatabase.app" --dry-run

# 2. jalankan sungguhan
node migrate.mjs --api-key "AIza..." \
  --db-url "https://xxx-default-rtdb.asia-southeast1.firebasedatabase.app"
```

Sumber data:

- `notes-test-36da0-*.json` — hasil backup 36 note dari `test-36da0`
  (15 `tampermonkey_video`, 9 `manual_note`, 12 tanpa `type`).
- `blockedDomains-export.json` — tidak dipakai; daftar domain dimulai dari
  kosong dan terkumpul sendiri lewat jebakan di X.

Script migrasi idempoten: note dicek berdasarkan `timestamp|content` supaya
tidak dobel kalau dijalankan dua kali.

## Pemisahan `notes/` → `videos/`

Awalnya catatan manual dan link video menumpuk di satu node `notes/`, dibedakan
hanya oleh field `type`. Sekarang dipisah jadi dua path, dan migrasinya
dilakukan oleh `db-split.mjs`:

```bash
cd ~/backups/firebase
node db-split.mjs --dry-run   # lihat rencana
node db-split.mjs             # jalankan
```

Cara kerjanya: backup seluruh `notes/` dulu, lalu untuk tiap entri
`type: tampermonkey_video` → `PUT videos/<key yang sama>` → verifikasi →
baru `DELETE notes/<key>`. Kalau `videos/` belum diizinkan rules, script
berhenti **tanpa** menghapus apa pun.

## Catatan project lama

Project `shitlink-517a6` (dipakai `twitterdomainguard` versi lama) sudah
tidak dipakai — rules-nya 401, dan `@connect` script sudah dipindah ke
`test-36da0.firebaseio.com`. Project itu bebas dihapus dari Firebase Console
tanpa memengaruhi apa pun di repo ini.

## Install

```bash
cd ~/userscripts && python3 -m http.server 8899 --bind 127.0.0.1
```

Buka `http://127.0.0.1:8899/` di browser, klik file, tekan **Install**.
