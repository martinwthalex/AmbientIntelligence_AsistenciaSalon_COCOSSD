import {
  THRESHOLDS,
  filterLivingRoom,
  resolveRemotePhoneConflicts,
  RemoteTracker,
  formatRemoteMessage,
  DebouncedRule,
  drinkNearLaptop,
  DRINK_CLASSES,
  DRINK_MESSAGE,
  petOnCouch,
  PET_CLASSES,
  PET_MESSAGES,
} from "./logic.js";

const TFJS_VERSION = "4.22.0";
const statusEl = document.querySelector("#status");

// Elementos del DOM (Tutorial 2, paso 3.1)
const webcamEl = document.querySelector("#webcam");
const canvasEl = document.querySelector("#overlay");
const btnEnableWebcam = document.querySelector("#btnEnableWebcam");
const outputMessageEl = document.querySelector("#outputMessage");
const alertsEl = document.querySelector("#alerts");
const metricsEl = document.querySelector("#metrics");
const ctx = canvasEl.getContext("2d");

let model;
let webcam;

function show(message) {
  statusEl.textContent = message;
  console.log(message);
}

// Pick a backend with ?backend=webgl | webgpu | wasm | cpu (default: TF.js chooses)
async function setupTF() {
  if (typeof tf === "undefined") {
    throw new Error("TensorFlow.js not loaded (check the Network tab in DevTools)");
  }

  // The WASM backend needs to know where its .wasm binaries live
  tf.wasm?.setWasmPaths(
    `https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@${TFJS_VERSION}/dist/`
  );

  const requested = new URLSearchParams(location.search).get("backend");
  if (requested && !(await tf.setBackend(requested))) {
    console.warn(`Backend "${requested}" not available, using the default one`);
  }
  await tf.ready();
}

function environmentReport() {
  const yesNo = (value) => (value ? "yes" : "no");
  return [
    `TensorFlow.js ${tf.version.tfjs} · backend: ${tf.getBackend()}`,
    `Secure context (needed for camera/mic/sensors): ${yesNo(window.isSecureContext)}`,
    `WebGPU: ${yesNo("gpu" in navigator)} · WebNN: ${yesNo("ml" in navigator)}`,
    `Cross-origin isolated (multithreaded Wasm): ${yesNo(window.crossOriginIsolated)}`,
  ].join("\n");
}

// ---------- Webcam y modelo (Tutorial 2, pasos 3 y 4) ----------

function getUserMediaSupported() {
  return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

async function loadCocoSsdModel() {
  outputMessageEl.innerText = "Cargando el modelo COCO-SSD…";
  model = await cocoSsd.load();
  btnEnableWebcam.disabled = false;
  outputMessageEl.innerText = "Modelo cargado. Activa la webcam para empezar la detección.";
}

async function enableCam(event) {
  if (!model) return;
  event.target.classList.add("removed");
  try {
    webcam = await tf.data.webcam(webcamEl);
  } catch (error) {
    console.error("Webcam access failed:", error);
    outputMessageEl.innerText = "No se ha podido acceder a la webcam. Revisa los permisos y vuelve a intentarlo.";
    event.target.classList.remove("removed"); // permite reintentar
    return;
  }
  outputMessageEl.innerText = "Webcam activada. Detectando objetos del salón…";
  await predictWebcam();
}

// ---------- Estado de los recordatorios ----------

const remoteTracker = new RemoteTracker(); // ¿Dónde está el mando? (3 de 10, perdido tras 30)
const drinkRule = new DebouncedRule(); // bebida cerca del portátil (3 de 5)
const petRule = new DebouncedRule(); // mascota en el sofá (3 de 5)
let lastPet = null;

// ---------- Bucle de detección ----------

async function predictWebcam() {
  const frameTimes = []; // duración de las últimas 30 iteraciones, para los FPS

  while (true) {
    const t0 = performance.now();
    const frame = await webcam.capture();

    const tDetect = performance.now();
    const raw = await model.detect(frame, 20, THRESHOLDS.request);
    const detectMs = performance.now() - tDetect;
    frame.dispose();

    const predictions = resolveRemotePhoneConflicts(filterLivingRoom(raw));

    const remote = remoteTracker.update(predictions, performance.now());
    const drinkAlert = drinkRule.update(drinkNearLaptop(predictions));
    const pet = petOnCouch(predictions);
    if (pet) lastPet = pet;
    const petAlert = petRule.update(pet !== null);

    draw(predictions, remote.alert);
    renderAlerts([
      remote.alert && { kind: "remote", text: formatRemoteMessage(remote.alert.minutes) },
      drinkAlert && { kind: "drink", text: DRINK_MESSAGE },
      petAlert && { kind: "pet", text: PET_MESSAGES[lastPet] },
    ]);

    frameTimes.push(performance.now() - t0);
    if (frameTimes.length > 30) frameTimes.shift();
    const avgMs = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    metricsEl.textContent =
      `backend: ${tf.getBackend()} · ${(1000 / avgMs).toFixed(1)} FPS · ` +
      `detect(): ${detectMs.toFixed(1)} ms · tensores: ${tf.memory().numTensors}`;

    await tf.nextFrame();
  }
}

// ---------- Dibujo en el canvas (Tutorial 2, ejercicio 5) ----------

function colorFor(cls) {
  if (cls === "person") return "#4ea8de";
  if (cls === "remote") return "#ffb703";
  if (cls === "laptop" || DRINK_CLASSES.includes(cls)) return "#ef476f";
  if (cls === "couch" || PET_CLASSES.includes(cls)) return "#2ec4b6";
  return "#d9d9d9";
}

function drawLabel(text, x, y, color) {
  ctx.font = "14px system-ui, sans-serif";
  const w = ctx.measureText(text).width + 8;
  const top = Math.max(0, y - 20);
  ctx.fillStyle = color;
  ctx.fillRect(x, top, w, 20);
  ctx.fillStyle = "#000";
  ctx.fillText(text, x + 4, top + 15);
}

function draw(predictions, remoteAlert) {
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  ctx.lineWidth = 3;

  for (const p of predictions) {
    const [x, y, w, h] = p.bbox;
    const color = colorFor(p.class);
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.strokeRect(x, y, w, h);
    drawLabel(`${p.class} ${Math.round(p.score * 100)}%`, x, y, color);
  }

  // Última posición conocida del mando, en discontinua
  if (remoteAlert) {
    const [x, y, w, h] = remoteAlert.box;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = colorFor("remote");
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    drawLabel("mando (última posición)", x, y, colorFor("remote"));
  }
}

// ---------- Avisos ----------

let lastAlertsKey = "";

function renderAlerts(items) {
  const active = items.filter(Boolean);
  const key = active.map((a) => a.text).join("|");
  if (key === lastAlertsKey) return; // solo se toca el DOM si cambian los avisos
  lastAlertsKey = key;
  alertsEl.replaceChildren(
    ...active.map((a) => {
      const p = document.createElement("p");
      p.className = `alert alert--${a.kind}`;
      p.textContent = a.text;
      return p;
    })
  );
}

// ---------- Aplicación ----------

async function app() {
  // Check for webcam support before proceeding
  if (!getUserMediaSupported()) {
    console.warn("getUserMedia() is not supported by your browser");
    outputMessageEl.innerText = "Tu navegador no permite acceder a la webcam.";
    return;
  }
  btnEnableWebcam.addEventListener("click", enableCam);
  await loadCocoSsdModel();
}

try {
  await setupTF();
  show(environmentReport());
  await app();
} catch (error) {
  console.error(error);
  show(`Error: ${error.message}`);
}
