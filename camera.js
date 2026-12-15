
let cameraStream = null;

const video = document.getElementById("cameraVideo");
const canvas = document.getElementById("cameraCanvas");
const cameraStatus = document.getElementById("cameraStatus");

async function startCamera() {

    if (cameraStream) return;

    try {

        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error(
                "Za dostop do kamere potrebuješ HTTPS ali localhost."
            );
        }

        cameraStream = await navigator.mediaDevices.getUserMedia({

            video: {
                facingMode: {
                    ideal: "environment"
                },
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
            },
            audio: false
        });
        video.srcObject = cameraStream;

        await video.play();

        cameraStatus.textContent = "🟢 Kamera povezana";
        cameraStatus.style.color = "#22c55e";

        document.getElementById("detectionStatus").textContent =
            "Kamera pripravljena na zajem tarče.";

    } catch (error) {

        stopCamera();

        cameraStatus.textContent =
            "Napaka: " + error.message;

        cameraStatus.style.color = "#ef4444";

        console.error(error);
    }
}

function stopCamera() {

    if (cameraStream) {

        cameraStream.getTracks().forEach(track => {
            track.stop();
        });

        cameraStream = null;
    }

    video.srcObject = null;

    cameraStatus.textContent = "🔴 Kamera izklopljena";
    cameraStatus.style.color = "#ef4444";
}
