
// ==========================================
// MJ DARTS V4.1 - AUTO BOARD SCAN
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

const autoScanSource =
    document.createElement("canvas");

const autoScanSourceContext =
    autoScanSource.getContext("2d", {
        willReadFrequently: true
    });

let autoCV = null;
let autoBoard = null;
let autoScanActive = false;

let autoOriginalWidth = 0;
let autoOriginalHeight = 0;
let autoProfile = null;

const AUTO_SCAN_WIDTH = 1920;

let autoCrop = null;
let autoZoomRevision = 0;

const autoNumbers = [
    20, 1, 18, 4, 13,
    6, 10, 15, 2, 17,
    3, 19, 7, 16, 8,
    11, 14, 9, 12, 5
];


// ==========================================
// NALAGANJE OPENCV
// ==========================================

// ==========================================
// OPENCV LOADER V4.1.2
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

        if (
            typeof library.fitEllipse !== "function"
        ) {

            finished = true;
            clearInterval(timer);

            opencvStatus.textContent =
                "OpenCV naložen, vendar manjka fitEllipse.";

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

        onRuntimeInitialized: function() {

            ready(window.cv);
        }
    };

    const script =
        document.createElement("script");

    script.src =
        "https://docs.opencv.org/4.x/opencv.js";

    script.async = true;

    script.onload = function() {

        if (finished) return;

        opencvStatus.textContent =
            "OpenCV prenesen. Inicializiram...";

        const library = window.cv;

        if (
            library &&
            typeof library.then === "function"
        ) {

            library.then(function(module) {

                ready(module);

            }, function(error) {

                finished = true;
                clearInterval(timer);

                opencvStatus.textContent =
                    "Napaka inicializacije: " +
                    String(error);

                opencvStatus.style.color =
                    "#ef4444";
            });

        } else if (library) {

            library.onRuntimeInitialized =
                function() {
                    ready(library);
                };

            ready(library);
        }
    };

    script.onerror = function() {

        finished = true;
        clearInterval(timer);

        opencvStatus.textContent =
            "Napaka: OpenCV ni mogoče prenesti.";

        opencvStatus.style.color =
            "#ef4444";
    };

    const started = Date.now();

    timer = setInterval(function() {

        if (finished) return;

        ready(window.cv);

        if (finished) return;

        if (Date.now() - started > 120000) {

            finished = true;
            clearInterval(timer);

            opencvStatus.textContent =
                "OpenCV: čas nalaganja je potekel.";

            opencvStatus.style.color =
                "#ef4444";
        }

    }, 500);

    document.head.appendChild(script);
}

loadAutoOpenCV();

// ==========================================
// ZAČETEK SKENIRANJA
// ==========================================

function startAutoScan() {

    if (!autoCV) {

        autoScanStatus.textContent =
            "Počakaj, da se OpenCV naloži.";

        return;
    }

    if (
        !cameraStream ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
    ) {

        autoScanStatus.textContent =
            "Najprej vklopi kamero.";

        return;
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
    autoScanActive = false;

    autoScanControls.hidden = true;
    autoScanCanvas.hidden = true;

    video.style.display = "block";
    canvas.style.display = "none";

    autoOriginalWidth = video.videoWidth;
    autoOriginalHeight = video.videoHeight;

    autoProfile = boardProfile.value;

    
autoCrop = getCameraCrop();

autoZoomRevision = zoomRevision;

autoScanSource.width = Math.min(
    AUTO_SCAN_WIDTH,
    Math.round(autoCrop.width)
);

autoScanSource.height = Math.round(
    autoScanSource.width *
    autoCrop.height /
    autoCrop.width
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


    autoScanStatus.textContent =
        "Skeniram barve in robove tarče...";

    requestAnimationFrame(() => {

        try {

            autoBoard = findAutoBoard();

            if (!autoBoard) {

                autoScanStatus.textContent =
                    "Tarče nisem zanesljivo našel. " +
                    "Približaj kamero ali uporabi " +
                    "ročno kalibracijo.";

                return;
            }

            autoScanActive = true;

            autoScanCanvas.hidden = false;
            autoScanControls.hidden = false;

            video.style.display = "none";

            drawAutoBoard();

            autoScanStatus.textContent =
                "Tarča najdena. Preveri mrežo " +
                "in položaj številke 20.";

            autoScanCanvas.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

        } catch (error) {

            console.error(error);

            cancelAutoScan();

            autoScanStatus.textContent =
                "Napaka pri skeniranju: " +
                error.message;
        }
    });
}


// ==========================================
// MEDIANA
// ==========================================

function autoMedian(values) {

    const sorted = values.slice().sort(
        (a, b) => a - b
    );

    const middle = Math.floor(
        sorted.length / 2
    );

    return sorted.length % 2
        ? sorted[middle]
        : (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
}


// ==========================================
// ISKANJE BARVNIH OBROČEV
// ==========================================

function findAutoBoard() {

    const cv = autoCV;
    const mats = [];

    function keep(mat) {
        mats.push(mat);
        return mat;
    }

    try {

        const source = keep(
            cv.imread(autoScanSource)
        );

        const rgb = keep(new cv.Mat());
        const hsv = keep(new cv.Mat());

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

        // Rdeča barva: dva intervala HSV

        const redLow1 = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [0, 80, 45, 0]
            )
        );

        const redHigh1 = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [12, 255, 255, 0]
            )
        );

        const redLow2 = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [165, 80, 45, 0]
            )
        );

        const redHigh2 = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [179, 255, 255, 0]
            )
        );

        // Zelena barva

        const greenLow = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [35, 65, 35, 0]
            )
        );

        const greenHigh = keep(
            new cv.Mat(
                hsv.rows,
                hsv.cols,
                hsv.type(),
                [95, 255, 255, 0]
            )
        );

        const red1 = keep(new cv.Mat());
        const red2 = keep(new cv.Mat());
        const green = keep(new cv.Mat());
        const mask = keep(new cv.Mat());

        cv.inRange(
            hsv, redLow1, redHigh1, red1
        );

        cv.inRange(
            hsv, redLow2, redHigh2, red2
        );

        cv.inRange(
            hsv, greenLow, greenHigh, green
        );

        cv.bitwise_or(red1, red2, mask);
        cv.bitwise_or(mask, green, mask);

        // Odstranitev drobnega šuma

        const kernel = keep(
            cv.Mat.ones(3, 3, cv.CV_8U)
        );

        cv.morphologyEx(
            mask,
            mask,
            cv.MORPH_OPEN,
            kernel
        );

        const points = [];
        const xs = [];
        const ys = [];

        const w = mask.cols;
        const h = mask.rows;

        for (let y = 0; y < h; y += 2) {

            for (let x = 0; x < w; x += 2) {

                if (mask.data[y * w + x]) {

                    points.push({ x, y });
                    xs.push(x);
                    ys.push(y);
                }
            }
        }

        if (points.length < 200) {
            return null;
        }

        // Približna sredina barvnih obročev

        const cx = autoMedian(xs);
        const cy = autoMedian(ys);

        // Razdelitev slike na 120 smeri

        const bins = Array.from(
            { length: 120 },
            () => []
        );

        for (const point of points) {

            const dx = point.x - cx;
            const dy = point.y - cy;

            const angle = (
                Math.atan2(dy, dx) +
                Math.PI * 2
            ) % (Math.PI * 2);

            const index = Math.floor(
                angle / (Math.PI * 2) * 120
            );

            bins[index].push({
                x: point.x,
                y: point.y,
                radius: Math.hypot(dx, dy)
            });
        }

        const outerPoints = [];

        for (const bin of bins) {

            if (bin.length < 3) continue;

            bin.sort(
                (a, b) => a.radius - b.radius
            );

            // Zunanji rob barvnega obroča

            const index = Math.floor(
                (bin.length - 1) * 0.97
            );

            outerPoints.push(bin[index]);
        }

        if (outerPoints.length < 90) {
            return null;
        }

        const flat = [];

        for (const point of outerPoints) {
            flat.push(point.x, point.y);
        }

        const pointMatrix = keep(
            cv.matFromArray(
                outerPoints.length,
                1,
                cv.CV_32FC2,
                flat
            )
        );

        const ellipse = cv.fitEllipse(
            pointMatrix
        );

        const rx = ellipse.size.width / 2;
        const ry = ellipse.size.height / 2;

        const angle =
            ellipse.angle * Math.PI / 180;

        const minimum = Math.min(rx, ry);
        const maximum = Math.max(rx, ry);

        // Preverjanje velikosti in kota kamere

        if (
            minimum < 35 ||
            minimum / maximum < 0.70
        ) {
            return null;
        }

        const board = {
            cx: ellipse.center.x,
            cy: ellipse.center.y,
            rx: rx,
            ry: ry,
            angle: angle,
            rotation: 0,
            scale: 1
        };

        // Preverjanje ujemanja robnih točk

        let goodPoints = 0;

        for (const point of outerPoints) {

            const dx = point.x - board.cx;
            const dy = point.y - board.cy;

            const x =
                dx * Math.cos(angle) +
                dy * Math.sin(angle);

            const y =
                -dx * Math.sin(angle) +
                dy * Math.cos(angle);

            const radius = Math.hypot(
                x / rx,
                y / ry
            );

            if (
                radius > 0.92 &&
                radius < 1.08
            ) {
                goodPoints++;
            }
        }

        if (
            goodPoints / outerPoints.length < 0.75
        ) {
            return null;
        }

        // Preverjanje, ali je cela tarča vidna

        const extentX = Math.hypot(
            rx * Math.cos(angle),
            ry * Math.sin(angle)
        );

        const extentY = Math.hypot(
            rx * Math.sin(angle),
            ry * Math.cos(angle)
        );

        if (
            board.cx - extentX < 0 ||
            board.cx + extentX >= w ||
            board.cy - extentY < 0 ||
            board.cy + extentY >= h
        ) {
            return null;
        }

        // Približna orientacija:
        // številka 20 je praviloma zgoraj.

        const ux = -Math.sin(angle) / rx;
        const uy = -Math.cos(angle) / ry;

        board.rotation = Math.atan2(
            ux, -uy
        );

        return board;

    } finally {

        // Sprostitev pomnilnika OpenCV

        for (const mat of mats.reverse()) {
            mat.delete();
        }
    }
}


// ==========================================
// PRETVORBA KOORDINAT TARČE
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
// RISANJE OBROČEV
// ==========================================

function drawAutoRing(radius, color) {

    autoScanContext.beginPath();

    for (let a = 0; a <= 360; a += 2) {

        const p = autoBoardPoint(radius, a);

        if (a === 0) {

            autoScanContext.moveTo(p.x, p.y);

        } else {

            autoScanContext.lineTo(p.x, p.y);
        }
    }

    autoScanContext.closePath();

    autoScanContext.strokeStyle = color;
    autoScanContext.lineWidth = 1.5;

    autoScanContext.stroke();
}


// ==========================================
// RISANJE CELOTNE MREŽE
// ==========================================

function drawAutoBoard() {

    if (!autoBoard) return;

    autoScanContext.drawImage(
        autoScanSource,
        0,
        0
    );

    // Double obroč

    drawAutoRing(1, "#22c55e");
    drawAutoRing(162 / 170, "#38bdf8");

    // Triple obroč

    drawAutoRing(107 / 170, "#38bdf8");
    drawAutoRing(99 / 170, "#38bdf8");

    // Bull

    drawAutoRing(15.9 / 170, "#38bdf8");
    drawAutoRing(6.35 / 170, "#22c55e");

    // Meje vseh dvajsetih sektorjev

    for (let i = 0; i < 20; i++) {

        const angle = i * 18 - 9;

        const inner = autoBoardPoint(
            15.9 / 170,
            angle
        );

        const outer = autoBoardPoint(
            1,
            angle
        );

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

        // Prikaz številk

        const label = autoBoardPoint(
            0.82,
            i * 18
        );

        autoScanContext.font =
            "bold 15px Arial";

        autoScanContext.textAlign = "center";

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

    // Pet kalibracijskih točk

    const markers = [
        { x: autoBoard.cx, y: autoBoard.cy },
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
            5,
            0,
            Math.PI * 2
        );

        autoScanContext.fillStyle =
            "#22c55e";

        autoScanContext.fill();

        autoScanContext.strokeStyle =
            "#ffffff";

        autoScanContext.lineWidth = 1.5;

        autoScanContext.stroke();
    }
}


// ==========================================
// ROČNI POPRAVKI MREŽE
// ==========================================

function rotateAutoScan(degrees) {

    if (!autoScanActive) return;

    autoBoard.rotation +=
        degrees * Math.PI / 180;

    drawAutoBoard();
}

function resizeAutoScan(direction) {

    if (!autoScanActive) return;

    autoBoard.scale = Math.max(
        0.7,
        Math.min(
            1.3,
            autoBoard.scale +
            direction * 0.005
        )
    );

    drawAutoBoard();
}

function moveAutoScan(dx, dy) {

    if (!autoScanActive) return;

    autoBoard.cx += dx;
    autoBoard.cy += dy;

    drawAutoBoard();
}


// ==========================================
// SHRANJEVANJE KALIBRACIJE
// ==========================================

function confirmAutoScan() {

    if (!autoScanActive || !autoBoard) {
        return;
    }

    if (
        !cameraStream ||
        video.videoWidth !== autoOriginalWidth ||
        video.videoHeight !== autoOriginalHeight ||
        boardProfile.value !== autoProfile
    ) {

        cancelAutoScan();

        autoScanStatus.textContent =
            "Kamera ali tarča se je spremenila. " +
            "Ponovi skeniranje.";

        return;
    }

    if (!window.confirm(
        "Ali se mreža ujema s tarčo, " +
        "vključno s številko 20?"
    )) {
        return;
    }

    
if (
    autoZoomRevision !== zoomRevision
) {

    cancelAutoScan();

    autoScanStatus.textContent =
        "Povečava je bila spremenjena. " +
        "Ponovi skeniranje.";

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


    canvas.width = autoOriginalWidth;
    canvas.height = autoOriginalHeight;

    calibrationMode = false;
    scoreTestMode = false;

    pendingScore = null;
    referenceImage = null;

    // Uporabimo obstoječi sistem kalibracije

    finishCalibration();

    autoScanActive = false;

    autoScanCanvas.hidden = true;
    autoScanControls.hidden = true;

    if (calibrationMatrix) {

        autoScanStatus.textContent =
            "✓ Auto Scan: kalibracija shranjena.";

        autoScanStatus.style.color =
            "#22c55e";

    } else {

        autoScanStatus.textContent =
            "Kalibracija ni uspela. " +
            "Ponovi skeniranje.";
    }
}


// ==========================================
// PREKLIC SKENIRANJA
// ==========================================

function cancelAutoScan() {

    autoScanActive = false;
    autoBoard = null;

    autoScanCanvas.hidden = true;
    autoScanControls.hidden = true;

    video.style.display = "block";

    autoScanStatus.style.color =
        "#38bdf8";

    autoScanStatus.textContent =
        "Skeniranje preklicano.";
}


// ==========================================
// PREKLIC OB MENJAVI TARČE
// ==========================================

boardProfile.addEventListener(
    "change",
    function() {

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
    function(event) {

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

        if (actions.includes(action.trim())) {
            cancelAutoScan();
        }
    },
    true
);

document.addEventListener(
    "visibilitychange",
    function() {

        if (document.hidden && autoScanActive) {
            cancelAutoScan();
        }
    }
);
