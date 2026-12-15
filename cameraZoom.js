
// ==========================================
// MJ DARTS V4.1.3 - CAMERA ZOOM HD
// ==========================================

let cameraZoom = 1;
let hardwareZoom = 1;
let zoomRevision = 0;
let zoomRequest = 0;

const zoomPreview =
    document.getElementById("zoomPreview");

const zoomContext =
    zoomPreview.getContext("2d");

const zoomStatus =
    document.getElementById("cameraZoomStatus");

const zoomResolution =
    document.getElementById("cameraResolution");


// ==========================================
// PRIDOBIVANJE KAMERE
// ==========================================

function getZoomTrack() {

    const stream = video.srcObject;

    if (!stream) return null;

    return stream.getVideoTracks()[0] || null;
}


// ==========================================
// RAZVELJAVITEV STARE KALIBRACIJE
// ==========================================

function invalidateZoomCalibration() {

    zoomRevision++;

    if (
        typeof stopSmartDetection === "function"
    ) {
        stopSmartDetection();
    }

    if (
        typeof autoScanActive !== "undefined" &&
        autoScanActive
    ) {
        cancelAutoScan();
    }

    if (
        typeof cancelPrecision === "function" &&
        typeof precisionActive !== "undefined" &&
        precisionActive
    ) {
        cancelPrecision();
    }

    calibrationMode = false;
    scoreTestMode = false;

    pendingScore = null;
    referenceImage = null;

    if (
        typeof calibrationMatrix !== "undefined"
    ) {
        calibrationMatrix = null;
    }

    const status =
        document.getElementById(
            "calibrationStatus"
        );

    if (status) {

        status.textContent =
            "Povečava spremenjena. " +
            "Ponovno kalibriraj tarčo.";
    }
}


// ==========================================
// AKTIVIRANJE HD KAMERE
// ==========================================

async function enableHDCamera() {

    const track = getZoomTrack();

    if (!track) {

        zoomStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    invalidateZoomCalibration();

    zoomStatus.textContent =
        "Nastavljam višjo ločljivost...";

    try {

        await track.applyConstraints({

            width: {
                ideal: 3840
            },

            height: {
                ideal: 2160
            },

            frameRate: {
                ideal: 30,
                max: 30
            }

        });

        const settings =
            track.getSettings();

        hardwareZoom =
            Number(settings.zoom) || 1;

        await setCameraZoom(cameraZoom);

        zoomStatus.textContent =
            "HD nastavitev zaključena. " +
            "Ponovno skeniraj tarčo.";

    } catch (error) {

        zoomStatus.textContent =
            "HD nastavitev ni uspela. " +
            "Uporabljam trenutno ločljivost.";

        console.error(error);
    }

    updateCameraResolution();
}


// ==========================================
// PRIKAZ LOČLJIVOSTI
// ==========================================

function updateCameraResolution() {

    if (
        !getZoomTrack() ||
        !video.videoWidth
    ) {

        zoomResolution.textContent =
            "Kamera še ni aktivna.";

        return;
    }

    zoomResolution.textContent =
        "Ločljivost: " +
        video.videoWidth +
        " × " +
        video.videoHeight +
        " px";
}


// ==========================================
// NASTAVLJANJE POVEČAVE
// ==========================================

async function setCameraZoom(value) {

    const track = getZoomTrack();

    if (!track) {

        zoomStatus.textContent =
            "Najprej vklopi kamero.";

        return;
    }

    const requested = Math.max(
        1,
        Math.min(5, Number(value))
    );

    const request = ++zoomRequest;

    cameraZoom = requested;

    document.getElementById(
        "cameraZoomRange"
    ).value = cameraZoom;

    document.getElementById(
        "cameraZoomValue"
    ).textContent =
        cameraZoom.toFixed(1) + "×";

    invalidateZoomCalibration();

    const capabilities =
        typeof track.getCapabilities === "function"
        ? track.getCapabilities()
        : {};

    if (capabilities.zoom) {

        try {

            const limits = capabilities.zoom;

            const target = Math.max(
                limits.min,
                Math.min(
                    limits.max,
                    requested
                )
            );

            await track.applyConstraints({

                advanced: [
                    { zoom: target }
                ]

            });

        } catch (error) {

            console.warn(
                "Strojna povečava ni na voljo.",
                error
            );
        }
    }

    if (request !== zoomRequest) return;

    hardwareZoom =
        Number(track.getSettings().zoom) || 1;

    const digitalZoom = Math.max(
        1,
        cameraZoom / hardwareZoom
    );

    zoomStatus.textContent =
        "Povečava: " +
        cameraZoom.toFixed(1) +
        "× | Kamera: " +
        hardwareZoom.toFixed(1) +
        "× | Digitalno: " +
        digitalZoom.toFixed(1) +
        "×";

    updateCameraResolution();
}


// ==========================================
// IZRAČUN POVEČANEGA OBMOČJA
// ==========================================

function getCameraCrop() {

    const w = video.videoWidth;
    const h = video.videoHeight;

    const digitalZoom = Math.max(
        1,
        cameraZoom / hardwareZoom
    );

    const cropWidth =
        w / digitalZoom;

    const cropHeight =
        h / digitalZoom;

    return {

        x: (w - cropWidth) / 2,

        y: (h - cropHeight) / 2,

        width: cropWidth,

        height: cropHeight

    };
}


// ==========================================
// PREDOGLED POVEČANE SLIKE
// ==========================================

function updateZoomPreview() {

    const track = getZoomTrack();

    if (
        !track ||
        track.readyState !== "live" ||
        video.readyState < 2 ||
        !video.videoWidth
    ) {

        zoomPreview.hidden = true;

        updateCameraResolution();

        return;
    }

    const crop = getCameraCrop();

    const width = Math.min(
        640,
        Math.round(crop.width)
    );

    const height = Math.round(
        width * crop.height / crop.width
    );

    if (
        zoomPreview.width !== width ||
        zoomPreview.height !== height
    ) {

        zoomPreview.width = width;
        zoomPreview.height = height;
    }

    zoomContext.drawImage(

        video,

        crop.x,
        crop.y,
        crop.width,
        crop.height,

        0,
        0,
        width,
        height

    );

    zoomPreview.hidden = false;

    updateCameraResolution();
}


// ==========================================
// SPREMLJANJE KAMERE
// ==========================================

setInterval(
    updateZoomPreview,
    150
);

video.addEventListener(
    "loadedmetadata",
    function() {

        const track = getZoomTrack();

        hardwareZoom = track
            ? Number(
                track.getSettings().zoom
            ) || 1
            : 1;

        updateCameraResolution();
    }
);
