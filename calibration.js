
let calibrationPoints = [];
let calibrationMatrix = null;
let calibrationFrame = null;
let calibrationMode = false;
let scoreTestMode = false;
let pendingScore = null;

const boardNumbers = [
    20, 1, 18, 4, 13,
    6, 10, 15, 2, 17,
    3, 19, 7, 16, 8,
    11, 14, 9, 12, 5
];

const calibrationInstructions = [
    "1/5: Pritisni na sredino Bullseye.",
    "2/5: Pritisni na zunanji rob D20.",
    "3/5: Pritisni na zunanji rob D6.",
    "4/5: Pritisni na zunanji rob D3.",
    "5/5: Pritisni na zunanji rob D11."
];

const calStatus =
    document.getElementById("calibrationStatus");

const scoreDisplay =
    document.getElementById("detectedScore");

const boardProfile =
    document.getElementById("boardProfile");

function calibrationKey() {
    return "mjDartsCalibration_" + boardProfile.value;
}

function startCalibration() {

    if (!cameraStream || !video.videoWidth) {
        calStatus.textContent =
            "Najprej vklopi kamero.";
        return;
    }

    calibrationPoints = [];
    calibrationMatrix = null;
    referenceImage = null;
    pendingScore = null;
    calibrationMode = true;
    scoreTestMode = false;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    context.drawImage(
        video, 0, 0,
        canvas.width, canvas.height
    );

    calibrationFrame = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    video.style.display = "none";
    canvas.style.display = "block";

    scoreDisplay.textContent = "–";

    calStatus.textContent =
        calibrationInstructions[0];

    canvas.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

canvas.addEventListener("pointerdown", function(event) {

    if (!calibrationMode && !scoreTestMode) return;

    event.preventDefault();

    const rect = canvas.getBoundingClientRect();

    const x = (event.clientX - rect.left) *
        canvas.width / rect.width;

    const y = (event.clientY - rect.top) *
        canvas.height / rect.height;

    if (calibrationMode) {

        calibrationPoints.push({ x, y });

        drawCalibrationPoints();

        if (calibrationPoints.length < 5) {

            calStatus.textContent =
                calibrationInstructions[
                    calibrationPoints.length
                ];

        } else {

            finishCalibration();

        }

    } else if (scoreTestMode) {

        calculateTestScore(x, y);

    }
});

function drawCalibrationPoints() {

    if (!calibrationFrame) return;

    context.putImageData(calibrationFrame, 0, 0);

    calibrationPoints.forEach((point, index) => {

        context.beginPath();

        context.arc(
            point.x, point.y,
            canvas.width * 0.008,
            0, Math.PI * 2
        );

        context.fillStyle = "#38bdf8";
        context.fill();

        context.strokeStyle = "#ffffff";
        context.lineWidth = 3;
        context.stroke();

        context.font =
            Math.round(canvas.width * 0.025) +
            "px Arial";

        context.fillStyle = "#ffffff";

        context.fillText(
            index + 1,
            point.x + 15,
            point.y - 15
        );
    });
}

function solveLinearSystem(matrix, values) {

    const n = values.length;

    const a = matrix.map((row, i) => [
        ...row, values[i]
    ]);

    for (let i = 0; i < n; i++) {

        let pivot = i;

        for (let j = i + 1; j < n; j++) {
            if (
                Math.abs(a[j][i]) >
                Math.abs(a[pivot][i])
            ) {
                pivot = j;
            }
        }

        [a[i], a[pivot]] = [a[pivot], a[i]];

        if (Math.abs(a[i][i]) < 1e-10) {
            throw new Error(
                "Neveljavne kalibracijske tocke."
            );
        }

        const divisor = a[i][i];

        for (let k = i; k <= n; k++) {
            a[i][k] /= divisor;
        }

        for (let j = 0; j < n; j++) {

            if (j === i) continue;

            const factor = a[j][i];

            for (let k = i; k <= n; k++) {
                a[j][k] -= factor * a[i][k];
            }
        }
    }

    return a.map(row => row[n]);
}

function createPerspectiveMatrix(source, target) {

    const matrix = [];
    const values = [];

    for (let i = 0; i < 4; i++) {

        const { x, y } = source[i];

        const u = target[i].x;
        const v = target[i].y;

        matrix.push([
            x, y, 1, 0, 0, 0,
            -u * x, -u * y
        ]);

        values.push(u);

        matrix.push([
            0, 0, 0, x, y, 1,
            -v * x, -v * y
        ]);

        values.push(v);
    }

    return solveLinearSystem(matrix, values);
}

function transformPoint(x, y) {

    if (!calibrationMatrix) return null;

    const h = calibrationMatrix;

    const denominator =
        h[6] * x + h[7] * y + 1;

    if (Math.abs(denominator) < 1e-10) {
        return null;
    }

    return {
        x: (h[0] * x + h[1] * y + h[2]) /
            denominator,

        y: (h[3] * x + h[4] * y + h[5]) /
            denominator
    };
}

function finishCalibration() {

    calibrationMode = false;

    try {

        const source = calibrationPoints.slice(1);

        const target = [
            { x: 0, y: -170 },
            { x: 170, y: 0 },
            { x: 0, y: 170 },
            { x: -170, y: 0 }
        ];

        calibrationMatrix =
            createPerspectiveMatrix(source, target);

        const center = transformPoint(
            calibrationPoints[0].x,
            calibrationPoints[0].y
        );

        if (
            !center ||
            Math.hypot(center.x, center.y) > 5
        ) {
            throw new Error(
                "Sredisce se ne ujema. Ponovi kalibracijo."
            );
        }

        localStorage.setItem(
            calibrationKey(),
            JSON.stringify({
                points: calibrationPoints,
                matrix: calibrationMatrix,
                width: canvas.width,
                height: canvas.height
            })
        );

        calStatus.textContent =
            "Kalibracija uspesna in shranjena.";

    } catch (error) {

        calibrationMatrix = null;

        calStatus.textContent = error.message;
    }

    video.style.display = "block";
    canvas.style.display = "none";
}

function loadCalibration() {

    if (!cameraStream || !video.videoWidth) {

        calStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    calibrationMatrix = null;
    referenceImage = null;
    pendingScore = null;
    calibrationMode = false;
    scoreTestMode = false;

    try {

        const saved = JSON.parse(
            localStorage.getItem(calibrationKey())
        );

        if (!saved) {

            calStatus.textContent =
                "Za to tarco se ni kalibracije.";

            return;
        }

        if (
            saved.width !== video.videoWidth ||
            saved.height !== video.videoHeight
        ) {

            calStatus.textContent =
                "Locljivost se je spremenila. Ponovi kalibracijo.";

            return;
        }

        calibrationPoints = saved.points;
        calibrationMatrix = saved.matrix;

        calStatus.textContent =
            "Kalibracija nalozena. Preveri polozaj kamere.";

    } catch (error) {

        calStatus.textContent =
            "Kalibracije ni bilo mogoce naloziti.";
    }
}

function resetCalibration() {

    localStorage.removeItem(calibrationKey());

    calibrationPoints = [];
    calibrationMatrix = null;
    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;
    referenceImage = null;

    video.style.display = "block";
    canvas.style.display = "none";

    scoreDisplay.textContent = "–";

    calStatus.textContent =
        "Kalibracija ponastavljena.";
}

function scoreFromPosition(x, y) {

    const point = transformPoint(x, y);

    if (!point) return null;

    const radius = Math.hypot(
        point.x, point.y
    );

    if (radius > 170) {

        return {
            number: 0,
            multiplier: 1,
            label: "MISS",
            value: 0
        };
    }

    if (radius <= 6.35) {

        return {
            number: 25,
            multiplier: 2,
            label: "BULL",
            value: 50
        };
    }

    if (radius <= 15.9) {

        return {
            number: 25,
            multiplier: 1,
            label: "25",
            value: 25
        };
    }

    let angle = Math.atan2(
        point.x, -point.y
    ) * 180 / Math.PI;

    angle = (angle + 360) % 360;

    const sector = Math.floor(
        (angle + 9) / 18
    ) % 20;

    const number = boardNumbers[sector];

    let mult = 1;

    if (radius >= 162) {

        mult = 2;

    } else if (
        radius >= 99 &&
        radius <= 107
    ) {

        mult = 3;
    }

    const label =
        mult === 3 ? "T" + number :
        mult === 2 ? "D" + number :
        String(number);

    return {
        number: number,
        multiplier: mult,
        label: label,
        value: number * mult
    };
}

function startScoreTest() {

    if (!cameraStream || !video.videoWidth) {

        calStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    if (!calibrationMatrix) {

        calStatus.textContent =
            "Najprej kalibriraj tarco.";

        return;
    }

    calibrationMode = false;
    scoreTestMode = true;
    pendingScore = null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    context.drawImage(
        video, 0, 0,
        canvas.width, canvas.height
    );

    calibrationFrame = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    video.style.display = "none";
    canvas.style.display = "block";

    calStatus.textContent =
        "Pritisni na poljubno polje tarce.";

    canvas.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function calculateTestScore(x, y) {

    pendingScore = scoreFromPosition(x, y);

    if (!pendingScore) return;

    scoreDisplay.textContent =
        pendingScore.label + " = " +
        pendingScore.value;

    context.putImageData(
        calibrationFrame, 0, 0
    );

    context.beginPath();

    context.arc(
        x, y,
        canvas.width * 0.009,
        0, Math.PI * 2
    );

    context.strokeStyle = "#22ff66";
    context.lineWidth = 4;
    context.stroke();

    calStatus.textContent =
        "Zaznano polje: " + pendingScore.label;
}

function confirmDetectedScore() {

    if (!pendingScore) {

        calStatus.textContent =
            "Najprej izberi zadetek.";

        return;
    }

    if (gameOver || bust || darts.length >= 3) {

        calStatus.textContent =
            "Trenutno ni mogoce dodati meta.";

        return;
    }

    addDart(
        pendingScore.number,
        pendingScore.multiplier
    );

    pendingScore = null;
    scoreTestMode = false;

    video.style.display = "block";
    canvas.style.display = "none";

    calStatus.textContent =
        "Zadetek dodan v rezultat.";
}

boardProfile.addEventListener("change", function() {

    calibrationMatrix = null;
    calibrationPoints = [];
    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;
    referenceImage = null;

    video.style.display = "block";
    canvas.style.display = "none";

    scoreDisplay.textContent = "–";

    calStatus.textContent =
        "Nalozi ali kalibriraj izbrano tarco.";
});
