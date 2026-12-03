# Local ONNX Model Setup & Licensing

ATTENDX performs **100% local, offline face detection and recognition** using open-source ONNX models from the official [OpenCV Zoo](https://github.com/opencv/opencv_zoo). No external cloud APIs or paid inference services are used.

## Included Model Specifications

### 1. Face Detection — YuNet (`face_detection_yunet_2023mar.onnx`)
- **Source:** `opencv/opencv_zoo/models/face_detection_yunet`
- **License:** MIT License
- **Size:** ~230 KB
- **Purpose:** Detects faces and 5 facial landmarks (left eye, right eye, nose tip, left/right mouth corners) used to geometrically align faces prior to feature extraction.
- **Commercial / School Use:** Permitted under the MIT License with copyright notice retention.

### 2. Face Recognition — SFace (`face_recognition_sface_2021dec.onnx`)
- **Source:** `opencv/opencv_zoo/models/face_recognition_sface`
- **License:** Apache License 2.0
- **Size:** ~37 MB
- **Architecture:** MobileFaceNet-based embedding extractor outputting a 128-dimensional L2-normalized vector.
- **Runtime:** Executed locally via `onnxruntime` (CPU execution provider on laptop/mini-PC/Raspberry Pi).
- **Commercial / School Use:** Permitted under the Apache-2.0 License.
- **Note on Training Data & Fairness:** SFace is a lightweight classroom-suitable embedding model. As with all biometric models, recognition thresholds must be calibrated locally, failed recognitions must never penalize students, and non-biometric (Manual / QR) alternatives are always available.

## Setup Instructions

Run from `d:\attendx\backend`:

```powershell
.\.venv\Scripts\python.exe models\download_models.py
```

After downloading once, ATTENDX operates **completely offline** without internet access.
