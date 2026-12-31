from flask import Flask, render_template, request, jsonify
import cv2
import numpy as np
import joblib
import os
from werkzeug.utils import secure_filename

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__)
# Batas 4 MB agar aman di bawah limit payload 4.5 MB Vercel Serverless Function
app.config['MAX_CONTENT_LENGTH'] = 4 * 1024 * 1024
ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}

# Load model dan PCA menggunakan path absolut
model = joblib.load(os.path.join(BASE_DIR, 'models', 'knn_tuned_model_0.80.pkl'))
pca = joblib.load(os.path.join(BASE_DIR, 'models', 'pca_transformer.pkl'))

# Label ekspresi sesuai urutan saat training
label_map = {
    0: "neutral",
    1: "angry",
    2: "sad",
    3: "happy"
}

# Load face detector dari OpenCV (fallback ke file lokal jika perlu)
cascade_path = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
face_cascade = cv2.CascadeClassifier(cascade_path)
if face_cascade.empty():
    fallback_cascade = os.path.join(BASE_DIR, 'haarcascade_frontalface_default.xml')
    face_cascade = cv2.CascadeClassifier(fallback_cascade)
if face_cascade.empty():
    print("❌ Gagal load haarcascade_frontalface_default.xml")

# Fungsi utama prediksi
def predict_expression(image):
    if image is None:
        return "Gambar tidak valid"

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(gray, 1.3, 5)

    if len(faces) == 0:
        return "No face detected"

    # Ambil wajah pertama yang terdeteksi
    x, y, w, h = faces[0]
    roi = gray[y:y+h, x:x+w]

    # Resize ke 56x56 seperti saat training
    roi_resized = cv2.resize(roi, (56, 56))

    # Normalisasi pixel (0-255 menjadi 0-1)
    roi_normalized = roi_resized.astype('float32') / 255.0

    # Flatten dan transformasi PCA
    roi_flat = roi_normalized.flatten().reshape(1, -1)
    roi_pca = pca.transform(roi_flat)

    # Prediksi menggunakan model
    prediction = model.predict(roi_pca)

    # Ambil nama ekspresi dari mapping
    expression_label = int(prediction[0])
    expression_name = label_map.get(expression_label, "Tidak Diketahui")

    return expression_name

# Route utama (form upload)
@app.route('/')
def index():
    return render_template('index.html')

@app.errorhandler(413)
def file_too_large(_error):
    return jsonify({'expression': 'Ukuran gambar maksimal 4 MB'}), 413

# Endpoint upload gambar dan prediksi
@app.route('/upload', methods=['POST'])
def upload():
    file = request.files.get('file')
    if file is None or file.filename == '':
        return jsonify({'expression': 'Pilih gambar terlebih dahulu'}), 400

    filename = secure_filename(file.filename)
    extension = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''
    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({'expression': 'Format gambar tidak didukung'}), 400

    # Baca gambar langsung di memori (filesystem Vercel bersifat read-only)
    file_bytes = np.frombuffer(file.read(), np.uint8)
    if file_bytes.size == 0:
        return jsonify({'expression': 'Gambar tidak valid'}), 400

    image = cv2.imdecode(file_bytes, cv2.IMREAD_COLOR)
    result = predict_expression(image)

    return jsonify({'expression': result})

# Jalankan server
if __name__ == '__main__':
    app.run(debug=True)
