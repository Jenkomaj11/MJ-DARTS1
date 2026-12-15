
// ======================================
// MJ DARTS V4.0 - SMART DETECTION
// ======================================

const smartVideo =
    document.getElementById("cameraVideo");

const smartCanvas =
    document.getElementById("smartCanvas");

const smartContext =
    smartCanvas.getContext("2d");

const smartStatus =
    document.getElementById("smartStatus");

const smartScore =
    document.getElementById("smartScore");

const smartBuffer =
    document.createElement("canvas");

const smartBufferContext =
    smartBuffer.getContext("2d", {
        willReadFrequently: true
    });

let smartRunning = false;
let smartTimer = null;

let smartReference = null;
let smartEmptyReference = null;
let smartPreviousFrame = null;

let smartPending = null;
let smartStableFrames = 0;

let smartScaleX = 1;
let smartScaleY = 1;


// ======================================
// NASTAVITVE
// ======================================

const SMART_WIDTH = 640;
const SMART_INTERVAL = 180;

const SMART_MIN_PIXELS = 18;
const SMART_MAX_CHANGE = 0.045;

const SMART_STABLE_FRAMES = 4;


// ======================================
// ZAJEM SLIKE
// ======================================

function getSmartFrame() {

    if (
        smartVideo.readyState < 2 ||
        !smartVideo.videoWidth ||
        !smartVideo.videoHeight
    ) {
        return null;
    }

    if (
        smartVideo.videoWidth !==
            smartBuffer.width * smartScaleX ||
        Math.abs(
            smartVideo.videoHeight -
            smartBuffer.height * smartScaleY
        ) > 1
    ) {
        return null;
    }

    smartBufferContext.drawImage(
        smartVideo,
        0,
        0,
        smartBuffer.width,
        smartBuffer.height
    );

    return smartBufferContext.getImageData(
        0,
        0,
        smartBuffer.width,
        smartBuffer.height
    );
}


// ======================================
// ZAGON ZAZNAVANJA
// ======================================

function startSmartDetection() {

    if (smartRunning) return;

    if (
        !smartVideo.srcObject ||
        !smartVideo.videoWidth ||
        !smartVideo.videoHeight
    ) {
        smartStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    if (
        typeof scoreFromPosition !== "function" ||
        typeof addDart !== "function"
    ) {
        smartStatus.textContent =
            "Manjka povezava s sistemom točk.";

        return;
    }

    if (
        !window.confirm(
            "Ali je tarča kalibrirana, prazna " +
            "in telefon popolnoma pri miru?"
        )
    ) {
        return;
    }

    smartBuffer.width = Math.min(
        SMART_WIDTH,
        smartVideo.videoWidth
    );

    smartBuffer.height = Math.round(
        smartBuffer.width *
        smartVideo.videoHeight /
        smartVideo.videoWidth
    );

    smartScaleX =
        smartVideo.videoWidth /
        smartBuffer.width;

    smartScaleY =
        smartVideo.videoHeight /
        smartBuffer.height;

    smartCanvas.width =
        smartBuffer.width;

    smartCanvas.height =
        smartBuffer.height;

    smartReference = getSmartFrame();

    if (!smartReference) {
        smartStatus.textContent =
            "Slike kamere ni mogoče zajeti.";

        return;
    }

    smartEmptyReference = smartReference;
    smartPreviousFrame = smartReference;

    smartPending = null;
    smartStableFrames = 0;
    smartRunning = true;

    smartScore.textContent = "–";
    smartCanvas.hidden = false;

    smartContext.putImageData(
        smartReference, 0, 0
    );

    smartStatus.textContent =
        "Zaznavanje aktivno. Vrzi eno puščico.";

    smartTimer = setInterval(
        smartDetectionLoop,
        SMART_INTERVAL
    );
}


// ======================================
// USTAVITEV
// ======================================

function stopSmartDetection() {

    clearInterval(smartTimer);

    smartTimer = null;
    smartRunning = false;
    smartPending = null;

    smartStatus.textContent =
        "Avtomatsko zaznavanje ustavljeno.";
}


// ======================================
// PRIMERJAVA DVEH SLIK
// ======================================

function compareSmartFrames(
    first,
    second,
    threshold
) {

    const w = first.width;
    const h = first.height;

    const mask = new Uint8Array(w * h);

    let count = 0;

    for (let p = 0; p < w * h; p++) {

        const i = p * 4;

        const difference = (

            Math.abs(
                first.data[i] -
                second.data[i]
            ) +

            Math.abs(
                first.data[i + 1] -
                second.data[i + 1]
            ) +

            Math.abs(
                first.data[i + 2] -
                second.data[i + 2]
            )

        ) / 3;

        if (difference > threshold) {

            mask[p] = 1;
            count++;
        }
    }

    return {
        mask: mask,
        count: count,
        ratio: count / (w * h)
    };
}


// ======================================
// ISKANJE POVEZANIH OBMOČIJ
// ======================================

function findSmartComponents(mask, w, h) {

    const visited =
        new Uint8Array(w * h);

    const queue =
        new Int32Array(w * h);

    const components = [];

    for (let p = 0; p < mask.length; p++) {

        if (!mask[p] || visited[p]) {
            continue;
        }

        let head = 0;
        let tail = 0;

        const points = [];

        queue[tail++] = p;
        visited[p] = 1;

        while (head < tail) {

            const index = queue[head++];

            const x = index % w;
            const y = Math.floor(index / w);

            points.push({ x, y });

            for (let dy = -1; dy <= 1; dy++) {

                for (let dx = -1; dx <= 1; dx++) {

                    const nx = x + dx;
                    const ny = y + dy;

                    if (
                        nx < 0 || nx >= w ||
                        ny < 0 || ny >= h
                    ) continue;

                    const next = ny * w + nx;

                    if (
                        mask[next] &&
                        !visited[next]
                    ) {
                        visited[next] = 1;
                        queue[tail++] = next;
                    }
                }
            }
        }

        if (points.length >= SMART_MIN_PIXELS) {
            components.push(points);
        }
    }

    components.sort(
        (a, b) => b.length - a.length
    );

    return components;
}


// ======================================
// OCENJEVANJE KONICE PUŠČICE
// ======================================

function estimateSmartTip(points) {

    let cx = 0;
    let cy = 0;

    for (const p of points) {
        cx += p.x;
        cy += p.y;
    }

    cx /= points.length;
    cy /= points.length;

    let xx = 0;
    let yy = 0;
    let xy = 0;

    for (const p of points) {

        const dx = p.x - cx;
        const dy = p.y - cy;

        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
    }

    const angle =
        0.5 * Math.atan2(
            2 * xy,
            xx - yy
        );

    const ux = Math.cos(angle);
    const uy = Math.sin(angle);

    let minimum = Infinity;
    let maximum = -Infinity;

    const projected = [];

    for (const p of points) {

        const dx = p.x - cx;
        const dy = p.y - cy;

        const t = dx * ux + dy * uy;

        const side =
            -dx * uy + dy * ux;

        projected.push({
            t,
            side
        });

        minimum = Math.min(minimum, t);
        maximum = Math.max(maximum, t);
    }

    const length = maximum - minimum;

    if (length < 5) return null;

    const zone = length * 0.25;

    const first = projected.filter(
        p => p.t <= minimum + zone
    );

    const last = projected.filter(
        p => p.t >= maximum - zone
    );

    function width(group) {

        if (!group.length) return Infinity;

        let low = Infinity;
        let high = -Infinity;

        for (const p of group) {

            low = Math.min(low, p.side);
            high = Math.max(high, p.side);
        }

        return high - low;
    }

    // Ožji konec je kandidat za konico.
    // Rezultat je ocena, ne zagotovljen zadetek.

    const firstIsTip =
        width(first) <= width(last);

    const endpoint = firstIsTip
        ? minimum
        : maximum;

    const endPoints = projected.filter(
        p => Math.abs(p.t - endpoint) <= 2
    );

    let sideAverage = 0;

    for (const p of endPoints) {
        sideAverage += p.side;
    }

    sideAverage /= Math.max(
        1,
        endPoints.length
    );

    return {

        x: cx + endpoint * ux -
            sideAverage * uy,

        y: cy + endpoint * uy +
            sideAverage * ux
    };
}


// ======================================
// GLAVNA ZANKA
// ======================================

function smartDetectionLoop() {

    if (!smartRunning || smartPending) {
        return;
    }

    const current = getSmartFrame();

    if (!current) {

        stopSmartDetection();

        smartStatus.textContent =
            "Kamera ni na voljo ali se je " +
            "spremenila njena ločljivost.";

        return;
    }

    const movement = compareSmartFrames(
        smartPreviousFrame,
        current,
        25
    );

    smartPreviousFrame = current;

    if (movement.ratio > 0.002) {

        smartStableFrames = 0;

        smartStatus.textContent =
            "Gibanje zaznano. Čakam na mirno sliko.";

        return;
    }

    smartStableFrames++;

    if (
        smartStableFrames <
        SMART_STABLE_FRAMES
    ) return;

    smartStableFrames = 0;

    const threshold = Number(
        document.getElementById(
            "smartSensitivity"
        ).value
    );

    const changes = compareSmartFrames(
        smartReference,
        current,
        threshold
    );

    if (
        changes.count < SMART_MIN_PIXELS
    ) {
        return;
    }

    if (
        changes.ratio > SMART_MAX_CHANGE
    ) {

        smartStatus.textContent =
            "Prevelika sprememba slike. " +
            "Preveri telefon in osvetlitev.";

        return;
    }

    const emptyDifference = compareSmartFrames(
        smartEmptyReference,
        current,
        threshold
    );

    const previousDifference = compareSmartFrames(
        smartEmptyReference,
        smartReference,
        threshold
    );

    // Odstranitve puščic ne štejemo kot met.

    if (
        previousDifference.count >
            SMART_MIN_PIXELS &&
        emptyDifference.count <
            previousDifference.count * 0.7
    ) {

        smartStatus.textContent =
            "Možna odstranitev puščic. " +
            "Ko je tarča prazna, jo ponovno zajemi.";

        return;
    }

    const components = findSmartComponents(
        changes.mask,
        current.width,
        current.height
    );

    if (!components.length) return;

    const points = components[0];

    const tip = estimateSmartTip(points);

    if (!tip) return;

    smartPending = {

        frame: current,

        points: points,

        x: tip.x,
        y: tip.y,

        score: null
    };

    updateSmartScore();
    drawSmartHit();
}


// ======================================
// IZRAČUN ZADETEGA POLJA
// ======================================

function updateSmartScore() {

    if (!smartPending) return;

    const x =
        smartPending.x * smartScaleX;

    const y =
        smartPending.y * smartScaleY;

    try {

        smartPending.score =
            scoreFromPosition(x, y);

    } catch (error) {

        smartPending.score = null;

        console.error(error);
    }

    const result = smartPending.score;

    if (
        !result ||
        !Number.isFinite(result.number) ||
        !Number.isFinite(result.multiplier)
    ) {

        smartScore.textContent = "–";

        smartStatus.textContent =
            "Rezultata ni mogoče izračunati. " +
            "Preveri kalibracijo.";

        return;
    }

    const total =
        result.number * result.multiplier;

    smartScore.textContent =
        total + " točk";

    smartStatus.textContent =
        "Možen zadetek. Preveri položaj " +
        "konice in potrdi rezultat.";
}


// ======================================
// PRIKAZ ZAZNANE PUŠČICE
// ======================================

function drawSmartHit() {

    if (!smartPending) return;

    smartContext.putImageData(
        smartPending.frame,
        0,
        0
    );

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of smartPending.points) {

        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);

        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
    }

    smartContext.strokeStyle = "#22c55e";
    smartContext.lineWidth = 2;

    smartContext.strokeRect(
        minX - 4,
        minY - 4,
        maxX - minX + 8,
        maxY - minY + 8
    );

    const x = smartPending.x;
    const y = smartPending.y;

    smartContext.beginPath();

    smartContext.moveTo(x - 15, y);
    smartContext.lineTo(x + 15, y);

    smartContext.moveTo(x, y - 15);
    smartContext.lineTo(x, y + 15);

    smartContext.strokeStyle = "#38bdf8";
    smartContext.lineWidth = 2;

    smartContext.stroke();

    smartContext.beginPath();

    smartContext.arc(
        x, y, 5,
        0, Math.PI * 2
    );

    smartContext.strokeStyle = "#ffffff";

    smartContext.stroke();
}


// ======================================
// ROČNI POPRAVEK KONICE
// ======================================

smartCanvas.addEventListener(
    "pointerdown",
    function(event) {

        if (!smartPending) return;

        event.preventDefault();

        const rect =
            smartCanvas.getBoundingClientRect();

        smartPending.x = Math.max(
            0,
            Math.min(
                smartCanvas.width - 1,
                (event.clientX - rect.left) *
                smartCanvas.width / rect.width
            )
        );

        smartPending.y = Math.max(
            0,
            Math.min(
                smartCanvas.height - 1,
                (event.clientY - rect.top) *
                smartCanvas.height / rect.height
            )
        );

        updateSmartScore();
        drawSmartHit();
    }
);


// ======================================
// POTRDITEV ZADETKA
// ======================================

function confirmSmartHit() {

    if (
        !smartRunning ||
        !smartPending ||
        !smartPending.score
    ) return;

    const result = smartPending.score;

    if (
        !Number.isFinite(result.number) ||
        !Number.isFinite(result.multiplier)
    ) return;

    try {

        addDart(
            result.number,
            result.multiplier
        );

    } catch (error) {

        smartStatus.textContent =
            "Napaka pri vpisu rezultata.";

        console.error(error);

        return;
    }

    // Nova referenca vsebuje potrjeno puščico.
    // Naslednja zaznava išče samo novo spremembo.

    smartReference = smartPending.frame;
    smartPreviousFrame = smartPending.frame;

    smartPending = null;
    smartStableFrames = 0;

    smartContext.putImageData(
        smartReference,
        0,
        0
    );

    smartStatus.textContent =
        "Zadetek potrjen. Čakam na naslednji met.";
}


// ======================================
// ZAVRNITEV ZAZNAVE
// ======================================

function rejectSmartHit() {

    if (!smartPending) return;

    smartPending = null;
    smartStableFrames = 0;

    // Ustavimo zaznavanje, da iste napake
    // ne bi takoj zaznali še enkrat.

    stopSmartDetection();

    smartScore.textContent = "–";

    smartStatus.textContent =
        "Zaznava zavrnjena. Izprazni tarčo " +
        "in ponovno zaženi zaznavanje.";
}


// ======================================
// PONOVNI ZAJEM PRAZNE TARČE
// ======================================

function resetSmartReference() {

    if (!smartRunning) {

        startSmartDetection();
        return;
    }

    if (
        !window.confirm(
            "Ali so vse puščice odstranjene?"
        )
    ) return;

    const frame = getSmartFrame();

    if (!frame) return;

    smartReference = frame;
    smartEmptyReference = frame;
    smartPreviousFrame = frame;

    smartPending = null;
    smartStableFrames = 0;

    smartScore.textContent = "–";

    smartContext.putImageData(
        frame,
        0,
        0
    );

    smartStatus.textContent =
        "Prazna tarča zajeta. Pripravljeno.";
}


// ======================================
// USTAVITEV OB DRUGIH FUNKCIJAH
// ======================================

document.addEventListener(
    "click",
    function(event) {

        if (!smartRunning) return;

        const button =
            event.target.closest("button");

        if (!button) return;

        const action =
            button.getAttribute("onclick") || "";

        const stopActions = [

            "stopCamera()",
            "startCamera()",
            "startCalibration()",
            "resetCalibration()",
            "loadCalibration()",
            "startScoreTest()",
            "captureReference()",
            "detectChanges()",
            "newGame()",
            "undo()"

        ];

        if (
            stopActions.includes(action.trim())
        ) {
            stopSmartDetection();
        }
    },
    true
);

if (typeof boardProfile !== "undefined") {

    boardProfile.addEventListener(
        "change",
        stopSmartDetection
    );
}

document.addEventListener(
    "visibilitychange",
    function() {

        if (document.hidden && smartRunning) {
            stopSmartDetection();
        }
    }
);
