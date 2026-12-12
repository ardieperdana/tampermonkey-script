// ==UserScript==
// @name         #day 4Play AUTO (GODMODE VERSION)
// @namespace    ardie
// @version      8.0
// @icon         https://4play.to/assets/logo-gafv6ktz.png
// @match        *://4play.to/*
// @match        *://*.4play.to/*
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/4play.to-quick.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/4play.to-quick.user.js
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    /* =======================================================
       HELPER: tunggu elemen, bukan sleep buta
       ======================================================= */

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    function waitForAny(selectors, timeout = 8000) {
        const list = Array.isArray(selectors) ? selectors : [selectors];

        const find = () => {
            for (const s of list) {
                const el = document.querySelector(s);
                if (el) return el;
            }
            return null;
        };

        return new Promise((resolve) => {
            const found = find();
            if (found) return resolve(found);

            let done = false;
            const finish = (el) => {
                if (done) return;
                done = true;
                obs.disconnect();
                clearTimeout(t);
                resolve(el);
            };

            const obs = new MutationObserver(() => {
                const el = find();
                if (el) finish(el);
            });
            obs.observe(document.documentElement, { childList: true, subtree: true });

            const t = setTimeout(() => finish(find()), timeout);
        });
    }

    /* =======================================================
       DETEKSI HALAMAN DETAIL
       ======================================================= */

    const isDetailPage = () => {
        return document.querySelector('.reply2see_reply') !== null ||
               document.querySelector('.ReplyPlaceholder') !== null ||
               document.querySelector('button.SplitDropdown-button') !== null;
    };

    /* =======================================================
       1. ANTI ADBLOCK & OVERLAY NUKE
       Diperkecil cakupannya: dulu query semua div ber-inline
       style, sekarang hanya anak langsung <body> supaya tidak
       memicu style-recalc di seluruh dokumen.
       ======================================================= */

    function safeRemove(el) {
        if (!el || !el.parentElement) return;
        // jangan pernah menghapus elemen yang berisi UI penting
        if (el.id === 'ardie-4play-btn') return;
        if (el.querySelector('textarea, form, video, input[type="text"]')) return;
        el.remove();
    }

    function nuke4PlayAds() {
        // banner / iframe iklan
        document.querySelectorAll(
            '#aads-banner-slot, iframe[src*="a-ads.com"], iframe[src*="aads.com"]'
        ).forEach(safeRemove);

        // overlay full-screen: hanya anak langsung body
        document.querySelectorAll('body > div[style*="position: fixed"], body > div[style*="position:fixed"]')
            .forEach(el => {
                const cs = getComputedStyle(el);
                if (
                    parseInt(cs.zIndex || '0', 10) >= 999 &&
                    el.offsetWidth >= window.innerWidth * 0.9 &&
                    el.offsetHeight >= window.innerHeight * 0.9
                ) {
                    safeRemove(el);
                }
            });

        // paksa unlock scroll
        if (document.body) {
            document.body.style.overflow = 'auto';
            document.body.style.pointerEvents = 'auto';
        }
    }

    /* =======================================================
       2. TEMPLATE KOMENTAR
       ======================================================= */

    const templates = [
        "Ini yang gua cari-cari, save dulu ya", "Mantap admin", "terima kasih banyak pak",
        "Gila keren sih, gua download dulu", "Makasih banget udah share, kepake nih",
        "Ini legit banget, gua simpen dulu", "Mantap parah, izin ambil ya bro",
        "Wah dapet harta karun nih, thanks ya", "Nice banget ini, langsung gua amankan",
        "Ini sih legit, thanks banyak bro", "Akhirnya nemu juga, langsung save",
        "Mantap, ini yang gua butuhin", "Wah jarang ada yang share beginian",
        "Auto download ini mah", "Keren sih, langsung masuk koleksi", "izin analisa",
        "Ini sih wajib disimpen", "Thanks ya, kepake banget ini",
        "Baru nemu, langsung gas download", "Mantap banget share-nya",
        "Ini sih gak boleh kelewat", "Wah mantap, langsung gua ambil",
        "Ini yang gua cari dari kemarin", "Gila ini lengkap banget",
        "Auto save sebelum hilang", "Keren banget sih, makasih ya"
    ];

    const randomTemplate = () => templates[Math.floor(Math.random() * templates.length)];

    /* =======================================================
       3. MAIN AUTOMATION FLOW
       ======================================================= */

    const RELOAD_KEY = 'day4playReloadAt';

    async function run4PlayAutomation(btn) {
        if (btn) btn.disabled = true;

        try {
            console.log('🚀 4Play Automation Started');

            // STEP 1: Klik Balas / Reply
            const replyBtn = await waitForAny(
                ['.reply2see_reply', 'button.SplitDropdown-button'],
                6000
            );
            if (!replyBtn) {
                console.log('❌ Tombol balas tidak ditemukan');
                return;
            }
            replyBtn.click();
            console.log('✅ Klik balas');

            // STEP 2: Isi Komentar
            const textarea = await waitForAny(['textarea'], 6000);
            if (!textarea) {
                console.log('❌ Textarea tidak ditemukan');
                return;
            }

            textarea.focus();
            textarea.value = randomTemplate();
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));

            console.log('✅ Komentar diisi');
            await sleep(600);

            // STEP 3: Submit
            const submitBtn = await waitForAny([
                'button.Composer-submit',
                'button[itemclassname="App-primaryControl"]',
                'button.Button--primary'
            ], 6000);

            if (!submitBtn) {
                console.log('❌ Tombol submit tidak ditemukan');
                return;
            }

            submitBtn.click();
            console.log('✅ Comment dikirim');

            await sleep(2000);

            // STEP 4: Balik ke postingan utama
            const firstPostBtn = document.querySelector('a.Scrubber-first');
            if (firstPostBtn) {
                firstPostBtn.click();
                console.log('✅ Kembali ke Postingan Awal');
                await sleep(800);
            }

            // STEP 5: Scroll ke konten tersembunyi
            const hiddenContent = await waitForAny(
                ['.reply2see', '.bbcode-hide'],
                5000
            );
            if (hiddenContent) {
                hiddenContent.scrollIntoView({ behavior: 'smooth', block: 'center' });
                console.log('✅ Scroll ke konten tersembunyi');
                await sleep(800);
            }

            // STEP 6: Reload — TAPI dengan pengaman anti-loop.
            // Kalau reload terakhir < 15 detik lalu, jangan reload lagi.
            const last = parseInt(sessionStorage.getItem(RELOAD_KEY) || '0', 10);
            if (Date.now() - last > 15000) {
                sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
                console.log('🔄 Refreshing page...');
                location.reload();
            } else {
                console.log('⏭ Reload dilewati (mencegah loop)');
            }

        } catch (err) {
            console.error('❌ Automation error:', err);
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    /* =======================================================
       4. FLOATING BUTTON
       ======================================================= */

    function createButton() {
        if (!document.body || document.getElementById('ardie-4play-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'ardie-4play-btn';
        btn.innerText = '🚀 4PLAY';

        btn.style.cssText = `
            position: fixed;
            right: 20px;
            top: 60%;
            z-index: 999999;
            padding: 14px 18px;
            background: #ff4d6d;
            color: #fff;
            border: none;
            border-radius: 30px;
            cursor: pointer;
            box-shadow: 0 4px 10px rgba(0,0,0,.3);
            font-weight: bold;
        `;

        btn.onclick = () => run4PlayAutomation(btn);

        document.body.appendChild(btn);
    }

    function removeButton() {
        const btn = document.getElementById('ardie-4play-btn');
        if (btn) btn.remove();
    }

    /* =======================================================
       5. LOOP PENGGANTI setInterval(1000)
       MutationObserver + debounce, dan interval ringan
       hanya untuk urusan tombol (cheap).
       ======================================================= */

    let nukeTimer = null;
    function scheduleNuke() {
        if (nukeTimer) return;
        nukeTimer = setTimeout(() => {
            nukeTimer = null;
            nuke4PlayAds();
        }, 400);
    }

    new MutationObserver(scheduleNuke).observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    nuke4PlayAds();

    // tombol: cukup cek tiap 1.5 detik, operasinya ringan (1 querySelector)
    setInterval(() => {
        if (isDetailPage()) {
            createButton();
        } else {
            removeButton();
        }
    }, 1500);

})();
