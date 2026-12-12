// ==UserScript==
// @name         #day Sub Auto Extract
// @namespace    https://github.com/ardieperdana
// @version      1.5
// @icon         https://cdn-icons-png.flaticon.com/512/2876/2876107.png
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/subautoextract.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/subautoextract.user.js
// @description  Download subtitle langsung tanpa ZIP (Subsource + SubDL)
// @author       day
// @match        https://subsource.net/subtitle/*
// @match        https://subdl.com/*
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @connect      api.subsource.net
// @connect      dl.subdl.com
// @connect      unpkg.com
// @require      https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js
// ==/UserScript==

(function () {
    'use strict';

    const TAG = '[SubExtract]';

    function log(...args) {
        console.log(TAG, ...args);
    }

    /* =======================================================
       TOAST (pengganti alert yang nge-block UI)
       ======================================================= */

    let toastEl = null;

    function toast(msg, ms = 3500) {
        try {
            if (!toastEl) {
                toastEl = document.createElement('div');
                toastEl.id = 'day-subextract-toast';
                toastEl.style.cssText = `
                    position: fixed;
                    left: 50%;
                    bottom: 24px;
                    transform: translateX(-50%);
                    background: rgba(20,20,24,.95);
                    color: #fff;
                    font: 13px/1.5 system-ui, sans-serif;
                    padding: 10px 16px;
                    border-radius: 10px;
                    z-index: 2147483647;
                    box-shadow: 0 6px 24px rgba(0,0,0,.4);
                    max-width: 80vw;
                    pointer-events: none;
                    transition: opacity .2s;
                `;
                document.body.appendChild(toastEl);
            }
            toastEl.textContent = msg;
            toastEl.style.opacity = '1';
            clearTimeout(toastEl._t);
            toastEl._t = setTimeout(() => {
                if (toastEl) toastEl.style.opacity = '0';
            }, ms);
        } catch (_) { /* ignore */ }
    }

    /* =======================================================
       JSZip: kalau @require gagal (CDN diblok / offline),
       ambil cadangan dari unpkg. Kalau tetap gagal, error jelas.
       ======================================================= */

    let zipLoading = null;

    function ensureJSZip() {
        if (typeof window.JSZip !== 'undefined') return Promise.resolve();
        if (zipLoading) return zipLoading;

        zipLoading = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://unpkg.com/jszip@3.10.1/dist/jszip.min.js';
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('JSZip gagal dimuat (cdnjs & unpkg diblok).'));
            (document.head || document.documentElement).appendChild(s);
        });

        return zipLoading;
    }

    /* =======================================================
       HELPER
       ======================================================= */

    function safeFileName(name) {
        const base = String(name).split('/').pop() || 'subtitle';
        // buang karakter yang tidak valid di filesystem
        return base.replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').slice(0, 180) || 'subtitle';
    }

    function anchorDownload(url, filename) {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    function downloadBlob(blob, filename) {
        return new Promise((resolve) => {
            const url = URL.createObjectURL(blob);

            let settled = false;
            const done = (ok) => {
                if (settled) return;
                settled = true;
                resolve(ok);
            };

            // anchor biasa — dipakai sebagai fallback, dan di Firefox
            // GM_download sering menolak blob: URL dari content script.
            const viaAnchor = () => {
                try {
                    anchorDownload(url, filename);
                    done(true);
                } catch (e) {
                    log('anchor gagal', e);
                    done(false);
                }
                setTimeout(() => URL.revokeObjectURL(url), 5000);
            };

            // GM_download pakai chrome.downloads -> tidak kena blok
            // "automatic multiple downloads" di Chromium.
            if (typeof GM_download === 'function') {
                try {
                    GM_download({
                        url,
                        name: filename,
                        saveAs: false,
                        onload: () => { URL.revokeObjectURL(url); done(true); },
                        onerror: () => { log('GM_download error, fallback anchor'); viaAnchor(); },
                        ontimeout: () => { log('GM_download timeout, fallback anchor'); viaAnchor(); }
                    });
                    return;
                } catch (e) {
                    log('GM_download gagal, fallback ke anchor', e);
                }
            }

            viaAnchor();
        });
    }

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    /* -------------------------------------------------------
       Ambil ZIP subtitle.

       fetch() dulu (paling cepat, cookie ikut). Tapi tombolnya
       menunjuk ke origin LAIN (subsource.net -> api.subsource.net,
       subdl.com -> dl.subdl.com), jadi kalau server tidak mengirim
       header CORS, fetch akan gagal total. Kalau itu terjadi,
       ulangi lewat GM_xmlhttpRequest yang tidak kena CORS.
       ------------------------------------------------------- */

    async function fetchBlob(url, needCookies) {
        try {
            const res = await fetch(url, {
                // same-origin lebih tepat daripada "omit"; "include" hanya
                // diperlukan untuk Subsource yang butuh cookie sesi.
                credentials: needCookies ? 'include' : 'same-origin',
                redirect: 'follow'
            });

            if (!res.ok) throw new Error('HTTP ' + res.status);

            const blob = await res.blob();
            if (!blob || blob.size < 100) throw new Error('respons kosong');

            return blob;

        } catch (err) {
            log('fetch gagal (' + (err && err.message) + ') — coba GM_xmlhttpRequest');

            if (typeof GM_xmlhttpRequest !== 'function') throw err;

            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    responseType: 'arraybuffer',
                    timeout: 30000,
                    onload: (r) => {
                        if (r.status !== 200 || !r.response) {
                            reject(new Error('HTTP ' + r.status));
                            return;
                        }
                        resolve(new Blob([r.response]));
                    },
                    onerror: () => reject(new Error('koneksi gagal')),
                    ontimeout: () => reject(new Error('timeout'))
                });
            });
        }
    }

    /* =======================================================
       MAIN HANDLER
       ======================================================= */

    async function handleDownload(e) {

        e.preventDefault();
        e.stopPropagation();

        const button = e.currentTarget;

        if (button.dataset.busy) return;

        button.dataset.busy = '1';

        const oldHTML = button.innerHTML;

        button.style.opacity = '.6';
        button.style.pointerEvents = 'none';
        button.innerHTML = '⏳ Extracting...';

        try {

            log('Downloading ZIP...');

            const isSubsource = location.hostname.includes('subsource.net');

            await ensureJSZip();

            const blob = await fetchBlob(button.href, isSubsource);

            log('Blob', blob.type, blob.size);

            const zip = await window.JSZip.loadAsync(blob);

            const subtitles = Object.values(zip.files).filter(file =>
                !file.dir && /\.(srt|ass|ssa|sub|vtt)$/i.test(file.name)
            );

            if (!subtitles.length) throw new Error('Subtitle tidak ditemukan di ZIP.');

            log('Files:', subtitles.map(f => f.name));

            let ok = 0;

            for (const file of subtitles) {

                const data = await file.async('blob');

                const done = await downloadBlob(data, safeFileName(file.name));

                if (done) ok++;

                // jeda kecil biar browser nggak nganggep burst download
                await sleep(300);
            }

            toast(`✅ ${ok}/${subtitles.length} subtitle diunduh`);

            log('Done');

        } catch (err) {

            console.error(TAG, err);
            toast('❌ ' + (err && err.message ? err.message : String(err)), 5000);

        } finally {

            button.innerHTML = oldHTML;
            button.style.opacity = '';
            button.style.pointerEvents = '';
            delete button.dataset.busy;
        }
    }

    /* =======================================================
       ATTACH (dengan throttle, bukan tiap mutasi DOM)
       ======================================================= */

    const SELECTORS = [
        'a[href*="api.subsource.net/v1/subtitle/download"]',
        'a[href*="dl.subdl.com/subtitle/"]'
    ].join(',');

    function attach() {
        document.querySelectorAll(SELECTORS).forEach(button => {
            if (button.dataset.dayExtract) return;
            button.dataset.dayExtract = '1';
            button.addEventListener('click', handleDownload);
        });
    }

    let timer = null;

    function scheduleAttach() {
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            attach();
        }, 250);
    }

    attach();

    new MutationObserver(scheduleAttach).observe(document.documentElement, {
        childList: true,
        subtree: true
    });

})();
