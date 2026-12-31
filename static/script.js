const imageUpload = document.getElementById("imageUpload");
const previewImage = document.getElementById("previewImage");
const dropzone = document.getElementById("dropzone");
const dropzoneEmpty = document.getElementById("dropzoneEmpty");
const uploadButton = document.getElementById("uploadButton");
const uploadResult = document.getElementById("uploadResult");
const uploadResultCard = document.getElementById("uploadResultCard");

const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const cameraToggle = document.getElementById("cameraToggle");
const cameraToggleText = document.getElementById("cameraToggleText");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const cameraStatus = document.getElementById("cameraStatus");
const webcamResult = document.getElementById("webcamResult");
const webcamResultCard = document.getElementById("webcamResultCard");
const toast = document.getElementById("toast");

let cameraStream = null;
let cameraInterval = null;
let isSendingFrame = false;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3500);
}

function setResult(element, card, text) {
  element.textContent = text;
  card.classList.remove("pulse");
  void card.offsetWidth;
  card.classList.add("pulse");
}

function previewFile(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showToast("Format gambar harus JPEG, PNG, atau WEBP.");
    imageUpload.value = "";
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    showToast("Ukuran gambar maksimal 4 MB.");
    imageUpload.value = "";
    return;
  }

  previewImage.src = URL.createObjectURL(file);
  previewImage.onload = () => URL.revokeObjectURL(previewImage.src);
  previewImage.classList.add("visible");
  dropzoneEmpty.classList.add("hidden");
  uploadButton.disabled = false;
  setResult(uploadResult, uploadResultCard, "Siap dideteksi");
}

imageUpload.addEventListener("change", () => previewFile(imageUpload.files[0]));

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
});

dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  const file = event.dataTransfer.files[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  imageUpload.files = transfer.files;
  previewFile(file);
});

uploadButton.addEventListener("click", async () => {
  const file = imageUpload.files[0];
  if (!file) return;

  uploadButton.disabled = true;
  uploadButton.classList.add("loading");
  setResult(uploadResult, uploadResultCard, "Menganalisis...");

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch("/upload", { method: "POST", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.expression || "Gagal memproses gambar");
    setResult(uploadResult, uploadResultCard, data.expression);
  } catch (error) {
    setResult(uploadResult, uploadResultCard, "Gagal mendeteksi");
    showToast(error.message);
  } finally {
    uploadButton.disabled = false;
    uploadButton.classList.remove("loading");
  }
});

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Kamera tidak didukung oleh browser ini.");
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    video.srcObject = cameraStream;
    await video.play();

    cameraPlaceholder.hidden = true;
    video.classList.add("active");
    cameraStatus.hidden = false;
    cameraToggle.classList.add("active");
    cameraToggleText.textContent = "Matikan";
    setResult(webcamResult, webcamResultCard, "Menunggu deteksi");

    cameraInterval = window.setInterval(sendFrameToServer, 1000);
  } catch (error) {
    showToast(error.name === "NotAllowedError"
      ? "Akses kamera ditolak. Izinkan kamera di pengaturan browser."
      : "Kamera tidak dapat diakses.");
  }
}

function stopCamera() {
  if (cameraInterval) window.clearInterval(cameraInterval);
  cameraInterval = null;
  if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  video.srcObject = null;

  video.classList.remove("active");
  cameraPlaceholder.hidden = false;
  cameraStatus.hidden = true;
  cameraToggle.classList.remove("active");
  cameraToggleText.textContent = "Aktifkan";
  setResult(webcamResult, webcamResultCard, "Menunggu kamera");
}

cameraToggle.addEventListener("click", () => {
  if (cameraStream) stopCamera();
  else startCamera();
});

function sendFrameToServer() {
  if (isSendingFrame || video.readyState < 2) return;
  isSendingFrame = true;

  const context = canvas.getContext("2d");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob(async (blob) => {
    if (!blob) {
      isSendingFrame = false;
      return;
    }

    const formData = new FormData();
    formData.append("file", blob, "frame.jpg");
    try {
      const response = await fetch("/upload", { method: "POST", body: formData });
      const data = await response.json();
      if (response.ok) setResult(webcamResult, webcamResultCard, data.expression);
    } catch (error) {
      setResult(webcamResult, webcamResultCard, "Tidak dapat mendeteksi");
    } finally {
      isSendingFrame = false;
    }
  }, "image/jpeg", 0.9);
}
