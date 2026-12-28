# face-marks.onnx

Where the 478 points of a face are, from a 256 by 256 square with one face in
it. Read by `container/facemap.py`, for Face Lock (decision 114).

**Whose it is.** MediaPipe's Face Mesh / Face Landmarker, by Google, under the
Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0). It is
`face_landmarks_detector.tflite` out of
`https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
(sha256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`).

**What was changed.** Only the format: turned to ONNX with
`python -m tf2onnx.convert --opset 17 --tflite face_landmarks_detector.tflite --output face-marks.onnx`
(tf2onnx 1.18, 27 December 2026). On the same picture the two answer the same
to within 0.0002 of a pixel. sha256
`3589b6ed68c48fd3243dc7d7ace764d33f091b1ab6926e41b049221dfd8ef3ca`.

**Why it is in the repository.** The format it comes in needs a second
machine-learning library in the image to read it, half a gigabyte of it, for
one five-megabyte file; and it is published in no other.
