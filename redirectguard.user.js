// ==UserScript==
// @name         #day Redirect Guard (Video Player)
// @namespace    https://github.com/ardieperdana
// @version      2.1
// @description  Blokir redirect iklan + popunder di player video. Aktif HANYA di situs yang terdaftar di Firebase adBlockDomains/ (daftarkan lewat ikon ADS dicoret di Universal Video Jump).
// @author       day
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/redirectguard.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/redirectguard.user.js
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @connect      test-36da0.firebaseio.com
// @connect      identitytoolkit.googleapis.com
// @run-at       document-start
// ==/UserScript==

/* ============================================================================
   CARA KERJA

   1. Daftar situs yang dijaga disimpan di Firebase:
          <db>/adBlockDomains/  ->  { "cdn2_acezimg_com": "cdn2.acezimg.com", ... }

      Menambah situs TIDAK lewat file ini. Buka situsnya, lalu klik ikon
      "ADS dicoret" di panel Universal Video Jump. Hostname halaman itu
      langsung masuk daftar.

   2. Script ini jalan di semua situs (@match semua URL), tapi guard-nya
      tidak melakukan apa pun kalau hostname tidak ada di daftar.
      Daftar di-cache di GM_setValue supaya keputusan "aktif/tidak" bisa
      diambil sinkron di document-start; cache di-refresh dari Firebase
      di background.

   3. Di dalam situs yang dijaga, semua origin lain diblokir
      (window.open, a[target=_blank], Navigation API, meta refresh,
      submit form, timeupdate/ended media).

   OPSI PER SITUS (opsional, hanya kalau butuh pengecualian)
     hosts            hostname persis atau parent domain-nya.
     muteMediaEvents  default ['timeupdate', 'ended']. Isi [] kalau
                      progress bar situs butuh timeupdate.
     block            RegExp/string untuk URL SAMA-origin yang tetap iklan.
     allow            RegExp/string untuk origin lain yang sah (CDN player).
   ============================================================================ */

(() => {
    'use strict';

    /* ------------------------------ CONFIG ------------------------------ */

    const FIREBASE = {
        apiKey: 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k',
        dbUrl: 'https://test-36da0.firebaseio.com',
        pathAdBlockDomains: 'adBlockDomains'
    };

    const CLOUD = !!(FIREBASE.apiKey && FIREBASE.dbUrl);

    const LIST_URL = FIREBASE.dbUrl + '/' + FIREBASE.pathAdBlockDomains + '.json';

    // Cache daftar situs (dipakai untuk keputusan sinkron saat load)
    const CACHE_KEY = 'dayAdBlockCache';
    const CACHE_TTL_GUARDED = 60 * 60 * 1000;      // 1 jam kalau host sedang dijaga
    const CACHE_TTL_OTHER = 5 * 60 * 1000;         // 5 menit kalau belum, biar situs
                                                   // yang baru didaftarkan cepat kebaca
    const MIN_REFRESH_MS = 60 * 1000;              // jangan GET Firebase lebih sering dari ini

    // Opsi per situs. Entri OPSIONAL: tanpa entri pun situs yang ada di
    // daftar Firebase tetap dijaga dengan config default.
    const SITES = [
        {
            id: 'aaceimg',
            hosts: ['aaceimg.com'],            // semua subdomain ikut
            muteMediaEvents: ['timeupdate', 'ended'],
        },
        {
            id: 'acezimg',
            hosts: ['acezimg.com'],
            muteMediaEvents: ['timeupdate', 'ended'],
        },
        {
            id: 'slicedrive',
            hosts: ['slicedrive.my.id', 'slicedrive.cloud'],
            muteMediaEvents: ['timeupdate', 'ended'],
        },
    ];

    // Dipakai kalau host dijaga tapi tidak ada entri SITES.
    const DEFAULT_SITE = {
        id: 'default',
        hosts: [],
        muteMediaEvents: ['timeupdate', 'ended'],
    };

    // true = log ke console tiap ada yang diblokir (buat debug situs baru)
    const DEBUG = false;

    // Jaring pengaman: kalau daftar Firebase belum bisa dibaca (rules belum
    // di-publish / offline / cache kosong), situs-situs ini tetap dijaga
    // supaya proteksi lama tidak hilang.
    const SEED_HOSTS = [
        'aaceimg.com',
        'acezimg.com',
        'slicedrive.my.id',
        'slicedrive.cloud',
    ];

    /* ---------------------------- END CONFIG ---------------------------- */

    const log = (...a) => { if (DEBUG) console.info('[#day redirect-guard]', ...a); };

    const host = location.hostname.toLowerCase();

    /* ====================== DAFTAR SITUS DIJAGA ====================== */

    // Cache disimpan sebagai { list: [...], exp: <ms> }
    let guardedList = [];
    let listExp = 0;
    let lastRefreshAt = 0;

    function loadCache() {
        try {
            if (!CLOUD) {
                // Mode lokal: baca daftar yang ditulis universalvideojump.
                const arr = JSON.parse(GM_getValue('dayAdBlockDomains', '[]'));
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

    function saveCache(list) {
        try {
            const guardedNow = matchesList(list);
            GM_setValue(CACHE_KEY, {
                list,
                exp: Date.now() + (guardedNow ? CACHE_TTL_GUARDED : CACHE_TTL_OTHER)
            });
        } catch (e) {
            log('gagal simpan cache', e);
        }
    }

    const norm = (d) => String(d || '').trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');

    function matchesList(list) {
        for (const raw of list) {
            const d = norm(raw);
            if (!d) continue;
            if (host === d || host.endsWith('.' + d)) return true;
        }
        return false;
    }

    // Keputusan sinkron, pakai cache. Kalau cache masih kosong, pakai
    // SEED_HOSTS sebagai jaring pengaman (jangan sampai proteksi hilang
    // cuma karena daftar Firebase belum terbaca).
    function decideGuarded() {
        if (guardedList.length) return matchesList(guardedList);
        return matchesList(SEED_HOSTS);
    }

    let guarded = decideGuarded();

    // Terapkan daftar baru + ubah status guard tanpa reload.
    function applyListUpdate(list, opts = {}) {
        guardedList = Array.isArray(list) ? list.filter((v) => typeof v === 'string') : [];
        if (opts.persist && CLOUD) saveCache(guardedList);
        const nowGuarded = decideGuarded();
        if (nowGuarded !== guarded) {
            guarded = nowGuarded;
            log('status guard berubah ->', guarded);
            if (!guarded) teardown();
            else install();
        }
    }

    // Sinkron antar-tab: kalau tab lain mengubah cache daftar (dari tombol
    // ADS atau refresh Firebase), tab ini langsung ikut tanpa reload.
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
        listen('dayAdBlockDomains', (key, oldValue, newValue) => {
            if (CLOUD) return;
            try {
                applyListUpdate(JSON.parse(newValue || '[]'));
            } catch (e) {
                log('daftar lokal rusak', e);
            }
        });
    }

    /* ---------------------- TRANSPORT (Firebase) ---------------------- */

    let tokenPromise = null;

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

    async function getIdToken() {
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
            if (r.status !== 200) throw new Error('auth HTTP ' + r.status);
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
            // Mode lokal: baca ulang daftar dari GM_setValue (sinkron, murah).
            try {
                const arr = JSON.parse(GM_getValue('dayAdBlockDomains', '[]'));
                applyListUpdate(arr);
            } catch (e) {
                log('gagal baca daftar lokal', e);
            }
            return;
        }
        const now = Date.now();
        if (!opts.force && now < listExp) return;
        // Tetap ada jeda minimum supaya tidak nembak Firebase tiap navigasi.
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

    /* --------------------- OPSI PER SITUS (efektif) --------------------- */

    function resolveSite() {
        return SITES.find((s) => (s.hosts || []).some((h) => host === h || host.endsWith('.' + h))) || DEFAULT_SITE;
    }

    let site = resolveSite();

    const toRe = (p) => (p instanceof RegExp ? p : new RegExp(p, 'i'));

    let MUTE = [];
    let EXTRA_BLOCK = [];
    let ALLOW = [];

    function applySiteConfig() {
        site = resolveSite();
        MUTE = (site.muteMediaEvents || ['timeupdate', 'ended']).map((e) => String(e).toLowerCase());
        EXTRA_BLOCK = (site.block || []).map(toRe);
        ALLOW = (site.allow || []).map(toRe);
    }

    applySiteConfig();

    // URL aman? Kalau URL ini BUKAN redirect iklan -> true.
    // Origin lain diblokir kecuali cocok SITES.allow.
    const isSafe = (raw) => {
        let u;
        try {
            u = new URL(raw, location.href);
        } catch (e) {
            return true; // bukan URL yang bisa diparse -> bukan redirect
        }

        if (u.protocol === 'about:' || u.protocol === 'blob:' ||
            u.protocol === 'javascript:' || u.protocol === 'data:') return true;

        const sameOrigin = u.origin === location.origin;
        const target = u.hostname.toLowerCase();

        if (!sameOrigin) {
            if (ALLOW.some((re) => re.test(target) || re.test(u.href))) return true;
            return false;
        }

        // origin sama tapi path-nya iklan (opsional, lewat site.block)
        return !EXTRA_BLOCK.some((re) => re.test(u.pathname + u.search + u.hash));
    };

    /* ============================ GUARDS ============================ */

    const installed = new Set();

    function mark(name) { installed.add(name); }

    /* --------------------------- 1. window.open --------------------------- */

    const noopWin = new Proxy(function () {}, {
        get(t, p) {
            if (p === Symbol.toPrimitive) return () => '';
            if (p === 'then') return undefined; // jangan dianggap Promise
            if (p === 'closed') return false;
            return noopWin;
        },
        set() { return true; },
        apply() { return noopWin; },
    });

    let origWindowOpen = null;

    function installWindowOpen() {
        if (installed.has('open')) return;
        try {
            origWindowOpen = window.open;
            window.open = function () {
                if (!guarded) return origWindowOpen.apply(window, arguments);
                log('window.open diblokir');
                return noopWin;
            };
            mark('open');
        } catch (e) {
            log('gagal menimpa window.open', e);
        }
    }

    /* ------------- 2. link / form target=_blank ke luar origin ------------- */

    // Banyak popunder tidak memakai window.open, tapi membuat <a target="_blank">
    // lalu memanggil .click(). Jalur ini tidak tersentuh Navigation API.
    const isBlankTarget = (t) => {
        const v = String(t || '').toLowerCase();
        return v === '_blank' || v === '_new';
    };

    function installBlankGuard() {
        if (installed.has('blank')) return;
        try {
            document.addEventListener('click', (e) => {
                if (!guarded) return;

                // composedPath menembus shadow DOM.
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
            }, true);

            mark('blank');
        } catch (e) {
            log('gagal memasang guard _blank', e);
        }
    }

    /* -------------------- 3. guard navigasi (Navigation API) -------------------- */

    // Location.* tidak bisa di-override (propertinya unforgeable),
    // jadi pakai event 'navigate'.
    function installNavigation() {
        if (installed.has('nav')) return;
        try {
            const nav = window.navigation;
            if (nav && typeof nav.addEventListener === 'function') {
                nav.addEventListener('navigate', (e) => {
                    if (!guarded) return;
                    if (e.navigationType === 'traverse') return;          // Back/Forward
                    const dest = e.destination;
                    if (!dest || dest.sameDocument || !dest.url) return;  // hash / SPA

                    if (isSafe(dest.url)) return;

                    if (e.cancelable) {
                        e.preventDefault();
                        log('navigasi diblokir ->', dest.url);
                    } else {
                        log('navigasi TIDAK bisa dibatalkan ->', dest.url);
                    }
                }, true);
                mark('nav');
            } else {
                log('Navigation API tidak tersedia; mengandalkan mute event + window.open');
            }
        } catch (e) {
            log('gagal memasang guard navigasi', e);
        }
    }

    /* ------------------------ 4. mute event media ------------------------ */

    // addEventListener ditimpa SEKALI, tapi hanya membisukan event kalau
    // host sedang dijaga. Situs lain tidak terpengaruh.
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
            mark('media');
        } catch (e) {
            log('gagal menimpa addEventListener', e);
        }
    }

    // Set event yang dibisukan saat ini. Berubah kalau guarded/site berubah.
    const nowMuted = new Set();

    function syncMuteSet() {
        nowMuted.clear();
        if (!guarded) return;
        for (const ev of MUTE) nowMuted.add(ev);
    }

    function installMediaProps() {
        // video.ontimeupdate = fn tidak lewat addEventListener.
        // Getter/setter tetap meneruskan ke perilaku asli kalau host tidak dijaga,
        // jadi situs lain tidak rusak.
        for (const ev of ['timeupdate', 'ended']) {
            if (installed.has('prop:' + ev)) continue;
            try {
                const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'on' + ev);
                if (d && d.configurable && typeof d.get === 'function' && typeof d.set === 'function') {
                    Object.defineProperty(HTMLMediaElement.prototype, 'on' + ev, {
                        configurable: true,
                        enumerable: d.enumerable,
                        get() { return nowMuted.has(ev) ? null : d.get.call(this); },
                        set(v) { if (nowMuted.has(ev)) return; d.set.call(this, v); },
                    });
                    mark('prop:' + ev);
                }
            } catch (e) {
                log('gagal menimpa on' + ev, e);
            }
        }
    }

    /* --------------------------- 5. submit form --------------------------- */

    function installSubmitGuard() {
        if (installed.has('submit')) return;
        try {
            document.addEventListener('submit', (e) => {
                if (!guarded) return;
                const form = e.target;
                const action = form && form.getAttribute && form.getAttribute('action');
                if (!action || isSafe(action)) return;

                // Form target=_blank = popunder, sudah ditangani guard 2.
                if (isBlankTarget(form.getAttribute('target'))) return;

                e.preventDefault();
                e.stopImmediatePropagation();
                log('submit form diblokir ->', action);
            }, true);
            mark('submit');
        } catch (e) {
            log('gagal memasang guard submit', e);
        }
    }

    /* ------------------------ 6. meta refresh ------------------------ */

    const checkMeta = (el) => {
        if (!guarded) return;
        if (!el || el.tagName !== 'META') return;
        if (String(el.getAttribute('http-equiv') || '').toLowerCase() !== 'refresh') return;

        const content = el.getAttribute('content') || '';
        const m = content.match(/url\s*=\s*['"]?([^'";]+)/i);
        if (m && !isSafe(m[1].trim())) {
            el.remove();
            log('meta refresh dihapus ->', m[1].trim());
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
            mark('meta');
        } catch (e) {
            log('gagal memasang observer meta refresh', e);
        }
    }

    /* ------------------------- PASANG / LEPAS ------------------------- */

    function install() {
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

    function teardown() {
        syncMuteSet();
        log('guard nonaktif untuk', host);
    }

    /* ============================== START ============================== */

    // 1. Baca cache (sinkron) -> tentukan guarded.
    loadCache();
    guarded = decideGuarded();

    // 2. Pasang guard sekarang kalau memang dijaga (document-start,
    //    supaya tidak ada redirect yang lolos sebelum kita siap).
    if (guarded) install();

    // 3. Refresh daftar (Firebase, atau GM_setValue di mode lokal).
    //    Sengaja tidak menunggu cache basi, karena situs yang baru
    //    didaftarkan lewat UJ harus cepat kebaca.
    watchListChanges();
    refreshList({ force: true });

    // 4. Kalau top document mengambil alih (bfcache), cek ulang.
    window.addEventListener('pageshow', () => {
        const g = decideGuarded();
        if (g !== guarded) {
            guarded = g;
            if (guarded) install(); else teardown();
        }
    });
})();
