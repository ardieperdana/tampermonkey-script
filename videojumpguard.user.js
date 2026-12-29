// ==UserScript==
// @name         #day Video Jump + Guard
// @namespace    jump5s
// @version      2.1
// @icon         https://images.icon-icons.com/1094/PNG/512/fastforward1_78486.png
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/videojumpguard.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/videojumpguard.user.js
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @connect      test-36da0.firebaseio.com
// @connect      identitytoolkit.googleapis.com
// @run-at       document-start
// @all-frames   true
// ==/UserScript==

/* ============================================================================
   #day Video Jump + Guard — one script, two jobs

   1. GUARD (active per site)
      Guarded sites live in Firebase <db>/adBlockDomains/.
      If the page hostname is in that list, every outbound redirect is
      blocked: window.open, a[target=_blank], Navigation API, meta
      refresh, form submit, and media timeupdate/ended events.
      The list is read once and shared with the UI (ADS button color).

   2. VIDEO CONTROL UI (in the frame that owns the <video>)
      One panel, no modes. Every button is visible at first:
        ADS | -30 -5 +5 +30 2x | ♫- ♫ ♫+ 1x
      The ± button (top right) opens a menu: tick which buttons stay
      visible, reset, and set the button size (± px).
      Everything is stored per browser (GM_setValue), so each machine
      can have its own layout and size.

      ADS button:
        - "ADS" text crossed out (monochrome, same style as ♫)
        - GREEN + not clickable when this host is already guarded
        - a small crossed-out "ads" badge flashes in its corner when
          the guard just blocked an ad redirect (popunder etc.)
        - click = register this page's hostname in adBlockDomains/

   NOTES
   - All buttons act on the <video> in the same frame as the panel.
     The panel is installed in whichever frame owns the <video>, so
     players that put the video inside an iframe (viyde.com, etc.)
     still get a panel.
   - The old scripts (universalvideojump, redirectguard) were removed
     from the repo; if they are still installed in the Tampermonkey
     dashboard, disable/uninstall them so panels don't double up.
   ============================================================================ */

(() => {
    'use strict';

    /* ======================================================================
       KONFIG
       ====================================================================== */

    const FIREBASE = {
        apiKey: 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k',
        dbUrl: 'https://test-36da0.firebaseio.com',
        pathAdBlockDomains: 'adBlockDomains'
    };

    const CLOUD = !!(FIREBASE.apiKey && FIREBASE.dbUrl);
    const LIST_URL = FIREBASE.dbUrl + '/' + FIREBASE.pathAdBlockDomains + '.json';

    // Cache daftar situs (keputusan sinkron saat document-start)
    const CACHE_KEY = 'dayAdBlockCache';
    const CACHE_TTL_GUARDED = 60 * 60 * 1000;   // 1 jam kalau host dijaga
    const CACHE_TTL_OTHER = 5 * 60 * 1000;      // 5 menit kalau belum
    const MIN_REFRESH_MS = 60 * 1000;           // jeda minimum antar GET

    const LOCAL_KEY = 'dayAdBlockDomains';      // dipakai kalau CLOUD kosong

    const DEBUG = false;

    // Jaring pengaman: tetap dijaga kalau daftar Firebase belum terbaca.
    const SEED_HOSTS = [
        'aaceimg.com',
        'acezimg.com',
        'slicedrive.my.id',
        'slicedrive.cloud'
    ];

    // Opsi per situs (opsional). Tanpa entri pun situs di daftar tetap dijaga.
    const SITES = [
        { id: 'aaceimg',    hosts: ['aaceimg.com'],                       muteMediaEvents: ['timeupdate', 'ended'] },
        { id: 'acezimg',    hosts: ['acezimg.com'],                       muteMediaEvents: ['timeupdate', 'ended'] },
        { id: 'slicedrive', hosts: ['slicedrive.my.id', 'slicedrive.cloud'], muteMediaEvents: ['timeupdate', 'ended'] }
    ];

    const DEFAULT_SITE = { id: 'default', hosts: [], muteMediaEvents: ['timeupdate', 'ended'] };

    // Sitush yang tidak perlu panel UI (guard tetap boleh jalan)
    const SKIP_UI_HOSTS = [
        'web.telegram.org',
        't.me',
        'youtube.com',
        'daysignature.my.id',
        'chatgpt.com',
        'outlook.com',
        'olx.co.id',
        'tiktok.com'
    ];

    /* ======================================================================
       HELPER UMUM
       ====================================================================== */

    const log = (...a) => { if (DEBUG) console.info('[#day vjg]', ...a); };

    const host = location.hostname.toLowerCase();

    const norm = (d) => String(d || '').trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');

    function hostMatches(hostname, list) {
        for (const raw of list) {
            const d = norm(raw);
            if (!d) continue;
            if (hostname === d || hostname.endsWith('.' + d)) return true;
        }
        return false;
    }

    const isSkipUi = SKIP_UI_HOSTS.some((s) => host === s || host.endsWith('.' + s));

    /* ======================================================================
       DAFTAR SITUS DIJAGA
       ====================================================================== */

    let guardedList = [];
    let listExp = 0;
    let lastRefreshAt = 0;

    // Dipanggil dari UI untuk memperbarui warna tombol ADS
    let onGuardChange = null;

    function loadList() {
        try {
            if (!CLOUD) {
                const arr = JSON.parse(GM_getValue(LOCAL_KEY, '[]'));
                guardedList = Array.isArray(arr) ? arr.filter((v) => typeof v === 'string') : [];
                return;
            }
            const c = GM_getValue(CACHE_KEY, null);
            if (c && Array.isArray(c.list)) {
                guardedList = c.list.filter((v) => typeof v === 'string');
                listExp = Number(c.exp) || 0;
            }
        } catch (e) {
            log('cache rusak', e);
        }
    }

    function saveListCache(list) {
        try {
            if (!CLOUD) return;
            const guardedNow = hostMatches(host, list);
            GM_setValue(CACHE_KEY, {
                list,
                exp: Date.now() + (guardedNow ? CACHE_TTL_GUARDED : CACHE_TTL_OTHER)
            });
        } catch (e) {
            log('gagal simpan cache', e);
        }
    }

    // Terapkan daftar baru ke guard + UI tanpa reload halaman.
    function applyListUpdate(list, opts = {}) {
        guardedList = Array.isArray(list) ? list.filter((v) => typeof v === 'string') : [];
        if (opts.persist) {
            if (CLOUD) saveListCache(guardedList);
            else GM_setValue(LOCAL_KEY, JSON.stringify(guardedList));
        }
        const nowGuarded = decideGuarded();
        if (nowGuarded !== guarded) {
            guarded = nowGuarded;
            if (guarded) installGuards(); else syncMuteSet();
        }
        if (onGuardChange) onGuardChange(guarded);
    }

    // GM_addValueChangeListener: kalau tab lain di browser ini mengubah daftar
    // situs dijaga, tab ini langsung ikut berubah tanpa reload / tunggu TTL.
    // Dua sumber perubahan:
    //   - cache `dayAdBlockCache` (ditulis saat refreshList / addToGuardList)
    //   - daftar lokal `dayAdBlockDomains` di mode tanpa cloud
    // Non-cloud watcher selalu dipasang supaya tab lain yang menulis daftar
    // lokal (mis. saat cloud belum aktif) tetap tersinkron.
    function watchListChanges() {
        const listen = (key, handler) => {
            try {
                if (typeof GM_addValueChangeListener === 'function') {
                    GM_addValueChangeListener(key, handler);
                } else if (typeof GM_addValueChangeListener !== 'undefined' && GM_addValueChangeListener && GM_addValueChangeListener.addListener) {
                    GM_addValueChangeListener.addListener(key, handler);
                }
            } catch (e) {
                log('gagal pasang listener', key, e);
            }
        };

        if (CLOUD) {
            listen(CACHE_KEY, (key, oldValue, newValue) => {
                log('cache daftar berubah dari tab lain');
                if (newValue && Array.isArray(newValue.list)) applyListUpdate(newValue.list);
            });
        }

        listen(LOCAL_KEY, (key, oldValue, newValue) => {
            if (CLOUD) return; // mode cloud: cache yang jadi sumber
            log('daftar lokal berubah dari tab lain');
            try {
                applyListUpdate(JSON.parse(newValue || '[]'));
            } catch (e) {
                log('daftar lokal rusak', e);
            }
        });
    }

    // Keputusan sinkron. Kalau cache kosong -> pakai SEED_HOSTS.
    function decideGuarded() {
        if (guardedList.length) return hostMatches(host, guardedList);
        return hostMatches(host, SEED_HOSTS);
    }

    let guarded = decideGuarded();

    function isHostGuarded(hostname) {
        const list = guardedList.length ? guardedList : SEED_HOSTS;
        return hostMatches(hostname, list);
    }

    /* ---------------------------- TRANSPORT ---------------------------- */

    function gmRequest(opts) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                timeout: 15000,
                ...opts,
                onload: resolve,
                onerror: () => reject(new Error('koneksi gagal')),
                ontimeout: () => reject(new Error('timeout'))
            });
        });
    }

    let tokenPromise = null;

    async function getIdToken() {
        if (!CLOUD) return null;

        const cached = GM_getValue('dayFbToken', null);
        if (cached && cached.token && cached.exp > Date.now() + 60000) {
            return cached.token;
        }
        if (tokenPromise) return tokenPromise;

        tokenPromise = (async () => {
            const r = await gmRequest({
                method: 'POST',
                url: 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FIREBASE.apiKey,
                data: JSON.stringify({ returnSecureToken: true }),
                headers: { 'Content-Type': 'application/json' }
            });
            if (r.status !== 200) throw new Error('Auth Firebase gagal (HTTP ' + r.status + ')');
            const j = JSON.parse(r.responseText);
            const ttl = (parseInt(j.expiresIn || '3600', 10) - 120) * 1000;
            GM_setValue('dayFbToken', { token: j.idToken, exp: Date.now() + ttl });
            return j.idToken;
        })();

        try {
            return await tokenPromise;
        } finally {
            tokenPromise = null;
        }
    }

    async function refreshList(opts = {}) {
        if (!CLOUD) {
            // Mode lokal: baca ulang dari GM_setValue.
            try {
                const arr = JSON.parse(GM_getValue(LOCAL_KEY, '[]'));
                applyListUpdate(arr);
            } catch (e) {
                log('gagal baca daftar lokal', e);
            }
            return;
        }

        const now = Date.now();
        if (!opts.force && now < listExp) return;
        if (now - lastRefreshAt < MIN_REFRESH_MS) return;

        try {
            const token = await getIdToken();
            lastRefreshAt = Date.now();

            const r = await gmRequest({
                method: 'GET',
                url: LIST_URL + '?auth=' + encodeURIComponent(token)
            });
            if (r.status !== 200) throw new Error('HTTP ' + r.status);

            const data = JSON.parse(r.responseText || 'null');
            const list = data ? Object.values(data).filter((v) => typeof v === 'string') : [];
            applyListUpdate(list, { persist: true });
        } catch (e) {
            log('gagal refresh daftar', e);
        }
    }

    // Daftarkan hostname tertentu ke Firebase (dipakai tombol ADS)
    async function addToGuardList(domain) {
        const clean = norm(domain);
        if (!clean) throw new Error('domain tidak valid');

        if (!CLOUD) {
            const arr = JSON.parse(GM_getValue(LOCAL_KEY, '[]'));
            const list = Array.isArray(arr) ? arr : [];
            if (!list.includes(clean)) list.push(clean);
            applyListUpdate(list, { persist: true });
            return 'added';
        }

        if (guardedList.some((d) => norm(d) === clean)) return 'exists';

        const token = await getIdToken();
        const r = await gmRequest({
            method: 'PUT',
            url: FIREBASE.dbUrl + '/' + FIREBASE.pathAdBlockDomains + '/' + clean.replace(/\./g, '_') + '.json?auth=' + encodeURIComponent(token),
            data: JSON.stringify(clean),
            headers: { 'Content-Type': 'application/json' }
        });
        if (r.status !== 200) throw new Error('Tulis Firebase gagal (HTTP ' + r.status + ')');

        const list = guardedList.concat(guardedList.includes(clean) ? [] : [clean]);
        applyListUpdate(list, { persist: true });
        return 'added';
    }

    /* ======================================================================
       GUARD
       ====================================================================== */

    const installed = new Set();
    const nowMuted = new Set();

    let site = DEFAULT_SITE;
    let MUTE = [];
    let EXTRA_BLOCK = [];
    let ALLOW = [];

    function resolveSite() {
        return SITES.find((s) => (s.hosts || []).some((h) => host === h || host.endsWith('.' + h))) || DEFAULT_SITE;
    }

    const toRe = (p) => (p instanceof RegExp ? p : new RegExp(p, 'i'));

    function applySiteConfig() {
        site = resolveSite();
        MUTE = (site.muteMediaEvents || ['timeupdate', 'ended']).map((e) => String(e).toLowerCase());
        EXTRA_BLOCK = (site.block || []).map(toRe);
        ALLOW = (site.allow || []).map(toRe);
    }

    applySiteConfig();

    // URL aman? true = bukan redirect iklan.
    function isSafe(raw) {
        let u;
        try {
            u = new URL(raw, location.href);
        } catch (e) {
            return true;
        }

        if (u.protocol === 'about:' || u.protocol === 'blob:' ||
            u.protocol === 'javascript:' || u.protocol === 'data:') return true;

        const sameOrigin = u.origin === location.origin;
        const target = u.hostname.toLowerCase();

        if (!sameOrigin) {
            if (ALLOW.some((re) => re.test(target) || re.test(u.href))) return true;
            return false;
        }

        return !EXTRA_BLOCK.some((re) => re.test(u.pathname + u.search + u.hash));
    }

    const isBlankTarget = (t) => {
        const v = String(t || '').toLowerCase();
        return v === '_blank' || v === '_new';
    };

    const noopWin = new Proxy(function () {}, {
        get(t, p) {
            if (p === Symbol.toPrimitive) return () => '';
            if (p === 'then') return undefined;
            if (p === 'closed') return false;
            return noopWin;
        },
        set() { return true; },
        apply() { return noopWin; }
    });

    let origWindowOpen = null;

    function installWindowOpen() {
        if (installed.has('open')) return;
        try {
            origWindowOpen = window.open;
            window.open = function () {
                if (!guarded) return origWindowOpen.apply(window, arguments);
                log('window.open diblokir');
                notifyAdBlocked();
                return noopWin;
            };
            installed.add('open');
        } catch (e) {
            log('gagal menimpa window.open', e);
        }
    }

    function installBlankGuard() {
        if (installed.has('blank')) return;
        try {
            document.addEventListener('click', (e) => {
                if (!guarded) return;

                const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
                let anchor = null;
                for (const n of path) {
                    if (n && n.tagName === 'A') { anchor = n; break; }
                    if (n === document) break;
                }
                if (!anchor) return;
                if (!isBlankTarget(anchor.getAttribute('target'))) return;

                const href = anchor.getAttribute('href');
                if (!href || isSafe(href)) return;

                e.preventDefault();
                e.stopImmediatePropagation();
                log('a[target=_blank] diblokir ->', href);
                notifyAdBlocked();
            }, true);

            document.addEventListener('submit', (e) => {
                if (!guarded) return;
                const form = e.target;
                if (!form || !form.getAttribute) return;
                if (!isBlankTarget(form.getAttribute('target'))) return;
                const action = form.getAttribute('action');
                if (!action || isSafe(action)) return;

                e.preventDefault();
                e.stopImmediatePropagation();
                log('form[target=_blank] diblokir ->', action);
                notifyAdBlocked();
            }, true);

            installed.add('blank');
        } catch (e) {
            log('gagal memasang guard _blank', e);
        }
    }

    function installNavigation() {
        if (installed.has('nav')) return;
        try {
            const nav = window.navigation;
            if (nav && typeof nav.addEventListener === 'function') {
                nav.addEventListener('navigate', (e) => {
                    if (!guarded) return;
                    if (e.navigationType === 'traverse') return;
                    const dest = e.destination;
                    if (!dest || dest.sameDocument || !dest.url) return;
                    if (isSafe(dest.url)) return;

                    if (e.cancelable) {
                        e.preventDefault();
                        log('navigasi diblokir ->', dest.url);
                        notifyAdBlocked();
                    } else {
                        log('navigasi TIDAK bisa dibatalkan ->', dest.url);
                    }
                }, true);
                installed.add('nav');
            } else {
                log('Navigation API tidak tersedia');
            }
        } catch (e) {
            log('gagal memasang guard navigasi', e);
        }
    }

    function installMediaMute() {
        if (installed.has('media')) return;
        try {
            const add = HTMLMediaElement.prototype.addEventListener;
            HTMLMediaElement.prototype.addEventListener = function (type, ...rest) {
                if (nowMuted.has(String(type).toLowerCase())) {
                    log('event media dibisukan:', type);
                    return;
                }
                return add.apply(this, [type, ...rest]);
            };
            installed.add('media');
        } catch (e) {
            log('gagal menimpa addEventListener', e);
        }
    }

    function installMediaProps() {
        // video.ontimeupdate = fn juga harus mati, tapi tetap jalan normal
        // untuk situs yang tidak dijaga.
        //
        // PENTING: handler media (onplay, ontimeupdate, onended, ...) tidak
        // berada di HTMLMediaElement.prototype melainkan di HTMLElement.prototype
        // (GlobalEventHandlers). Menimpa di HTMLMediaElement tidak berefek
        // sama sekali, jadi kita cari descriptor-nya di rantai prototype.
        for (const ev of ['timeupdate', 'ended']) {
            if (installed.has('prop:' + ev)) continue;
            const prop = 'on' + ev;
            try {
                const target = [HTMLMediaElement.prototype, HTMLElement.prototype, Element.prototype]
                    .find((proto) => {
                        const d = Object.getOwnPropertyDescriptor(proto, prop);
                        return d && d.configurable && typeof d.get === 'function' && typeof d.set === 'function';
                    });
                if (!target) {
                    log('descriptor ' + prop + ' tidak ditemukan');
                    continue;
                }
                const d = Object.getOwnPropertyDescriptor(target, prop);
                Object.defineProperty(target, prop, {
                    configurable: true,
                    enumerable: d.enumerable,
                    get() {
                        // Hanya media element yang dibisukan.
                        if (!this || this.tagName !== 'VIDEO' && this.tagName !== 'AUDIO') return d.get.call(this);
                        return nowMuted.has(ev) ? null : d.get.call(this);
                    },
                    set(v) {
                        if (this && (this.tagName === 'VIDEO' || this.tagName === 'AUDIO') && nowMuted.has(ev)) return;
                        d.set.call(this, v);
                    }
                });
                installed.add('prop:' + ev);
                log('mute properti ' + prop + ' di ' + target.constructor.name);
            } catch (e) {
                log('gagal menimpa ' + prop, e);
            }
        }
    }

    function installSubmitGuard() {
        if (installed.has('submit')) return;
        try {
            document.addEventListener('submit', (e) => {
                if (!guarded) return;
                const form = e.target;
                const action = form && form.getAttribute && form.getAttribute('action');
                if (!action || isSafe(action)) return;
                if (isBlankTarget(form.getAttribute('target'))) return;

                e.preventDefault();
                e.stopImmediatePropagation();
                log('submit form diblokir ->', action);
                notifyAdBlocked();
            }, true);
            installed.add('submit');
        } catch (e) {
            log('gagal memasang guard submit', e);
        }
    }

    const checkMeta = (el) => {
        if (!guarded) return;
        if (!el || el.tagName !== 'META') return;
        if (String(el.getAttribute('http-equiv') || '').toLowerCase() !== 'refresh') return;

        const content = el.getAttribute('content') || '';
        const m = content.match(/url\s*=\s*['"]?([^'";]+)/i);
        if (m && !isSafe(m[1].trim())) {
            el.remove();
            log('meta refresh dihapus ->', m[1].trim());
            notifyAdBlocked();
        }
    };

    function installMetaGuard() {
        if (installed.has('meta')) return;
        try {
            const obs = new MutationObserver((list) => {
                if (!guarded) return;
                for (const mut of list) {
                    for (const node of mut.addedNodes) {
                        if (node.nodeType !== 1) continue;
                        if (node.tagName === 'META') checkMeta(node);
                        else if (node.querySelectorAll) node.querySelectorAll('meta[http-equiv]').forEach(checkMeta);
                    }
                }
            });
            obs.observe(document, { childList: true, subtree: true });
            installed.add('meta');
        } catch (e) {
            log('gagal memasang observer meta refresh', e);
        }
    }

    function syncMuteSet() {
        nowMuted.clear();
        if (!guarded) return;
        for (const ev of MUTE) nowMuted.add(ev);
    }

    function installGuards() {
        if (!guarded) return;
        applySiteConfig();
        syncMuteSet();

        installWindowOpen();
        installBlankGuard();
        installNavigation();
        installMediaMute();
        installMediaProps();
        installSubmitGuard();
        installMetaGuard();

        log('guard aktif untuk', host);
    }

    /* ======================================================================
       PERSIAPAN AWAL (document-start)
       ====================================================================== */

    loadList();
    guarded = decideGuarded();
    if (guarded) installGuards();
    watchListChanges();
    refreshList({ force: true });

    window.addEventListener('pageshow', () => {
        const g = decideGuarded();
        if (g !== guarded) {
            guarded = g;
            if (guarded) installGuards(); else syncMuteSet();
            if (onGuardChange) onGuardChange(guarded);
        }
    });

    /* ======================================================================
       UI — di frame mana pun yang punya video
       ====================================================================== */

    // Guard jalan di SEMUA frame. UI juga jalan di semua frame: tidak ada
    // lagi batasan "cuma frame utama". Panel cuma muncul di frame yang
    // BENERAN punya <video> (logika updatePosition), jadi:
    //   - frame pembungkus tanpa video (viyde.com/e/...) → tanpa panel
    //   - iframe pemutar yang berisi <video>            → dapet panel
    // Kalau muncul panel dobel, itu situs yang memang punya <video> di
    // frame atas dan frame anak sekaligus.
    if (isSkipUi) {
        console.log('⛔ Panel dimatikan di situs ini:', host);
        return;
    }

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    let globalControls = null;

    /* ------------------------- VISIBILITAS TOMBOL ------------------------- */
    // Menu ±: user memilih tombol mana yang tampil. Pilihan disimpan di
    // browser masing-masing (GM_setValue), jadi tiap mesin bisa beda.
    // default: semua tombol tampil.

    const BTN_DEFS = [
        { id: 'ads',    label: 'ADS (guard site)' },
        { id: 'm30',    label: '-30 sec' },
        { id: 'm5',     label: '-5 sec' },
        { id: 'p5',     label: '+5 sec' },
        { id: 'p30',    label: '+30 sec' },
        { id: 'boost',  label: '2x (click toggle / hold)' },
        { id: 'voldn',  label: 'Volume -' },
        { id: 'mute',   label: 'Mute' },
        { id: 'volup',  label: 'Volume +' },
        { id: 'speed',  label: 'Playback speed' }
    ];
    const ALL_BTN_IDS = BTN_DEFS.map((b) => b.id);
    const BTN_VIS_KEY = 'jumpBtnVis';

    function loadBtnVis() {
        try {
            const obj = JSON.parse(GM_getValue(BTN_VIS_KEY, '{}'));
            const vis = {};
            for (const id of ALL_BTN_IDS) {
                vis[id] = obj[id] !== false;   // default: tampil
            }
            return vis;
        } catch (e) {
            const vis = {};
            for (const id of ALL_BTN_IDS) vis[id] = true;
            return vis;
        }
    }

    let btnVis = loadBtnVis();

    function saveBtnVis() {
        GM_setValue(BTN_VIS_KEY, JSON.stringify(btnVis));
    }

    /* --------------------------- UKURAN TOMBOL --------------------------- */
    // Satu angka px: besar = tombol lebih besar, kecil = lebih kecil.
    // Diaplikasikan ke semua tombol panel via CSS variable.
    const BTN_SIZE_MIN = 30;
    const BTN_SIZE_MAX = 70;
    const BTN_SIZE_DEFAULT = 44;
    const BTN_SIZE_KEY = 'jumpBtnSize';
    const BTN_SIZE_STEP = 4;

    function loadBtnSize() {
        const n = parseInt(GM_getValue(BTN_SIZE_KEY, String(BTN_SIZE_DEFAULT)), 10);
        if (!Number.isFinite(n)) return BTN_SIZE_DEFAULT;
        return Math.min(BTN_SIZE_MAX, Math.max(BTN_SIZE_MIN, n));
    }

    let btnSize = loadBtnSize();

    function saveBtnSize() {
        GM_setValue(BTN_SIZE_KEY, String(btnSize));
    }

    function applyBtnSize() {
        if (!globalControls) return;
        globalControls.style.setProperty('--jump-btn-size', btnSize + 'px');
        globalControls.style.setProperty('--jump-btn-font', Math.round(btnSize * 0.38) + 'px');
        globalControls.style.setProperty('--jump-btn-ads-font', Math.round(btnSize * 0.32) + 'px');
    }

    // Ref tombol per id, supaya applyBtnVis() bisa sembunyikan baris yang
    // kosong juga (misal ADS kalau tombolnya dimatikan).
    const btnRefs = {};

    const SPEEDS = [0.5, 1, 2];
    let speedTouched = false;
    let lastSpeed = parseFloat(GM_getValue('jumpSpeed', '1'));
    if (!SPEEDS.includes(lastSpeed)) lastSpeed = 1;

    // Boost 2x khusus mode Standar:
    //   boostOn    = hasil klik (toggle, tetap 2x sampai diklik lagi)
    //   holdActive = sementara selama tombol 2x ditahan
    let boostOn = false;
    let holdActive = false;
    // Kecepatan video sebelum boost pertama: dipakai untuk memulihkan
    // "kecepatan normal" saat boost dimatikan/dilepas, jadi tidak menimpa
    // lastSpeed milik mode Full.
    let preBoostRate = null;
    const BOOST_RATE = 2;
    const isBoosted = () => boostOn || holdActive;
    const beginBoost = () => {
        const v = getActiveVideo();
        if (!v) return;
        if (preBoostRate === null && v.playbackRate !== BOOST_RATE) preBoostRate = v.playbackRate;
        applySpeed(v, BOOST_RATE);
    };
    const endBoost = () => {
        const v = getActiveVideo();
        if (!v) return;
        applySpeed(v, preBoostRate !== null ? preBoostRate : 1);
        preBoostRate = null;
    };
    const quitBoost = () => {   // dipakai saat keluar mode Standar
        endBoost();
    };

    const parentPrevPosition = new WeakMap();

    /* ------------------------------- TOAST ------------------------------- */

    let toastEl = null;

    function toast(msg, ms = 2500) {
        try {
            if (!document.body) return;
            if (!toastEl) {
                toastEl = document.createElement('div');
                toastEl.id = 'day-vjg-toast';
                toastEl.style.cssText = `
                    position:fixed; left:50%; bottom:110px;
                    transform:translateX(-50%);
                    background:rgba(20,20,24,.94); color:#fff;
                    font:13px/1.4 system-ui,sans-serif;
                    padding:9px 15px; border-radius:9px;
                    z-index:2147483647; pointer-events:none;
                    box-shadow:0 4px 18px rgba(0,0,0,.4);
                    letter-spacing:.02em;
                `;
                document.body.appendChild(toastEl);
            }
            toastEl.textContent = msg;
            clearTimeout(toastEl._t);
            toastEl._t = setTimeout(() => { if (toastEl) { toastEl.remove(); toastEl = null; } }, ms);
        } catch (_) { /* ignore */ }
    }

    /* ---------------------------- VIDEO HELPERS ---------------------------- */

    function getActiveVideo() {
        const videos = [...document.querySelectorAll('video')];
        if (videos.length === 0) return null;

        const playing = videos.find(v => !v.paused && !v.ended && v.readyState > 2);
        if (playing) return playing;

        return videos.sort((a, b) =>
            (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight)
        )[0] || null;
    }

    function getFullscreenElement() {
        return document.fullscreenElement
            || document.webkitFullscreenElement
            || document.mozFullScreenElement
            || document.msFullscreenElement
            || null;
    }

    function addFullscreenListener(callback) {
        document.addEventListener('fullscreenchange', () => callback());
        document.addEventListener('webkitfullscreenchange', () => callback());
        document.addEventListener('mozfullscreenchange', () => callback());
        document.addEventListener('MSFullscreenChange', () => callback());
    }

    /* ------------------------------ PLAYBACK ------------------------------ */

    function jump(seconds) {
        const video = getActiveVideo();
        if (!video) { toast('⛔ No video', 1500); return; }

        try {
            const target = video.currentTime + seconds;
            if (!Number.isFinite(target)) return;
            video.currentTime = Math.max(0, target);
            showPosition(video);
        } catch (err) {
            console.warn('[vjg] seek gagal:', err && err.name);
            toast("⛔ This video can't be seeked (DRM / live)", 2000);
        }
    }

    function fmtTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) sec = 0;
        const s = Math.floor(sec % 60);
        const m = Math.floor((sec / 60) % 60);
        const h = Math.floor(sec / 3600);
        const mm = h ? String(m).padStart(2, '0') : String(m);
        return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
    }

    function showPosition(video) {
        const cur = video.currentTime;
        const dur = video.duration;
        if (!Number.isFinite(cur)) return;
        toast(
            Number.isFinite(dur) && dur > 0
                ? '⏱ ' + fmtTime(cur) + ' / ' + fmtTime(dur)
                : '⏱ ' + fmtTime(cur),
            2000
        );
    }

    function volumePercent(video) {
        return Math.round(Math.max(0, Math.min(1, video.volume)) * 100);
    }

    function changeVolume(delta) {
        const video = getActiveVideo();
        if (!video) { toast('⛔ No video', 1500); return; }
        try {
            video.muted = false;
            video.volume = Math.max(0, Math.min(1, video.volume + (delta / 100)));
            toast('♫ ' + volumePercent(video) + '%', 2000);
            syncMuteButton(video);
        } catch (err) {
            console.warn('[vjg] volume gagal:', err);
        }
    }

    function toggleMute() {
        const video = getActiveVideo();
        if (!video) { toast('⛔ No video', 1500); return; }
        try {
            video.muted = !video.muted;
            toast(video.muted ? '♫ muted' : '♫ ' + volumePercent(video) + '%', 2000);
            syncMuteButton(video);
        } catch (err) {
            console.warn('[vjg] mute gagal:', err);
        }
    }

    function applySpeed(video, rate) {
        if (!video) return;
        try {
            video.playbackRate = rate;
            // Cegah suara jadi chipmunk (didukung Chromium/Firefox modern)
            if ('preservesPitch' in video) video.preservesPitch = true;
            if ('webkitPreservesPitch' in video) video.webkitPreservesPitch = true;
            if ('mozPreservesPitch' in video) video.mozPreservesPitch = true;
        } catch (err) {
            console.warn('[vjg] speed gagal:', err && err.name);
        }
    }

    function cycleSpeed(btn) {
        const video = getActiveVideo();
        const idx = SPEEDS.indexOf(Math.round((video ? video.playbackRate : lastSpeed) * 100) / 100);
        const next = SPEEDS[(idx === -1 ? 0 : idx + 1) % SPEEDS.length];

        speedTouched = true;
        lastSpeed = next;
        GM_setValue('jumpSpeed', String(next));

        applySpeed(video, next);
        if (btn) {
            btn.textContent = formatSpeed(next);
            applySpeedColor(btn, next);
        }
        toast(formatSpeed(next), 2000);
    }

    // Warna tombol kecepatan: 0.5 merah, 1x netral, 2x hijau.
    // Berlaku juga untuk tombol 2x mode Standar.
    function applySpeedColor(btn, rate) {
        if (!btn) return;
        btn.classList.remove('spd-05', 'spd-2');
        if (rate === 0.5) btn.classList.add('spd-05');
        else if (rate === 2) btn.classList.add('spd-2');
    }

    function formatSpeed(rate) {
        const r = Math.round(rate * 100) / 100;
        return (Number.isInteger(r) ? String(r) : String(r).replace(/0+$/, '').replace(/\.$/, '')) + 'x';
    }

    /* ------------------------- BOOST 2x (mode Standar) ------------------------- */

    // Klik = toggle, tahan = sementara. Klik yang muncul dari melepas tahan
    // lama diabaikan sekali (suppressClick), lalu dibuang supaya klik biasa
    // berikutnya tetap bisa toggle.
    let suppressClick = false;

    function refreshSpeed(force) {
        const video = getActiveVideo();
        if (!video) return;
        if (isBoosted()) { beginBoost(); return; }
        if (force) { endBoost(); return; }
        if (boostOn) { beginBoost(); return; }
        if (!speedTouched && lastSpeed === 1) return;
        applySpeed(video, lastSpeed);
    }

    function syncBoost(btn) {
        if (!btn) return;
        applySpeedColor(btn, isBoosted() ? 2 : 1);
        btn.classList.toggle('is-locked', boostOn && !holdActive);
        btn.setAttribute('aria-pressed', boostOn ? 'true' : 'false');
    }

    function addHoldBoost(btn) {
        let holdStart = 0;
        const start = (e) => {
            if (e.type === 'mousedown' && e.button !== 0) return;
            holdStart = Date.now();
            suppressClick = false;
            holdActive = true;
            refreshSpeed();
            syncBoost(btn);
        };
        const end = () => {
            if (!holdActive) return;
            if (Date.now() - holdStart > 250) suppressClick = true;
            holdActive = false;
            if (boostOn) { refreshSpeed(); } else { endBoost(); }
            syncBoost(btn);
        };
        btn.addEventListener('mousedown', start);
        btn.addEventListener('touchstart', start, { passive: true });
        ['mouseup', 'mouseleave', 'touchend', 'touchcancel'].forEach((t) => {
            btn.addEventListener(t, end);
        });
    }

    /* --------------------------- ADS (guard) BUTTON --------------------------- */

    let adsBtnRef = null;

    // Ikon "ADS kecil dicoret" di pojok tombol ADS: nyala sesaat saat panel
    // memblokir percobaan iklan (video dibajak ke tab iklan).
    let adsFlashEl = null;
    let adsFlashTimer = null;

    function ensureAdsFlash() {
        if (adsFlashEl || !adsBtnRef) return adsFlashEl;
        adsFlashEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        adsFlashEl.setAttribute('viewBox', '0 0 40 20');
        adsFlashEl.setAttribute('class', 'ads-flash');
        adsFlashEl.setAttribute('aria-hidden', 'true');
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('x', '20');
        t.setAttribute('y', '14.5');
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('font-family', 'Arial Black, Arial, sans-serif');
        t.setAttribute('font-size', '13');
        t.setAttribute('font-weight', '900');
        t.setAttribute('fill', '#ffffff');
        t.textContent = 'ads';
        adsFlashEl.appendChild(t);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', '2');
        line.setAttribute('y1', '17.5');
        line.setAttribute('x2', '38');
        line.setAttribute('y2', '2.5');
        adsFlashEl.appendChild(line);
        adsBtnRef.appendChild(adsFlashEl);
        return adsFlashEl;
    }

    // Dipanggil guard saat memblokir redirect iklan: tombol ADS kedip
    // ikon "ads coret"-nya beberapa detik, supaya user tahu guard kerja.
    function flashAdsBlocked() {
        if (!adsBtnRef) return;
        const el = ensureAdsFlash();
        if (!el) return;
        el.style.display = 'block';
        adsBtnRef.classList.add('is-flashing');
        clearTimeout(adsFlashTimer);
        adsFlashTimer = setTimeout(() => {
            if (adsFlashEl) adsFlashEl.style.display = 'none';
            if (adsBtnRef) adsBtnRef.classList.remove('is-flashing');
        }, 3000);
    }
    // notifyAdBlocked() dipanggil guard (jalan juga di frame tanpa panel).
    // Tiap frame punya closure sendiri: kalau panel tidak ada di frame ini,
    // panggilan lewat postMessage ke frame utama, yang menyalakan ikon
    // "ads kecil dicoret" di tombol ADS selama beberapa detik.
    function notifyAdBlocked() {
        if (window !== window.top) {
            try {
                window.top.postMessage({ dayVjg: 'adsBlocked' }, '*');
            } catch (e) { /* cross-origin: abaikan */ }
            return;
        }
        flashAdsBlocked();
    }

    window.addEventListener('message', (e) => {
        if (!e.data || e.data.dayVjg !== 'adsBlocked') return;
        flashAdsBlocked();
    });

    function currentHostForUi() {
        return host;
    }

    function syncAdsButton() {
        if (!adsBtnRef) return;
        const isGuardedNow = isHostGuarded(currentHostForUi());
        adsBtnRef.classList.toggle('is-guarded', isGuardedNow);
        adsBtnRef.disabled = isGuardedNow;
        adsBtnRef.setAttribute('aria-disabled', isGuardedNow ? 'true' : 'false');
        adsBtnRef.title = isGuardedNow
            ? currentHostForUi() + ' is already guarded by redirect guard'
            : 'Guard this site: ' + currentHostForUi();
    }

    async function onAdsClick(btn) {
        if (btn.classList.contains('is-guarded')) return;

        btn.classList.add('is-busy');
        try {
            const result = await addToGuardList(currentHostForUi());

            if (result === 'exists') {
                toast('ℹ️ ' + currentHostForUi() + ' is already in the list', 3000);
            } else {
                toast('🛡 ' + currentHostForUi() + ' is now guarded', 3000);
            }

            // Host ini is now guarded -> pasang guard tanpa reload.
            const nowGuarded = decideGuarded();
            if (nowGuarded && !guarded) {
                guarded = true;
                installGuards();
            }
            syncAdsButton();
        } catch (err) {
            console.error('[vjg] daftar gagal:', err);
            toast('❌ Failed: ' + err.message, 4000);
        } finally {
            btn.classList.remove('is-busy');
            syncAdsButton();
        }
    }

    // UI diberi tahu kalau daftar berubah dari refresh background
    onGuardChange = () => syncAdsButton();

    /* ======================================================================
       DRAG
       ====================================================================== */

    function makeDraggable(el) {
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;
        const IGNORE = '.jump-close-btn, .jump-toggle-back, .jump-switch-btn, .jump-ads-btn, .jump-boost-btn, .jump-menu';

        function startDrag(clientX, clientY) {
            el.isCurrentlyDragging = true;
            el.dataset.hasMoved = 'false';
            el.style.bottom = '';
            el.setAttribute('data-dragged', 'true');
            startX = clientX;
            startY = clientY;
            initialLeft = el.offsetLeft;
            initialTop = el.offsetTop;
        }

        function endDrag() {
            isDragging = false;
            setTimeout(() => { if (el) el.isCurrentlyDragging = false; }, 50);
        }

        el.addEventListener('mousedown', (e) => {
            if (e.target.closest(IGNORE)) return;
            e.stopPropagation();
            isDragging = true;
            startDrag(e.clientX, e.clientY);
        });

        el.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            e.preventDefault();
            el.dataset.hasMoved = 'true';
            el.style.left = (initialLeft + (e.clientX - startX)) + 'px';
            el.style.top = (initialTop + (e.clientY - startY)) + 'px';
            el.style.transform = 'none';
        });

        el.addEventListener('mouseup', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            endDrag();
        });

        el.addEventListener('touchstart', (e) => {
            if (e.target.closest(IGNORE)) return;
            const t = e.touches[0];
            isDragging = true;
            startDrag(t.clientX, t.clientY);
        }, { passive: false });

        el.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            e.preventDefault();
            const t = e.touches[0];
            el.dataset.hasMoved = 'true';
            el.style.left = (initialLeft + (t.clientX - startX)) + 'px';
            el.style.top = (initialTop + (t.clientY - startY)) + 'px';
            el.style.transform = 'none';
        }, { passive: false });

        el.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            endDrag();
        }, { passive: false });
    }

    function clampToBoundary(el) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const rect = el.getBoundingClientRect();

        let left = parseFloat(el.style.left) || 20;
        let top = parseFloat(el.style.top) || (h / 2 - 25);

        left = Math.max(0, Math.min(left, Math.max(0, w - rect.width)));
        top = Math.max(0, Math.min(top, Math.max(0, h - rect.height)));

        el.style.left = left + 'px';
        el.style.top = top + 'px';
        el.style.transform = 'none';
    }

    /* ======================================================================
       BUILD UI
       ====================================================================== */

    let muteBtnRef = null;
    let speedBtnRef = null;
    let boostBtnRef = null;
    let rowJumpRef = null;
    let rowAdsRef = null;
    let rowVolRef = null;
    let btnMinus30Ref = null;
    let btnPlus30Ref = null;

    function syncMuteButton(video) {
        if (!muteBtnRef) return;
        const muted = video ? !!video.muted : false;
        muteBtnRef.classList.toggle('is-muted', muted);
        muteBtnRef.title = muted ? 'Unmute' : 'Mute';
    }

    function makeButton(innerHTML, fn, title) {
        const btn = document.createElement('button');
        btn.innerHTML = innerHTML;
        if (title) btn.title = title;
        btn.onclick = (e) => {
            e.stopPropagation();
            if (globalControls && globalControls.dataset.hasMoved === 'true') return;
            fn(btn);
        };
        return btn;
    }

    function applyBtnVis() {
        // Sembunyikan/tampilkan tiap tombol, lalu baris yang kosong.
        for (const { id } of BTN_DEFS) {
            const el = btnRefs[id];
            if (el) el.style.display = btnVis[id] ? '' : 'none';
        }
        if (rowAdsRef) {
            rowAdsRef.style.display = btnVis.ads ? 'flex' : 'none';
        }
        if (rowJumpRef) {
            const anyJump = ['m30', 'm5', 'p5', 'p30', 'boost'].some((id) => btnVis[id]);
            rowJumpRef.style.display = anyJump ? 'flex' : 'none';
        }
        if (rowVolRef) {
            const anyVol = ['voldn', 'mute', 'volup', 'speed'].some((id) => btnVis[id]);
            rowVolRef.style.display = anyVol ? 'flex' : 'none';
        }
        // Keluar dari kondisi boost aktif kalau tombolnya disembunyikan.
        if (!btnVis.boost && isBoosted()) {
            boostOn = false;
            holdActive = false;
            endBoost();
            syncBoost(boostBtnRef);
        }

        const video = getActiveVideo();
        syncMuteButton(video);
        if (speedBtnRef) {
            const r = video ? video.playbackRate : lastSpeed;
            speedBtnRef.textContent = formatSpeed(r);
            applySpeedColor(speedBtnRef, r);
        }
        if (boostBtnRef) applySpeedColor(boostBtnRef, isBoosted() ? 2 : 1);
    }

    function initControls() {
        if (globalControls) return globalControls;

        const box = document.createElement('div');
        box.className = 'jump-controls-left';
        // Status panel (terbuka/tertutup) diingat antar reload.
        if (GM_getValue('jumpHidden', '0') === '1') box.classList.add('hidden');
        box.isCurrentlyDragging = false;
        box.dataset.hasMoved = 'false';
        makeDraggable(box);

        /* CLOSE */
        const closeBtn = document.createElement('button');
        closeBtn.className = 'jump-close-btn';
        closeBtn.textContent = '×';
        closeBtn.title = 'Hide';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            box.classList.add('hidden');
            GM_setValue('jumpHidden', '1');
        };
        closeBtn.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(closeBtn);

        /* MENU ± (pengganti switch ⇄): pilih tombol yang tampil */
        const switchBtn = document.createElement('button');
        switchBtn.className = 'jump-switch-btn';
        switchBtn.textContent = '±';
        switchBtn.title = 'Show/hide buttons, size';
        switchBtn.onclick = (e) => {
            e.stopPropagation();
            toggleMenu();
        };
        switchBtn.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(switchBtn);

        /* PANEL MENU */
        const menu = document.createElement('div');
        menu.className = 'jump-menu';
        menu.style.display = 'none';

        /* Baris judul + tombol reset */
        const menuHead = document.createElement('div');
        menuHead.className = 'jump-menu-head';

        const menuTitle = document.createElement('div');
        menuTitle.className = 'jump-menu-title';
        menuTitle.textContent = 'Visible buttons';
        menuHead.appendChild(menuTitle);

        const resetBtn = document.createElement('button');
        resetBtn.className = 'jump-menu-reset';
        resetBtn.textContent = 'Reset';
        resetBtn.title = 'Show all buttons, size back to default';
        resetBtn.onclick = (e) => {
            e.stopPropagation();
            // Checklist semua + ukuran balik default.
            for (const id of ALL_BTN_IDS) btnVis[id] = true;
            saveBtnVis();
            btnSize = BTN_SIZE_DEFAULT;
            saveBtnSize();
            applyBtnSize();
            renderMenuRows();
            sizeVal.textContent = btnSize + 'px';
            toast('Menu reset', 1200);
        };
        menuHead.appendChild(resetBtn);

        menu.appendChild(menuHead);

        /* Daftar tombol (checkbox) */
        const menuList = document.createElement('div');
        menuList.className = 'jump-menu-list';
        menu.appendChild(menuList);

        function renderMenuRows() {
            menuList.innerHTML = '';
            for (const def of BTN_DEFS) {
                const row = document.createElement('label');
                row.className = 'jump-menu-row';

                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.setAttribute('data-btn', def.id);
                cb.checked = btnVis[def.id];
                cb.onchange = (e) => {
                    e.stopPropagation();
                    btnVis[def.id] = cb.checked;
                    saveBtnVis();
                    applyBtnVis();
                };

                const txt = document.createElement('span');
                txt.textContent = def.label;

                row.appendChild(cb);
                row.appendChild(txt);
                menuList.appendChild(row);
            }
        }

        renderMenuRows();

        /* UKURAN TOMBOL */
        const menuFootSize = document.createElement('div');
        menuFootSize.className = 'jump-menu-foot jump-menu-size';

        const sizeLabel = document.createElement('span');
        sizeLabel.className = 'jump-menu-size-label';
        sizeLabel.textContent = 'Button size';

        const sizeDown = document.createElement('button');
        sizeDown.className = 'jump-menu-size-btn';
        sizeDown.textContent = '−';
        sizeDown.title = 'Smaller';
        sizeDown.onclick = (e) => {
            e.stopPropagation();
            btnSize = Math.max(BTN_SIZE_MIN, btnSize - BTN_SIZE_STEP);
            saveBtnSize();
            applyBtnSize();
            sizeVal.textContent = btnSize + 'px';
            if (btnSize === BTN_SIZE_MIN) toast('Minimum size ' + BTN_SIZE_MIN + 'px', 1200);
        };

        const sizeVal = document.createElement('span');
        sizeVal.className = 'jump-menu-size-val';
        sizeVal.textContent = btnSize + 'px';

        const sizeUp = document.createElement('button');
        sizeUp.className = 'jump-menu-size-btn';
        sizeUp.textContent = '+';
        sizeUp.title = 'Bigger';
        sizeUp.onclick = (e) => {
            e.stopPropagation();
            btnSize = Math.min(BTN_SIZE_MAX, btnSize + BTN_SIZE_STEP);
            saveBtnSize();
            applyBtnSize();
            sizeVal.textContent = btnSize + 'px';
            if (btnSize === BTN_SIZE_MAX) toast('Maximum size ' + BTN_SIZE_MAX + 'px', 1200);
        };

        menuFootSize.appendChild(sizeLabel);
        menuFootSize.appendChild(sizeDown);
        menuFootSize.appendChild(sizeVal);
        menuFootSize.appendChild(sizeUp);
        menu.appendChild(menuFootSize);

        box.appendChild(menu);

        function toggleMenu() {
            const open = menu.style.display === 'none';
            menu.style.display = open ? 'block' : 'none';
            box.classList.toggle('menu-open', open);
            if (open) {
                // Sinkronkan centang dengan state terkini
                for (const { id } of BTN_DEFS) {
                    const cb = menu.querySelector('input[data-btn="' + id + '"]');
                    if (cb) cb.checked = btnVis[id];
                }
            }
        }
        box.toggleMenu = toggleMenu;

        /* REOPEN */
        const toggleBack = document.createElement('div');
        toggleBack.className = 'jump-toggle-back';
        toggleBack.textContent = '▶';
        toggleBack.title = 'Show controls';
        toggleBack.onclick = (e) => {
            e.stopPropagation();
            box.classList.remove('hidden');
            GM_setValue('jumpHidden', '0');
        };
        toggleBack.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(toggleBack);

        /* BARIS 1: ADS */
        // Ikon "ads dicoret" gaya universalvideojump lama: teks ADS putih +
        // garis merah lewat SVG. SVG dipakai supaya tulisannya tetap tajam
        // dan tidak ikut gaya teks milik situs.
        const ADS_ICON = `<svg viewBox="0 0 40 20" width="34" height="17" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <text x="20" y="14.5" text-anchor="middle" font-family="Arial Black, Arial, sans-serif"
                  font-size="13" font-weight="900" fill="#ffffff" letter-spacing="0.5">ADS</text>
            <line x1="2" y1="17.5" x2="38" y2="2.5" stroke="#ff4d4d" stroke-width="2.6" stroke-linecap="round"/>
        </svg>`;
        rowAdsRef = document.createElement('div');
        rowAdsRef.className = 'jump-row';
        adsBtnRef = makeButton(
            ADS_ICON,
            (btn) => onAdsClick(btn),
            'Guard this site'
        );
        adsBtnRef.classList.add('jump-ads-btn');
        adsBtnRef.setAttribute('aria-label', 'ADS');
        btnRefs.ads = adsBtnRef;
        rowAdsRef.appendChild(adsBtnRef);
        box.appendChild(rowAdsRef);

        /* BARIS 2: playback */
        rowJumpRef = document.createElement('div');
        rowJumpRef.className = 'jump-row';

        btnMinus30Ref = makeButton('-30', () => jump(-30), 'Back 30 sec');
        const btnMinus5 = makeButton('-5', () => jump(-5), 'Back 5 sec');
        const btnPlus5 = makeButton('+5', () => jump(5), 'Forward 5 sec');
        btnPlus30Ref = makeButton('+30', () => jump(30), 'Forward 30 sec');
        // Tombol 2x: mode Standar. Klik = toggle (2x menyala/2x mati).
        // Tahan = kecepatan 2x sementara, lepas = balik kecepatan normal.
        boostBtnRef = makeButton('2x', () => {
            // Lepas dari tahan lama memicu 'click' satu kali: buang dulu.
            if (suppressClick) { suppressClick = false; return; }
            boostOn = !boostOn;
            if (boostOn) beginBoost(); else endBoost();
            syncBoost(boostBtnRef);
            toast(boostOn ? '2x' : '1x', 1000);
        }, 'Click: toggle 2x — Hold: temporary 2x');
        boostBtnRef.classList.add('jump-boost-btn');
        addHoldBoost(boostBtnRef);

        btnRefs.m30 = btnMinus30Ref;
        btnRefs.m5 = btnMinus5;
        btnRefs.p5 = btnPlus5;
        btnRefs.p30 = btnPlus30Ref;
        btnRefs.boost = boostBtnRef;

        rowJumpRef.appendChild(btnMinus30Ref);
        rowJumpRef.appendChild(btnMinus5);
        rowJumpRef.appendChild(btnPlus5);
        rowJumpRef.appendChild(btnPlus30Ref);
        rowJumpRef.appendChild(boostBtnRef);
        box.appendChild(rowJumpRef);

        /* BARIS 3: volume + speed (mode Full) */
        rowVolRef = document.createElement('div');
        rowVolRef.className = 'jump-row';

        const volDown = makeButton('♫-', () => changeVolume(-10), 'Volume -10%');
        muteBtnRef = makeButton('♫', () => toggleMute(), 'Mute');
        muteBtnRef.classList.add('jump-mute-btn');
        const volUp = makeButton('♫+', () => changeVolume(10), 'Volume +10%');
        speedBtnRef = makeButton(formatSpeed(lastSpeed), (btn) => cycleSpeed(btn), 'Playback speed');

        btnRefs.voldn = volDown;
        btnRefs.mute = muteBtnRef;
        btnRefs.volup = volUp;
        btnRefs.speed = speedBtnRef;

        rowVolRef.appendChild(volDown);
        rowVolRef.appendChild(muteBtnRef);
        rowVolRef.appendChild(volUp);
        rowVolRef.appendChild(speedBtnRef);
        box.appendChild(rowVolRef);

        globalControls = box;
        applyBtnVis();
        applyBtnSize();
        syncAdsButton();

        addFullscreenListener(() => setTimeout(() => updatePosition(), 150));

        window.addEventListener('resize', () => {
            setTimeout(() => {
                if (globalControls && globalControls.hasAttribute('data-dragged') && !globalControls.isCurrentlyDragging) {
                    clampToBoundary(globalControls);
                }
            }, 200);
        });

        return globalControls;
    }

    /* ======================================================================
       ATTACH / DETACH
       ====================================================================== */

    function restoreParentPosition(parent) {
        if (!parent) return;
        const prev = parentPrevPosition.get(parent);
        if (prev !== undefined) {
            parent.style.position = prev;
            parentPrevPosition.delete(parent);
        }
    }

    function detach() {
        if (!globalControls) return;
        const parent = globalControls.parentElement;
        if (parent) {
            restoreParentPosition(parent);
            parent.removeChild(globalControls);
        }
    }

    function updatePosition() {
        const video = getActiveVideo();
        if (!video) return;

        const fs = getFullscreenElement();
        const target = fs || video.parentElement;
        if (!target) return;

        const container = initControls();
        if (container.isCurrentlyDragging) return;

        if (!fs) {
            const currentPos = getComputedStyle(video.parentElement).position;
            if (currentPos === 'static') {
                parentPrevPosition.set(video.parentElement, video.parentElement.style.position || '');
                video.parentElement.style.position = 'relative';
            }
        }

        const isNew = container.parentElement !== target;

        if (target.lastElementChild !== container) {
            target.appendChild(container);
        }

        if (isNew) {
            if (!container.hasAttribute('data-dragged')) {
                container.style.left = '20px';
                container.style.top = 'calc(50% - 25px)';
                container.style.bottom = 'auto';
            } else {
                setTimeout(() => clampToBoundary(container), 50);
            }
        }
    }

    /* ======================================================================
       LAZY LOOP
       ====================================================================== */

    let loopId = null;
    let lastSeen = 0;

    function reapplySpeed() {
        if (isBoosted()) {
            const v = getActiveVideo();
            if (v) applySpeed(v, BOOST_RATE);
            return;
        }
        if (!speedTouched && lastSpeed === 1) return;
        const video = getActiveVideo();
        if (!video) return;
        if (Math.abs(video.playbackRate - lastSpeed) < 0.01) return;
        applySpeed(video, lastSpeed);
    }

    function tick() {
        if (document.hidden) return;

        const video = getActiveVideo();

        if (!video) {
            if (lastSeen && Date.now() - lastSeen > 4000) stopLoop();
            return;
        }

        lastSeen = Date.now();
        updatePosition();
        reapplySpeed();
        syncMuteButton(video);
    }

    function startLoop() {
        if (loopId) return;
        lastSeen = Date.now();
        loopId = setInterval(tick, 800);
        tick();
    }

    function stopLoop() {
        if (loopId) {
            clearInterval(loopId);
            loopId = null;
        }
        detach();
        lastSeen = 0;
    }

    document.addEventListener('play', (e) => {
        if (e.target && e.target.tagName === 'VIDEO') startLoop();
    }, true);

    document.addEventListener('loadedmetadata', (e) => {
        if (e.target && e.target.tagName === 'VIDEO') startLoop();
    }, true);

    // Kalau situs sendiri mengubah rate, kita ambil alih lagi
    document.addEventListener('ratechange', (e) => {
        if (!e.target || e.target.tagName !== 'VIDEO') return;
        if (isBoosted()) return;
        if (!speedTouched && lastSpeed === 1) return;
        if (Math.abs(e.target.playbackRate - lastSpeed) < 0.01) return;
        applySpeed(e.target, lastSpeed);
    }, true);

    document.addEventListener('volumechange', (e) => {
        if (!e.target || e.target.tagName !== 'VIDEO') return;
        syncMuteButton(e.target);
    }, true);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        if (getActiveVideo()) startLoop();
    });

    /* ======================================================================
       KEYBOARD
       ====================================================================== */

    if (!window.dayVjgKeys) {
        window.dayVjgKeys = true;

        document.addEventListener('keydown', function (e) {
            const t = e.target;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;

            switch (e.key) {
                case 'ArrowLeft': jump(-30); break;
                case 'ArrowRight': jump(30); break;
                case ',': jump(-5); break;
                case '.': jump(5); break;
                case '-': changeVolume(-10); break;
                case '=': changeVolume(10); break;
                case 'm': case 'M': toggleMute(); break;
                default: return;
            }
        });
    }

    /* ======================================================================
       STYLE
       ====================================================================== */

    const style = document.createElement('style');
    style.textContent = `
.jump-controls-left {
    --jump-btn-size: 44px;
    --jump-btn-font: 17px;
    --jump-btn-ads-font: 14px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    flex-wrap: nowrap;
    gap: 6px;
    position: absolute;
    left: 20px;
    top: calc(50% - 25px);
    bottom: auto;
    transform: none;
    z-index: 2147483647;
    padding: 6px 8px;
    border-radius: 14px;
    background: rgba(0,0,0,0.15);
    cursor: grab;
    overflow: visible;
    box-sizing: border-box;
    max-width: calc(100vw - 24px);
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
}

.jump-controls-left:active { cursor: grabbing; }

.jump-row {
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    justify-content: center;
}

.jump-close-btn {
    position: absolute;
    top: -22px;
    left: 8px;
    background: rgba(0,0,0,0.55) !important;
    color: #fff !important;
    border: none;
    border-radius: 6px !important;
    width: 24px !important;
    height: 24px !important;
    min-width: 24px !important;
    min-height: 24px !important;
    padding: 0 !important;
    font-size: 16px !important;
    font-weight: bold;
    display: flex !important;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 2147483647;
}

.jump-close-btn:hover { background: rgba(255,77,77,.8) !important; }

.jump-switch-btn {
    position: absolute;
    top: -22px;
    right: 8px;
    background: rgba(0,0,0,0.55) !important;
    color: #fff !important;
    border: none;
    border-radius: 6px !important;
    width: 24px !important;
    height: 24px !important;
    min-width: 24px !important;
    min-height: 24px !important;
    padding: 0 !important;
    font-size: 13px !important;
    font-weight: bold;
    display: flex !important;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 2147483647;
}

.jump-switch-btn:hover { background: rgba(255,255,255,.3) !important; }

/* Menu ±: daftar tombol yang tampil. Saat menu terbuka, menu digeser ke
   kiri panel supaya tidak menutupi tombol-tombol panel di sebelah kanan. */
.jump-menu {
    position: absolute;
    top: 6px;
    right: 34px;
    min-width: 190px;
    max-width: min(260px, calc(100vw - 40px));
    max-height: 55vh;
    overflow-y: auto;
    background: rgba(18,18,22,.96);
    border: 1px solid rgba(255,255,255,.12);
    border-radius: 10px;
    padding: 8px 6px;
    z-index: 2147483647;
    box-shadow: 0 6px 24px rgba(0,0,0,.5);
    font: 12px/1.3 system-ui, sans-serif;
    color: #fff;
    cursor: default;
}

/* Saat menu terbuka: panel digeser ke kiri biar menu (yang nempel di kanan
   panel) tidak menutupi tombol-tombol panel. Panel balik lagi saat menu
   ditutup. */
.jump-controls-left.menu-open {
    transform: translateX(calc(-1 * min(260px, calc(100vw - 40px)) + 34px));
}

/* Kalau panel sedang digeser (karena menu), drag jangan menimpa transform
   yang sudah diatur menu; user bebas drag lagi setelah menu ditutup. */
.jump-controls-left.menu-open[data-dragged="true"] {
    transform: translateX(calc(-1 * min(260px, calc(100vw - 40px)) + 34px));
}

.jump-menu-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px 6px;
}

.jump-menu-title {
    flex: 1;
    font-weight: 700;
    letter-spacing: .04em;
    text-transform: uppercase;
    opacity: .6;
    font-size: 10px;
    padding: 0;
}

.jump-menu-reset {
    background: rgba(255,255,255,.12);
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 3px 8px;
    font: 10px/1.2 system-ui, sans-serif;
    cursor: pointer;
    white-space: nowrap;
}

.jump-menu-reset:hover { background: rgba(255,255,255,.25); }

.jump-menu-list { max-height: 40vh; overflow-y: auto; }

.jump-menu-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;
    user-select: none;
}

.jump-menu-row:hover { background: rgba(255,255,255,.1); }

.jump-menu-row input {
    accent-color: #2ea86a;
    width: 14px;
    height: 14px;
    margin: 0;
    cursor: pointer;
}

.jump-menu-foot {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px 2px;
    border-top: 1px solid rgba(255,255,255,.1);
    margin-top: 4px;
}

.jump-menu-size-label {
    flex: 1;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: .04em;
    opacity: .6;
}

.jump-menu-size-btn {
    background: rgba(255,255,255,.12);
    color: #fff;
    border: none;
    border-radius: 6px;
    width: 22px;
    height: 22px;
    min-width: 22px;
    min-height: 22px;
    padding: 0;
    font: bold 14px/1 system-ui, sans-serif;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
}

.jump-menu-size-btn:hover { background: rgba(255,255,255,.25); }

.jump-menu-size-val {
    min-width: 34px;
    text-align: center;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
}

.jump-toggle-back {
    display: none;
    background: rgba(0,0,0,0.8);
    color: #fff;
    padding: 8px;
    border-radius: 50%;
    cursor: pointer;
    font-size: 12px;
    width: 20px;
    height: 20px;
    align-items: center;
    justify-content: center;
}

.jump-controls-left.hidden {
    background: transparent;
    padding: 0;
    width: 35px;
    height: 35px;
}

.jump-controls-left.hidden > * { display: none !important; }
.jump-controls-left.hidden .jump-toggle-back { display: flex !important; }

.jump-controls-left button {
    flex-shrink: 0;
    background: rgba(0,0,0,0.5);
    border: none;
    color: #fff;
    border-radius: 12px;
    padding: 8px 14px;
    font-size: var(--jump-btn-font);
    cursor: pointer;
    transition: background 0.2s, transform 0.15s;
    min-width: var(--jump-btn-size);
    min-height: var(--jump-btn-size);
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-tap-highlight-color: transparent;
    font-family: inherit;
}

.jump-controls-left button:hover { background: rgba(255,255,255,0.3); }
.jump-controls-left button:active { background: rgba(255,255,255,0.5); transform: scale(0.95); }

/* Tombol ADS: ikon SVG teks ADS + garis coret merah. Ukuran ikon ikut
   ukuran tombol (--jump-btn-size), jadi tetap proporsional saat dibesarkan. */
.jump-ads-btn { padding: 8px 10px; }
.jump-ads-btn svg {
    display: block;
    pointer-events: none;
    width: calc(var(--jump-btn-size) * 0.78);
    height: auto;
}
.jump-ads-btn svg text { font-size: var(--jump-btn-ads-font); }

/* Ikon "ads kecil + coret" di pojok: tombol ADS jelas kalau video lagi
   dibajak ke tab iklan (popunder/redirect). Muncul saat panel baru saja
   memblokir percobaan iklan, hilang lagi setelah beberapa detik. */
.jump-ads-btn .ads-flash {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 9px;
    height: 9px;
    pointer-events: none;
}
.jump-ads-btn { position: relative; }
.jump-ads-btn .ads-flash line { stroke: #ff4d4d; stroke-width: 2.4; stroke-linecap: round; }

.jump-ads-btn.is-guarded {
    background: rgba(31,143,78,0.9) !important;
    cursor: default;
    pointer-events: none;
    opacity: 1;
}

.jump-ads-btn.is-busy { opacity: .6; }

/* Tombol 2x: menyala saat boost aktif, garis bawah saat toggle terkunci */
.jump-boost-btn.is-locked { text-decoration: underline; text-underline-offset: 3px; }

/* Warna kecepatan: 0.5 merah, 2x hijau (berlaku juga di mode Standar) */
.jump-controls-left button.spd-05 { background: rgba(220,53,69,0.85) !important; }
.jump-controls-left button.spd-2 { background: rgba(31,143,78,0.9) !important; }
.jump-boost-btn.spd-2 { background: rgba(31,143,78,0.9) !important; }

/* Tombol mute: ♫ dicoret saat aktif */
.jump-mute-btn.is-muted { text-decoration: line-through; text-decoration-thickness: 2px; opacity: .75; }

@media (max-width: 768px) {
    .jump-controls-left { left: 8px; gap: 5px; padding: 4px 6px; }
    .jump-row { gap: 5px; }
    /* Ukuran tombol dari menu ± (--jump-btn-size) tetap dipakai di mobile;
       hanya padding/radius yang dikecilkan. */
    .jump-controls-left button {
        padding: 6px 9px;
        border-radius: 9px;
    }
    .jump-close-btn, .jump-switch-btn {
        top: -20px;
        width: 20px !important; height: 20px !important;
        min-width: 20px !important; min-height: 20px !important;
        font-size: 12px !important;
    }
    .jump-close-btn { left: 4px; }
    .jump-switch-btn { right: 4px; }
    .jump-ads-btn { padding: 6px 7px; }
}
`;

    (document.head || document.documentElement).appendChild(style);

    /* ======================================================================
       INIT UI
       ====================================================================== */

    function boot() {
        // PENTING: panel TIDAK ditempel ke body di sini.
        // Panel hanya dibuat & ditempel oleh updatePosition(), yang
        // langsung berhenti kalau tidak ada <video>. Ini logika yang sama
        // dengan universalvideojump: tidak ada video = tidak ada panel.
        if (!document.body) return;
        if (getActiveVideo()) startLoop();
        else observeFirstVideo();
    }

    // Kalau halaman belum punya video, tunggu sampai ada, baru nyalakan loop.
    let firstVideoObserver = null;

    function observeFirstVideo() {
        if (firstVideoObserver) return;
        try {
            firstVideoObserver = new MutationObserver(() => {
                if (!document.body) return;
                if (!getActiveVideo()) return;
                firstVideoObserver.disconnect();
                firstVideoObserver = null;
                startLoop();
            });
            firstVideoObserver.observe(document.body, { childList: true, subtree: true });
        } catch (e) {
            log('observer video gagal', e);
        }
    }

    if (document.body) {
        boot();
    } else {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    }

})();
