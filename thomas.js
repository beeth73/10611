/* ============================================================
   thomas.js — Thomas the Siberian Husky (decorative mascot)
   - wanders the viewport; flees if the cursor gets inside AVOID px
   - "follow" mode: approaches the cursor but holds a RING px distance
   - can be dismissed; choices persist in localStorage
   - off by default for touch devices and prefers-reduced-motion
   - aria-hidden, pointer-events:none: never blocks or announces anything
   ============================================================ */
(function () {
    "use strict";

    var C = { w: 96, avoid: 130, ring: 230, band: 35, walk: 70, follow: 130, run: 240, m: 8 };
    var H = C.w * 78 / 128;

    var controls = document.getElementById("thomas-controls");
    var btnT = document.getElementById("thomas-toggle");
    var btnF = document.getElementById("thomas-follow");
    if (!controls || !btnT || !btnF) return;

    var reduced  = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var canHover = matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;

    function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

    var saved   = get("thomas");
    var enabled = saved ? saved === "on" : (!reduced && canHover);
    var follow  = canHover && get("thomasFollow") === "1";

    var SVG =
        '<svg viewBox="0 0 128 78" focusable="false" aria-hidden="true">' +
        '<defs><clipPath id="thomas-clip"><ellipse cx="58" cy="40" rx="34" ry="16"/></clipPath></defs>' +
        '<ellipse cx="58" cy="76" rx="36" ry="2.5" fill="rgba(0,0,0,.18)"/>' +
        '<g class="leg leg-b"><rect x="31" y="46" width="7" height="22" rx="3.5" fill="#6b7480"/><rect x="30" y="63" width="9" height="11" rx="4.5" fill="#e9edf2"/></g>' +
        '<g class="leg leg-a"><rect x="72" y="46" width="7" height="22" rx="3.5" fill="#6b7480"/><rect x="71" y="63" width="9" height="11" rx="4.5" fill="#e9edf2"/></g>' +
        '<g class="thomas-body">' +
          '<g class="tail"><path d="M26 40C12 42 6 30 12 20C16 13 26 13 31 19C26 18 22 22 23 28C24 32 29 34 30 36Z" fill="#8a94a0"/>' +
          '<path d="M9 24C8 18 14 14 20 14C15 17 12 20 12 26Z" fill="#e9edf2"/></g>' +
          '<ellipse cx="58" cy="40" rx="34" ry="16" fill="#8a94a0"/>' +
          '<g clip-path="url(#thomas-clip)"><ellipse cx="54" cy="31" rx="31" ry="9" fill="#6b7480"/>' +
          '<ellipse cx="86" cy="47" rx="10" ry="11" fill="#eef2f6"/><ellipse cx="58" cy="53" rx="30" ry="6" fill="#eef2f6"/></g>' +
          '<path d="M88 22L90 5L100 17Z" fill="#4b5563"/><path d="M100 16L109 4L113 21Z" fill="#4b5563"/>' +
          '<ellipse cx="100" cy="31" rx="15" ry="13" fill="#8a94a0"/>' +
          '<path d="M85 30C84 16 113 13 115.5 28C108 22 94 22 85 30Z" fill="#4b5563"/>' +
          '<ellipse cx="95" cy="39" rx="8" ry="5.5" fill="#fff"/><ellipse cx="109" cy="37" rx="9" ry="6.5" fill="#fff"/>' +
          '<ellipse cx="103.5" cy="28.5" rx="5.5" ry="4.5" fill="#3b4350"/>' +
          '<circle cx="104" cy="28.5" r="3.1" fill="#66d4ff"/><circle cx="104.6" cy="28.5" r="1.5" fill="#0f172a"/>' +
          '<circle cx="105.3" cy="27.6" r=".7" fill="#fff"/>' +
          '<ellipse cx="116.2" cy="34" rx="3" ry="2.4" fill="#111827"/>' +
          '<path d="M108 41Q112 43 116 39" stroke="#374151" stroke-width="1.1" fill="none"/>' +
          '<path class="tongue" d="M111 42C110.5 48 115 49 115.5 43Z" fill="#f472b6"/>' +
        '</g>' +
        '<g class="leg leg-a"><rect x="40" y="46" width="7" height="22" rx="3.5" fill="#8a94a0"/><rect x="39" y="63" width="9" height="11" rx="4.5" fill="#fff"/></g>' +
        '<g class="leg leg-b"><rect x="81" y="46" width="7" height="22" rx="3.5" fill="#8a94a0"/><rect x="80" y="63" width="9" height="11" rx="4.5" fill="#fff"/></g>' +
        '</svg>';

    var el = document.createElement("div");
    el.id = "thomas";
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.dataset.state = "idle";
    el.dataset.dir = "right";
    el.innerHTML = '<div class="thomas-bubble" hidden></div><div class="thomas-flip">' + SVG + "</div>";
    document.body.appendChild(el);
    var bubble = el.querySelector(".thomas-bubble");

    var b, x = 1e5, y = 1e5, vx = 0, vy = 0, tx = null, ty = 0;
    var pause = 0, last = 0, raf = 0, mouse = null, state = "idle";

    function rand(a, c) { return a + Math.random() * (c - a); }
    function clamp(v, a, c) { return Math.max(a, Math.min(c, v)); }
    function setData(k, v) { if (el.dataset[k] !== v) el.dataset[k] = v; }
    function draw() { el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)"; }

    function measure() {
        var f = document.getElementById("site-footer"), fh = f ? f.offsetHeight : 48;
        b = {
            x0: C.m, y0: C.m,
            x1: Math.max(C.m, document.documentElement.clientWidth - C.w - C.m),
            y1: Math.max(C.m, innerHeight - fh - H - C.m)
        };
        x = clamp(x, b.x0, b.x1);
        y = clamp(y, b.y0, b.y1);
    }

    // random wander spot, preferring ones far from the cursor
    function pickTarget() {
        var best = null, bd = -1;
        for (var i = 0; i < 8; i++) {
            var px = rand(b.x0, b.x1), py = rand(b.y0, b.y1);
            var d = mouse ? Math.hypot(px + C.w / 2 - mouse.x, py + H / 2 - mouse.y) : 9999;
            if (d > bd) { bd = d; best = { x: px, y: py }; }
            if (d > C.avoid * 2) break;
        }
        tx = best.x; ty = best.y;
    }

    // nearest on-screen point exactly RING px from the cursor (follow mode)
    function ringTarget() {
        var best = null, bd = 1e9;
        for (var k = 0; k < 16; k++) {
            var a = k * Math.PI / 8;
            var px = mouse.x + Math.cos(a) * C.ring - C.w / 2, py = mouse.y + Math.sin(a) * C.ring - H / 2;
            if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) continue;
            var d = Math.hypot(px - x, py - y);
            if (d < bd) { bd = d; best = { x: px, y: py }; }
        }
        return best;
    }

    function tick(now) {
        raf = requestAnimationFrame(tick);
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        var cx = x + C.w / 2, cy = y + H / 2, dx = 0, dy = 0, d = 0;
        var wx = 0, wy = 0, sp = 0, snap = 8;
        if (mouse) { dx = cx - mouse.x; dy = cy - mouse.y; d = Math.hypot(dx, dy) || 0.001; }

        if (mouse && d < C.avoid) {
            // FLEE: run directly away; if a wall blocks that, slide along it
            var fx = dx / d, fy = dy / d;
            if ((x <= b.x0 + 1 && fx < 0) || (x >= b.x1 - 1 && fx > 0)) fx = 0;
            if ((y <= b.y0 + 1 && fy < 0) || (y >= b.y1 - 1 && fy > 0)) fy = 0;
            if (Math.abs(fx) + Math.abs(fy) < 0.2) {
                // cornered: break sideways toward the open middle of the screen
                var qx = -dy / d, qy = dx / d;
                var s = (qx * ((b.x0 + b.x1) / 2 - x) + qy * ((b.y0 + b.y1) / 2 - y)) >= 0 ? 1 : -1;
                fx = qx * s; fy = qy * s;
            }
            var m = Math.hypot(fx, fy) || 1;
            wx = fx / m; wy = fy / m; sp = C.run; snap = 14; tx = null; pause = 0;
        } else if (follow && mouse) {
            // FOLLOW: approach to RING, back off if closer than RING - band, otherwise sit tight
            var g = d > C.ring + C.band ? ringTarget() : null;
            if (g) {
                var ex = g.x - x, ey = g.y - y, ed = Math.hypot(ex, ey) || 1;
                if (ed > 6) { wx = ex / ed; wy = ey / ed; sp = Math.min(C.follow, ed * 3 + 10); }
            } else if (d < C.ring - C.band) {
                wx = dx / d; wy = dy / d; sp = C.walk;
            }
            tx = null;
        } else if (now >= pause) {
            // WANDER
            if (tx !== null && mouse && Math.hypot(tx + C.w / 2 - mouse.x, ty + H / 2 - mouse.y) < C.avoid * 1.3) tx = null;
            if (tx === null) pickTarget();
            var ux = tx - x, uy = ty - y, ud = Math.hypot(ux, uy);
            if (ud < 6) { tx = null; pause = now + rand(1500, 4500); }
            else { wx = ux / ud; wy = uy / ud; sp = Math.min(C.walk, ud * 2.5 + 12); }
        }

        var k = 1 - Math.exp(-dt * snap);   // frame-rate independent easing
        vx += (wx * sp - vx) * k;
        vy += (wy * sp - vy) * k;
        x += vx * dt;
        y += vy * dt;
        if (x < b.x0) { x = b.x0; vx = 0; } else if (x > b.x1) { x = b.x1; vx = 0; }
        if (y < b.y0) { y = b.y0; vy = 0; } else if (y > b.y1) { y = b.y1; vy = 0; }
        draw();
        placeBubble();

        var v = Math.hypot(vx, vy);
        var next = v > 150 ? "run" : (state === "idle" ? (v > 18 ? "walk" : "idle") : (v < 8 ? "idle" : "walk"));
        if (next !== state) { state = next; setData("state", state); }
        if (Math.abs(vx) > 10) setData("dir", vx > 0 ? "right" : "left");
        else if (state === "idle" && follow && mouse) setData("dir", mouse.x > cx ? "right" : "left");
    }

    function show() {
        measure();
        el.hidden = false;
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
        scheduleIdle();
    }
    function hide() { cancelAnimationFrame(raf); clearTimeout(idleTimer); clearTimeout(bubbleTimer); bubble.hidden = true; el.hidden = true; }

    function sync() {
        var label = enabled ? "Dismiss Thomas" : "Call Thomas";
        btnT.setAttribute("aria-label", label);
        btnT.title = label;
        btnT.querySelector(".tc-verb").textContent = enabled ? "dismiss" : "call";
        btnF.hidden = !canHover;
        btnF.disabled = !enabled;
        btnF.setAttribute("aria-pressed", follow ? "true" : "false");
        controls.hidden = false;
    }

    btnT.addEventListener("click", function () {
        enabled = !enabled;
        put("thomas", enabled ? "on" : "off");
        if (enabled) { show(); setTimeout(function () { say(pick(BACK), 4500); }, 300); } else hide();
        sync();
    });
    btnF.addEventListener("click", function () {
        follow = !follow;
        put("thomasFollow", follow ? "1" : "0");
        sync();
        say(pick(follow ? FOLLOW_ON : FOLLOW_OFF), 4000);
    });

    if (canHover) {
        addEventListener("pointermove", function (e) {
            if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY };
        }, { passive: true });
        document.documentElement.addEventListener("mouseleave", function () { mouse = null; });
    }
    addEventListener("resize", function () {
        if (!b) return;
        measure();
    });


    /* ── Comic speech bubbles ─────────────────────────────────────
       Decorative flavour text (aria-hidden with the rest of Thomas).
       Add or edit lines in RULES: [regex tested against the item's title, [lines]].
       ─────────────────────────────────────────────────────────── */
    var bubbleTimer = 0, idleTimer = 0;

    function placeBubble() {
        if (bubble.hidden) return;
        var bw = bubble.offsetWidth, bh = bubble.offsetHeight, vw = document.documentElement.clientWidth;
        var mid = x + C.w / 2, left = clamp(mid - bw / 2, 8, vw - bw - 8);
        bubble.style.left = (left - x).toFixed(1) + "px";
        bubble.style.setProperty("--tail-x", clamp(mid - left, 16, bw - 16).toFixed(1) + "px");
        bubble.classList.toggle("below", y < bh + 24);
    }

    function say(text, ms) {
        if (!text || !enabled || el.hidden) return;
        heard[text] = 1;
        try { sessionStorage.setItem("thomasHeard", JSON.stringify(heard)); } catch (e) { /* ignore */ }
        clearTimeout(bubbleTimer);
        bubble.textContent = text;
        bubble.hidden = false;
        bubble.classList.remove("pop");
        void bubble.offsetWidth;
        bubble.classList.add("pop");
        placeBubble();
        ms = ms || Math.min(10000, Math.max(2600, 1800 + text.length * 55));
        pause = performance.now() + ms;   // stands still while talking (fleeing still wins)
        bubbleTimer = setTimeout(function () { bubble.hidden = true; }, ms);
    }

    // A line is said at most once per visit (remembered across reloads in the tab).
    // When a topic has nothing new left, Thomas simply stays quiet.
    var heard = {};
    try { heard = JSON.parse(sessionStorage.getItem("thomasHeard")) || {}; } catch (e) { /* ignore */ }

    function pick(list) {
        var fresh = list.filter(function (line) { return !heard[line]; });
        return fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : null;
    }

    // Thomas is the portfolio's guide: every line should tell the visitor something
    // true about Bhushan or the work on the page. Keep it in step with index.html.
    var AWS = [
        "Bhushan is an AWS Academy graduate in Cloud Architecting. Credly verifies it!",
        "This badge covers designing systems on AWS. Click it to check it's real.",
        "Cloud Architecting, from AWS Academy. My amigo plans before building."
    ];
    var GCP = [
        "The Google Cloud Engineering Certificate, verified on Credly.",
        "AWS and now Google Cloud: my amigo is at home on more than one cloud.",
        "A newer one! Google Cloud engineering. Click the badge to verify it."
    ];

    var RULES = [
        [/benchmarking resilience/, [
            "Bhushan is first author of this 2026 paper on defending image classifiers.",
            "It introduces the Asymmetric Latent Purifier, which disrupts adversarial noise.",
            "On CIFAR-10 under attack, accuracy recovers from 0% to 32.06%."
        ]],
        [/google scholar/, [
            "Google Scholar lists Bhushan's research.",
            "For the academic side of my amigo, look here."
        ]],
        [/netfortress/, [
            "Bhushan was a Cybersecurity Research Intern at NetFortress in June 2026.",
            "Remote research and product work on cybersecurity and AI infrastructure.",
            "At NetFortress: testing, technical documentation and reports."
        ]],
        [/oil and natural gas|ongc/, [
            "At ONGC, Bhushan built a machine-learning system that spots network intrusions.",
            "ONGC internship: 2M+ network records, RandomForest and XGBoost. Big dog stuff!",
            "This NIDS looks for new and zero-day attacks using machine learning.",
            "Random Forest with SMOTE balanced catching attacks against false alarms.",
            "Built on the UNSW-NB15 dataset. Sniffing out intruders, my kind of work!",
            "Old signature rules miss new attacks. Bhushan's ONGC work went after those."
        ]],
        [/innovation council|iic/, [
            "Bhushan coordinates IPR activities at the college Innovation Council.",
            "Helping fellow students with patents and taking research to market.",
            "Since April 2026, my amigo has helped protect student inventions."
        ]],
        [/niveuler/, [
            "niveuler is Bhushan's open-source Python library where a film is code.",
            "One timeline cut on the beat, one FFmpeg encode, and the originals stay untouched.",
            "Six releases on PyPI and 1,300+ tests. That's a well-trained library!",
            "It made a 30-second Sherlock Holmes film, every picture drawn in Python."
        ]],
        [/tisd/, [
            "TISD-Edu-AI is a tutor for Grades 1 to 10 that runs entirely on a Mac.",
            "It learned from 4,656 pages of NCERT and encyclopedia content. No data leaves!",
            "About 41 tokens a second, all on-device. The code is on GitHub."
        ]],
        [/headless|zero-trust/, [
            "Bhushan runs a headless Kali laptop from a Mac, over an encrypted WireGuard mesh.",
            "No exposed ports, and 9 ms latency when verified. Tidy networking!",
            "It stays awake 24/7 and survives changing networks. The write-up is on GitHub."
        ]],
        [/gemma/, [
            "gemma-m4-agent is Bhushan's local AI agent, running Gemma on an M4 Mac.",
            "Its long-term memory lives on an external drive, so it survives restarts.",
            "Replies stream live, with web search to keep answers grounded."
        ]],
        [/mendikot/, [
            "MendikotZero plays the Indian card game Mendikot, using the AlphaZero method.",
            "Bhushan built it from scratch: tree search guided by a neural network.",
            "It taught itself by self-play, with no human games. Code and paper inside!"
        ]],
        [/anatomy|cve-2025/, [
            "Bhushan's CS50 final project dissects CVE-2025-61882, scored 9.8 out of 10.",
            "It explains a path traversal flaw in Oracle Agile PLM, and how to defend it.",
            "There's a video walkthrough. Hit 'Watch Analysis'!"
        ]],
        [/harvard|cs50/, [
            "Harvard's CS50 Cybersecurity: systems, web security and cryptography.",
            "Bhushan's capstone for this one was a deep dive into a critical CVE."
        ]],
        [/kill chain/, [
            "This one is about spotting and stopping each stage of a cyber attack.",
            "From reconnaissance to data theft, my amigo studies the whole chain."
        ]],
        [/osint/, [
            "OSINT: gathering and analysing information that's already public.",
            "Bhushan trained in open-source intelligence. I only sniff, legally!"
        ]],
        [/offensive/, [
            "Offensive Security Ops: penetration testing and vulnerability assessment.",
            "Ethical hacking is one of Bhushan's main interests."
        ]],
        [/recon/, [
            "Network discovery, port scanning and service enumeration basics.",
            "Know what's on a network before defending it. That's this certificate."
        ]],
        [/aws/, AWS],
        [/google cloud/, GCP],
        [/^> languages/, [
            "Bhushan writes Python, JavaScript, TypeScript, C, C++, Java and SQL.",
            "Python powers most of the AI and security projects here."
        ]],
        [/^> security/, [
            "Kali, Burp Suite, threat modelling, OSINT and CVE analysis: the security kit.",
            "See the CS50 project below for that CVE analysis in action."
        ]],
        [/^> ai/, [
            "PyTorch, MLX, RAG and adversarial ML. TISD and gemma-m4-agent put them to work.",
            "Adversarial ML means studying how models get fooled, and defending them."
        ]],
        [/^> media/, [
            "FFmpeg, Blender and open-source releases. niveuler puts them to work."
        ]],
        [/^> web/, [
            "React, Flask, Node, Docker and live streaming for the web side.",
            "gemma-m4-agent uses React with live token streaming."
        ]],
        [/github/, [
            "Bhushan's code lives on GitHub as beeth73. Go dig!",
            "TISD, gemma-m4-agent, MendikotZero and more are all there."
        ]],
        [/linkedin/, [
            "Connect with my amigo on LinkedIn.",
            "LinkedIn is the place for Bhushan's professional updates."
        ]],
        [/^email/, [
            "Email goes straight to Bhushan. Tell my amigo that Thomas says hi!",
            "Got a question or an idea? Email is a good way to reach Bhushan."
        ]],
        [/latest post/, [
            "The newest piece from Bhushan's blog. Fresh reading!",
            "My amigo's latest writing, straight from the blog."
        ]],
        [/archive/, [
            "Every post in one list: tech deep-dives, culture and history.",
            "The whole back catalogue. So much to sniff through!"
        ]],
        [/home/, [
            "The blog's front door: independent essays by Bhushan.",
            "Bhushan writes about systems, culture and history over there."
        ]],
        [/rss/, [
            "Add the RSS feed to your reader and new posts come to you.",
            "No algorithm needed: subscribe to Bhushan's feed."
        ]]
    ];

    // Header links: say what the visitor will find there
    var NAV = [
        [/pdf/,        ["Fetching the r\u00e9sum\u00e9 PDF!", "One r\u00e9sum\u00e9, only slightly drooled on."]],
        [/resume/,     ["The accessible r\u00e9sum\u00e9: reads well with screen readers and zoom.", "Bhushan's r\u00e9sum\u00e9 as a web page, with a contents list."]],
        [/about/,      ["Meet Bhushan: Computer Engineering student, into security and machine learning.", "The short story of my amigo, right here."]],
        [/experience/, ["Internships at NetFortress and ONGC, plus an Innovation Council role.", "Where Bhushan has worked so far. Follow me!"]],
        [/skills/,     ["Languages, security, AI and web: Bhushan's toolbox.", "The tools my amigo uses, sorted into four piles."]],
        [/publications/, ["Bhushan's research on adversarial attacks against AI models.", "A published paper! This way."]],
        [/projects/,   ["A film library, local AI, a card-playing agent and more!", "The good stuff: things Bhushan has built."]],
        [/certs/,      ["Cloud badges and security certificates. Click one to enlarge it.", "Proof of study: AWS, Google Cloud, Harvard CS50 and more."]],
        [/contact/,    ["GitHub, LinkedIn and email. Say hello!", "This is how to reach my amigo."]],
        [/blog/,       ["Bhushan's blog: tech deep-dives, cultural critiques and history.", "My amigo writes too! Off to the blog."]]
    ];
    var ABOUT = [
        "Bhushan studies Computer Engineering at Fr. Conceição Rodrigues College.",
        "My amigo focuses on offensive security and machine learning.",
        "Bhushan keeps learning on CS50 and pwn.college, outside class too.",
        "The goal: digital experiences that are robust and secure."
    ];
    var WRITING = [
        "The blog has essays, system deep-dives, cultural critiques and history.",
        "Not only code: Bhushan writes too."
    ];
    var HELLO = [
        "Hello! I'm Thomas. I'll tell you about my amigo Bhushan and the work here. Click around!",
        "Woof, welcome! This is Bhushan's portfolio. Click a project or certificate and I'll explain it.",
        "I'm Thomas, your guide! Bhushan works on security and AI. Click anything to hear more."
    ];
    var BACK = ["I'm back! Click any project and I'll explain it.", "Guide husky reporting! Ask me about a certificate by clicking it."];
    var FOLLOW_ON = ["I'll tag along while you explore Bhushan's work.", "Right behind you. Well, nearby."];
    var FOLLOW_OFF = ["Free to roam! Click things and I'll still explain.", "Off to explore. Call on me by clicking a project."];
    var DARK = ["Dark mode, like a good terminal.", "Night shift. Security never sleeps."];
    var LIGHT = ["Light mode. Easier to read those certificates?", "Bright! All of Bhushan's work in daylight."];

    // Unprompted lines, matched to the section the visitor is reading
    var TOUR = {
        about:          ABOUT,
        experience:     ["Click an internship certificate to see it full size.", "These roles span security research, intrusion detection and patents."],
        skills:         ["Click a skill group and I'll tell you where it gets used.", "Security and AI are the two big themes here."],
        projects:       ["Click a project and I'll sum it up for you.", "Several of these run entirely on Apple Silicon.", "Most projects link to code, so you can check the work."],
        publications:   ["Click the paper for a one-line summary, or read it by its DOI."],
        certifications: ["Click a certificate to read what it covered.", "The cloud badges are verified on Credly."],
        blog:           WRITING,
        contact:        ["Like what you saw? Email or LinkedIn will reach Bhushan.", "Thanks for visiting! My amigo would love to hear from you."]
    };

    function currentSection() {
        var box = document.querySelector(".terminal-body"), found = "about";
        if (!box) return found;
        var line = Math.max(box.getBoundingClientRect().top, 0) + Math.min(box.clientHeight, innerHeight) / 2;
        box.querySelectorAll("section[id]").forEach(function (s) {
            if (s.getBoundingClientRect().top <= line) found = s.id;
        });
        if (box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2) found = "contact";
        return found;
    }

    function find(rules, key) {
        for (var i = 0; i < rules.length; i++) if (rules[i][0].test(key)) return rules[i][1];
        return null;
    }

    function lineFor(item, key) {
        if (item.matches("nav a")) return find(NAV, key);
        if (item.matches("#about p")) return ABOUT;
        if (item.matches("#blog .section-note")) return WRITING;
        return find(RULES, key);
    }

    // Unprompted lines are rare: only after a long quiet spell, once per section,
    // at most three per page load, and never for reduced-motion visitors.
    var volunteered = {}, volunteers = 0;

    function scheduleIdle() {
        clearTimeout(idleTimer);
        if (reduced || volunteers >= 3) return;
        idleTimer = setTimeout(function () {
            var id = currentSection();
            if (bubble.hidden && !volunteered[id] && !document.hidden && !document.querySelector("#modal.visible")) {
                var line = pick(TOUR[id] || ABOUT);
                if (line) { volunteered[id] = true; volunteers++; say(line); }
            }
            scheduleIdle();
        }, 75000);
    }
    // any sign of activity restarts the quiet-spell clock
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (type) {
        addEventListener(type, function () { if (!el.hidden) scheduleIdle(); }, { passive: true });
    });

    var ITEMS = ".project-item,.certificate-card,.credly-badge-card,.skill-category,.social-links a,nav a,#about p,#blog .section-note";
    document.addEventListener("click", function (e) {
        var item = e.target.closest ? e.target.closest(ITEMS) : null;
        if (!item || el.hidden) return;
        var t = item.querySelector(".certificate-title, h3");
        var key = (item.getAttribute("data-badge-title") || (t || item).textContent).toLowerCase().replace(/\s+/g, " ").trim();
        var lines = lineFor(item, key);
        if (lines) say(pick(lines));
    });

    var themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) themeToggle.addEventListener("change", function () { say(pick(themeToggle.checked ? DARK : LIGHT)); });

    // The Credly iframe swallows clicks, so the badge reacts to hover instead
    document.querySelectorAll(".credly-badge-card").forEach(function (card) {
        card.addEventListener("mouseenter", function () {
            if (bubble.hidden) say(pick(find(RULES, card.dataset.badgeTitle.toLowerCase()) || ABOUT));
        });
    });

    function intro() {
        var seen = null;
        try { seen = sessionStorage.getItem("thomasIntro"); sessionStorage.setItem("thomasIntro", "1"); } catch (e) { /* ignore */ }
        if (!seen) setTimeout(function () {
            say(pick(HELLO), 8000);
        }, 2400);
    }

    sync();
    if (enabled) { show(); intro(); }
})();