# Asistencia en el salón con COCO-SSD — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app que detecta objetos de salón en la webcam con COCO-SSD y genera tres recordatorios (mando perdido, bebida cerca del portátil, mascota en el sofá).

**Architecture:** Boilerplate del curso (`index.html`, `index.js` módulo, `style.css`) + flujo del Tutorial 2. Las reglas viven en `logic.js` (funciones puras y clases sin DOM ni TF), probadas con `node --test`. `index.js` solo hace E/S: webcam, bucle, dibujo en canvas, avisos y métricas.

**Tech Stack:** TensorFlow.js 4.22.0 (CDN), backends WebGPU/WASM 4.22.0, COCO-SSD 2.2.3 (CDN), JS ES modules, Node 24 `node:test` para pruebas.

**Spec:** `docs/superpowers/specs/2026-11-11-asistencia-salon-design.md`

## Global Constraints

- TF.js `4.22.0` fijado en todas las URLs; COCO-SSD `@tensorflow-models/coco-ssd@2.2.3`.
- Sin dependencias npm ni build: los tests usan solo `node:test` y `node:assert`.
- `bbox` siempre `[x, y, width, height]` (formato de COCO-SSD).
- Umbrales: petición `0.3`, mostrar `0.66`, mando `0.40`; conflicto mando/móvil IoU `> 0.5`.
- Mando: k=`3`, n=`10`, perdido tras `30` fotogramas, aviso tras `60000` ms con persona presente.
- Bebida: margen `0.25`, estabilidad 3 de 5. Mascota: fracción `0.5`, estabilidad 3 de 5.
- Textos exactos: `El mando se vio por última vez hace X minutos`, `Cuidado: tienes una bebida muy cerca del portátil.`, `Tu perro está subido al sofá.` / `Tu gato está subido al sofá.`

## Review Focus

- Mando nunca visto desde que arranca la app → no hay aviso (no hay "última vez"). Test en Task 2.
- Mando perdido > 60 s pero sin persona → sin aviso; aparece en cuanto entra una persona. Test en Task 2.
- El mando reaparece y se confirma → el aviso desaparece inmediatamente. Test en Task 2.
- Varias bebidas o varios portátiles → basta con un par que cumpla. Test en Task 3.
- Score exactamente igual al umbral → cuenta (comparación `>=`). Test en Task 1.

---

### Task 1: Geometría y filtrado (`logic.js`)

**Files:** Create `logic.js`, `tests/logic.test.js`, `package.json` (solo `{"type":"module","scripts":{"test":"node --test tests/"}}`)

**Interfaces — Produces:**
- `LIVING_ROOM_CLASSES: Set<string>` (19 clases del spec)
- `THRESHOLDS = { request: 0.3, display: 0.66, remote: 0.4 }`
- `intersectionArea(a: bbox, b: bbox): number`
- `iou(a: bbox, b: bbox): number`
- `expandBox(box: bbox, ratio: number): bbox` (amplía `ratio*w` a cada lado en x y `ratio*h` en y)
- `boxesIntersect(a: bbox, b: bbox): boolean` (área de intersección > 0)
- `filterLivingRoom(preds): preds` — clase en el set y `score >= display`, salvo `remote` con `score >= remote`
- `resolveRemotePhoneConflicts(preds): preds` — para cada par remote/cell phone con IoU > 0.5 elimina el de menor score

- [ ] Tests: IoU de cajas idénticas = 1, disjuntas = 0; `expandBox([10,10,100,50],0.25)` → `[-15,-2.5,150,75]`; filtro descarta `car`, conserva `remote` 0.40 y descarta `remote` 0.39, conserva `tv` 0.66 y descarta `tv` 0.65; conflicto remote 0.5 / cell phone 0.7 solapados → solo queda cell phone; no solapados → quedan ambos.
- [ ] Ejecutar `npm test` → FAIL; implementar; `npm test` → PASS.
- [ ] Commit `feat: geometría y filtro de clases del salón`.

### Task 2: Ventana k-de-n y rastreador del mando

**Files:** Modify `logic.js`, `tests/logic.test.js`

**Interfaces — Produces:**
- `class SlidingWindow(n)`: `push(value: boolean)`, `count(): number`, `atLeast(k): boolean`
- `class RemoteTracker({ k=3, n=10, lostAfterFrames=30, alertAfterMs=60000 })`:
  `update(preds, now: number): { confirmed: boolean, lost: boolean, lastBox: bbox|null, lastSeenAt: number|null, alert: { minutes: number, box: bbox } | null }`
  - `preds` ya filtradas. Presencia de mando: alguna `remote`. Persona: alguna `person` con `score >= 0.66`.
  - Si la ventana confirma y hay mando en este fotograma → `lastBox` = caja del mando de mayor score, `lastSeenAt = now`, `missed = 0`.
  - `lost = lastBox !== null && missed >= lostAfterFrames`.
  - `alert` solo si `lost && persona && now - lastSeenAt > alertAfterMs`; `minutes = max(1, floor((now-lastSeenAt)/60000))`.
- `formatRemoteMessage(minutes): string` → `El mando se vio por última vez hace X minutos` (X = minutes).

- [ ] Tests: `SlidingWindow(10)` con 3 `true` → `atLeast(3)`; olvida valores antiguos al pasar de n. RemoteTracker: 2 detecciones en 10 fotogramas → no confirmado; 3 → confirmado con `lastBox`; 29 fotogramas sin mando → no perdido, 30 → perdido; perdido + persona + 61 s → alert con `minutes = 1` y la caja; 125 s → `minutes = 2`; perdido + sin persona + 120 s → `alert = null`; nunca visto + persona + 120 s → `alert = null`; tras alerta, 3 detecciones nuevas → `alert = null`, `lost = false`.
- [ ] FAIL → implementar → PASS. Commit `feat: rastreador del mando con ventana k-de-n`.

### Task 3: Reglas bebida–portátil y mascota–sofá

**Files:** Modify `logic.js`, `tests/logic.test.js`

**Interfaces — Produces:**
- `DRINK_CLASSES = ["cup","wine glass","bottle"]`, `PET_CLASSES = ["dog","cat"]`
- `drinkNearLaptop(preds, margin = 0.25): boolean` — algún par bebida/laptop con `boxesIntersect(drink, expandBox(laptop, margin))`
- `petOnCouch(preds, minFraction = 0.5): "dog"|"cat"|null` — primera mascota con `intersectionArea(pet, couch) / area(pet) >= minFraction` para algún sofá
- `class DebouncedRule({ k=3, n=5 })`: `update(active: boolean): boolean` (usa `SlidingWindow`)
- `PET_MESSAGES = { dog: "Tu perro está subido al sofá.", cat: "Tu gato está subido al sofá." }`, `DRINK_MESSAGE`

- [ ] Tests: taza dentro del portátil → true; taza a 0.2·w a la derecha → true; a 0.3·w → false; dos bebidas, solo una cerca → true; sin portátil → false. Perro 60 % dentro del sofá → `"dog"`; 40 % → null; gato totalmente dentro → `"cat"`. `DebouncedRule` true,false,true,false,true → true en el 5º; true,true → false.
- [ ] FAIL → implementar → PASS. Commit `feat: reglas bebida-portátil y mascota-sofá`.

### Task 4: Interfaz y bucle de detección

**Files:** Create `index.html`, `style.css`, `index.js` (desde el boilerplate)

**Interfaces — Consumes:** todo lo exportado por `logic.js`.

- `index.html`: boilerplate + `<script src=".../coco-ssd@2.2.3">` descomentado; `#status`, `#outputMessage`, botón `#btnEnableWebcam` (disabled), `#liveView` con `<video id="webcam" autoplay muted playsinline width="640" height="480">` y `<canvas id="overlay" width="640" height="480">`, `#alerts` (`aria-live="polite"`), `#metrics`.
- `index.js`: conserva `setupTF()`, `environmentReport()`, `show()` del boilerplate. `app()`: comprueba `getUserMedia`, registra click, `model = await cocoSsd.load()`, habilita botón. `enableCam()`: `tf.data.webcam(webcamEl)` y `predictWebcam()`. Bucle: `capture` → `detect(frame, 20, THRESHOLDS.request)` cronometrado con `performance.now()` → `resolveRemotePhoneConflicts(filterLivingRoom(...))` → reglas → `draw()` → `renderAlerts()` → métricas (FPS media 30 fotogramas, ms detect, `tf.memory().numTensors`) → `frame.dispose()` → `tf.nextFrame()`.
- Dibujo: `clearRect`, `strokeRect` + `fillText` por predicción con color por grupo; si `remote.alert`, `setLineDash([6,4])` en `alert.box`.
- `style.css`: boilerplate + `.camView{position:relative}`, canvas `position:absolute; inset:0` encima del vídeo, ambos `width:100%`; avisos discretos.

- [ ] Servir con `npx http-server` o Live Server; abrir en el navegador → el informe del entorno aparece, el modelo carga, el botón se habilita, sin errores en consola.
- [ ] `npm test` sigue en PASS. Commit `feat: interfaz y bucle de detección con canvas`.

### Task 5: README y borrador de memoria

**Files:** Create `README.md`, `docs/memoria.md`

- README: cómo ejecutar (Live Server / `npx http-server`), `?backend=`, cómo pasar tests, cómo crear el .zip.
- Memoria: funcionamiento (con huecos `[CAPTURA: …]`), umbrales y su justificación (del spec), limitaciones observadas y mejoras futuras, tabla de backends con huecos de FPS.
- [ ] Commit `docs: README y borrador de memoria`.
