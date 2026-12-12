// ==UserScript==
// @name         #day HeavenlyDistrict Auto + Anti Adblock
// @icon         https://heavenlydistrict.vip/assets/logo-gfyiumpz.png
// @namespace    http://tampermonkey.net/
// @version      6.0
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/heavenlydistrict-quick.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/heavenlydistrict-quick.user.js
// @match        https://heavenlydistrict.vip/d/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    const isDetailPage = () => location.pathname.startsWith('/d/');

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
       1. ANTI ADBLOCK & AD BLOCKER
       Perubahan penting: DULU query document.querySelectorAll('*')
       lalu getComputedStyle() untuk SETIAP elemen, 2x per detik.
       Itu memaksa style recalculation seluruh dokumen -> lag.

       Sekarang: hanya elemen yang relevan (anak langsung <body>
       dengan inline position:fixed) yang diperiksa.
       ======================================================= */

    function safeRemove(el) {
        if (!el || !el.parentElement) return;
        if (el.id === 'ardie-auto-btn') return;
        // jangan hapus elemen yang berisi UI penting
        if (el.querySelector('textarea, form, video, input[type="text"]')) return;
        el.remove();
    }

    function nukeAdblock() {
        // --- IKLAN A-ADS ---
        document.querySelectorAll(
            '#aads-banner-slot, iframe[src*="a-ads.com"]'
        ).forEach(safeRemove);

        // --- ANTI-ADBLOCK WALL ---
        document.querySelectorAll('#adbock-wall-heavenly').forEach(safeRemove);

        // --- OVERLAY FULLSCREEN (dibatasi ke anak langsung body) ---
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

        // --- matikan script pelacak adblock ---
        document.querySelectorAll('script[src*="warpcapessecretly"]').forEach(safeRemove);

        // --- unlock scroll & touch ---
        if (document.body) {
            document.body.classList.remove('no-touch');
            document.body.style.overflow = 'auto';
            document.body.style.pointerEvents = 'auto';
        }
        if (document.documentElement) {
            document.documentElement.style.overflow = 'auto';
            document.documentElement.style.pointerEvents = 'auto';
        }
    }

    /* =======================================================
       2. TEMPLATE KOMENTAR
       ======================================================= */

    const templates = [
        "Izin sedot gan, sekalian manasin supra bapak", "Jejak dulu gan, sambil ganti oli gardan Megapro",
        "Mantap share-nya, kebetulan lagi nyari kampas rem Vario", "Langsung download, tapi bentar ngecek ban serep Pajero Sport dulu",
        "Wah dapet harta karun nih, tuker tambah sama spion Scoopy kiri bisa gan?", "Izin amankan file, mumpung karburator RX King lagi dibersihin",
        "Mantap gan, langsung gua save di kalkulator Casio", "Izin comot gan, mau gua burning ke disket",
        "Makasih ya, lumayan file-nya buat ganjel pintu kulkas", "File-nya aman kan gan? Gak bikin kipas angin di rumah muter kebalik?",
        "Izin download, mau gua print terus gua tempel di ruang tamu", "Izin download gan, mau ngecek ada khodamnya apa enggak",
        "Save dulu dah, nunggu tukang siomay lewat baru berani buka", "Download sekarang sebelum di-take down sama RT setempat",
        "Gua amankan dulu, nunggu gerhana matahari total baru berani di-ekstrak", "Mantap jiwa, sembur air yasin dulu biar file-nya gak corrupt",
        "Sedot dulu gan, kebetulan Indomie kuah gua udah mateng", "Makasih link-nya, semoga bapak lu menang lomba burung kicau tingkat RW",
        "Izin save, nunggu kucing gua beranak kembar tiga baru buka password rar", "Keren parah, langsung gua download sambil kayang",
        "Akhirnya nemu juga, otw nyeduh tolak angin pake es batu"
    ];

    const getRandomTemplate = () => templates[Math.floor(Math.random() * templates.length)];

    /* =======================================================
       3. MAIN AUTOMATION
       ======================================================= */

    async function runAutomation(btn) {
        if (btn) btn.disabled = true;

        try {
            console.log('🚀 Automation Started');

            const openBtn = await waitForAny(
                ['button.SplitDropdown-button i.fa-reply', 'button.SplitDropdown-button'],
                6000
            );
            if (!openBtn) {
                console.log('❌ Tombol Balas tidak ditemukan');
                return;
            }

            // kalau yang ketemu <i>, naik ke <button>
            (openBtn.closest('button') || openBtn).click();
            await sleep(500);

            const textarea = await waitForAny(['textarea'], 6000);
            if (!textarea) {
                console.log('❌ Textarea tidak ditemukan');
                return;
            }

            textarea.focus();
            textarea.value = getRandomTemplate();
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));

            await sleep(600);

            const submitBtn = await waitForAny(
                ['button[itemclassname="App-primaryControl"]', 'button.Button--primary'],
                6000
            );
            if (!submitBtn) {
                console.log('❌ Submit button tidak ditemukan');
                return;
            }

            submitBtn.click();
            console.log('✅ Comment Submitted');

            await sleep(2500);

            const firstPostBtn = document.querySelector('a.Scrubber-first');
            if (firstPostBtn) {
                firstPostBtn.click();
                console.log('✅ Postingan Awal diklik');
                await sleep(800);
            }

            const replyToSee = await waitForAny(['.xx2see.reply', '.reply2see'], 5000);
            if (replyToSee) {
                replyToSee.scrollIntoView({ behavior: 'smooth', block: 'center' });
                console.log('✅ Scroll ke Reply to See');
                await sleep(800);
            }

            // Tombol Suka
            const likeBtn = [...document.querySelectorAll('button.Button--link span.Button-label')]
                .find(el => el.textContent.trim().toLowerCase() === 'suka');

            if (likeBtn) {
                likeBtn.closest('button').click();
                console.log('✅ Tombol Suka diklik');
            } else {
                console.log('❌ Tombol Suka tidak ditemukan');
            }

            console.log('🎯 Automation Finished');

        } catch (err) {
            console.error('❌ Automation error:', err);
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    /* =======================================================
       4. FLOATING BUTTON
       ======================================================= */

    function initButton() {
        if (!document.body) return;
        if (document.getElementById('ardie-auto-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'ardie-auto-btn';
        btn.innerText = '🚀 AUTO';

        btn.style.cssText = `
            position: fixed;
            right: 20px;
            top: 50%;
            transform: translateY(-50%);
            padding: 14px 18px;
            background: #ff4d6d;
            color: #fff;
            border: none;
            border-radius: 30px;
            cursor: pointer;
            z-index: 999999;
            box-shadow: 0 4px 10px rgba(0,0,0,.3);
        `;

        btn.onclick = () => runAutomation(btn);

        document.body.appendChild(btn);
    }

    function removeButton() {
        const btn = document.getElementById('ardie-auto-btn');
        if (btn) btn.remove();
    }

    /* =======================================================
       5. LOOP
       DULU: setInterval(nukeAdblock, 500) + MutationObserver(nukeAdblock)
             -> nukeAdblock menghapus node, yang memicu observer lagi
                (feedback loop tanpa henti).

       SEKARANG: hanya observer, dengan debounce, dan callback-nya
       cuma melihat node yang BARU ditambahkan.
       ======================================================= */

    let timer = null;

    function schedule() {
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            nukeAdblock();
            if (isDetailPage()) initButton(); else removeButton();
        }, 300);
    }

    new MutationObserver((mutations) => {
        for (const m of mutations) {
            if (m.addedNodes && m.addedNodes.length) return schedule();
        }
    }).observe(document.documentElement, { childList: true, subtree: true });

    // Sapuan awal + beberapa kali untuk elemen yang telat render
    nukeAdblock();
    let tries = 0;
    const warmup = setInterval(() => {
        nukeAdblock();
        if (isDetailPage()) initButton();
        if (++tries >= 10) clearInterval(warmup);
    }, 1000);

})();
