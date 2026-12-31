/* ============================================================
   BHUSHAN LADGAONKAR — script.js
   Sections:
   1. QUOTES  ← Edit your quotes here
   2. TIMEZONE CONFIG  ← Change your timezone here
   3. Safe storage helpers
   4. Loader
   5. Theme Toggler
   6. Modal
   7. Footer Clock
   8. Footer Quote (picked once, from the visitor's arrival time)
   9. Dynamic terminal dimensions
   10. Keyboard accessibility for certificate cards
   11. Credly badge iframe title
   ============================================================ */


/* ── 1. QUOTES ───────────────────────────────────────────────────
   Add or remove quotes freely. Format: { text: "...", source: "..." }
   source is optional — leave it as "" to show no attribution.
   ─────────────────────────────────────────────────────────────── */
const QUOTES = [
    // — Star Wars —
    { text: "May the Force be with you.",                           source: "Star Wars" },
    { text: "This is the way.",                                     source: "The Mandalorian" },
    { text: "Do. Or do not. There is no try.",                      source: "Yoda" },
    { text: "I find your lack of faith disturbing.",                source: "Darth Vader" },
    { text: "The Force will be with you. Always.",                  source: "Obi-Wan Kenobi" },
    { text: "In my experience, there is no such thing as luck.",    source: "Obi-Wan Kenobi" },
    { text: "I am one with the Force. The Force is with me.",       source: "Rogue One" },
    { text: "Never tell me the odds.",                              source: "Han Solo" },
    { text: "I've got a bad feeling about this.",                   source: "Star Wars" },
    { text: "Your focus determines your reality.",                  source: "Qui-Gon Jinn" },

    // — Dune —
    { text: "I must not fear. Fear is the mind-killer.",            source: "Frank Herbert, Dune" },
    { text: "The mystery of life isn't a problem to solve, but a reality to experience.", source: "Frank Herbert, Dune" },
    { text: "He who controls the spice controls the universe.",     source: "Frank Herbert, Dune" },

    // — Blade Runner —
    { text: "All those moments will be lost in time, like tears in rain.", source: "Roy Batty, Blade Runner" },
    { text: "More human than human is our motto.",                  source: "Blade Runner" },

    // — Hacker / Engineering culture —
    { text: "There is no place like 127.0.0.1.",                   source: "" },
    { text: "It works on my machine.",                             source: "Every developer, ever" },
    { text: "sudo make me a sandwich.",                            source: "xkcd" },
    { text: "The quieter you become, the more you are able to hear.", source: "Kali Linux" },
    { text: "With great power comes great responsibility... and root access.", source: "" },
    { text: "Talk is cheap. Show me the code.",                    source: "Linus Torvalds" },
    { text: "Real programmers count from 0.",                      source: "" },
    { text: "Any sufficiently advanced technology is indistinguishable from magic.", source: "Arthur C. Clarke" },

    // ── ADD YOUR OWN BELOW THIS LINE ──────────────────────────
    // { text: "Your quote here.",  source: "Attribution" },
    // { text: "Another quote.",    source: "" },
];


/* ── 2. TIMEZONE CONFIG ──────────────────────────────────────────
   MY_TIMEZONE: IANA timezone string for YOUR location.
   Change this one string if you ever move:
     India (IST)         → "Asia/Kolkata"
     UK (GMT/BST)        → "Europe/London"
     US East (ET)        → "America/New_York"
     US West (PT)        → "America/Los_Angeles"
     Singapore (SGT)     → "Asia/Singapore"
     UAE (GST)           → "Asia/Dubai"
   Full list: https://en.wikipedia.org/wiki/List_of_tz_database_time_zones
   ─────────────────────────────────────────────────────────────── */
const MY_TIMEZONE   = "Asia/Kolkata";   // ← only line you ever need to change
const MY_LABEL      = "BHU / IST";      // label shown under your clock


/* ── 3. SAFE STORAGE HELPERS ─────────────────────────────────────
   localStorage / sessionStorage can throw (Safari private mode,
   blocked cookies, enterprise policies). These never throw.
   ─────────────────────────────────────────────────────────────── */
function storageGet(store, key) {
    try { return window[store].getItem(key); } catch (e) { return null; }
}
function storageSet(store, key, value) {
    try { window[store].setItem(key, value); } catch (e) { /* ignore */ }
}


document.addEventListener("DOMContentLoaded", function () {

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    /* ── 4. LOADER ───────────────────────────────────────────── */
    const loader  = document.getElementById("loader");
    const header  = document.querySelector("header");
    const main    = document.querySelector("main");

    // Show the full loader once per browser session; skip it on repeat visits
    // and for people who prefer reduced motion.
    const seenLoader  = storageGet("sessionStorage", "loaderSeen") === "1";
    const skipLoader  = reducedMotionQuery.matches || seenLoader;
    const loaderDelay = skipLoader ? 0 : 1500;
    const fadeDuration= skipLoader ? 0 : 500;
    storageSet("sessionStorage", "loaderSeen", "1");

    setTimeout(() => {
        loader.style.opacity = "0";
        setTimeout(() => {
            loader.style.display  = "none";
            loader.setAttribute("aria-hidden", "true");
            header.classList.remove("unloaded");
            main.classList.remove("unloaded");
        }, fadeDuration);
    }, loaderDelay);


    /* ── 5. THEME TOGGLER ────────────────────────────────────────
       The initial theme is applied before first paint by the inline
       script in <head>; here we just sync the switch and handle changes.
       The theme class lives on <html>.
       ─────────────────────────────────────────────────────────── */
    const toggleSwitch = document.querySelector("#theme-toggle");
    const root         = document.documentElement;

    function applyTheme(isDark) {
        root.classList.toggle("dark-mode", isDark);
        root.style.colorScheme = isDark ? "dark" : "light";   // native scrollbars & form controls follow the theme
        toggleSwitch.checked   = isDark;
    }

    applyTheme(root.classList.contains("dark-mode"));

    toggleSwitch.addEventListener("change", function (e) {
        const isDark = e.target.checked;
        applyTheme(isDark);
        storageSet("localStorage", "theme", isDark ? "dark-mode" : "light-mode");
    });


    /* ── 6. MODAL ────────────────────────────────────────────── */
    const modal     = document.getElementById("modal");
    const modalImg  = modal.querySelector(".modal-image");
    const modalTitle= modal.querySelector(".modal-title");
    const modalDesc = modal.querySelector(".modal-description");
    const closeBtn  = modal.querySelector(".modal-close");

    // Everything behind the dialog becomes inert while it is open:
    // no tabbing into it, and screen readers can't wander out of the dialog.
    const backgroundRegions = [
        document.querySelector("header"),
        document.querySelector("main"),
        document.getElementById("site-footer")
    ].filter(Boolean);

    function setBackgroundInert(isInert) {
        backgroundRegions.forEach(el => {
            if (isInert) el.setAttribute("inert", "");
            else         el.removeAttribute("inert");
        });
    }

    // Track element that opened the modal so we can return focus on close
    let modalOpener = null;

    function openModal(title, description, imageSrc, opener) {
        modalTitle.textContent = title;
        modalDesc.textContent  = description;
        if (imageSrc) {
            modalImg.src              = imageSrc;
            modalImg.style.display    = "block";
            modalImg.alt              = title;
        } else {
            modalImg.style.display    = "none";
        }
        modalOpener = opener;
        modal.classList.add("visible");
        modal.removeAttribute("aria-hidden");
        setBackgroundInert(true);
        closeBtn.focus();          // move focus into modal
    }

    function closeModal() {
        if (!modal.classList.contains("visible")) return;
        modal.classList.remove("visible");
        modal.setAttribute("aria-hidden", "true");
        setBackgroundInert(false);
        if (modalOpener) modalOpener.focus();  // return focus
    }

    // Certificate cards
    document.querySelectorAll(".certificate-card").forEach(card => {
        card.addEventListener("click", () => {
            const img   = card.querySelector("img");
            const title = card.querySelector(".certificate-title").innerText;
            const desc  = img.getAttribute("data-description") || "";
            openModal(title, desc, img.src, card);
        });
        // Also openable via Enter/Space for keyboard users
        card.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                card.click();
            }
        });
    });

    // Project / experience images (real <button>s, so Enter/Space work natively)
    document.querySelectorAll(".project-image-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const img    = btn.querySelector("img");
            const parent = btn.closest(".project-item");
            const title  = parent.querySelector("h3").innerText;
            // skip the date line so the modal shows the actual description
            const descEl = parent.querySelector("p:not(.role-date)");
            openModal(title, descEl ? descEl.innerText : "", img.src, btn);
        });
    });

    closeBtn.addEventListener("click", closeModal);

    // Close on backdrop click
    modal.addEventListener("click", e => {
        if (e.target === modal) closeModal();
    });

    // Close on Escape key
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && modal.classList.contains("visible")) closeModal();
    });

    // Trap focus inside modal when open
    modal.addEventListener("keydown", e => {
        if (e.key !== "Tab" || !modal.classList.contains("visible")) return;
        const focusable = modal.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusable[0];
        const last  = focusable[focusable.length - 1];
        if (e.shiftKey) {
            if (document.activeElement === first) { e.preventDefault(); last.focus(); }
        } else {
            if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
        }
    });


    /* ── 7. FOOTER CLOCK ─────────────────────────────────────── */
    const elMyTime    = document.getElementById("clock-my-time");
    const elUserTime  = document.getElementById("clock-user-time");
    const elDelta     = document.getElementById("clock-delta");
    const elMyLabel   = document.getElementById("my-clock-label");

    if (elMyLabel) elMyLabel.textContent = MY_LABEL;

    function pad(n) { return String(n).padStart(2, "0"); }

    function formatTime(date, timezone) {
        return date.toLocaleTimeString("en-GB", {
            timeZone:    timezone,
            hour:        "2-digit",
            minute:      "2-digit",
            second:      "2-digit",
            hourCycle:   "h23",     // hour12:false can print "24:00:00" in some browsers
        });
    }

    // Offset of `timezone` from UTC, in minutes, at the instant `date`.
    // Built from Intl parts so it never depends on the visitor's own timezone.
    function getOffsetMinutes(date, timezone) {
        const parts = {};
        new Intl.DateTimeFormat("en-US", {
            timeZone:  timezone,
            hourCycle: "h23",
            year: "numeric", month: "numeric", day: "numeric",
            hour: "numeric", minute: "numeric", second: "numeric"
        }).formatToParts(date).forEach(p => { parts[p.type] = parseInt(p.value, 10); });

        const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day,
                               parts.hour, parts.minute, parts.second);
        return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000);
    }

    function updateClocks() {
        const now      = new Date();
        const userTZ   = Intl.DateTimeFormat().resolvedOptions().timeZone;

        if (elMyTime)   elMyTime.textContent   = formatTime(now, MY_TIMEZONE);
        if (elUserTime) elUserTime.textContent  = formatTime(now, userTZ);

        if (elDelta) {
            const myOff   = getOffsetMinutes(now, MY_TIMEZONE);
            const userOff = getOffsetMinutes(now, userTZ);
            const diff    = myOff - userOff;
            const sign    = diff >= 0 ? "+" : "−";
            const h       = Math.floor(Math.abs(diff) / 60);
            const m       = Math.abs(diff) % 60;
            elDelta.textContent = diff === 0
                ? "same TZ"
                : `${sign}${h}h${m > 0 ? pad(m) + "m" : ""}`;
        }
    }

    // Run immediately, then every second
    updateClocks();
    setInterval(updateClocks, 1000);


    /* ── 8. FOOTER QUOTE ─────────────────────────────────────────
       Picked ONCE on page load from the visitor's own clock:
         seconds since local midnight  (0 … 86399)  mod  number of quotes
       Same arrival second → same quote. Nothing rotates, nothing is a
       live region, so there is nothing to pause (WCAG 2.2.2) and screen
       readers just read ordinary text.

       Preview any quote while editing the list:  yoursite/?q=5
       (1-based, matches the "#5" shown in the footer.)
       ─────────────────────────────────────────────────────────── */
    const quoteEl = document.getElementById("footer-quote");
    const seedEl  = document.getElementById("quote-seed");

    if (quoteEl && QUOTES.length > 0) {
        const arrival = new Date();
        const h = arrival.getHours();
        const m = arrival.getMinutes();
        const s = arrival.getSeconds();
        const secondsSinceMidnight = h * 3600 + m * 60 + s;

        let index     = secondsSinceMidnight % QUOTES.length;
        let seedLabel = `seeded ${pad(h)}:${pad(m)}:${pad(s)}`;

        // Optional ?q=N override (1-based) for previewing quotes
        const qParam = new URLSearchParams(window.location.search).get("q");
        if (qParam !== null && /^\d+$/.test(qParam) && parseInt(qParam, 10) >= 1) {
            index     = (parseInt(qParam, 10) - 1) % QUOTES.length;
            seedLabel = "preview";
        }

        const q    = QUOTES[index];
        const src  = q.source ? ` — ${q.source}` : "";
        const full = `"${q.text}"${src}`;

        quoteEl.textContent = full;
        quoteEl.setAttribute("title", full);   // full text on hover when the footer truncates it

        if (seedEl) seedEl.textContent = `#${index + 1}/${QUOTES.length} · ${seedLabel}`;
    } else if (seedEl) {
        seedEl.hidden = true;
    }


    /* ── 9. DYNAMIC TERMINAL DIMENSIONS ──────────────────────── */
    const terminalBody = document.querySelector(".terminal-body");
    const dimensionsSpan = document.getElementById("terminal-dimensions");

    function updateTerminalDimensions() {
        if (!terminalBody || !dimensionsSpan) return;

        // Get the computed style to account for padding, etc.
        const rect = terminalBody.getBoundingClientRect();
        const computedStyle = window.getComputedStyle(terminalBody);
        const padding = parseFloat(computedStyle.paddingLeft) + parseFloat(computedStyle.paddingRight);
        const paddingY = parseFloat(computedStyle.paddingTop) + parseFloat(computedStyle.paddingBottom);

        // Create a temporary element to measure monospace character size
        const test = document.createElement("span");
        test.style.fontFamily = "'Fira Code', monospace";
        test.style.fontSize = computedStyle.fontSize;
        test.style.visibility = "hidden";
        test.style.position = "absolute";
        test.textContent = "M"; // Monospace 'M' is typically the widest character
        document.body.appendChild(test);

        const charWidth = test.getBoundingClientRect().width;
        
        // Handle lineHeight: if it's "normal", calculate from font-size
        let charHeight = parseFloat(computedStyle.lineHeight);
        if (isNaN(charHeight) || computedStyle.lineHeight === "normal") {
            charHeight = parseFloat(computedStyle.fontSize) * 1.5; // standard 1.5x multiplier for "normal"
        }
        
        document.body.removeChild(test);

        // Calculate columns and rows
        const width = rect.width - padding;
        const height = Math.min(rect.height, window.innerHeight) - paddingY;
        const cols = Math.floor(width / charWidth);
        const rows = Math.floor(height / charHeight);

        // Update display (ensure minimum reasonable values)
        dimensionsSpan.textContent = `${Math.max(cols, 20)}x${Math.max(rows, 10)}`;
    }

    // Update on page load and whenever window resizes
    updateTerminalDimensions();
    window.addEventListener("resize", updateTerminalDimensions);

    // Also use ResizeObserver for terminal-specific changes
    if (window.ResizeObserver && terminalBody) {
        const observer = new ResizeObserver(updateTerminalDimensions);
        observer.observe(terminalBody);
    }


    /* ── 10. KEYBOARD ACCESSIBILITY FOR CERTIFICATE CARDS ────────
       Cards need tabindex="0" to be reachable by keyboard.
       We add it in JS (progressive enhancement) so it degrades
       gracefully if JS is off. The aria-label replaces the
       "image alt + caption" double-read with one clear name.
       ─────────────────────────────────────────────────────────── */
    document.querySelectorAll(".certificate-card").forEach(card => {
        const title = card.querySelector(".certificate-title");
        card.setAttribute("tabindex", "0");
        card.setAttribute("role", "button");
        card.setAttribute("aria-haspopup", "dialog");
        if (title) card.setAttribute("aria-label", `${title.innerText} — view details`);
    });


    /* ── 11. CREDLY BADGE IFRAME TITLE ───────────────────────────
       The Credly embed script injects an iframe with no title,
       which screen readers announce as just "frame". We name it as
       soon as it appears, using data-badge-title from the HTML.
       ─────────────────────────────────────────────────────────── */
    document.querySelectorAll(".credly-badge-card").forEach(card => {
        const title = card.getAttribute("data-badge-title") || "Credly verified badge";

        function labelIframe() {
            const frame = card.querySelector("iframe");
            if (frame) { frame.setAttribute("title", title); return true; }
            return false;
        }

        if (!labelIframe() && window.MutationObserver) {
            const obs = new MutationObserver(() => { if (labelIframe()) obs.disconnect(); });
            obs.observe(card, { childList: true, subtree: true });
        }
    });


    /* ── 12. CARDS FADE UP ONCE ──────────────────────────────────
       Only cards still off screen are hidden, and only by script, so
       nothing disappears without JavaScript or with reduced motion.
       ─────────────────────────────────────────────────────────── */
    if (!reducedMotionQuery.matches && window.IntersectionObserver) {
        const cardObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const card = entry.target;
                cardObserver.unobserve(card);
                card.classList.replace("reveal-pending", "reveal-in");
                // drop the class afterwards so hover movement works again
                card.addEventListener("animationend", function done(e) {
                    if (e.target !== card) return;
                    card.classList.remove("reveal-in");
                    card.removeEventListener("animationend", done);
                });
            });
        });
        document.querySelectorAll(".project-item, .certificate-card, .credly-badge-card").forEach(card => {
            if (card.getBoundingClientRect().top < window.innerHeight) return;
            card.classList.add("reveal-pending");
            cardObserver.observe(card);
        });
    }

    /* ── 13. PHONE MENU ──────────────────────────────────────────
       On narrow screens the header links fold away behind a button.
       ─────────────────────────────────────────────────────────── */
    const navToggle = document.getElementById("nav-toggle");
    const siteNav   = document.getElementById("site-nav");
    if (navToggle && siteNav) {
        const setNav = open => navToggle.setAttribute("aria-expanded", String(open));
        const isOpen = () => navToggle.getAttribute("aria-expanded") === "true";
        navToggle.hidden = false;
        navToggle.addEventListener("click", () => setNav(!isOpen()));
        siteNav.addEventListener("click", e => { if (e.target.closest("a")) setNav(false); });
        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && isOpen() && navToggle.offsetParent) {
                setNav(false);
                navToggle.focus();
            }
        });
    }

    /* ── 14. THE RED BUTTON ──────────────────────────────────────
       "Closing" the terminal swaps it for a certain music video.
       Nothing is loaded from YouTube until a pointer, finger or keyboard
       focus reaches the button, so other visitors never contact it.
       The iframe must never be moved in the DOM: that would reload it.
       ─────────────────────────────────────────────────────────── */
    const redButton = document.getElementById("terminal-close");
    if (redButton && terminalBody) {
        const PLAYER = "https://www.youtube-nocookie.com";
        let panel = null, video = null, sound = null, back = null;
        let showing = false, loaded = false, primed = false;
        let state = -1;                     // player state: 1 = playing, 3 = buffering
        let fallback = 0, hello = 0, savedScroll = 0;

        const post = data => video && video.contentWindow &&
            video.contentWindow.postMessage(JSON.stringify(data), PLAYER);
        const send = (func, ...args) => post({ event: "command", func, args });

        function setDormant(dormant) {
            panel.classList.toggle("dormant", dormant);
            panel.inert = dormant;
            if (dormant) panel.setAttribute("aria-hidden", "true");
            else         panel.removeAttribute("aria-hidden");
        }

        function playLoud() {
            send("seekTo", 0, true); send("unMute"); send("setVolume", 100); send("playVideo");
            // Some browsers (phones especially) refuse to start with sound.
            // Muted playback is always allowed, so start that way and offer sound.
            clearTimeout(fallback);
            fallback = setTimeout(() => {
                if (!showing || state === 1 || state === 3) return;
                send("mute"); send("playVideo");
                sound.hidden = false;
            }, 1500);
        }

        function build() {
            if (panel) return;
            panel = document.createElement("div");
            panel.className = "prank";

            video = document.createElement("iframe");
            video.title = "Music video (YouTube)";
            video.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
            video.referrerPolicy = "strict-origin-when-cross-origin";
            video.src = PLAYER + "/embed/dQw4w9WgXcQ?playsinline=1&enablejsapi=1&rel=0";
            video.addEventListener("load", () => {
                loaded = true;
                // keep introducing ourselves until the player answers
                let tries = 0;
                clearInterval(hello);
                hello = setInterval(() => {
                    post({ event: "listening" });
                    if (++tries > 20) clearInterval(hello);
                }, 250);
                if (showing) playLoud();    // pressed before it had loaded
            });

            sound = document.createElement("button");
            sound.type = "button";
            sound.className = "prank-back prank-sound";
            sound.textContent = "tap for sound";
            sound.hidden = true;
            sound.addEventListener("click", () => {
                send("unMute"); send("setVolume", 100); send("playVideo");
                sound.hidden = true;
                back.focus();
            });

            back = document.createElement("button");
            back.type = "button";
            back.className = "prank-back";
            back.textContent = "$ bring back the terminal";
            back.addEventListener("click", () => { restoreTerminal(); redButton.focus(); });

            panel.append(video, sound, back);
            setDormant(true);
            terminalBody.after(panel);
        }

        window.addEventListener("message", e => {
            if (!video || e.origin !== PLAYER || e.source !== video.contentWindow) return;
            clearInterval(hello);
            let info;
            try { info = JSON.parse(e.data).info; } catch (err) { return; }
            if (info && typeof info.playerState === "number") state = info.playerState;
            if (showing || primed) return;
            // Warm up: play muted just long enough to buffer the opening, then park it
            if (state === 1) {
                primed = true;
                send("pauseVideo"); send("seekTo", 0, true);
            } else if (state === -1 || state === 5) {
                send("mute"); send("playVideo");
            }
        });

        function restoreTerminal() {
            if (!showing) return;
            showing = false;
            clearTimeout(fallback);
            send("pauseVideo"); send("mute"); send("seekTo", 0, true);
            sound.hidden = true;
            setDormant(true);
            terminalBody.hidden = false;
            terminalBody.scrollTo({ top: savedScroll, behavior: "instant" });
            document.body.classList.remove("rickrolled");
        }

        redButton.addEventListener("click", () => {
            if (showing) return;
            build();
            showing = true;
            savedScroll = terminalBody.scrollTop;
            terminalBody.hidden = true;
            setDormant(false);
            document.body.classList.add("rickrolled");
            if (loaded) playLoud();
            back.focus();
        });

        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && showing) { restoreTerminal(); redButton.focus(); }
        });
        // a header link means the visitor wants the content back
        document.querySelector("header").addEventListener("click", e => {
            if (e.target.closest('a[href^="#"]')) restoreTerminal();
        });

        // start loading when someone reaches for the button
        ["pointerenter", "focus", "touchstart"].forEach(type =>
            redButton.addEventListener(type, build, { passive: true }));

    }


    /* ── 15. FILM EMBEDS ─────────────────────────────────────────
       A project's film plays in the page, but only after a click:
       until then nothing is loaded from YouTube.
       ─────────────────────────────────────────────────────────── */
    document.querySelectorAll(".film-embed").forEach(box => {
        const play = box.querySelector(".film-embed-play");
        if (!play) return;
        play.addEventListener("click", () => {
            const frame = document.createElement("iframe");
            frame.title = box.dataset.title || "Film (YouTube)";
            frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
            frame.allowFullscreen = true;
            frame.referrerPolicy = "strict-origin-when-cross-origin";
            frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(box.dataset.video) +
                        "?autoplay=1&playsinline=1&rel=0";
            box.replaceChildren(frame);
            frame.focus();
        });
    });
}); // end DOMContentLoaded