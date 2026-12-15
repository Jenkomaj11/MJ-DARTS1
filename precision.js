
const precisionPanel =
    document.getElementById("precisionPanel");

const precisionCanvas =
    document.getElementById("precisionCanvas");

const precisionContext =
    precisionCanvas.getContext("2d");

const precisionInstruction =
    document.getElementById("precisionInstruction");

const precisionConfirm =
    document.getElementById("precisionConfirm");

const precisionZoomInput =
    document.getElementById("precisionZoom");

const precisionSource =
    document.createElement("canvas");

const precisionSourceContext =
    precisionSource.getContext("2d");

let precisionActive = false;
let precisionZoom = 1;
let precisionX = 0;
let precisionY = 0;
let precisionPoints = [];

let precisionView = {
    x: 0,
    y: 0,
    width: 0,
    height: 0
};

const precisionLabels = [
    "Sredina Bullseye",
    "Zunanji rob D20 – zgoraj",
    "Zunanji rob D6 – desno",
    "Zunanji rob D3 – spodaj",
    "Zunanji rob D11 – levo"
];


// ZAČETEK KALIBRACIJE

startCalibration = function() {

    if (
        !cameraStream ||
        !video.videoWidth ||
        !video.videoHeight
    ) {
        calStatus.textContent =
            "Najprej vklopi kamero.";
        return;
    }

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    referenceImage = null;
    precisionPoints = [];

    precisionSource.width =
        video.videoWidth;

    precisionSource.height =
        video.videoHeight;

    precisionSourceContext.drawImage(
        video,
        0,
        0,
        precisionSource.width,
        precisionSource.height
    );

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    precisionCanvas.width =
        Math.min(900, video.videoWidth);

    precisionCanvas.height =
        Math.round(
            precisionCanvas.width *
            video.videoHeight /
            video.videoWidth
        );

    precisionX =
        precisionSource.width / 2;

    precisionY =
        precisionSource.height / 2;

    precisionZoom = 1;
    precisionActive = true;

    precisionZoomInput.value = 1;

    precisionPanel.hidden = false;

    video.style.display = "none";
    canvas.style.display = "none";

    calStatus.textContent =
        "Poteka natančna kalibracija.";

    updatePrecisionInstruction();
    drawPrecision();

    precisionPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
};


// OMEJITEV KOORDINAT

function clampPrecision(value, min, max) {
    return Math.max(
        min,
        Math.min(max, value)
    );
}


// RISANJE POVEČANE SLIKE

function drawPrecision() {

    if (!precisionActive) return;

    const w = precisionSource.width;
    const h = precisionSource.height;

    precisionX = clampPrecision(
        precisionX, 0, w - 1
    );

    precisionY = clampPrecision(
        precisionY, 0, h - 1
    );

    const cropWidth =
        w / precisionZoom;

    const cropHeight =
        h / precisionZoom;

    const cropX = clampPrecision(
        precisionX - cropWidth / 2,
        0,
        w - cropWidth
    );

    const cropY = clampPrecision(
        precisionY - cropHeight / 2,
        0,
        h - cropHeight
    );

    precisionView = {
        x: cropX,
        y: cropY,
        width: cropWidth,
        height: cropHeight
    };

    const cw = precisionCanvas.width;
    const ch = precisionCanvas.height;

    precisionContext.clearRect(
        0, 0, cw, ch
    );

    precisionContext.drawImage(
        precisionSource,
        cropX,
        cropY,
        cropWidth,
        cropHeight,
        0,
        0,
        cw,
        ch
    );

    // Prikaz že potrjenih točk

    precisionPoints.forEach((point, i) => {

        const px =
            (point.x - cropX) /
            cropWidth * cw;

        const py =
            (point.y - cropY) /
            cropHeight * ch;

        precisionContext.beginPath();

        precisionContext.arc(
            px, py, 7,
            0, Math.PI * 2
        );

        precisionContext.fillStyle =
            "#22c55e";

        precisionContext.fill();

        precisionContext.font =
            "bold 18px Arial";

        precisionContext.fillStyle =
            "#ffffff";

        precisionContext.fillText(
            String(i + 1),
            px + 10,
            py - 10
        );
    });

    // Položaj merilnega križca

    const crossX =
        (precisionX - cropX) /
        cropWidth * cw;

    const crossY =
        (precisionY - cropY) /
        cropHeight * ch;

    // Temna obroba križca

    precisionContext.beginPath();

    precisionContext.moveTo(crossX, 0);
    precisionContext.lineTo(crossX, ch);

    precisionContext.moveTo(0, crossY);
    precisionContext.lineTo(cw, crossY);

    precisionContext.strokeStyle =
        "#000000";

    precisionContext.lineWidth = 4;
    precisionContext.stroke();

    // Modri merilni križec

    precisionContext.strokeStyle =
        "#38bdf8";

    precisionContext.lineWidth = 1.5;
    precisionContext.stroke();

    precisionContext.beginPath();

    precisionContext.arc(
        crossX,
        crossY,
        9,
        0,
        Math.PI * 2
    );

    precisionContext.strokeStyle =
        "#ffffff";

    precisionContext.lineWidth = 2;
    precisionContext.stroke();

    document.getElementById(
        "zoomValue"
    ).textContent =
        precisionZoom + "×";

    document.getElementById(
        "precisionCoordinates"
    ).textContent =
        "X: " + Math.round(precisionX) +
        " | Y: " + Math.round(precisionY);
}


// IZBIRA MESTA S PRSTOM

precisionCanvas.addEventListener(
    "pointerdown",
    function(event) {

        if (!precisionActive) return;

        event.preventDefault();

        const rect =
            precisionCanvas.getBoundingClientRect();

        const relativeX =
            (event.clientX - rect.left) /
            rect.width;

        const relativeY =
            (event.clientY - rect.top) /
            rect.height;

        precisionX =
            precisionView.x +
            relativeX * precisionView.width;

        precisionY =
            precisionView.y +
            relativeY * precisionView.height;

        drawPrecision();
    }
);


// DIGITALNA POVEČAVA

function changePrecisionZoom(value) {

    if (!precisionActive) return;

    precisionZoom = Number(value);

    drawPrecision();
}

function resetPrecisionZoom() {

    precisionZoom = 1;
    precisionZoomInput.value = 1;

    drawPrecision();
}


// PREMIKANJE KRIŽCA

function movePrecision(dx, dy) {

    if (!precisionActive) return;

    const step = Number(
        document.getElementById(
            "precisionStep"
        ).value
    );

    precisionX += dx * step;
    precisionY += dy * step;

    drawPrecision();
}


// NAVODILA ZA POSAMEZNO TOČKO

function updatePrecisionInstruction() {

    const index = precisionPoints.length;

    precisionInstruction.textContent =
        (index + 1) + "/5 – " +
        precisionLabels[index];

    precisionConfirm.textContent =
        "Potrdi točko " +
        (index + 1) + "/5";
}


// POTRDITEV TOČKE

function confirmPrecisionPoint() {

    if (!precisionActive) return;

    if (
        !cameraStream ||
        video.videoWidth !== precisionSource.width ||
        video.videoHeight !== precisionSource.height
    ) {
        cancelPrecision();

        calStatus.textContent =
            "Kamera se je spremenila. Ponovi kalibracijo.";

        return;
    }

    precisionPoints.push({
        x: precisionX,
        y: precisionY
    });

    if (precisionPoints.length === 5) {

        calibrationPoints =
            precisionPoints.map(point => ({
                x: point.x,
                y: point.y
            }));

        precisionActive = false;
        precisionPanel.hidden = true;

        finishCalibration();

        return;
    }

    precisionZoom = 1;
    precisionZoomInput.value = 1;

    updatePrecisionInstruction();
    drawPrecision();
}


// VRNITEV NA PREJŠNJO TOČKO

function previousPrecisionPoint() {

    if (!precisionActive) return;

    if (precisionPoints.length === 0) {
        return;
    }

    const previous =
        precisionPoints.pop();

    precisionX = previous.x;
    precisionY = previous.y;

    precisionZoom = 5;
    precisionZoomInput.value = 5;

    updatePrecisionInstruction();
    drawPrecision();
}


// PREKLIC KALIBRACIJE

function cancelPrecision() {

    precisionActive = false;
    precisionPoints = [];

    precisionPanel.hidden = true;

    video.style.display = "block";
    canvas.style.display = "none";

    calStatus.textContent =
        "Natančna kalibracija preklicana.";
}


// PREKLIC OB MENJAVI TARČE

boardProfile.addEventListener(
    "change",
    function() {

        if (precisionActive) {
            cancelPrecision();
        }

        calStatus.textContent =
            "Naloži ali kalibriraj izbrano tarčo.";
    }
);


// PREKLIC OB IZKLOPU KAMERE
// ALI UPORABI DRUGE FUNKCIJE

document.addEventListener(
    "click",
    function(event) {

        if (!precisionActive) return;

        const button =
            event.target.closest("button");

        if (!button) return;

        const action =
            button.getAttribute("onclick") || "";

        const actions = [
            "stopCamera()",
            "startCamera()",
            "resetCalibration()",
            "loadCalibration()",
            "startScoreTest()",
            "captureReference()",
            "detectChanges()"
        ];

        if (actions.includes(action.trim())) {
            cancelPrecision();
        }
    },
    true
);
