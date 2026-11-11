// Lógica de la aplicación, sin DOM ni TensorFlow.js: se puede probar con `npm test`.
// Todas las cajas (bbox) siguen el formato de COCO-SSD: [x, y, anchura, altura].

// Clases de COCO-SSD propias de un salón (comprobadas en coco-ssd/src/classes.ts)
export const LIVING_ROOM_CLASSES = new Set([
  "person", "remote", "tv", "couch", "laptop", "cup", "wine glass", "bottle",
  "cell phone", "book", "chair", "potted plant", "clock", "vase", "cat", "dog",
  "keyboard", "mouse", "teddy bear",
]);

export const THRESHOLDS = {
  request: 0.3, // minScore que se pasa a model.detect(): candidatos para el mando
  display: 0.66, // umbral del Tutorial 2 para dar por buena una detección
  remote: 0.4, // el mando es pequeño: umbral más bajo + filtrado temporal k-de-n
};

const area = ([, , w, h]) => Math.max(0, w) * Math.max(0, h);

export function intersectionArea([ax, ay, aw, ah], [bx, by, bw, bh]) {
  const w = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  const h = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  return w > 0 && h > 0 ? w * h : 0;
}

export function iou(a, b) {
  const inter = intersectionArea(a, b);
  const union = area(a) + area(b) - inter;
  return union > 0 ? inter / union : 0;
}

export function expandBox([x, y, w, h], ratio) {
  return [x - ratio * w, y - ratio * h, w * (1 + 2 * ratio), h * (1 + 2 * ratio)];
}

export function boxesIntersect(a, b) {
  return intersectionArea(a, b) > 0;
}

export function filterLivingRoom(predictions) {
  return predictions.filter((p) => {
    if (!LIVING_ROOM_CLASSES.has(p.class)) return false;
    const min = p.class === "remote" ? THRESHOLDS.remote : THRESHOLDS.display;
    return p.score >= min;
  });
}

// El mando y el móvil se confunden: si dos cajas casi coinciden, gana la de mayor score
export function resolveRemotePhoneConflicts(predictions) {
  const discarded = new Set();
  for (const r of predictions.filter((p) => p.class === "remote")) {
    for (const c of predictions.filter((p) => p.class === "cell phone")) {
      if (iou(r.bbox, c.bbox) > 0.5) discarded.add(r.score >= c.score ? c : r);
    }
  }
  return predictions.filter((p) => !discarded.has(p));
}

// Ventana deslizante de los últimos n fotogramas: "visto en k de los últimos n"
export class SlidingWindow {
  constructor(n) {
    this.n = n;
    this.values = [];
  }
  push(value) {
    this.values.push(Boolean(value));
    if (this.values.length > this.n) this.values.shift();
  }
  count() {
    return this.values.filter(Boolean).length;
  }
  atLeast(k) {
    return this.count() >= k;
  }
}

const isPerson = (p) => p.class === "person" && p.score >= THRESHOLDS.display;

// ¿Dónde está el mando? Recuerda su última posición confirmada y avisa si se pierde
export class RemoteTracker {
  constructor({ k = 3, n = 10, lostAfterFrames = 30, alertAfterMs = 60_000 } = {}) {
    this.k = k;
    this.window = new SlidingWindow(n);
    this.lostAfterFrames = lostAfterFrames;
    this.alertAfterMs = alertAfterMs;
    this.lastBox = null;
    this.lastSeenAt = null;
    this.missed = 0; // fotogramas desde la última detección confirmada
  }

  update(predictions, now) {
    const remotes = predictions.filter((p) => p.class === "remote");
    this.window.push(remotes.length > 0);
    const confirmed = this.window.atLeast(this.k);

    if (confirmed && remotes.length > 0) {
      const best = remotes.reduce((a, b) => (b.score > a.score ? b : a));
      this.lastBox = best.bbox;
      this.lastSeenAt = now;
      this.missed = 0;
    } else {
      this.missed++;
    }

    const lost = this.lastBox !== null && this.missed >= this.lostAfterFrames;
    const elapsed = lost ? now - this.lastSeenAt : 0;
    const alert =
      lost && predictions.some(isPerson) && elapsed > this.alertAfterMs
        ? { minutes: Math.max(1, Math.floor(elapsed / 60_000)), box: this.lastBox }
        : null;

    return { confirmed, lost, lastBox: this.lastBox, lastSeenAt: this.lastSeenAt, alert };
  }
}

export function formatRemoteMessage(minutes) {
  return `El mando se vio por última vez hace ${minutes} minutos`;
}
