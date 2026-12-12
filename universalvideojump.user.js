// ==UserScript==
// @name         #day Universal Video Jump
// @namespace    jump5s
// @version      9.3
// @icon         https://images.icon-icons.com/1094/PNG/512/fastforward1_78486.png
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/universalvideojump.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/universalvideojump.user.js
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_xmlhttpRequest
// @connect      identitytoolkit.googleapis.com
// @connect      test-36da0.firebaseio.com
// @run-at       document-idle
// @all-frames   true
// ==/UserScript==

(function () {
    'use strict';

    /* =======================================================
       KONFIGURASI NOTE
       =======================================================

       Default: note disimpan LOKAL (GM_setValue). Tidak ada data
       yang dikirim ke internet, dan tidak ada yang bisa membaca
       note kamu.

       Kalau mau cloud: satu project untuk semua tool di mesin ini,
       Anonymous auth aktif, isi apiKey & dbUrl di bawah.
       JANGAN pakai database publik terbuka seperti sebelumnya.
       ======================================================= */

    const FIREBASE = {
        apiKey: 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k',
        dbUrl: 'https://test-36da0.firebaseio.com',
        pathVideos: 'videos',
        pathBlockedDomains: 'blockedDomains'
    };

    const NOTES_CLOUD = !!(FIREBASE.apiKey && FIREBASE.dbUrl);
    const NOTES_LOCAL_KEY = 'dayVideoNotes';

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

    // Mode 0: Bookmark, Vol, -30, -5, +5, +30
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
       NOTES
       ======================================================= */

    function readLocalNotes() {
        try {
            const arr = JSON.parse(GM_getValue(NOTES_LOCAL_KEY, '[]'));
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    }

    function pushLocalNote(payload) {
        const arr = readLocalNotes();
        arr.push(payload);
        GM_setValue(NOTES_LOCAL_KEY, JSON.stringify(arr));
    }

    let notesToken = null;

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

    async function getNotesToken() {
        if (notesToken) return notesToken;
        const cached = GM_getValue('dayNotesToken', null);
        if (cached && cached.exp > Date.now() + 60000) {
            notesToken = cached.token;
            return notesToken;
        }
        const r = await gmRequest({
            method: 'POST',
            url: 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FIREBASE.apiKey,
            data: JSON.stringify({ returnSecureToken: true }),
            headers: { 'Content-Type': 'application/json' }
        });
        if (r.status !== 200) throw new Error('auth gagal (HTTP ' + r.status + ')');
        const j = JSON.parse(r.responseText);
        const ttl = (parseInt(j.expiresIn || '3600', 10) - 120) * 1000;
        GM_setValue('dayNotesToken', { token: j.idToken, exp: Date.now() + ttl });
        notesToken = j.idToken;
        return notesToken;
    }

    async function pushCloudNote(payload) {
        const token = await getNotesToken();
        const r = await gmRequest({
            method: 'POST',
            url: FIREBASE.dbUrl + '/' + FIREBASE.pathVideos + '.json?auth=' + encodeURIComponent(token),
            data: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' }
        });
        if (r.status !== 200) throw new Error('HTTP ' + r.status);
        return true;
    }

    async function saveToNotes(btn) {
        const video = getActiveVideo();
        const wasPlaying = !!(video && !video.paused);

        if (wasPlaying) video.pause();

        const restore = () => { if (wasPlaying) video.play().catch(() => {}); };

        const defaultTitle = document.title || 'Video Bagus';
        const currentUrl = location.href;

        const userTitle = prompt('📝 Judul Note:', defaultTitle);
        if (userTitle === null || !userTitle.trim()) return restore();

        const userContent = prompt('🔗 Isi Note (Link):', currentUrl);
        if (userContent === null) return restore();

        restore();

        const payload = {
            title: userTitle.trim(),
            content: userContent,
            timestamp: new Date().toISOString(),
            type: 'tampermonkey_video'
        };

        const originalText = btn.innerText;
        btn.innerText = '⏳';

        try {
            pushLocalNote(payload);

            if (NOTES_CLOUD) {
                await pushCloudNote(payload);
            }

            btn.innerText = '✅';
            toast(NOTES_CLOUD ? '✅ Note disimpan (lokal + cloud)' : '✅ Note disimpan');

        } catch (err) {
            btn.innerText = '⚠️';
            toast('⚠️ Tersimpan lokal, cloud gagal: ' + err.message, 4000);
        } finally {
            setTimeout(() => { btn.innerText = originalText; }, 2000);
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

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.stopPropagation();

            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                el.dataset.hasMoved = 'true';
                el.style.left = (initialLeft + dx) + 'px';
                el.style.top = (initialTop + dy) + 'px';
                el.style.transform = 'none';
            }
        }, { capture: true });

        document.addEventListener('mouseup', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            endDrag();
        }, { capture: true });

        el.addEventListener('touchstart', (e) => {
            if (e.target.closest(IGNORE)) return;
            e.stopPropagation();
            isDragging = true;
            const t = e.touches[0];
            startDrag(t.clientX, t.clientY);
        }, { passive: false });

        document.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            e.stopImmediatePropagation();

            const t = e.touches[0];
            const dx = t.clientX - startX;
            const dy = t.clientY - startY;

            if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                el.dataset.hasMoved = 'true';
                if (e.cancelable) e.preventDefault();
                el.style.left = (initialLeft + dx) + 'px';
                el.style.top = (initialTop + dy) + 'px';
                el.style.transform = 'none';
            }
        }, { passive: false, capture: true });

        document.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            e.stopPropagation();
            e.stopImmediatePropagation();
            endDrag();
        }, { capture: true });
    }

    /* =======================================================
       CLAMP
       ======================================================= */

    function clampToBoundary(el) {
        if (!el || !el.parentElement) return;

        const parent = el.parentElement;
        const pW = parent.clientWidth || window.innerWidth;
        const pH = parent.clientHeight || window.innerHeight;

        if (pW === 0 || pH === 0) return;

        let left = el.offsetLeft;
        let top = el.offsetTop;

        if (left < 0) left = 4;
        if (top < 0) top = 4;
        if (left + el.offsetWidth > pW) left = pW - el.offsetWidth - 4;
        if (top + el.offsetHeight > pH) top = pH - el.offsetHeight - 4;

        el.style.bottom = '';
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
            btn.innerText = label;
            if (val !== undefined) btn.dataset.val = String(val);
            btn.onclick = (e) => {
                e.stopPropagation();
                if (box.dataset.hasMoved === 'true') return;
                fn(btn);
            };
            return btn;
        }

        const rowTopDefs = [
            { label: '✎', fn: (btn) => saveToNotes(btn) },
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
        rowTopDefs.forEach(d => rowTop.appendChild(makeButton(d.label, d.fn)));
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
