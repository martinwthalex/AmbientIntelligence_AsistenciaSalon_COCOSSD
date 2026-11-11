import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LIVING_ROOM_CLASSES,
  THRESHOLDS,
  intersectionArea,
  iou,
  expandBox,
  boxesIntersect,
  filterLivingRoom,
  resolveRemotePhoneConflicts,
  SlidingWindow,
  RemoteTracker,
  formatRemoteMessage,
  DRINK_CLASSES,
  PET_CLASSES,
  drinkNearLaptop,
  petOnCouch,
  DebouncedRule,
  DRINK_MESSAGE,
  PET_MESSAGES,
} from "../logic.js";

const pred = (cls, score, bbox = [0, 0, 10, 10]) => ({ class: cls, score, bbox });

// ---------- Task 1: geometría y filtrado ----------

test("las 19 clases del salón y los umbrales del diseño", () => {
  assert.equal(LIVING_ROOM_CLASSES.size, 19);
  for (const c of ["person", "remote", "tv", "couch", "laptop", "cup", "wine glass",
    "bottle", "cell phone", "book", "chair", "potted plant", "clock", "vase",
    "cat", "dog", "keyboard", "mouse", "teddy bear"]) {
    assert.ok(LIVING_ROOM_CLASSES.has(c), c);
  }
  assert.deepEqual(THRESHOLDS, { request: 0.3, display: 0.66, remote: 0.4 });
});

test("intersectionArea e iou", () => {
  assert.equal(intersectionArea([0, 0, 10, 10], [5, 5, 10, 10]), 25);
  assert.equal(intersectionArea([0, 0, 10, 10], [20, 20, 5, 5]), 0);
  assert.equal(iou([0, 0, 10, 10], [0, 0, 10, 10]), 1);
  assert.equal(iou([0, 0, 10, 10], [20, 20, 5, 5]), 0);
  assert.ok(Math.abs(iou([0, 0, 10, 10], [5, 5, 10, 10]) - 25 / 175) < 1e-9);
});

test("expandBox amplía ratio*w a cada lado en x y ratio*h en y", () => {
  assert.deepEqual(expandBox([10, 10, 100, 50], 0.25), [-15, -2.5, 150, 75]);
});

test("boxesIntersect: solo si hay área en común", () => {
  assert.equal(boxesIntersect([0, 0, 10, 10], [9, 9, 5, 5]), true);
  assert.equal(boxesIntersect([0, 0, 10, 10], [10, 0, 5, 5]), false); // solo tocan el borde
});

test("filterLivingRoom: clases del salón y umbrales inclusivos", () => {
  const out = filterLivingRoom([
    pred("car", 0.99),
    pred("remote", 0.4),
    pred("remote", 0.39),
    pred("tv", 0.66),
    pred("tv", 0.65),
  ]);
  assert.deepEqual(out.map((p) => [p.class, p.score]), [["remote", 0.4], ["tv", 0.66]]);
});

test("resolveRemotePhoneConflicts: se queda la de mayor score si IoU > 0.5", () => {
  const remote = pred("remote", 0.5, [0, 0, 10, 20]);
  const phone = pred("cell phone", 0.7, [0, 1, 10, 20]);
  assert.deepEqual(resolveRemotePhoneConflicts([remote, phone]), [phone]);

  const farPhone = pred("cell phone", 0.7, [100, 100, 10, 20]);
  assert.deepEqual(resolveRemotePhoneConflicts([remote, farPhone]), [remote, farPhone]);

  const tv = pred("tv", 0.9, [0, 0, 10, 20]); // otras clases no se tocan
  assert.deepEqual(resolveRemotePhoneConflicts([remote, tv]), [remote, tv]);
});

// ---------- Task 2: ventana k-de-n y rastreador del mando ----------

test("SlidingWindow cuenta los últimos n valores", () => {
  const w = new SlidingWindow(10);
  [true, false, true, false, true].forEach((v) => w.push(v));
  assert.equal(w.count(), 3);
  assert.equal(w.atLeast(3), true);
  for (let i = 0; i < 10; i++) w.push(false); // los antiguos salen de la ventana
  assert.equal(w.count(), 0);
  assert.equal(w.atLeast(3), false);
});

const REMOTE_BOX = [100, 200, 30, 12];
const remote = pred("remote", 0.5, REMOTE_BOX);
const person = pred("person", 0.9, [0, 0, 200, 400]);

// Avanza el rastreador `frames` fotogramas de 100 ms con las predicciones dadas
function run(tracker, frames, preds, t0) {
  let state;
  let t = t0;
  for (let i = 0; i < frames; i++) {
    t += 100;
    state = tracker.update(preds, t);
  }
  return { state, t };
}

test("RemoteTracker confirma con 3 de 10 fotogramas", () => {
  const tr = new RemoteTracker();
  let s;
  for (let i = 0; i < 10; i++) s = tr.update(i < 2 ? [remote] : [], i * 100);
  assert.equal(s.confirmed, false);
  assert.equal(s.lastBox, null);

  const tr2 = new RemoteTracker();
  for (let i = 0; i < 3; i++) s = tr2.update([remote], i * 100);
  assert.equal(s.confirmed, true);
  assert.deepEqual(s.lastBox, REMOTE_BOX);
  assert.equal(s.lastSeenAt, 200);
});

test("RemoteTracker: perdido tras 30 fotogramas seguidos sin mando", () => {
  const tr = new RemoteTracker();
  let { t } = run(tr, 3, [remote], 0);
  let r = run(tr, 29, [], t);
  assert.equal(r.state.lost, false);
  r = run(tr, 1, [], r.t);
  assert.equal(r.state.lost, true);
  assert.deepEqual(r.state.lastBox, REMOTE_BOX); // recuerda la última posición
});

test("RemoteTracker: aviso con persona y más de 60 s", () => {
  const tr = new RemoteTracker();
  const seen = tr.update([remote], 0) && tr.update([remote], 100) && tr.update([remote], 200);
  assert.equal(seen.lastSeenAt, 200);
  run(tr, 30, [], 200); // perdido
  let s = tr.update([person], 200 + 61_000);
  assert.deepEqual(s.alert, { minutes: 1, box: REMOTE_BOX });
  s = tr.update([person], 200 + 125_000);
  assert.equal(s.alert.minutes, 2);
});

test("RemoteTracker: sin persona no hay aviso; aparece cuando entra", () => {
  const tr = new RemoteTracker();
  run(tr, 3, [remote], 0);
  run(tr, 30, [], 300);
  assert.equal(tr.update([], 120_000).alert, null);
  assert.notEqual(tr.update([person], 120_100).alert, null);
});

test("RemoteTracker: persona con score bajo no cuenta como persona", () => {
  const tr = new RemoteTracker();
  run(tr, 3, [remote], 0);
  run(tr, 30, [], 300);
  assert.equal(tr.update([pred("person", 0.5)], 120_000).alert, null);
});

test("RemoteTracker: mando nunca visto → sin aviso", () => {
  const tr = new RemoteTracker();
  const { state } = run(tr, 50, [person], 0);
  assert.equal(state.lost, false);
  assert.equal(tr.update([person], 120_000).alert, null);
});

test("RemoteTracker: el aviso desaparece al reconfirmar el mando", () => {
  const tr = new RemoteTracker();
  run(tr, 3, [remote], 0);
  run(tr, 30, [], 300);
  assert.notEqual(tr.update([person], 100_000).alert, null);
  let s;
  for (let i = 1; i <= 3; i++) s = tr.update([person, remote], 100_000 + i * 100);
  assert.equal(s.alert, null);
  assert.equal(s.lost, false);
  assert.equal(s.lastSeenAt, 100_300);
});

test("RemoteTracker: con varios mandos guarda el de mayor score", () => {
  const tr = new RemoteTracker();
  const best = pred("remote", 0.8, [1, 2, 3, 4]);
  let s;
  for (let i = 0; i < 3; i++) s = tr.update([remote, best], i * 100);
  assert.deepEqual(s.lastBox, [1, 2, 3, 4]);
});

test("formatRemoteMessage usa el texto del enunciado", () => {
  assert.equal(formatRemoteMessage(3), "El mando se vio por última vez hace 3 minutos");
});

// ---------- Task 3: bebida–portátil y mascota–sofá ----------

const LAPTOP = pred("laptop", 0.9, [100, 100, 200, 100]); // w=200, h=100
const cupAt = (x, y = 120, cls = "cup") => pred(cls, 0.9, [x, y, 20, 30]);

test("clases y mensajes del enunciado", () => {
  assert.deepEqual(DRINK_CLASSES, ["cup", "wine glass", "bottle"]);
  assert.deepEqual(PET_CLASSES, ["dog", "cat"]);
  assert.equal(DRINK_MESSAGE, "Cuidado: tienes una bebida muy cerca del portátil.");
  assert.deepEqual(PET_MESSAGES, {
    dog: "Tu perro está subido al sofá.",
    cat: "Tu gato está subido al sofá.",
  });
});

test("drinkNearLaptop: solapada, cerca (0.2·w) y lejos (0.3·w)", () => {
  assert.equal(drinkNearLaptop([LAPTOP, cupAt(150)]), true); // encima del portátil
  assert.equal(drinkNearLaptop([LAPTOP, cupAt(300 + 40)]), true); // 0.2·w a la derecha
  assert.equal(drinkNearLaptop([LAPTOP, cupAt(300 + 60)]), false); // 0.3·w a la derecha
  assert.equal(drinkNearLaptop([LAPTOP, cupAt(340, 120, "wine glass")]), true);
  assert.equal(drinkNearLaptop([LAPTOP, cupAt(340, 120, "bottle")]), true);
});

test("drinkNearLaptop: basta un par; sin portátil no hay aviso", () => {
  assert.equal(drinkNearLaptop([cupAt(900), LAPTOP, cupAt(150)]), true);
  assert.equal(drinkNearLaptop([cupAt(150)]), false);
  const otherLaptop = pred("laptop", 0.9, [800, 100, 200, 100]);
  assert.equal(drinkNearLaptop([LAPTOP, otherLaptop, cupAt(850)]), true);
});

const COUCH = pred("couch", 0.9, [0, 0, 400, 200]);

test("petOnCouch: fracción de la caja de la mascota dentro del sofá", () => {
  assert.equal(petOnCouch([COUCH, pred("dog", 0.9, [340, 50, 100, 50])]), "dog"); // 60 %
  assert.equal(petOnCouch([COUCH, pred("dog", 0.9, [360, 50, 100, 50])]), null); // 40 %
  assert.equal(petOnCouch([COUCH, pred("cat", 0.9, [50, 50, 40, 40])]), "cat");
  assert.equal(petOnCouch([pred("cat", 0.9, [50, 50, 40, 40])]), null); // sin sofá
});

test("DebouncedRule: activa con 3 de los últimos 5", () => {
  const r = new DebouncedRule();
  const out = [true, false, true, false, true].map((v) => r.update(v));
  assert.deepEqual(out, [false, false, false, false, true]);
  const r2 = new DebouncedRule();
  assert.equal(r2.update(true), false);
  assert.equal(r2.update(true), false);
});
