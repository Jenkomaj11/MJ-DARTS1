
// ==========================================
// MJ DARTS V4.2
// ADVANCED AUTO SCAN + LIVE + DEBUG
// ==========================================

const autoScanCanvas =
    document.getElementById("autoScanCanvas");

const autoScanContext =
    autoScanCanvas.getContext("2d");

const autoScanStatus =
    document.getElementById("autoScanStatus");

const autoScanControls =
    document.getElementById("autoScanControls");

const opencvStatus =
    document.getElementById("opencvStatus");

const scanDebugPanel =
    document.getElementById("scanDebugPanel");

const scanDebugCanvas =
    document.getElementById("scanDebugCanvas");

const scanDebugText =
    document.getElementById("scanDebugText");

const autoScanSource =
    document.createElement("canvas");

const autoScanSourceContext =
    autoScanSource.getContext("2d", {
        willReadFrequently: true
    });

let autoCV = null;
let autoBoard = null;
let autoScanActive = false;
let autoLiveActive = false;
let autoLiveTimer = null;
let autoScanBusy = false;
let autoDebugActive = false;

let autoOriginalWidth = 0;
let autoOriginalHeight = 0;
let autoProfile = null;
let autoCrop = null;
let autoZoomRevision = 0;
let autoTrack = null;
let autoStableCount = 0;
let autoPreviousBoard = null;

const AUTO_SCAN_WIDTH = 960;
const AUTO_SCAN_INTERVAL = 1000;

const autoNumbers = [
    20, 1, 18, 4, 13,
    6, 10, 15, 2, 17,
    3, 19, 7, 16, 8,
    11, 14, 9, 12, 5
];


// ==========================================
// NALAGANJE OPENCV
// ==========================================

function loadAutoOpenCV() {

    opencvStatus.textContent =
        "Nalagam OpenCV...";

    opencvStatus.style.color =
        "#f59e0b";

    let finished = false;
    let timer = null;

    function ready(library) {

        if (finished || !library) return;

        if (
            typeof library.Mat !== "function"
        ) return;

        try {

            const test = new library.Mat();
            test.delete();

        } catch (error) {
            return;
        }

        const required = [
            "HoughCircles",
            "Canny",
            "fitEllipse",
            "cvtColor",
            "findContours"
        ];

        const missing = required.filter(
            name =>
                typeof library[name] !== "function"
        );

        if (missing.length) {

            finished = true;
            clearInterval(timer);

            opencvStatus.textContent =
                "Manjkajo funkcije: " +
                missing.join(", ");

            opencvStatus.style.color =
                "#ef4444";

            return;
        }

        autoCV = library;

        finished = true;
        clearInterval(timer);

        opencvStatus.textContent =
            "✓ OpenCV pripravljen";

        opencvStatus.style.color =
            "#22c55e";
    }

    window.Module = {

        onRuntimeInitialized: function () {

            ready(window.cv);
        }
    };

    const script =
        document.createElement("script");

    script.src =
        "https://docs.opencv.org/4.x/opencv.js";

    script.async = true;

    script.onload = function () {

        if (finished) return;

        opencvStatus.textContent =
            "OpenCV prenesen. Inicializiram...";

        const library = window.cv;

        if (
            library &&
            typeof library.then === "function"
        ) {

            library.then(function (module) {

                ready(module);

            }, function (error) {

                finished = true;
                clearInterval(timer);

                opencvStatus.textContent =
                    "Napaka OpenCV: " +
                    String(error);

                opencvStatus.style.color =
                    "#ef4444";
            });

        } else if (library) {

            library.onRuntimeInitialized =
                function () {
                    ready(library);
                };

            ready(library);
        }
    };

    script.onerror = function () {

        finished = true;
        clearInterval(timer);

        opencvStatus.textContent =
            "OpenCV ni mogoče prenesti.";

        opencvStatus.style.color =
            "#ef4444";
    };

    const started = Date.now();

    timer = setInterval(function () {

        if (finished) return;

        ready(window.cv);

        if (finished) return;

        if (Date.now() - started > 120000) {

            finished = true;
            clearInterval(timer);

            opencvStatus.textContent =
                "Čas nalaganja OpenCV je potekel.";

            opencvStatus.style.color =
                "#ef4444";
        }

    }, 500);

    document.head.appendChild(script);
}

loadAutoOpenCV();


// ==========================================
// NASTAVITVE TARCE
// ==========================================

function getAdvancedProfile() {

    const selected =
        document.getElementById(
            "scanMethod"
        ).value;

    if (selected !== "auto") {
        return selected;
    }

    const value = (
        boardProfile.value + " " +
        boardProfile.options[
            boardProfile.selectedIndex
        ].text
    ).toLowerCase();

    if (
        /electronic|elektron|soft|old|stara/
            .test(value)
    ) {
        return "electronic";
    }

    return "classic";
}


// ==========================================
// KAKOVOST ZAZNAVE
// ==========================================

function updateScanConfidence(value) {

    value = Math.max(
        0,
        Math.min(100, Math.round(value))
    );

    const label =
        document.getElementById(
            "scanConfidence"
        );

    label.textContent = value + " %";

    label.style.color =
        value >= 70
            ? "#22c55e"
            : value >= 45
                ? "#f59e0b"
                : "#ef4444";

    document.getElementById(
        "scanConfidenceBar"
    ).value = value;
}


// ==========================================
// DEBUG MODE
// ==========================================

function toggleScanDebug() {

    autoDebugActive = !autoDebugActive;

    scanDebugPanel.hidden =
        !autoDebugActive;
}

function writeScanDebug(message) {

    scanDebugText.textContent = message;
}


// ==========================================
// PREVERJANJE KAMERE
// ==========================================

function checkAutoCamera() {

    if (!autoCV) {

        autoScanStatus.textContent =
            "OpenCV še ni pripravljen.";

        return false;
    }

    if (
        !cameraStream ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
    ) {

        autoScanStatus.textContent =
            "Najprej vklopi kamero.";

        return false;
    }

    return true;
}


// ==========================================
// ZAJEM SLIKE IZ KAMERE
// ==========================================

function captureAdvancedFrame() {

    autoOriginalWidth =
        video.videoWidth;

    autoOriginalHeight =
        video.videoHeight;

    autoProfile =
        boardProfile.value;

    autoTrack =
        video.srcObject.getVideoTracks()[0];

    autoZoomRevision =
        typeof zoomRevision !== "undefined"
            ? zoomRevision
            : 0;

    autoCrop =
        typeof getCameraCrop === "function"
            ? getCameraCrop()
            : {
                x: 0,
                y: 0,
                width: video.videoWidth,
                height: video.videoHeight
            };

    const scale = Math.min(
        1,
        AUTO_SCAN_WIDTH /
        Math.max(
            autoCrop.width,
            autoCrop.height
        )
    );

    autoScanSource.width =
        Math.max(
            1,
            Math.round(autoCrop.width * scale)
        );

    autoScanSource.height =
        Math.max(
            1,
            Math.round(autoCrop.height * scale)
        );

    autoScanCanvas.width =
        autoScanSource.width;

    autoScanCanvas.height =
        autoScanSource.height;

    autoScanSourceContext.drawImage(

        video,

        autoCrop.x,
        autoCrop.y,
        autoCrop.width,
        autoCrop.height,

        0,
        0,
        autoScanSource.width,
        autoScanSource.height
    );
}


// ==========================================
// BRANJE ROBOV IN BARV
// ==========================================

function scanPixel(mat, x, y, channel = 0) {

    x = Math.round(x);
    y = Math.round(y);

    if (
        x < 0 ||
        y < 0 ||
        x >= mat.cols ||
        y >= mat.rows
    ) {
        return 0;
    }

    return mat.data[
        (y * mat.cols + x) *
        mat.channels() + channel
    ];
}

function scanColorPixel(hsv, x, y) {

    const hue = scanPixel(hsv, x, y, 0);
    const sat = scanPixel(hsv, x, y, 1);
    const val = scanPixel(hsv, x, y, 2);

    if (sat < 35 || val < 22) {
        return false;
    }

    const red =
        hue <= 18 || hue >= 155;

    const green =
        hue >= 32 && hue <= 100;

    return red || green;
}


// ==========================================
// PRETVORBA ELIPSE V TOCKE
// ==========================================

function advancedEllipsePoint(
    board,
    radius,
    angle
) {

    const x =
        Math.cos(angle) *
        board.rx * radius;

    const y =
        Math.sin(angle) *
        board.ry * radius;

    return {

        x: board.cx +
            x * Math.cos(board.angle) -
            y * Math.sin(board.angle),

        y: board.cy +
            x * Math.sin(board.angle) +
            y * Math.cos(board.angle)
    };
}


// ==========================================
// PREVERJANJE KROZNIH ROBOV
// ==========================================

function advancedRingScore(
    board,
    edges,
    radius
) {

    let hits = 0;

    const samples = 100;

    const tolerance = Math.max(
        2,
        Math.min(
            5,
            Math.round(board.rx * 0.015)
        )
    );

    for (let i = 0; i < samples; i++) {

        const angle =
            i / samples * Math.PI * 2;

        const p = advancedEllipsePoint(
            board,
            radius,
            angle
        );

        let found = false;

        for (
            let d = -tolerance;
            d <= tolerance;
            d++
        ) {

            const offset =
                d / Math.max(board.rx, 1);

            const q = advancedEllipsePoint(
                board,
                radius + offset,
                angle
            );

            if (
                scanPixel(edges, q.x, q.y) > 0
            ) {

                found = true;
                break;
            }
        }

        if (found) hits++;
    }

    return hits / samples;
}


// ==========================================
// PREVERJANJE BARVNIH OBROCEV
// ==========================================

function advancedColorScore(
    board,
    hsv,
    radius
) {

    let hits = 0;

    const samples = 100;

    for (let i = 0; i < samples; i++) {

        const angle =
            i / samples * Math.PI * 2;

        const p = advancedEllipsePoint(
            board,
            radius,
            angle
        );

        if (
            scanColorPixel(hsv, p.x, p.y)
        ) {
            hits++;
        }
    }

    return hits / samples;
}


// ==========================================
// PREVERJANJE IZMENICNIH POLJ
// ==========================================

function advancedSectorScore(board, gray) {

    let best = 0;
    let bestAngle = 0;

    for (
        let offset = 0;
        offset < 18;
        offset += 2
    ) {

        const values = [];

        for (let i = 0; i < 20; i++) {

            const angle =
                (i * 18 + offset) *
                Math.PI / 180;

            const p = advancedEllipsePoint(
                board,
                0.78,
                angle
            );

            values.push(
                scanPixel(gray, p.x, p.y)
            );
        }

        let even = 0;
        let odd = 0;

        for (let i = 0; i < 20; i++) {

            if (i % 2 === 0) {

                even += values[i];

            } else {

                odd += values[i];
            }
        }

        const contrast = Math.abs(
            even / 10 - odd / 10
        );

        let consistent = 0;

        const sign =
            even >= odd ? 1 : -1;

        for (let i = 0; i < 20; i++) {

            const difference =
                values[i] -
                values[(i + 1) % 20];

            const expected =
                i % 2 === 0
                    ? sign
                    : -sign;

            if (
                difference * expected > 8
            ) {
                consistent++;
            }
        }

        const score =
            Math.min(1, contrast / 90) *
            (consistent / 20);

        if (score > best) {

            best = score;
            bestAngle = offset;
        }
    }

    return {
        score: best,
        angle: bestAngle
    };
}


// ==========================================
// OCENJEVANJE KANDIDATOV
// ==========================================

function evaluateAdvancedBoard(
    board,
    gray,
    edges,
    hsv,
    profile
) {

    const w = gray.cols;
    const h = gray.rows;

    const extentX = Math.hypot(
        board.rx * Math.cos(board.angle),
        board.ry * Math.sin(board.angle)
    );

    const extentY = Math.hypot(
        board.rx * Math.sin(board.angle),
        board.ry * Math.cos(board.angle)
    );

    if (
        board.cx - extentX < 1 ||
        board.cx + extentX >= w - 1 ||
        board.cy - extentY < 1 ||
        board.cy + extentY >= h - 1
    ) {
        return null;
    }

    const ratio =
        Math.min(board.rx, board.ry) /
        Math.max(board.rx, board.ry);

    if (ratio < 0.65) {
        return null;
    }

    const outer = advancedRingScore(
        board, edges, 1
    );

    const inner = Math.max(

        advancedRingScore(
            board, edges, 0.60
        ),

        advancedRingScore(
            board, edges, 0.63
        ),

        advancedRingScore(
            board, edges, 0.65
        )
    );

    const colors = (

        advancedColorScore(
            board, hsv, 0.97
        ) +

        advancedColorScore(
            board, hsv, 0.61
        )

    ) / 2;

    const sectors =
        advancedSectorScore(
            board, gray
        );

    const confidence =
        profile === "electronic"

            ? 100 * (
                outer * 0.20 +
                inner * 0.20 +
                colors * 0.15 +
                sectors.score * 0.45
            )

            : 100 * (
                outer * 0.25 +
                inner * 0.20 +
                colors * 0.25 +
                sectors.score * 0.30
            );

    return {

        ...board,

        confidence: confidence,

        outerScore: outer,
        innerScore: inner,
        colorScore: colors,
        sectorScore: sectors.score,

        rotation: Math.atan2(
            -Math.sin(board.angle) /
            board.rx,

            Math.cos(board.angle) /
            board.ry
        ),

        scale: 1
    };
}


// ==========================================
// GLAVNI ALGORITEM ZA ISKANJE TARCE
// ==========================================

function findAutoBoard() {

    const cv = autoCV;
    const mats = [];

    function keep(mat) {

        mats.push(mat);
        return mat;
    }

    const started = performance.now();

    try {

        const source = keep(
            cv.imread(autoScanSource)
        );

        const gray = keep(new cv.Mat());
        const blurred = keep(new cv.Mat());
        const rgb = keep(new cv.Mat());
        const hsv = keep(new cv.Mat());
        const edges = keep(new cv.Mat());

        cv.cvtColor(
            source,
            gray,
            cv.COLOR_RGBA2GRAY
        );

        cv.cvtColor(
            source,
            rgb,
            cv.COLOR_RGBA2RGB
        );

        cv.cvtColor(
            rgb,
            hsv,
            cv.COLOR_RGB2HSV
        );

        cv.GaussianBlur(
            gray,
            blurred,
            new cv.Size(5, 5),
            0
        );

        cv.Canny(
            blurred,
            edges,
            35,
            110
        );

        const w = gray.cols;
        const h = gray.rows;

        const shortSide =
            Math.min(w, h);

        const profile =
            getAdvancedProfile();

        const candidates = [];

        const circles =
            keep(new cv.Mat());

        // METODA 1: HOUGH CIRCLES

        cv.HoughCircles(

            blurred,

            circles,

            cv.HOUGH_GRADIENT,

            1.5,

            Math.max(
                12,
                shortSide * 0.04
            ),

            110,

            32,

            Math.round(
                shortSide * 0.12
            ),

            Math.round(
                shortSide * 0.49
            )
        );

        const houghCount =
            circles.data32F.length / 3;

        for (
            let i = 0;
            i < Math.min(houghCount, 35);
            i++
        ) {

            const cx =
                circles.data32F[i * 3];

            const cy =
                circles.data32F[i * 3 + 1];

            const radius =
                circles.data32F[i * 3 + 2];

            // Kandidat je lahko zunanji,
            // notranji ali okrasni obroc.

            for (
                const factor of
                [0.83, 0.90, 0.97, 1, 1.05, 1.60]
            ) {

                const r = radius * factor;

                candidates.push({

                    cx: cx,
                    cy: cy,

                    rx: r,
                    ry: r,

                    angle: 0,

                    method: "Hough"
                });
            }
        }

        // METODA 2: ISKANJE ELIPS

        const contours = keep(
            new cv.MatVector()
        );

        const hierarchy = keep(
            new cv.Mat()
        );

        const edgeCopy = keep(
            edges.clone()
        );

        cv.findContours(

            edgeCopy,

            contours,

            hierarchy,

            cv.RETR_LIST,

            cv.CHAIN_APPROX_SIMPLE
        );

        let ellipseCount = 0;

        for (
            let i = 0;
            i < contours.size();
            i++
        ) {

            const contour =
                contours.get(i);

            try {

                if (contour.rows < 20) {
                    continue;
                }

                const rect =
                    cv.boundingRect(contour);

                if (
                    rect.width <
                    shortSide * 0.24 ||

                    rect.height <
                    shortSide * 0.24
                ) {
                    continue;
                }

                const ellipse =
                    cv.fitEllipse(contour);

                const rx =
                    ellipse.size.width / 2;

                const ry =
                    ellipse.size.height / 2;

                if (
                    Math.min(rx, ry) <
                    shortSide * 0.12 ||

                    Math.max(rx, ry) >
                    shortSide * 0.65
                ) {
                    continue;
                }

                ellipseCount++;

                for (
                    const factor of
                    [0.83, 0.90, 0.97, 1, 1.05, 1.60]
                ) {

                    candidates.push({

                        cx: ellipse.center.x,
                        cy: ellipse.center.y,

                        rx: rx * factor,
                        ry: ry * factor,

                        angle:
                            ellipse.angle *
                            Math.PI / 180,

                        method: "Ellipse"
                    });
                }

                if (ellipseCount >= 35) {
                    break;
                }

            } finally {

                contour.delete();
            }
        }

        // METODA 3: PREVERJANJE SREDINE
        // Ce Hough ne najde dobrega kroga.

        for (
            const centerY of
            [0.35, 0.40, 0.45, 0.50, 0.55]
        ) {

            for (
                const radius of
                [0.30, 0.35, 0.40, 0.45]
            ) {

                candidates.push({

                    cx: w * 0.50,
                    cy: h * centerY,

                    rx: shortSide * radius,
                    ry: shortSide * radius,

                    angle: 0,

                    method: "Center search"
                });
            }
        }

        // OCENJEVANJE VSEH KANDIDATOV

        let best = null;
        let validCount = 0;

        for (const candidate of candidates) {

            const result =
                evaluateAdvancedBoard(

                    candidate,
                    blurred,
                    edges,
                    hsv,
                    profile
                );

            if (!result) continue;

            validCount++;

            if (
                !best ||
                result.confidence >
                best.confidence
            ) {
                best = result;
            }
        }

        // PRIKAZ ROBOV V DEBUG MODE

        if (autoDebugActive) {

            cv.imshow(
                scanDebugCanvas,
                edges
            );
        }

        const elapsed = Math.round(
            performance.now() - started
        );

        let report =

            "Profil: " + profile + "\n" +

            "Kamera: " +
            autoOriginalWidth + " x " +
            autoOriginalHeight + "\n" +

            "Analiza: " +
            w + " x " + h + "\n" +

            "Hough krogi: " +
            houghCount + "\n" +

            "Elipse: " +
            ellipseCount + "\n" +

            "Kandidati: " +
            candidates.length + "\n" +

            "Veljavni kandidati: " +
            validCount + "\n" +

            "Cas analize: " +
            elapsed + " ms\n";

        if (best) {

            report +=

                "\nNajboljsa metoda: " +
                best.method + "\n" +

                "Zunanji rob: " +
                Math.round(
                    best.outerScore * 100
                ) + " %\n" +

                "Notranji rob: " +
                Math.round(
                    best.innerScore * 100
                ) + " %\n" +

                "Barve: " +
                Math.round(
                    best.colorScore * 100
                ) + " %\n" +

                "Igralna polja: " +
                Math.round(
                    best.sectorScore * 100
                ) + " %\n" +

                "Ocena zaznave: " +
                Math.round(
                    best.confidence
                ) + " %\n";
        }

        writeScanDebug(report);

        updateScanConfidence(
            best ? best.confidence : 0
        );

        return best;

    } finally {

        for (const mat of mats.reverse()) {

            mat.delete();
        }
    }
}


// ==========================================
// PRETVORBA TOCK TARCE
// ==========================================

function autoBoardPoint(radius, degrees) {

    const b = autoBoard;

    const angle =
        degrees * Math.PI / 180 +
        b.rotation;

    const x =
        Math.sin(angle) *
        radius * b.rx * b.scale;

    const y =
        -Math.cos(angle) *
        radius * b.ry * b.scale;

    return {

        x: b.cx +
            x * Math.cos(b.angle) -
            y * Math.sin(b.angle),

        y: b.cy +
            x * Math.sin(b.angle) +
            y * Math.cos(b.angle)
    };
}


// ==========================================
// RISANJE OBROCEV
// ==========================================

function drawAutoRing(radius, color) {

    autoScanContext.beginPath();

    for (
        let angle = 0;
        angle <= 360;
        angle += 2
    ) {

        const p =
            autoBoardPoint(radius, angle);

        if (angle === 0) {

            autoScanContext.moveTo(
                p.x, p.y
            );

        } else {

            autoScanContext.lineTo(
                p.x, p.y
            );
        }
    }

    autoScanContext.closePath();

    autoScanContext.strokeStyle = color;
    autoScanContext.lineWidth = 1.5;

    autoScanContext.stroke();
}


// ==========================================
// RISANJE MREZE
// ==========================================

function drawAutoBoard() {

    autoScanCanvas.hidden = false;

    autoScanContext.drawImage(
        autoScanSource,
        0,
        0
    );

    if (!autoBoard) return;

    drawAutoRing(1, "#22c55e");

    drawAutoRing(
        162 / 170,
        "#38bdf8"
    );

    drawAutoRing(
        107 / 170,
        "#38bdf8"
    );

    drawAutoRing(
        99 / 170,
        "#38bdf8"
    );

    drawAutoRing(
        15.9 / 170,
        "#38bdf8"
    );

    drawAutoRing(
        6.35 / 170,
        "#22c55e"
    );

    for (let i = 0; i < 20; i++) {

        const angle = i * 18 - 9;

        const inner =
            autoBoardPoint(
                15.9 / 170,
                angle
            );

        const outer =
            autoBoardPoint(1, angle);

        autoScanContext.beginPath();

        autoScanContext.moveTo(
            inner.x, inner.y
        );

        autoScanContext.lineTo(
            outer.x, outer.y
        );

        autoScanContext.strokeStyle =
            "#38bdf8";

        autoScanContext.lineWidth = 1;

        autoScanContext.stroke();

        const label =
            autoBoardPoint(
                0.80,
                i * 18
            );

        autoScanContext.font =
            "bold 15px Arial";

        autoScanContext.textAlign =
            "center";

        autoScanContext.strokeStyle =
            "#000000";

        autoScanContext.lineWidth = 3;

        autoScanContext.strokeText(
            autoNumbers[i],
            label.x,
            label.y
        );

        autoScanContext.fillStyle =
            "#ffffff";

        autoScanContext.fillText(
            autoNumbers[i],
            label.x,
            label.y
        );
    }

    const markers = [

        {
            x: autoBoard.cx,
            y: autoBoard.cy
        },

        autoBoardPoint(1, 0),
        autoBoardPoint(1, 90),
        autoBoardPoint(1, 180),
        autoBoardPoint(1, 270)
    ];

    for (const p of markers) {

        autoScanContext.beginPath();

        autoScanContext.arc(
            p.x,
            p.y,
            4,
            0,
            Math.PI * 2
        );

        autoScanContext.fillStyle =
            "#22c55e";

        autoScanContext.fill();

        autoScanContext.strokeStyle =
            "#ffffff";

        autoScanContext.stroke();
    }
}


// ==========================================
// PRIPRAVA SKENIRANJA
// ==========================================

function prepareAdvancedScan() {

    if (!checkAutoCamera()) {
        return false;
    }

    if (
        typeof stopSmartDetection === "function"
    ) {
        stopSmartDetection();
    }

    if (
        typeof precisionActive !== "undefined" &&
        precisionActive
    ) {
        cancelPrecision();
    }

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    autoBoard = null;
    autoScanActive = true;

    autoScanControls.hidden = true;

    autoStableCount = 0;
    autoPreviousBoard = null;

    updateScanConfidence(0);

    video.style.display = "block";
    canvas.style.display = "none";

    return true;
}


// ==========================================
// ENKRATNO SKENIRANJE
// ==========================================

function startAutoScan() {

    stopLiveScan(false);

    if (autoScanBusy) return;

    if (!prepareAdvancedScan()) {
        return;
    }

    autoScanStatus.textContent =
        "Skeniram obliko, robove in polja...";

    setTimeout(function () {

        if (!autoScanActive) return;

        runAdvancedScan(false);

    }, 30);
}


// ==========================================
// LIVE SCAN
// ==========================================

function startLiveScan() {

    stopLiveScan(false);

    if (autoScanBusy) return;

    if (!prepareAdvancedScan()) {
        return;
    }

    autoLiveActive = true;

    autoScanStatus.textContent =
        "Live Scan aktiven. Miruj s kamero.";

    setTimeout(liveScanLoop, 30);
}

function liveScanLoop() {

    if (!autoLiveActive) return;

    if (!checkAutoCamera()) {

        stopLiveScan(false);
        return;
    }

    runAdvancedScan(true);

    if (autoLiveActive) {

        autoLiveTimer = setTimeout(
            liveScanLoop,
            AUTO_SCAN_INTERVAL
        );
    }
}

function stopLiveScan(showStatus = true) {

    autoLiveActive = false;

    clearTimeout(autoLiveTimer);

    autoLiveTimer = null;

    if (showStatus) {

        autoScanStatus.textContent =
            "Live Scan ustavljen.";

        if (autoBoard) {

            autoScanControls.hidden = false;

            autoScanStatus.textContent =
                "Preveri zadnjo zaznano mrezo.";
        }
    }
}


// ==========================================
// PREVERJANJE STABILNOSTI
// ==========================================

function checkAdvancedStability(board) {

    if (!autoPreviousBoard) {

        autoPreviousBoard = { ...board };

        autoStableCount = 1;

        return false;
    }

    const distance = Math.hypot(

        board.cx - autoPreviousBoard.cx,

        board.cy - autoPreviousBoard.cy
    );

    const radiusDifference = Math.abs(

        board.rx - autoPreviousBoard.rx
    );

    if (
        distance < board.rx * 0.025 &&

        radiusDifference <
        board.rx * 0.025 &&

        Math.abs(
            board.ry -
            autoPreviousBoard.ry
        ) < board.ry * 0.025
    ) {

        autoStableCount++;

    } else {

        autoStableCount = 1;
    }

    autoPreviousBoard = { ...board };

    return autoStableCount >= 3;
}


// ==========================================
// IZVAJANJE ANALIZE
// ==========================================

function runAdvancedScan(live) {

    if (
        autoScanBusy ||
        !checkAutoCamera()
    ) {
        return;
    }

    autoScanBusy = true;

    try {

        captureAdvancedFrame();

        autoBoard = findAutoBoard();

        if (!autoBoard) {

            autoStableCount = 0;
            autoPreviousBoard = null;

            autoScanControls.hidden = true;

            autoScanStatus.textContent =
                "Tarce nisem nasel. " +
                "Preveri Debug Mode.";

            drawAutoBoard();

            return;
        }

        drawAutoBoard();

        const confidence =
            autoBoard.confidence;

        const stable =
            checkAdvancedStability(
                autoBoard
            );

        if (live) {

            autoScanControls.hidden = true;

            autoScanStatus.textContent =

                "Live Scan: " +

                Math.round(confidence) +

                " % | Stabilnost: " +

                Math.min(autoStableCount, 3) +

                "/3";

            if (
                confidence >= 55 &&
                stable
            ) {

                stopLiveScan(false);

                autoScanControls.hidden =
                    false;

                autoScanStatus.textContent =
                    "Stabilen kandidat najden. " +
                    "Preveri mrezo.";
            }

        } else {

            autoScanControls.hidden = false;

            if (confidence >= 55) {

                autoScanStatus.textContent =
                    "Tarca verjetno najdena. " +
                    "Preveri mrezo.";

            } else {

                autoScanStatus.textContent =
                    "Sibka zaznava. " +
                    "Prikazan je najboljsi kandidat. " +
                    "Preveri Debug Mode.";
            }
        }

    } catch (error) {

        console.error(error);

        stopLiveScan(false);

        autoBoard = null;

        autoScanControls.hidden = true;

        autoScanStatus.textContent =
            "Napaka: " + error.message;

        writeScanDebug(
            String(error.stack || error)
        );

    } finally {

        autoScanBusy = false;
    }
}


// ==========================================
// ROCNO PRILAGAJANJE MREZE
// ==========================================

function rotateAutoScan(degrees) {

    if (!autoBoard) return;

    stopLiveScan(false);

    autoBoard.rotation +=
        degrees * Math.PI / 180;

    drawAutoBoard();
}

function resizeAutoScan(direction) {

    if (!autoBoard) return;

    stopLiveScan(false);

    autoBoard.scale = Math.max(

        0.5,

        Math.min(
            1.5,
            autoBoard.scale +
            direction * 0.005
        )
    );

    drawAutoBoard();
}

function moveAutoScan(dx, dy) {

    if (!autoBoard) return;

    stopLiveScan(false);

    autoBoard.cx += dx;
    autoBoard.cy += dy;

    drawAutoBoard();
}


// ==========================================
// SHRANJEVANJE KALIBRACIJE
// ==========================================

function confirmAutoScan() {

    stopLiveScan(false);

    if (
        !autoScanActive ||
        !autoBoard ||
        !autoCrop
    ) {
        return;
    }

    if (

        !cameraStream ||

        !video.srcObject ||

        video.srcObject.getVideoTracks()[0]
        !== autoTrack ||

        video.videoWidth
        !== autoOriginalWidth ||

        video.videoHeight
        !== autoOriginalHeight ||

        boardProfile.value
        !== autoProfile ||

        (
            typeof zoomRevision !== "undefined" &&

            autoZoomRevision !== zoomRevision
        )

    ) {

        cancelAutoScan();

        autoScanStatus.textContent =
            "Kamera ali povecava spremenjena. " +
            "Ponovi skeniranje.";

        return;
    }

    if (!window.confirm(

        "Ali se sredina, obroci in " +
        "stevilka 20 ujemajo s tarco?"

    )) {
        return;
    }

    const scaleX =
        autoCrop.width /
        autoScanSource.width;

    const scaleY =
        autoCrop.height /
        autoScanSource.height;

    const points = [

        {
            x: autoBoard.cx,
            y: autoBoard.cy
        },

        autoBoardPoint(1, 0),
        autoBoardPoint(1, 90),
        autoBoardPoint(1, 180),
        autoBoardPoint(1, 270)
    ];

    calibrationPoints = points.map(

        point => ({

            x: autoCrop.x +
                point.x * scaleX,

            y: autoCrop.y +
                point.y * scaleY
        })
    );

    canvas.width =
        autoOriginalWidth;

    canvas.height =
        autoOriginalHeight;

    calibrationMode = false;
    scoreTestMode = false;

    pendingScore = null;
    referenceImage = null;

    try {

        finishCalibration();

        autoScanActive = false;

        autoScanControls.hidden = true;
        autoScanCanvas.hidden = true;

        if (
            typeof calibrationMatrix
            !== "undefined" &&

            calibrationMatrix
        ) {

            autoScanStatus.textContent =
                "✓ Kalibracija shranjena.";

            autoScanStatus.style.color =
                "#22c55e";

        } else {

            autoScanStatus.textContent =
                "Preveri rezultat kalibracije " +
                "v glavnem panelu.";
        }

    } catch (error) {

        autoScanStatus.textContent =
            "Napaka kalibracije: " +
            error.message;

        writeScanDebug(
            String(error.stack || error)
        );
    }
}


// ==========================================
// PREKLIC SKENIRANJA
// ==========================================

function cancelAutoScan() {

    stopLiveScan(false);

    autoScanActive = false;
    autoBoard = null;

    autoPreviousBoard = null;
    autoStableCount = 0;

    autoScanCanvas.hidden = true;
    autoScanControls.hidden = true;

    video.style.display = "block";

    updateScanConfidence(0);

    autoScanStatus.style.color =
        "#38bdf8";

    autoScanStatus.textContent =
        "Skeniranje preklicano.";
}


// ==========================================
// PREKLIC OB MENJAVI TARCE
// ==========================================

boardProfile.addEventListener(

    "change",

    function () {

        if (autoScanActive) {

            cancelAutoScan();
        }
    }
);

document.getElementById(
    "scanMethod"
).addEventListener(

    "change",

    function () {

        if (autoScanActive) {

            cancelAutoScan();
        }
    }
);


// ==========================================
// PREKLIC OB DRUGIH FUNKCIJAH
// ==========================================

document.addEventListener(

    "click",

    function (event) {

        if (!autoScanActive) return;

        const button =
            event.target.closest("button");

        if (!button) return;

        const action =
            button.getAttribute("onclick") || "";

        const actions = [

            "stopCamera()",
            "startCamera()",
            "startCalibration()",
            "resetCalibration()",
            "loadCalibration()",
            "startScoreTest()",
            "captureReference()",
            "detectChanges()",
            "startSmartDetection()"
        ];

        if (
            actions.includes(action.trim())
        ) {

            cancelAutoScan();
        }
    },

    true
);

document.addEventListener(

    "visibilitychange",

    function () {

        if (
            document.hidden &&
            autoScanActive
        ) {

            cancelAutoScan();
        }
    }
);

video.addEventListener(

    "resize",

    function () {

        if (autoScanActive) {

            cancelAutoScan();
        }
    }
);
