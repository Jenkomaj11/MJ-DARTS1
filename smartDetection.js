
// ==========================================
// MJ DARTS V4.3
// SMART DART DETECTION + OPENCV + ZOOM
// ==========================================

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
let smartCrop = null;
let smartSession = null;
let smartCandidate = null;
let smartBoardMask = null;
let smartAccepted = 0;
let smartWaitingClear = false;
let smartBusy = false;
let smartDebug = false;

const SMART_WIDTH = 1280;
const SMART_INTERVAL = 300;
const SMART_STABLE_FRAMES = 3;


// ==========================================
// OPENCV
// ==========================================

function getSmartCV() {

    if (
        typeof autoCV !== "undefined" &&
        autoCV
    ) {
        return autoCV;
    }

    return null;
}


// ==========================================
// DEBUG MODE
// ==========================================

function toggleDartDebug() {

    smartDebug = !smartDebug;

    document.getElementById(
        "dartDebugPanel"
    ).hidden = !smartDebug;
}

function writeDartDebug(text) {

    const target =
        document.getElementById(
            "dartDebugText"
        );

    if (target) {
        target.textContent = text;
    }
}


// ==========================================
// PREVERJANJE KAMERE
// ==========================================

function smartCameraReady() {

    return Boolean(

        smartVideo.srcObject &&

        smartVideo.readyState >= 2 &&

        smartVideo.videoWidth &&

        smartVideo.videoHeight
    );
}


// ==========================================
// PRIPRAVA POVECANE SLIKE
// ==========================================

function setupSmartFrame() {

    smartCrop =
        typeof getCameraCrop === "function"

            ? getCameraCrop()

            : {

                x: 0,
                y: 0,

                width: smartVideo.videoWidth,

                height: smartVideo.videoHeight
            };

    const scale = Math.min(

        1,

        SMART_WIDTH / Math.max(

            smartCrop.width,

            smartCrop.height
        )
    );

    smartBuffer.width = Math.max(

        1,

        Math.round(
            smartCrop.width * scale
        )
    );

    smartBuffer.height = Math.max(

        1,

        Math.round(
            smartCrop.height * scale
        )
    );

    smartCanvas.width =
        smartBuffer.width;

    smartCanvas.height =
        smartBuffer.height;

    smartSession = {

        width: smartVideo.videoWidth,

        height: smartVideo.videoHeight,

        track: smartVideo.srcObject
            .getVideoTracks()[0],

        revision:
            typeof zoomRevision !== "undefined"
                ? zoomRevision
                : 0,

        profile: boardProfile.value,

        matrix: JSON.stringify(
            calibrationMatrix
        )
    };

    smartBoardMask = null;
}


// ==========================================
// PRETVORBA KOORDINAT
// ==========================================

function smartToOriginal(x, y) {

    return {

        x: smartCrop.x +

            x * smartCrop.width /
            smartBuffer.width,

        y: smartCrop.y +

            y * smartCrop.height /
            smartBuffer.height
    };
}


// ==========================================
// PREVERJANJE KALIBRACIJE
// ==========================================

function smartSessionValid() {

    if (
        !smartSession ||
        !smartCameraReady() ||
        !calibrationMatrix
    ) {
        return false;
    }

    return (

        smartSession.width ===
        smartVideo.videoWidth &&

        smartSession.height ===
        smartVideo.videoHeight &&

        smartSession.track ===
        smartVideo.srcObject
            .getVideoTracks()[0] &&

        smartSession.profile ===
        boardProfile.value &&

        smartSession.matrix ===
        JSON.stringify(calibrationMatrix) &&

        smartSession.revision ===
        (
            typeof zoomRevision !== "undefined"
                ? zoomRevision
                : 0
        )
    );
}


// ==========================================
// ZAJEM SLIKE
// ==========================================

function getSmartFrame() {

    if (!smartSessionValid()) {
        return null;
    }

    smartBufferContext.drawImage(

        smartVideo,

        smartCrop.x,
        smartCrop.y,
        smartCrop.width,
        smartCrop.height,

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


// ==========================================
// MASKA OBMOCJA TARCE
// ==========================================

function createSmartBoardMask() {

    const w = smartBuffer.width;
    const h = smartBuffer.height;

    const mask =
        new Uint8Array(w * h);

    for (let y = 0; y < h; y++) {

        for (let x = 0; x < w; x++) {

            const original =
                smartToOriginal(x, y);

            const point = transformPoint(

                original.x,

                original.y
            );

            if (!point) continue;

            const radius = Math.hypot(

                point.x,

                point.y
            );

            // Nekaj prostora zunaj igralnih polj.

            if (radius <= 205) {

                mask[y * w + x] = 255;
            }
        }
    }

    return mask;
}


// ==========================================
// ZAJEM PRAZNE TARCE
// ==========================================

function captureSmartEmpty() {

    stopSmartDetection();

    if (!smartCameraReady()) {

        smartStatus.textContent =
            "Najprej vklopi kamero.";

        return false;
    }

    if (!calibrationMatrix) {

        smartStatus.textContent =
            "Najprej kalibriraj tarco.";

        return false;
    }

    if (!getSmartCV()) {

        smartStatus.textContent =
            "Pocakaj na OpenCV.";

        return false;
    }

    setupSmartFrame();

    smartReference = getSmartFrame();

    if (!smartReference) {

        smartStatus.textContent =
            "Zajem slike ni uspel.";

        return false;
    }

    smartEmptyReference =
        smartReference;

    smartPreviousFrame =
        smartReference;

    smartBoardMask =
        createSmartBoardMask();

    smartPending = null;
    smartCandidate = null;
    smartStableFrames = 0;
    smartAccepted = 0;
    smartWaitingClear = false;

    smartCanvas.hidden = false;

    smartContext.putImageData(

        smartReference,

        0, 0
    );

    smartScore.textContent = "–";

    smartStatus.textContent =
        "Prazna tarca zajeta.";

    writeDartDebug(

        "Referencna slika pripravljena.\n" +

        "Kamera: " +

        smartSession.width + " x " +

        smartSession.height + "\n" +

        "Analiza: " +

        smartBuffer.width + " x " +

        smartBuffer.height
    );

    return true;
}


// ==========================================
// ZAGON ZAZNAVANJA
// ==========================================

function startSmartDetection() {

    if (smartRunning) return;

    if (

        typeof autoScanActive !== "undefined" &&

        autoScanActive

    ) {
        cancelAutoScan();
    }

    if (!window.confirm(

        "Ali je tarca prazna, kalibrirana " +

        "in telefon popolnoma pri miru?"

    )) {
        return;
    }

    if (!captureSmartEmpty()) return;

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    smartRunning = true;

    smartStatus.textContent =
        "Zaznavanje aktivno. Vrzi eno puscico.";

    smartTimer = setInterval(

        smartDetectionLoop,

        SMART_INTERVAL
    );
}


// ==========================================
// USTAVITEV
// ==========================================

function stopSmartDetection() {

    clearInterval(smartTimer);

    smartTimer = null;
    smartRunning = false;
    smartPending = null;
    smartCandidate = null;
    smartStableFrames = 0;

    smartStatus.textContent =
        "Avtomatsko zaznavanje ustavljeno.";
}


// ==========================================
// OBCUTLJIVOST
// ==========================================

function getSmartThreshold() {

    const input =
        document.getElementById(
            "smartSensitivity"
        );

    const value =
        Number(input?.value || 35);

    if (value <= 22) return 14;

    if (value >= 50) return 34;

    return 23;
}


// ==========================================
// PRIMERJAVA SLIK
// ==========================================

function compareSmartFrames(
    first,
    second,
    threshold
) {

    const cv = getSmartCV();

    const mats = [];

    function keep(mat) {

        mats.push(mat);

        return mat;
    }

    try {

        const a = keep(
            cv.matFromImageData(first)
        );

        const b = keep(
            cv.matFromImageData(second)
        );

        const diff = keep(new cv.Mat());

        cv.absdiff(a, b, diff);

        const gray = keep(

            new cv.Mat(
                first.height,
                first.width,
                cv.CV_8UC1
            )
        );

        // Najvecja sprememba RGB kanala.
        // Tako zaznamo tudi barvne puscice.

        for (
            let i = 0;
            i < gray.data.length;
            i++
        ) {

            const p = i * 4;

            gray.data[i] = Math.max(

                diff.data[p],

                diff.data[p + 1],

                diff.data[p + 2]
            );
        }

        const binary = keep(new cv.Mat());

        cv.threshold(

            gray,

            binary,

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

            binary,

            binary,

            cv.MORPH_CLOSE,

            kernel
        );

        for (
            let i = 0;
            i < binary.data.length;
            i++
        ) {

            if (!smartBoardMask[i]) {

                binary.data[i] = 0;
            }
        }

        const changed =
            cv.countNonZero(binary);

        if (smartDebug) {

            cv.imshow(

                document.getElementById(
                    "dartDebugCanvas"
                ),

                binary
            );
        }

        const contours = keep(
            new cv.MatVector()
        );

        const hierarchy = keep(
            new cv.Mat()
        );

        const copy = keep(
            binary.clone()
        );

        cv.findContours(

            copy,

            contours,

            hierarchy,

            cv.RETR_EXTERNAL,

            cv.CHAIN_APPROX_NONE
        );

        const candidates = [];

        for (
            let i = 0;
            i < contours.size();
            i++
        ) {

            const contour =
                contours.get(i);

            try {

                if (contour.rows < 5) {
                    continue;
                }

                const rect =
                    cv.boundingRect(contour);

                const rotated =
                    cv.minAreaRect(contour);

                const length = Math.max(

                    rotated.size.width,

                    rotated.size.height
                );

                const width = Math.max(

                    1,

                    Math.min(

                        rotated.size.width,

                        rotated.size.height
                    )
                );

                const elongation =
                    length / width;

                if (length < 8) continue;

                if (elongation < 1.35) {
                    continue;
                }

                const area =
                    cv.contourArea(contour);

                if (
                    rect.width * rect.height >
                    first.width * first.height * 0.10
                ) {
                    continue;
                }

                const points = [];

                for (
                    let j = 0;
                    j < contour.data32S.length;
                    j += 2
                ) {

                    points.push({

                        x: contour.data32S[j],

                        y: contour.data32S[j + 1]
                    });
                }

                candidates.push({

                    points,

                    rect,

                    area,

                    length,

                    elongation,

                    quality:

                        length *

                        Math.min(elongation, 8)
                });

            } finally {

                contour.delete();
            }
        }

        candidates.sort(

            (a, b) => b.quality - a.quality
        );

        return {

            changed,

            ratio:

                changed /

                (first.width * first.height),

            candidates
        };

    } finally {

        for (const mat of mats.reverse()) {

            mat.delete();
        }
    }
}


// ==========================================
// OCENA KONICE PUSCICE
// ==========================================

function estimateSmartTip(candidate) {

    const points = candidate.points;

    if (points.length < 2) return null;

    let mx = 0;
    let my = 0;

    for (const p of points) {

        mx += p.x;
        my += p.y;
    }

    mx /= points.length;
    my /= points.length;

    let xx = 0;
    let yy = 0;
    let xy = 0;

    for (const p of points) {

        const dx = p.x - mx;
        const dy = p.y - my;

        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
    }

    const angle = 0.5 * Math.atan2(

        2 * xy,

        xx - yy
    );

    const ux = Math.cos(angle);
    const uy = Math.sin(angle);

    let min = Infinity;
    let max = -Infinity;

    const projections = points.map(p => {

        const dx = p.x - mx;
        const dy = p.y - my;

        const t = dx * ux + dy * uy;

        const side = -dx * uy + dy * ux;

        min = Math.min(min, t);
        max = Math.max(max, t);

        return { t, side };
    });

    const length = max - min;

    if (length < 6) return null;

    function endWidth(atStart) {

        const selected = projections.filter(

            p => atStart

                ? p.t <= min + length * 0.22

                : p.t >= max - length * 0.22
        );

        if (!selected.length) return 0;

        const values = selected.map(

            p => p.side
        );

        return Math.max(...values) -

            Math.min(...values);
    }

    const widthA = endWidth(true);
    const widthB = endWidth(false);

    const a = {

        x: mx + ux * min,

        y: my + uy * min
    };

    const b = {

        x: mx + ux * max,

        y: my + uy * max
    };

    // Ozji konec je kandidat za konico.

    const tip = widthA <= widthB ? a : b;

    const other = widthA <= widthB ? b : a;

    const confidence =

        Math.abs(widthA - widthB) /

        Math.max(1, widthA, widthB);

    return {

        x: tip.x,

        y: tip.y,

        other,

        confidence
    };
}


// ==========================================
// RISANJE ZADETKA
// ==========================================

function drawSmartHit() {

    if (!smartPending) return;

    smartContext.putImageData(

        smartPending.frame,

        0, 0
    );

    const p = smartPending.tip;

    if (p.other) {

        smartContext.beginPath();

        smartContext.moveTo(p.x, p.y);

        smartContext.lineTo(

            p.other.x,

            p.other.y
        );

        smartContext.strokeStyle =
            "#38bdf8";

        smartContext.lineWidth = 2;

        smartContext.stroke();
    }

    smartContext.beginPath();

    smartContext.arc(

        p.x, p.y, 7,

        0, Math.PI * 2
    );

    smartContext.strokeStyle =
        "#22ff66";

    smartContext.lineWidth = 3;

    smartContext.stroke();

    smartScore.textContent =

        smartPending.score.label +

        " = " +

        smartPending.score.value;
}


// ==========================================
// GLAVNA ZANKA
// ==========================================

function smartDetectionLoop() {

    if (!smartRunning || smartBusy) return;

    if (!smartSessionValid()) {

        stopSmartDetection();

        smartStatus.textContent =
            "Kamera ali kalibracija spremenjena.";

        return;
    }

    if (smartPending) return;

    smartBusy = true;

    try {

        const frame = getSmartFrame();

        if (!frame) return;

        smartContext.putImageData(frame, 0, 0);

        const threshold =
            getSmartThreshold();

        const motion = compareSmartFrames(

            smartPreviousFrame,

            frame,

            threshold
        );

        smartPreviousFrame = frame;

        const result = compareSmartFrames(

            smartReference,

            frame,

            threshold
        );

        writeDartDebug(

            "Analiza: " +

            frame.width + " x " +

            frame.height + "\n" +

            "Prag: " + threshold + "\n" +

            "Spremenjeni piksli: " +

            result.changed + "\n" +

            "Sprememba slike: " +

            (result.ratio * 100).toFixed(3) +

            " %\n" +

            "Gibanje: " +

            motion.changed + "\n" +

            "Kandidati: " +

            result.candidates.length + "\n" +

            "Potrjeni meti: " +

            smartAccepted + "\n" +

            "Stabilnost: " +

            smartStableFrames + "/3"
        );

        // Preverjanje odstranitve puscic.

        if (smartAccepted > 0) {

            const empty = compareSmartFrames(

                smartEmptyReference,

                frame,

                threshold
            );

            if (

                empty.changed < Math.max(

                    20,

                    frame.width * frame.height *
                    0.00008
                ) &&

                motion.changed < 25

            ) {

                smartStableFrames++;

                if (smartStableFrames >= 3) {

                    smartReference = frame;

                    smartAccepted = 0;

                    smartWaitingClear = false;

                    smartStableFrames = 0;

                    smartCandidate = null;

                    smartStatus.textContent =
                        "Tarca prazna. Pripravljen.";
                }

                return;
            }
        }

        if (smartWaitingClear) {

            smartStatus.textContent =
                "Odstrani vse puscice.";

            return;
        }

        if (gameOver || bust || darts.length >= 3) {

            smartWaitingClear = true;

            return;
        }

        // Zavrnitev vecjih premikov in rok.

        if (

            result.ratio > 0.06 ||

            motion.ratio > 0.0015

        ) {

            smartStableFrames = 0;

            smartCandidate = null;

            smartStatus.textContent =
                "Gibanje. Cakam na mirno sliko.";

            return;
        }

        if (

            result.changed < 12 ||

            !result.candidates.length

        ) {

            smartStableFrames = 0;

            smartCandidate = null;

            smartStatus.textContent =
                "Cakam na novo puscico.";

            return;
        }

        const candidate =
            result.candidates[0];

        const tip =
            estimateSmartTip(candidate);

        if (!tip) return;

        if (

            smartCandidate &&

            Math.hypot(

                smartCandidate.x - tip.x,

                smartCandidate.y - tip.y

            ) <= 5

        ) {

            smartStableFrames++;

        } else {

            smartStableFrames = 1;
        }

        smartCandidate = tip;

        if (

            smartStableFrames <
            SMART_STABLE_FRAMES

        ) {

            smartStatus.textContent =
                "Preverjam stabilnost zadetka.";

            return;
        }

        const original = smartToOriginal(

            tip.x,

            tip.y
        );

        const score = scoreFromPosition(

            original.x,

            original.y
        );

        if (!score) return;

        smartPending = {

            tip,

            score,

            frame,

            player: currentPlayer,

            turnLength: darts.length
        };

        drawSmartHit();

        smartStatus.textContent =
            "Zadetek zaznan. Preveri konico.";

        // Samodejno potrjevanje je izbirno.
        // Ocena konice ni zagotovilo pravilnosti.

        const autoConfirm =
            document.getElementById(
                "dartAutoConfirm"
            );

        if (

            autoConfirm?.checked &&

            tip.confidence >= 0.55 &&

            score.number !== 0

        ) {

            confirmSmartHit();
        }

    } catch (error) {

        stopSmartDetection();

        smartStatus.textContent =
            "Napaka: " + error.message;

        writeDartDebug(

            String(error.stack || error)
        );

        console.error(error);

    } finally {

        smartBusy = false;
    }
}


// ==========================================
// POTRDITEV ZADETKA
// ==========================================

function confirmSmartHit() {

    if (!smartPending) {

        smartStatus.textContent =
            "Ni zadetka za potrditev.";

        return;
    }

    if (

        !smartSessionValid() ||

        gameOver ||

        bust ||

        darts.length >= 3 ||

        currentPlayer !== smartPending.player ||

        darts.length !== smartPending.turnLength

    ) {

        smartPending = null;

        smartStatus.textContent =
            "Stanje igre spremenjeno.";

        return;
    }

    const hit = smartPending;

    addDart(

        hit.score.number,

        hit.score.multiplier
    );

    // Nova referenca vsebuje potrjeno puscico.
    // Naslednjic iscemo samo novo puscico.

    smartReference = hit.frame;

    smartPreviousFrame = hit.frame;

    smartAccepted++;

    smartPending = null;

    smartCandidate = null;

    smartStableFrames = 0;

    smartScore.textContent =

        hit.score.label +

        " = " +

        hit.score.value;

    if (

        smartAccepted >= 3 ||

        darts.length >= 3 ||

        bust ||

        gameOver

    ) {

        smartWaitingClear = true;

        smartStatus.textContent =
            "Serija koncana. Odstrani puscice.";

    } else {

        smartStatus.textContent =
            "Zadetek dodan. Vrzi naslednjo.";
    }
}


// ==========================================
// ZAVRNITEV ZAZNAVE
// ==========================================

function rejectSmartHit() {

    if (!smartPending) return;

    smartPending = null;

    smartCandidate = null;

    smartStableFrames = 0;

    smartScore.textContent = "–";

    smartStatus.textContent =
        "Zaznava zavrnjena. Odstrani " +

        "nepotrjeno puscico in ponovi met.";
}


// ==========================================
// ROCNI POPRAVEK KONICE
// ==========================================

smartCanvas.addEventListener(

    "pointerdown",

    function (event) {

        if (!smartPending) return;

        event.preventDefault();

        const rect =
            smartCanvas.getBoundingClientRect();

        const x =

            (event.clientX - rect.left) *

            smartCanvas.width / rect.width;

        const y =

            (event.clientY - rect.top) *

            smartCanvas.height / rect.height;

        const original =
            smartToOriginal(x, y);

        const score = scoreFromPosition(

            original.x,

            original.y
        );

        if (!score) return;

        smartPending.tip = {

            x,

            y,

            confidence: 1
        };

        smartPending.score = score;

        drawSmartHit();

        smartStatus.textContent =
            "Konica popravljena. Potrdi zadetek.";
    }
);


// ==========================================
// PONOVNI ZAJEM PRAZNE TARCE
// ==========================================

function resetSmartReference() {

    const wasRunning = smartRunning;

    if (!window.confirm(

        "Ali so vse puscice odstranjene?"

    )) {
        return;
    }

    if (!captureSmartEmpty()) return;

    if (wasRunning) {

        smartRunning = true;

        smartTimer = setInterval(

            smartDetectionLoop,

            SMART_INTERVAL
        );

        smartStatus.textContent =
            "Tarca prazna. Vrzi puscico.";
    }
}


// ==========================================
// ZDRUZLJIVOST Z GUMBI
// ==========================================

function resetSmartDetection() {

    resetSmartReference();
}

function recaptureSmartReference() {

    resetSmartReference();
}


// ==========================================
// USTAVITEV OB SPREMEMBAH
// ==========================================

boardProfile.addEventListener(

    "change",

    stopSmartDetection
);

smartVideo.addEventListener(

    "resize",

    function () {

        if (smartRunning) {

            stopSmartDetection();
        }
    }
);

document.addEventListener(

    "visibilitychange",

    function () {

        if (document.hidden && smartRunning) {

            stopSmartDetection();
        }
    }
);

document.addEventListener(

    "click",

    function (event) {

        if (!smartRunning) return;

        const button =
            event.target.closest("button");

        if (!button) return;

        const action =

            button.getAttribute("onclick") || "";

        const actions = [

            "stopCamera()",

            "startCalibration()",

            "resetCalibration()",

            "loadCalibration()",

            "startScoreTest()",

            "startAutoScan()",

            "startLiveScan()",

            "newGame()",

            "undo()",

            "nextPlayer()"
        ];

        if (actions.includes(action.trim())) {

            stopSmartDetection();
        }
    },

    true
);
