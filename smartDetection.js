
/* MJ Darts 4.4 — Turbo Dart Detection */

(() => {
'use strict';

const $ = id => document.getElementById(id);

const v = $('cameraVideo');
const out = $('smartCanvas');
const ctx = out.getContext('2d');

const buf = document.createElement('canvas');
const bc = buf.getContext('2d', {
    willReadFrequently: true
});

const small = document.createElement('canvas');
const sc = small.getContext('2d', {
    willReadFrequently: true
});

let timer;
let running = false;
let debug = false;
let crop, session, ref, empty, prev, mask;
let pending, candidate;
let stable = 0;
let accepted = 0;
let waiting = false;
let since = 0;
let last = 0;
let fps = 0;
let clearCount = 0;
let quiet = 0;
let rejected = false;

let refSmall, emptySmall;

const status = s => $('smartStatus').textContent = s;

const metric = (id, s) => {
    if ($(id)) $(id).textContent = s;
};

const state = s => metric('turboState', s);
const report = s => metric('dartDebugText', s);

const cvlib = () =>
    typeof autoCV !== 'undefined' ? autoCV : null;

const ready = () =>
    v.srcObject &&
    v.readyState >= 2 &&
    v.videoWidth &&
    v.videoHeight;

const original = (x, y) => ({
    x: crop.x + x * crop.width / buf.width,
    y: crop.y + y * crop.height / buf.height
});

/* =========================================
   PREVERJANJE KAMERE IN KALIBRACIJE
   ========================================= */

function valid() {
    return session &&
        ready() &&
        calibrationMatrix &&
        session.track === v.srcObject.getVideoTracks()[0] &&
        session.w === v.videoWidth &&
        session.h === v.videoHeight &&
        session.profile === boardProfile.value &&
        session.matrix === JSON.stringify(calibrationMatrix) &&
        session.zoom === (
            typeof zoomRevision === 'undefined'
                ? 0
                : zoomRevision
        );
}

function frame() {
    bc.drawImage(
        v,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        buf.width,
        buf.height
    );

    return bc.getImageData(
        0, 0, buf.width, buf.height
    );
}

function preview() {
    sc.drawImage(
        buf, 0, 0, small.width, small.height
    );

    return sc.getImageData(
        0, 0, small.width, small.height
    );
}

/* =========================================
   PRILAGODLJIVA OBČUTLJIVOST
   ========================================= */

function sensitivity() {
    const s = String(
        $('smartSensitivity')?.value || '35'
    ).toLowerCase();

    return /high|visok/.test(s) ||
        (+s > 0 && +s <= 22)
        ? 10
        : /low|niz/.test(s) || +s >= 50
        ? 30
        : 18;
}

function quick(a, b, threshold) {
    let n = 0;
    let sum = 0;

    for (let i = 0; i < a.data.length; i += 4) {
        const d = Math.max(
            Math.abs(a.data[i] - b.data[i]),
            Math.abs(a.data[i + 1] - b.data[i + 1]),
            Math.abs(a.data[i + 2] - b.data[i + 2])
        );

        sum += d;

        if (d >= threshold) n++;
    }

    return {
        n,
        mean: sum / (a.data.length / 4),
        ratio: n / (a.data.length / 4)
    };
}

/* =========================================
   USTAVITEV ZAZNAVANJA
   ========================================= */

function stop() {
    running = false;
    clearTimeout(timer);

    pending = null;
    candidate = null;
    stable = 0;

    state('STOP');
    status('Avtomatsko zaznavanje ustavljeno.');
}

/* =========================================
   ZAJEM PRAZNE TARČE
   ========================================= */

function capture() {
    stop();

    try {
        if (!ready()) {
            throw Error('Najprej vklopi kamero.');
        }

        if (!calibrationMatrix) {
            throw Error('Najprej kalibriraj tarčo.');
        }

        if (!cvlib()) {
            throw Error('Počakaj na OpenCV.');
        }

        crop = typeof getCameraCrop === 'function'
            ? getCameraCrop()
            : {
                x: 0,
                y: 0,
                width: v.videoWidth,
                height: v.videoHeight
            };

        const k = Math.min(
            1,
            1280 / Math.max(crop.width, crop.height)
        );

        buf.width = out.width = Math.max(
            1,
            Math.round(crop.width * k)
        );

        buf.height = out.height = Math.max(
            1,
            Math.round(crop.height * k)
        );

        const q = 480 / Math.max(
            buf.width,
            buf.height
        );

        small.width = Math.max(
            1,
            Math.round(buf.width * q)
        );

        small.height = Math.max(
            1,
            Math.round(buf.height * q)
        );

        session = {
            track: v.srcObject.getVideoTracks()[0],
            w: v.videoWidth,
            h: v.videoHeight,
            profile: boardProfile.value,
            matrix: JSON.stringify(calibrationMatrix),
            zoom: typeof zoomRevision === 'undefined'
                ? 0
                : zoomRevision
        };

        mask = new Uint8Array(
            buf.width * buf.height
        );

        let count = 0;

        for (let y = 0; y < buf.height; y++) {
            for (let x = 0; x < buf.width; x++) {

                const p = original(x, y);
                const t = transformPoint(p.x, p.y);

                if (t && Math.hypot(t.x, t.y) <= 205) {
                    mask[y * buf.width + x] = 255;
                    count++;
                }
            }
        }

        if (count < 100) {
            throw Error(
                'Maska tarče je prazna: preveri koordinatni sistem kalibracije.'
            );
        }

        ref = empty = frame();
        refSmall = emptySmall = prev = preview();

        accepted = 0;
        clearCount = 0;
        stable = 0;
        quiet = 0;
        waiting = false;
        rejected = false;
        since = 0;

        out.hidden = false;

        ctx.putImageData(ref, 0, 0);

        metric('smartScore', '–');
        metric('turboTime', '– ms');

        state('READY');
        status('Prazna tarča zajeta.');

        report(
            `Analiza: ${buf.width} × ${buf.height}\n` +
            `Maska: ${count} pikslov\n` +
            `Povečava: ${JSON.stringify(crop)}`
        );

        return true;

    } catch (e) {

        status(e.message);
        report(String(e.stack || e));
        state('ERROR');

        return false;
    }
}

/* =========================================
   OPENCV TURBO ANALIZA
   ========================================= */

function analyze(a, b, threshold) {

    const cv = cvlib();
    const mats = [];

    const keep = m => {
        mats.push(m);
        return m;
    };

    try {

        const gray = keep(
            new cv.Mat(
                buf.height,
                buf.width,
                cv.CV_8UC1
            )
        );

        for (let i = 0; i < mask.length; i++) {

            const j = i * 4;

            gray.data[i] = mask[i]
                ? Math.max(
                    Math.abs(a.data[j] - b.data[j]),
                    Math.abs(a.data[j + 1] - b.data[j + 1]),
                    Math.abs(a.data[j + 2] - b.data[j + 2])
                )
                : 0;
        }

        const bin = keep(new cv.Mat());

        cv.threshold(
            gray,
            bin,
            threshold,
            255,
            cv.THRESH_BINARY
        );

        const kernel = keep(
            cv.getStructuringElement(
                cv.MORPH_RECT,
                new cv.Size(3, 3)
            )
        );

        cv.morphologyEx(
            bin,
            bin,
            cv.MORPH_CLOSE,
            kernel
        );

        const changed = cv.countNonZero(bin);

        if (debug && $('dartDebugCanvas')) {
            cv.imshow($('dartDebugCanvas'), bin);
        }

        const contours = keep(new cv.MatVector());
        const hierarchy = keep(new cv.Mat());
        const copy = keep(bin.clone());

        cv.findContours(
            copy,
            contours,
            hierarchy,
            cv.RETR_EXTERNAL,
            cv.CHAIN_APPROX_NONE
        );

        const parts = [];

        for (let i = 0; i < contours.size(); i++) {

            const c = contours.get(i);

            try {

                const r = cv.boundingRect(c);

                if (
                    c.rows < 3 ||
                    Math.max(r.width, r.height) < 4 ||
                    r.width * r.height > mask.length * .06
                ) {
                    continue;
                }

                const pts = [];

                for (
                    let j = 0;
                    j < c.data32S.length;
                    j += 2
                ) {
                    pts.push({
                        x: c.data32S[j],
                        y: c.data32S[j + 1]
                    });
                }

                parts.push({ r, pts });

            } finally {
                c.delete();
            }
        }

        parts.sort(
            (a, b) => b.pts.length - a.pts.length
        );

        const candidates = [];

        for (const p of parts.slice(0, 25)) {

            const pts = p.pts.slice();

            for (const other of parts.slice(0, 40)) {

                if (other === p) continue;

                const dx = Math.max(
                    0,
                    p.r.x - other.r.x - other.r.width,
                    other.r.x - p.r.x - p.r.width
                );

                const dy = Math.max(
                    0,
                    p.r.y - other.r.y - other.r.height,
                    other.r.y - p.r.y - p.r.height
                );

                if (Math.hypot(dx, dy) <= 5) {
                    pts.push(...other.pts);
                }
            }

            const tip = estimate(pts);

            if (tip) candidates.push(tip);
        }

        candidates.sort(
            (a, b) => b.quality - a.quality
        );

        return {
            changed,
            candidates
        };

    } finally {

        for (const m of mats.reverse()) {
            m.delete();
        }
    }
}

/* =========================================
   ADVANCED TIP DETECTION
   ========================================= */

function estimate(pts) {

    let x = 0;
    let y = 0;

    for (const p of pts) {
        x += p.x;
        y += p.y;
    }

    x /= pts.length;
    y /= pts.length;

    let xx = 0;
    let yy = 0;
    let xy = 0;

    for (const p of pts) {

        const a = p.x - x;
        const b = p.y - y;

        xx += a * a;
        yy += b * b;
        xy += a * b;
    }

    const angle = .5 * Math.atan2(
        2 * xy,
        xx - yy
    );

    const u = Math.cos(angle);
    const w = Math.sin(angle);

    let lo = Infinity;
    let hi = -Infinity;
    let slo = Infinity;
    let shi = -Infinity;

    const pp = pts.map(p => {

        const a = p.x - x;
        const b = p.y - y;

        const t = a * u + b * w;
        const s = -a * w + b * u;

        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
        slo = Math.min(slo, s);
        shi = Math.max(shi, s);

        return { t, s };
    });

    const len = hi - lo;
    const width = Math.max(1, shi - slo);

    if (len < 6 || len / width < 1.15) {
        return null;
    }

    function end(start) {

        let min = Infinity;
        let max = -Infinity;
        let sum = 0;
        let n = 0;

        for (const p of pp) {

            if (
                start
                    ? p.t <= lo + len * .22
                    : p.t >= hi - len * .22
            ) {
                min = Math.min(min, p.s);
                max = Math.max(max, p.s);
                sum += p.s;
                n++;
            }
        }

        const t = start ? lo : hi;
        const s = n ? sum / n : 0;

        return {
            x: x + u * t - w * s,
            y: y + w * t + u * s,
            width: n ? max - min : 0
        };
    }

    const a = end(true);
    const b = end(false);

    const tip = a.width <= b.width ? a : b;
    const other = tip === a ? b : a;

    return {
        ...tip,
        other,
        confidence:
            Math.abs(a.width - b.width) /
            Math.max(1, a.width, b.width),

        quality:
            len * Math.min(6, len / width)
    };
}

/* =========================================
   IZRAČUN REZULTATA
   ========================================= */

function score(t) {

    const p = original(t.x, t.y);

    return scoreFromPosition(p.x, p.y);
}

function draw() {

    if (!pending) return;

    ctx.putImageData(pending.frame, 0, 0);

    const t = pending.tip;

    ctx.strokeStyle = '#22ff66';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
    ctx.stroke();

    if (t.other) {

        ctx.strokeStyle = '#38bdf8';

        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(t.other.x, t.other.y);
        ctx.stroke();
    }

    metric(
        'smartScore',
        `${pending.score.label} = ${pending.score.value}`
    );
}

/* =========================================
   POTRDITEV ZADETKA
   ========================================= */

function confirm() {

    if (!pending) {
        return status('Ni zadetka za potrditev.');
    }

    if (
        !valid() ||
        gameOver ||
        bust ||
        darts.length >= 3 ||
        currentPlayer !== pending.player ||
        darts.length !== pending.turn
    ) {

        pending = null;

        return status('Stanje igre spremenjeno.');
    }

    const hit = pending;

    addDart(
        hit.score.number,
        hit.score.multiplier
    );

    ref = hit.frame;
    refSmall = hit.small;

    accepted++;

    pending = null;
    candidate = null;

    stable = 0;
    quiet = 0;
    since = 0;

    waiting =
        accepted >= 3 ||
        darts.length >= 3 ||
        bust ||
        gameOver;

    state(waiting ? 'CLEAR' : 'READY');

    status(
        waiting
            ? 'Odstrani vse puščice.'
            : 'Zadetek dodan. Vrzi naslednjo.'
    );
}

/* =========================================
   TURBO DETECTION ENGINE
   ========================================= */

function loop() {

    if (!running) return;

    const now = performance.now();

    if (last) {

        fps = fps
            ? fps * .8 + 200 / (now - last)
            : 1000 / (now - last);

        metric(
            'turboFPS',
            fps.toFixed(1) + ' FPS'
        );
    }

    last = now;

    try {

        if (!valid()) {
            throw Error(
                'Kamera ali kalibracija spremenjena.'
            );
        }

        if (pending) return;

        const f = frame();
        const s = preview();
        const base = sensitivity();

        const motion = quick(prev, s, base);
        const change = quick(refSmall, s, base);

        const noise = Math.min(
            12,
            Math.round(motion.mean * 1.5)
        );

        const threshold = base + noise;

        prev = s;

        ctx.putImageData(f, 0, 0);

        const lines = [
            `Analiza: ${buf.width} × ${buf.height}`,
            `Prag: ${threshold} (šum +${noise})`,
            `Hitra sprememba: ${change.n} px`,
            `Gibanje: ${motion.n} px`,
            `Potrjeni meti: ${accepted}`
        ];

        if (accepted || rejected) {

            const e = quick(emptySmall, s, base);

            if (e.n <= 3 && motion.n <= 5) {

                clearCount++;

                if (clearCount >= 3) {

                    ref = f;
                    refSmall = s;
                    accepted = 0;
                    waiting = false;
                    rejected = false;
                    clearCount = 0;
                    since = 0;

                    state('READY');

                    status(
                        'Tarča prazna. Pripravljen.'
                    );
                }

                return;
            }

            clearCount = 0;
        }

        if (rejected) {

            if (change.n <= 2) {

                rejected = false;
                since = 0;

            } else {

                status(
                    'Odstrani zavrnjeno puščico.'
                );

                return;
            }
        }

        if (
            waiting ||
            gameOver ||
            bust ||
            darts.length >= 3
        ) {

            state('CLEAR');

            return;
        }

        if (change.n >= 2 && !since) {
            since = now;
        }

        if (
            motion.ratio > .002 ||
            change.ratio > .08
        ) {

            quiet = 0;
            stable = 0;
            candidate = null;

            state('MOTION');

            status('Čakam na mirno sliko.');

            report(
                lines.join('\n') +
                '\nRazlog: gibanje ali velika sprememba'
            );

            return;
        }

        quiet++;

        if (change.n < 2) {

            since = 0;
            stable = 0;
            candidate = null;

            state('READY');

            report(
                lines.join('\n') +
                '\nRazlog: premalo sprememb'
            );

            return;
        }

        if (quiet < 2) return;

        const started = performance.now();

        const r = analyze(
            ref,
            f,
            threshold
        );

        const tip = r.candidates[0];

        lines.push(
            `Spremenjeni piksli: ${r.changed}`,
            `Kandidati: ${r.candidates.length}`,
            `OpenCV: ${Math.round(
                performance.now() - started
            )} ms`
        );

        if (
            !tip ||
            r.changed < 8 ||
            r.changed > mask.length * .06
        ) {

            stable = 0;
            candidate = null;

            report(
                lines.join('\n') +
                '\nRazlog: ni primerne oblike'
            );

            state('SEARCH');

            return;
        }

        stable =
            candidate &&
            Math.hypot(
                candidate.x - tip.x,
                candidate.y - tip.y
            ) <= 6
                ? stable + 1
                : 1;

        candidate = tip;

        report(
            lines.join('\n') +
            `\nStabilnost: ${stable}/2` +
            `\nOcena konice: ${Math.round(
                tip.confidence * 100
            )} %`
        );

        if (stable < 2) {

            state('VERIFY');

            return;
        }

        const result = score(tip);

        if (!result) {

            state('ERROR');

            report(
                lines.join('\n') +
                '\nIzračun točk ni uspel.'
            );

            return;
        }

        pending = {
            tip,
            score: result,
            frame: f,
            small: s,
            player: currentPlayer,
            turn: darts.length
        };

        draw();

        metric(
            'turboTime',
            Math.round(
                performance.now() - (since || now)
            ) + ' ms'
        );

        state('HIT');

        status(
            'Zadetek zaznan. Preveri konico.'
        );

        if (
            $('dartAutoConfirm')?.checked &&
            tip.confidence >= .7 &&
            result.number > 0
        ) {
            confirm();
        }

    } catch (e) {

        stop();

        state('ERROR');

        status('Napaka: ' + e.message);

        report(String(e.stack || e));

    } finally {

        if (running) {

            timer = setTimeout(
                loop,
                Math.max(
                    0,
                    100 - (performance.now() - now)
                )
            );
        }
    }
}

/* =========================================
   ZAGON SISTEMA
   ========================================= */

function start() {

    if (running) return;

    if (!window.confirm(
        'Ali je tarča prazna in telefon pri miru?'
    )) {
        return;
    }

    if (!capture()) return;

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    running = true;
    last = 0;
    fps = 0;

    status(
        'Turbo zaznavanje aktivno. Vrzi eno puščico.'
    );

    loop();
}

/* =========================================
   PONOVNI ZAJEM TARČE
   ========================================= */

function reset() {

    const was = running;

    if (!window.confirm('Ali je tarča prazna?')) {
        return;
    }

    if (capture() && was) {

        running = true;
        last = 0;

        loop();
    }
}

/* =========================================
   POVEZAVA Z GUMBI V INDEX.HTML
   ========================================= */

Object.assign(window, {

    startSmartDetection: start,

    stopSmartDetection: stop,

    captureSmartEmpty: capture,

    resetSmartReference: reset,

    resetSmartDetection: reset,

    recaptureSmartReference: reset,

    confirmSmartHit: confirm,

    rejectSmartHit: () => {

        if (pending) {

            pending = null;
            candidate = null;
            stable = 0;
            rejected = true;

            status(
                'Odstrani zavrnjeno puščico.'
            );
        }
    },

    toggleDartDebug: () => {

        debug = !debug;

        $('dartDebugPanel').hidden = !debug;
    }
});

/* =========================================
   ROČNI POPRAVEK KONICE
   ========================================= */

out.addEventListener('pointerdown', e => {

    if (!pending) return;

    const r = out.getBoundingClientRect();

    const tip = {

        x: (e.clientX - r.left) *
            out.width / r.width,

        y: (e.clientY - r.top) *
            out.height / r.height
    };

    const s = score(tip);

    if (s) {

        pending.tip = tip;
        pending.score = s;

        draw();
    }
});

/* =========================================
   VARNOSTNI NADZOR SISTEMA
   ========================================= */

boardProfile.addEventListener('change', () => {

    if (running) stop();
});

v.addEventListener('resize', () => {

    if (running) stop();
});

document.addEventListener(
    'visibilitychange',
    () => {

        if (document.hidden && running) {
            stop();
        }
    }
);

document.addEventListener('click', e => {

    if (!running) return;

    const a = e.target
        .closest('button')
        ?.getAttribute('onclick') || '';

    if (
        /^(stopCamera|startCalibration|resetCalibration|loadCalibration|startScoreTest|startAutoScan|startLiveScan|newGame|undo|nextPlayer)\(/.test(a.trim())
    ) {
        stop();
    }

}, true);

})();
