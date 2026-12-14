// ==UserScript==
// @name         #day Youtube & YT Music Premium Logo
// @namespace    ardieperdana
// @version      3.2
// @icon         https://www.google.com/s2/favicons?sz=64&domain=youtube.com
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/yt-ytmusic-premium.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/yt-ytmusic-premium.user.js
// @description  Premium logo for YouTube & YouTube Music
// @match        https://www.youtube.com/*
// @match        https://music.youtube.com/*
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    /* =======================================================
       LOGO: hanya disimpan SATU kali (versi terang diturunkan
       dari versi gelap dengan mengganti warna teks).
       ======================================================= */

    const SVG_DARK = "data:image/svg+xml,%3Csvg xmlns:dc='http://purl.org/dc/elements/1.1/' xmlns:cc='http://creativecommons.org/ns%23' xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns%23' xmlns:svg='http://www.w3.org/2000/svg' xmlns='http://www.w3.org/2000/svg' id='SVGRoot' version='1.1' viewBox='0 0 846 174' height='24px' width='98px'%3E%3Cdefs id='defs855'%3E%3Cstyle id='style2' /%3E%3C/defs%3E%3Cmetadata id='metadata858'%3E%3Crdf:RDF%3E%3Ccc:Work rdf:about=''%3E%3Cdc:format%3Eimage/svg+xml%3C/dc:format%3E%3Cdc:type rdf:resource='http://purl.org/dc/dcmitype/StillImage' /%3E%3Cdc:title%3E%3C/dc:title%3E%3C/cc:Work%3E%3C/rdf:RDF%3E%3C/metadata%3E%3Cg id='layer1'%3E%3Cg transform='translate(0,0.36)' data-name='Layer 2' id='Layer_2'%3E%3Cg data-name='Layer 1' id='Layer_1-2'%3E%3Cpath style='fill:%23ff0000' id='path6' d='M 242.88,27.11 A 31.07,31.07 0 0 0 220.95,5.18 C 201.6,0 124,0 124,0 124,0 46.46,0 27.11,5.18 A 31.07,31.07 0 0 0 5.18,27.11 C 0,46.46 0,86.82 0,86.82 c 0,0 0,40.36 5.18,59.71 a 31.07,31.07 0 0 0 21.93,21.93 c 19.35,5.18 96.92,5.18 96.92,5.18 0,0 77.57,0 96.92,-5.18 a 31.07,31.07 0 0 0 21.93,-21.93 c 5.18,-19.35 5.18,-59.71 5.18,-59.71 0,0 0,-40.36 -5.18,-59.71 z' /%3E%3Cpath style='fill:%23ffffff' id='path8' d='M 99.22,124.03 163.67,86.82 99.22,49.61 Z' /%3E%3Cpath style='fill:%23ffffff' id='path10' d='m 358.29,55.1 v 6 c 0,30 -13.3,47.53 -42.39,47.53 h -4.43 v 52.5 H 287.71 V 12.36 H 318 c 27.7,0 40.29,11.71 40.29,42.74 z m -25,2.13 c 0,-21.64 -3.9,-26.78 -17.38,-26.78 h -4.43 v 60.48 h 4.08 c 12.77,0 17.74,-9.22 17.74,-29.26 z m 81.22,-6.56 -1.24,28.2 c -10.11,-2.13 -18.45,-0.53 -22.17,6 v 76.26 H 367.52 V 52.44 h 18.8 L 388.45,76 h 0.89 c 2.48,-17.2 10.46,-25.89 20.75,-25.89 a 22.84,22.84 0 0 1 4.42,0.56 z M 441.64,115 v 5.5 c 0,19.16 1.06,25.72 9.22,25.72 7.8,0 9.58,-6 9.75,-18.44 l 21.1,1.24 c 1.6,23.41 -10.64,33.87 -31.39,33.87 -25.18,0 -32.63,-16.49 -32.63,-46.46 v -19 c 0,-31.57 8.34,-47 33.34,-47 25.18,0 31.57,13.12 31.57,45.93 V 115 Z m 0,-22.35 v 7.8 h 17.91 V 92.7 c 0,-20 -1.42,-25.72 -9,-25.72 -7.58,0 -8.91,5.86 -8.91,25.72 z M 604.45,79 v 82.11 H 580 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 a 35.59,35.59 0 0 1 0.18,4.43 v 82.11 H 537.24 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 494.5 V 52.44 h 19.33 L 516,66.28 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.86,0 20.53,10.64 20.53,28.86 z m 12.24,-54.4 c 0,-11.71 4.26,-15.07 13.3,-15.07 9.22,0 13.3,3.9 13.3,15.07 0,12.06 -4.08,15.08 -13.3,15.08 -9.04,-0.01 -13.3,-3.02 -13.3,-15.08 z m 1.42,27.84 h 23.41 v 108.72 h -23.41 z m 103.39,0 v 108.72 h -19.15 l -2.13,-13.3 h -0.53 c -5.5,10.64 -13.48,15.07 -23.41,15.07 -14.54,0 -21.11,-9.22 -21.11,-29.26 V 52.44 h 24.47 v 79.81 c 0,9.58 2,13.48 6.92,13.48 A 12.09,12.09 0 0 0 697,138.81 V 52.44 Z M 845.64,79 v 82.11 H 821.17 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8.16,2.48 -10.82,7.09 A 35.59,35.59 0 0 1 802.9,79 v 82.11 H 778.43 V 80.82 c 0,-8.87 -2.31,-13.3 -7.63,-13.3 -4.26,0 -8,2.48 -10.64,6.92 v 86.72 H 735.69 V 52.44 H 755 l 2.13,13.83 h 0.35 c 5.5,-10.46 14.37,-16.14 24.83,-16.14 10.29,0 16.14,5.14 18.8,14.37 5.68,-9.4 14.19,-14.37 23.94,-14.37 14.95,0.01 20.59,10.65 20.59,28.87 z' /%3E%3C/g%3E%3C/g%3E%3C/g%3E%3C/svg%3E%0A";

    const LOGO_DARK = SVG_DARK;
    const LOGO_LIGHT = SVG_DARK.replace(
        "style='fill:%23ffffff' id='path10'",
        "style='fill:%23282828' id='path10'"
    );

    /* =======================================================
       YOUTUBE
       CSS-only: tidak perlu re-run JS saat SPA navigasi,
       dan bekerja untuk logo <img> maupun <svg>.
       ======================================================= */

    function initYoutube() {
        if (document.getElementById('day-yt-premium-logo')) return;

        const style = document.createElement('style');
        style.id = 'day-yt-premium-logo';

        style.textContent = `
            /* Sembunyikan logo asli apa pun bentuknya (img / svg).
               SVG asli ada DI DALAM <ytd-logo>, bukan anak langsung #logo,
               jadi selector lama (#logo > svg) tidak kena dan logonya numpuk. */
            ytd-topbar-logo-renderer ytd-logo svg,
            ytd-topbar-logo-renderer ytd-logo img,
            ytd-topbar-logo-renderer #logo-container svg,
            ytd-topbar-logo-renderer #logo-container img {
                display: none !important;
            }

            /* Pasang logo premium sebagai background container */
            ytd-topbar-logo-renderer a#logo,
            ytd-topbar-logo-renderer #logo-container a#logo {
                background-image: url("${LOGO_LIGHT}") !important;
                background-repeat: no-repeat !important;
                background-position: left center !important;
                background-size: contain !important;
                width: 98px !important;
                height: 24px !important;
                min-height: 24px !important;
                display: inline-block !important;
            }

            html[dark] ytd-topbar-logo-renderer a#logo,
            html[dark] ytd-topbar-logo-renderer #logo-container a#logo {
                background-image: url("${LOGO_DARK}") !important;
            }
        `;

        (document.head || document.documentElement).appendChild(style);
    }

    /* =======================================================
       YOUTUBE MUSIC
       Tidak lagi hanya saat "load": dipasang ulang setiap kali
       elemen <ytmusic-logo> muncul / di-render ulang oleh SPA.
       ======================================================= */

    function applyMusic() {
        const logo = document.querySelector('ytmusic-logo');
        if (!logo) return false;

        if (logo.getAttribute('logo-src') !== LOGO_DARK) {
            logo.setAttribute('logo-src', LOGO_DARK);
        }
        if (logo.getAttribute('white-logo-src') !== LOGO_LIGHT) {
            logo.setAttribute('white-logo-src', LOGO_LIGHT);
        }
        return true;
    }

    function initMusic() {
        let scheduled = false;

        const run = () => {
            scheduled = false;
            applyMusic();
        };

        const schedule = () => {
            if (scheduled) return;
            scheduled = true;
            setTimeout(run, 120);
        };

        // 1. Percobaan langsung
        applyMusic();

        // 2. Re-render SPA (event resmi YouTube Music)
        document.addEventListener('yt-navigate-finish', schedule);

        // 3. Jaring pengaman kalau elemen baru muncul belakangan
        const obs = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (!m.addedNodes || m.addedNodes.length === 0) continue;
                schedule();
                return;
            }
        });
        obs.observe(document.documentElement, { childList: true, subtree: true });

        // 4. Beberapa kali di awal, buat jaga-jaga
        let tries = 0;
        const timer = setInterval(() => {
            if (applyMusic() || ++tries > 20) clearInterval(timer);
        }, 500);

        window.addEventListener('load', schedule);
    }

    /* =======================================================
       START
       ======================================================= */

    const host = location.hostname;

    if (host === 'www.youtube.com') {
        initYoutube();
    } else if (host === 'music.youtube.com') {
        initMusic();
    }
})();
