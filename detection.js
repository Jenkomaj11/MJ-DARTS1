
let referenceImage = null;

const context = canvas.getContext("2d", {
    willReadFrequently: true
});

const detectionStatus =
    document.getElementById("detectionStatus");

function captureReference() {

    if (!cameraStream || !video.videoWidth) {

        detectionStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    if (!calibrationMatrix) {

        detectionStatus.textContent =
            "Najprej kalibriraj tarco.";

        return;
    }

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    context.drawImage(
        video, 0, 0,
        canvas.width, canvas.height
    );

    referenceImage = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    canvas.style.display = "none";
    video.style.display = "block";

    detectionStatus.textContent =
        "Prazna tarca uspesno zajeta.";
}

function detectChanges() {

    if (!cameraStream || !video.videoWidth) {

        detectionStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    if (!referenceImage || !calibrationMatrix) {

        detectionStatus.textContent =
            "Kalibriraj in zajemi prazno tarco.";

        return;
    }

    if (
        referenceImage.width !== video.videoWidth ||
        referenceImage.height !== video.videoHeight
    ) {

        referenceImage = null;
        calibrationMatrix = null;

        detectionStatus.textContent =
            "Ponovno kalibriraj tarco.";

        return;
    }

    calibrationMode = false;
    scoreTestMode = false;
    pendingScore = null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    context.drawImage(
        video, 0, 0,
        canvas.width, canvas.height
    );

    const currentImage = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    let changedPixels = 0;
    let boardPixels = 0;

    const width = canvas.width;
    const height = canvas.height;

    for (let y = 0; y < height; y++) {

        for (let x = 0; x < width; x++) {

            const position = transformPoint(x, y);

            if (!position) continue;

            const radius = Math.hypot(
                position.x, position.y
            );

            if (radius > 170) continue;

            boardPixels++;

            const i = (y * width + x) * 4;

            const difference = (
                Math.abs(
                    currentImage.data[i] -
                    referenceImage.data[i]
                ) +
                Math.abs(
                    currentImage.data[i + 1] -
                    referenceImage.data[i + 1]
                ) +
                Math.abs(
                    currentImage.data[i + 2] -
                    referenceImage.data[i + 2]
                )
            ) / 3;

            if (difference > 45) {

                changedPixels++;

                currentImage.data[i] = 0;
                currentImage.data[i + 1] = 255;
                currentImage.data[i + 2] = 0;
            }
        }
    }

    if (boardPixels === 0) {

        detectionStatus.textContent =
            "Napacna kalibracija.";

        return;
    }

    const percentage =
        changedPixels / boardPixels * 100;

    context.putImageData(currentImage, 0, 0);

    canvas.style.display = "block";
    video.style.display = "none";

    if (percentage > 8) {

        detectionStatus.textContent =
            "OPOZORILO: Mozni premik kamere ali sprememba svetlobe. " +
            percentage.toFixed(2) + " %";

        return;
    }

    if (percentage < 0.05) {

        detectionStatus.textContent =
            "Ni dovolj zaznanih sprememb.";

        return;
    }

    detectionStatus.textContent =
        "Zaznana sprememba: " +
        changedPixels + " pikslov (" +
        percentage.toFixed(2) + " %).";
}
