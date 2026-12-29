// ==UserScript==
// @name         #day Universal Video Jump
// @namespace    jump5s
// @version      11.1
// @icon         https://images.icon-icons.com/1094/PNG/512/fastforward1_78486.png
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/universalvideojump.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/universalvideojump.user.js
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @connect      test-36da0.firebaseio.com
// @connect      identitytoolkit.googleapis.com
// @run-at       document-idle
// @all-frames   true
// ==/UserScript==

(function () {
    'use strict';

    /* =======================================================
       KONFIGURASI
       =======================================================
       1. Tombol jump (-30/-5/+5/+30 + volume).
       2. Tombol "ads dicoret": daftarkan hostname halaman ini ke
          Firebase path adBlockDomains/ supaya situs itu dijaga
          redirectguard.user.js.

       Kalau FIREBASE kosong -> tombol ads dicoret masih jalan
       (simpan lokal GM_setValue), redirectguard baca lokal juga.
       ======================================================= */

    const FIREBASE = {
        apiKey: 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k',
        dbUrl: 'https://test-36da0.firebaseio.com',
        pathAdBlockDomains: 'adBlockDomains'
    };

    const CLOUD = !!(FIREBASE.apiKey && FIREBASE.dbUrl);

    const LIST_URL = FIREBASE.dbUrl + '/' + FIREBASE.pathAdBlockDomains + '.json';

    const LOCAL_KEY = 'dayAdBlockDomains';

    /* =======================================================
       DETEKSI DEVICE
       ======================================================= */

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    /* =======================================================
       DOMAIN BLACKLIST
       Cocokkan hostname utuh / akhiran domain, bukan substring
       (biar "notiktok.com" nggak ikut ke-block)
       ======================================================= */

    const blockedSites = [
        'web.telegram.org',
        't.me',
        'youtube.com',
        'daysignature.my.id',
        'chatgpt.com',
        'outlook.com',
        'olx.co.id',
        'tiktok.com'
    ];

    const hostname = location.hostname.toLowerCase();

    if (blockedSites.some(site => hostname === site || hostname.endsWith('.' + site))) {
        console.log('⛔ Script disabled on this site:', hostname);
        return;
    }

    /* =======================================================
       STATE
       ======================================================= */

    let globalControls = null;

    // Mode 0: ads-guard, Vol, -30, -5, +5, +30
    // Mode 1: -5 & +5
    // Mode 2: -30, -5, +5, +30
    let currentMode = parseInt(GM_getValue('jumpMode', '0'), 10) || 0;

    const parentPrevPosition = new WeakMap();

    /* =======================================================
       TOAST
       ======================================================= */

    let toastEl = null;

    function toast(msg, ms = 2500) {
        try {
            if (!document.body) return;
            if (!toastEl) {
                toastEl = document.createElement('div');
                toastEl.style.cssText = `
                    position:fixed; left:50%; bottom:110px;
                    transform:translateX(-50%);
                    background:rgba(20,20,24,.95); color:#fff;
                    font:13px/1.4 system-ui,sans-serif;
                    padding:8px 14px; border-radius:8px;
                    z-index:2147483647; pointer-events:none;
                `;
                document.body.appendChild(toastEl);
            }
            toastEl.textContent = msg;
            clearTimeout(toastEl._t);
            toastEl._t = setTimeout(() => { if (toastEl) { toastEl.remove(); toastEl = null; } }, ms);
        } catch (_) { /* ignore */ }
    }

    /* =======================================================
       GET ACTIVE VIDEO
       ======================================================= */

    function getActiveVideo() {
        const videos = [...document.querySelectorAll('video')];
        if (videos.length === 0) return null;

        const playing = videos.find(v => !v.paused && !v.ended && v.readyState > 2);
        if (playing) return playing;

        return videos.sort((a, b) =>
            (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight)
        )[0] || null;
    }

    /* =======================================================
       FULLSCREEN HELPER
       ======================================================= */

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

    /* =======================================================
       JUMP & VOLUME
       ======================================================= */

    function jump(seconds) {
        const video = getActiveVideo();
        if (!video) return;

        try {
            const target = video.currentTime + seconds;
            if (!Number.isFinite(target)) return;
            video.currentTime = Math.max(0, target);
        } catch (err) {
            // Video DRM (Netflix/Disney+/Prime) atau stream tanpa seek
            console.warn('[Jump] seek gagal:', err && err.name);
            toast('⛔ Video ini tidak bisa di-seek (DRM / live)');
        }
    }

    function changeVolume(delta) {
        const video = getActiveVideo();
        if (!video) return;
        try {
            const v = Math.max(0, Math.min(1, video.volume + (delta / 100)));
            video.volume = v;
        } catch (err) {
            console.warn('[Jump] volume gagal:', err);
        }
    }

    /* =======================================================
       AD-BLOCK REGISTRY (Firebase: adBlockDomains/)
       Isinya daftar SITUS YANG DIJAGA, bukan domain iklan.
       redirectguard.user.js baca path ini untuk tahu situs mana
       yang harus aktif.
       ======================================================= */

    const safeKey = (domain) => domain.replace(/\./g, '_');

    const normalizeDomain = (input) => {
        if (!input) return null;
        let s = String(input).trim().toLowerCase();
        if (!s) return null;
        if (!s.includes('://')) s = 'https://' + s;
        try {
            const u = new URL(s);
            if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
            const h = u.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
            if (!h) return null;
            const isIPv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(h);
            if (!isIPv4 && !/^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*\.[a-z]{2,}$/.test(h)) return null;
            return h;
        } catch {
            return null;
        }
    };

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

    // Anonymous auth (Firebase). Token di-cache 1 jam.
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

    // --- lokal ---
    function localList() {
        try {
            const arr = JSON.parse(GM_getValue(LOCAL_KEY, '[]'));
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    }

    function localSave(arr) {
        GM_setValue(LOCAL_KEY, JSON.stringify(arr));
    }

    // Saat Firebase belum aktif / mode lokal: tulis juga cache yang dibaca
    // redirectguard lama supaya guard di tab lain langsung kebaca.
    function syncLocalCache(list) {
        GM_setValue('dayAdBlockCache', { list, exp: Date.now() + 3600000 });
    }

    // --- daftar (untuk cek "sudah ada") ---
    async function getList() {
        if (!CLOUD) return localList();

        const token = await getIdToken();
        const r = await gmRequest({
            method: 'GET',
            url: LIST_URL + '?auth=' + encodeURIComponent(token)
        });
        if (r.status !== 200) throw new Error('Baca daftar gagal (HTTP ' + r.status + ')');
        const data = JSON.parse(r.responseText || 'null');
        return data ? Object.values(data).filter(v => typeof v === 'string') : [];
    }

    // --- tambah hostname halaman ini ---
    async function addCurrentSite(btn) {
        const clean = normalizeDomain(hostname);
        if (!clean) {
            toast('❌ Hostname tidak valid: ' + hostname);
            return;
        }

        const originalText = btn.innerText;
        btn.innerText = '⏳';
        btn.style.pointerEvents = 'none';

        try {
            const list = await getList();

            if (list.includes(clean)) {
                btn.innerText = 'ℹ️';
                toast('ℹ️ ' + clean + ' sudah ada di daftar');
                return;
            }

            if (!CLOUD) {
                list.push(clean);
                localSave(list);
                syncLocalCache(list);
                btn.innerText = '✅';
                toast('✅ ' + clean + ' dijaga (lokal)');
                return;
            }

            const token = await getIdToken();
            const r = await gmRequest({
                method: 'PUT',
                url: FIREBASE.dbUrl + '/' + FIREBASE.pathAdBlockDomains + '/' + safeKey(clean) + '.json?auth=' + encodeURIComponent(token),
                data: JSON.stringify(clean),
                headers: { 'Content-Type': 'application/json' }
            });
            if (r.status !== 200) throw new Error('Tulis Firebase gagal (HTTP ' + r.status + ')');

            // Perbarui cache bersama (dibaca redirectguard / videojumpguard di
            // tab lain lewat GM_addValueChangeListener) supaya sinkron instan.
            syncLocalCache(list.concat([clean]));

            btn.innerText = '✅';
            toast('🛡 ' + clean + ' dijaga redirectguard');
        } catch (err) {
            console.error('[Jump] addCurrentSite gagal:', err);
            btn.innerText = '⚠️';
            toast('❌ Gagal: ' + err.message, 4000);
        } finally {
            setTimeout(() => {
                btn.innerText = originalText;
                btn.style.pointerEvents = '';
            }, 2000);
        }
    }

    /* =======================================================
       DRAG HANDLER
       ======================================================= */

    function makeDraggable(el) {
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;
        const IGNORE = '.jump-close-btn, .jump-toggle-back, .jump-switch-btn';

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

        // TOUCH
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

        left = Math.max(0, Math.min(left, w - rect.width));
        top = Math.max(0, Math.min(top, h - rect.height));

        el.style.left = left + 'px';
        el.style.top = top + 'px';
        el.style.transform = 'none';
    }

    /* =======================================================
       BUILD CONTROLS
       ======================================================= */

    function initControls() {
        if (globalControls) return globalControls;

        const box = document.createElement('div');
        box.className = 'jump-controls-left';
        if (!isMobile) box.classList.add('hidden');
        box.isCurrentlyDragging = false;
        box.dataset.hasMoved = 'false';
        makeDraggable(box);

        // CLOSE
        const closeBtn = document.createElement('button');
        closeBtn.className = 'jump-close-btn';
        closeBtn.innerText = '×';
        closeBtn.title = 'Sembunyikan';
        closeBtn.onclick = (e) => { e.stopPropagation(); box.classList.add('hidden'); };
        closeBtn.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(closeBtn);

        // SWITCH MODE
        const switchBtn = document.createElement('button');
        switchBtn.className = 'jump-switch-btn';
        switchBtn.innerText = '🔄';
        switchBtn.title = 'Ganti Mode Tombol';
        switchBtn.onclick = (e) => {
            e.stopPropagation();
            currentMode = (currentMode + 1) % 3;
            GM_setValue('jumpMode', String(currentMode));
            updateButtonVisibility();
        };
        switchBtn.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(switchBtn);

        // REOPEN
        const toggleBack = document.createElement('div');
        toggleBack.className = 'jump-toggle-back';
        toggleBack.innerText = '▶';
        toggleBack.title = 'Tampilkan Kontrol';
        toggleBack.onclick = (e) => { e.stopPropagation(); box.classList.remove('hidden'); };
        toggleBack.addEventListener('touchstart', e => e.stopPropagation(), { passive: false });
        box.appendChild(toggleBack);

        function makeButton(label, fn, val) {
            const btn = document.createElement('button');
            btn.innerHTML = label;
            if (val !== undefined) btn.dataset.val = String(val);
            btn.onclick = (e) => {
                e.stopPropagation();
                if (box.dataset.hasMoved === 'true') return;
                fn(btn);
            };
            return btn;
        }

        // Ikon "ads dicoret": teks ADS + garis coret (SVG biar tajam di semua ukuran)
        const ADS_ICON = `<svg viewBox="0 0 40 20" width="34" height="17" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <text x="20" y="14.5" text-anchor="middle" font-family="Arial Black, Arial, sans-serif"
                  font-size="13" font-weight="900" fill="#ffffff" letter-spacing="0.5">ADS</text>
            <line x1="2" y1="17.5" x2="38" y2="2.5" stroke="#ff4d4d" stroke-width="2.6" stroke-linecap="round"/>
        </svg>`;

        const rowTopDefs = [
            { label: ADS_ICON, fn: (btn) => addCurrentSite(btn), title: 'Jaga situs ini (redirectguard)' },
            { label: '♫-', fn: () => changeVolume(-10) },
            { label: '♫+', fn: () => changeVolume(10) }
        ];

        const rowBotDefs = [
            { label: '-30', fn: () => jump(-30), val: -30 },
            { label: '-5', fn: () => jump(-5), val: -5 },
            { label: '+5', fn: () => jump(5), val: 5 },
            { label: '+30', fn: () => jump(30), val: 30 }
        ];

        const rowTop = document.createElement('div');
        rowTop.className = 'jump-row';
        rowTopDefs.forEach(d => {
            const b = makeButton(d.label, d.fn);
            if (d.title) b.title = d.title;
            rowTop.appendChild(b);
        });
        box.appendChild(rowTop);

        const rowBot = document.createElement('div');
        rowBot.className = 'jump-row';
        const botButtons = [];
        rowBotDefs.forEach(d => {
            const b = makeButton(d.label, d.fn, d.val);
            botButtons.push(b);
            rowBot.appendChild(b);
        });
        box.appendChild(rowBot);

        globalControls = box;

        function updateButtonVisibility() {
            if (currentMode === 0) {
                rowTop.style.display = 'flex';
                botButtons.forEach(b => b.style.display = 'flex');
            } else if (currentMode === 1) {
                rowTop.style.display = 'none';
                botButtons.forEach(b => {
                    b.style.display = (Math.abs(parseInt(b.dataset.val, 10)) === 5) ? 'flex' : 'none';
                });
            } else {
                rowTop.style.display = 'none';
                botButtons.forEach(b => b.style.display = 'flex');
            }
        }

        updateButtonVisibility();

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

    /* =======================================================
       ATTACH / DETACH
       ======================================================= */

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

        // Hanya ubah position kalau memang static. Kalau tidak,
        // tata letak situs bisa berubah.
        if (!fs) {
            const currentPos = getComputedStyle(video.parentElement).position;
            if (currentPos === 'static') {
                parentPrevPosition.set(video.parentElement, video.parentElement.style.position || '');
                video.parentElement.style.position = 'relative';
            }
        }

        let isNew = container.parentElement !== target;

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

    /* =======================================================
       LAZY LOOP
       DULU: setInterval(updatePosition, 800) jalan di SEMUA
       situs, selamanya, walau nggak ada video.

       SEKARANG: loop hanya hidup selama ada video. Begitu video
       hilang / tab ditinggal, loop berhenti.
       ======================================================= */

    let loopId = null;
    let lastSeen = 0;

    function tick() {
        if (document.hidden) return;

        const video = getActiveVideo();

        if (!video) {
            if (lastSeen && Date.now() - lastSeen > 4000) {
                stopLoop();
            }
            return;
        }

        lastSeen = Date.now();
        updatePosition();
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

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        if (getActiveVideo()) startLoop();
    });

    /* =======================================================
       KEYBOARD
       ======================================================= */

    if (!window.dayJumpListenerAdded) {
        window.dayJumpListenerAdded = true;

        document.addEventListener('keydown', function (e) {
            const t = e.target;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;

            // jangan bajak shortcut browser / situs
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;

            switch (e.key) {
                case 'ArrowLeft': jump(-30); break;
                case 'ArrowRight': jump(30); break;
                case ',': jump(-5); break;
                case '.': jump(5); break;
                case '-': changeVolume(-10); break;
                case '=': changeVolume(10); break;
                default: return;
            }
        });
    }

    /* =======================================================
       STYLE
       ======================================================= */

    const style = document.createElement('style');
    style.textContent = `
.jump-controls-left {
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
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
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
    background: #ff4d4d !important;
    color: white !important;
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
    box-shadow: 0 2px 5px rgba(0,0,0,0.15);
    z-index: 2147483647;
}

.jump-close-btn:hover { background: #ff1a1a !important; transform: scale(1.1); }

.jump-switch-btn {
    position: absolute;
    top: -22px;
    right: 8px;
    background: #4d94ff !important;
    color: white !important;
    border: none;
    border-radius: 6px !important;
    width: 24px !important;
    height: 24px !important;
    min-width: 24px !important;
    min-height: 24px !important;
    padding: 0 !important;
    font-size: 14px !important;
    font-weight: bold;
    display: flex !important;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 2px 5px rgba(0,0,0,0.15);
    z-index: 2147483647;
}

.jump-switch-btn:hover { background: #1a75ff !important; transform: scale(1.1); }

.jump-toggle-back {
    display: none;
    background: rgba(0,0,0,0.8);
    color: #ff4d4d;
    padding: 8px;
    border-radius: 50%;
    cursor: pointer;
    font-size: 12px;
    width: 20px;
    height: 20px;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 5px rgba(0,0,0,0.5);
}

.jump-controls-left.hidden {
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    box-shadow: none;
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
    color: white;
    border-radius: 12px;
    padding: 8px 16px;
    font-size: 18px;
    cursor: pointer;
    transition: background 0.2s, transform 0.15s;
    min-width: 44px;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-tap-highlight-color: transparent;
}

.jump-controls-left button:hover { background: rgba(255,255,255,0.3); }
.jump-controls-left button:active { background: rgba(255,255,255,0.5); transform: scale(0.95); }

@media (max-width: 768px) {
    .jump-controls-left { left: 8px; gap: 5px; padding: 4px 6px; }
    .jump-row { gap: 5px; }
    .jump-controls-left button {
        padding: 6px 10px; font-size: 13px;
        min-width: 38px; min-height: 38px; border-radius: 9px;
    }
    .jump-close-btn {
        top: -20px; left: 4px;
        width: 20px !important; height: 20px !important;
        min-width: 20px !important; min-height: 20px !important;
        font-size: 14px !important;
    }
    .jump-switch-btn {
        top: -20px; right: 4px;
        width: 20px !important; height: 20px !important;
        min-width: 20px !important; min-height: 20px !important;
        font-size: 12px !important;
    }
}
`;

    (document.head || document.documentElement).appendChild(style);

    /* =======================================================
       INIT
       ======================================================= */

    // Kalau di halaman ini sudah ada video, langsung aktif.
    if (getActiveVideo()) startLoop();

})();
