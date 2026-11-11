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
