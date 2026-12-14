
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

    detectionStatus.textContent =
        "Prazna tarča uspešno zajeta.";
}

function detectChanges() {

    if (!cameraStream || !video.videoWidth) {

        detectionStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    if (!referenceImage) {

        detectionStatus.textContent =
            "Najprej zajemi prazno tarčo.";

        return;
    }

    if (
        canvas.width !== video.videoWidth ||
        canvas.height !== video.videoHeight
    ) {

        referenceImage = null;

        detectionStatus.textContent =
            "Ponovno zajemi prazno tarčo.";

        return;
    }

    context.drawImage(
        video, 0, 0,
        canvas.width, canvas.height
    );

    const currentImage = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    let changedPixels = 0;

    for (
        let i = 0;
        i < currentImage.data.length;
        i += 4
    ) {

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

    context.putImageData(currentImage, 0, 0);

    canvas.style.display = "block";

    const percentage = (
        changedPixels /
        (canvas.width * canvas.height) * 100
    ).toFixed(2);

    detectionStatus.textContent =
        "Spremenjenih pikslov: " +
        changedPixels +
        " (" + percentage + " %)";
}
