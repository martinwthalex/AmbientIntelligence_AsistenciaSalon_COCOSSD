# Living-room assistant with COCO-SSD

**[Live demo](https://martinwthalex.github.io/AmbientIntelligence_AsistenciaSalon_COCOSSD/)** · [Versión en español](README.es.md)

An ambient-intelligence prototype that watches a living room through the webcam and gives discreet reminders. Object detection runs **entirely in the browser** with [TensorFlow.js](https://www.tensorflow.org/js) and the pre-trained **COCO-SSD** model. No video leaves your machine.

<!-- Add a screenshot or GIF here: docs/demo.gif -->

## What it does

| Reminder | Rule |
|---|---|
| **Where's the remote?** | Remembers the remote's last confirmed position. If a person is present and the remote has been missing for over 60 s, it says *"last seen X minutes ago"* and draws a dashed box where it was. |
| **Drink near the laptop** | Warns when a cup, wine glass or bottle overlaps the laptop's box expanded by 25%. The margin scales with the laptop, so it works near or far from the camera. |
| **Pet on the couch** (extra) | Warns when at least 50% of a dog's or cat's box falls inside the couch's box. It uses area overlap instead of IoU, because a pet is much smaller than a couch. |

## How it works

```
webcam ──► tf.data.webcam ──► COCO-SSD detect() ──► class filter + thresholds ──► temporal rules ──► canvas overlay + alerts
                                (lite_mobilenet_v2)    19 living-room classes       k-of-n windows
```

- **Class filter.** COCO-SSD knows 80 classes; only 19 that belong in a living room are kept (person, remote, tv, couch, laptop, cup, bottle, dog, cat…).
- **Thresholds.** A detection is shown at score ≥ 0.66. The remote is small and usually scores low, so it only needs ≥ 0.40. False positives are handled by temporal filtering.
- **Temporal filtering.** The remote is confirmed when it appears in **3 of the last 10 frames**, and declared lost after **30 frames** in a row without it. Alerts need **3 of the last 5 frames**, so they don't flicker.
- **Remote vs. phone.** When a `remote` box and a `cell phone` box overlap with IoU > 0.5, only the higher-scoring one is kept.
- **Memory hygiene.** Every frame tensor is disposed. `tf.memory().numTensors` stays flat and is shown on screen.

The rules live in [`logic.js`](logic.js), kept apart from the DOM and TensorFlow.js. That means they can be tested without a camera: **21 unit tests** run with `npm test` on Node's built-in runner.

## Backend performance

Median `detect()` on a 600×399 image (laptop with integrated GPU):

| Backend | `detect()` | Inference-only FPS |
|---|---|---|
| WebGPU | ~45 ms | ~22 |
| WebGL | ~46 ms | ~22 |
| WASM | ~154 ms | ~6.5 |
| CPU | ~5 800 ms | ~0.2 |

Choose a backend with a URL parameter: `?backend=webgpu`, `webgl`, `wasm` or `cpu`. Below the video, the page shows the active backend, FPS, `detect()` time and tensor count.

## Run locally

The webcam only works in a secure context, so serve the folder on `localhost`:

```bash
python -m http.server 5500
# open http://localhost:5500 and click "Activar webcam"
```

Run the tests (Node 18+):

```bash
npm test
```

## Known limitations

- **2D camera, no depth.** A cup *in front of* the laptop counts the same as one next to it.
- **Partly hidden people** can score below the threshold, so they may not count as "someone present".
- **Background tabs** are throttled by the browser, which slows detection a lot.

## Ideas for improvement

Track boxes from frame to frame with IoU matching. Use the heavier `mobilenet_v2` base or a newer detector. Fine-tune on photos of a real living room, especially for the remote. Let the user draw the zones. Persist the remote's last position in `localStorage`.

## Tech

TensorFlow.js 4.22 · COCO-SSD 2.2.3 · vanilla JS (ES modules) · Canvas 2D · Node test runner

---

Built for the *Ambient Intelligence* course of the MSc in Applied Artificial Intelligence (UC3M), 2026. [MIT License](LICENSE).
