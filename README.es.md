# Asistencia en el salón con COCO-SSD

**[Demo en vivo](https://martinwthalex.github.io/AmbientIntelligence_AsistenciaSalon_COCOSSD/)** · [English version](README.md)

Prototipo de inteligencia ambiental que vigila el salón con la webcam y da recordatorios discretos. La detección de objetos se ejecuta **entera en el navegador** con TensorFlow.js y el modelo preentrenado **COCO-SSD**. El vídeo no sale de tu ordenador.

## Qué hace

- **¿Dónde está el mando?** Recuerda la última posición confirmada del mando. Si hay una persona y el mando lleva más de 60 s sin verse, avisa (*"se vio por última vez hace X minutos"*) y dibuja un recuadro discontinuo donde estaba.
- **Bebida cerca del portátil.** Avisa si una taza, copa o botella se cruza con la caja del portátil ampliada un 25 %. El margen es relativo al tamaño del portátil, así que funciona cerca o lejos de la cámara.
- **Mascota en el sofá** (extra). Avisa si al menos el 50 % de la caja de un perro o un gato queda dentro de la del sofá.

## Cómo funciona

- Solo se tienen en cuenta 19 de las 80 clases de COCO, las propias de un salón.
- Una detección se muestra con score ≥ 0.66. Para el mando, que es pequeño, basta ≥ 0.40.
- **Filtrado temporal:** el mando se confirma si aparece en 3 de los últimos 10 fotogramas y se da por perdido tras 30 fotogramas seguidos sin verlo. Los avisos exigen 3 de los últimos 5 fotogramas.
- Si una caja de mando y otra de móvil se solapan con IoU > 0.5, solo se conserva la de mayor score.
- Las reglas están en [`logic.js`](logic.js), separadas del DOM y de TensorFlow.js. Se prueban sin cámara con **21 tests** (`npm test`).

## Rendimiento por backend

| Backend | `detect()` (mediana) | FPS solo de inferencia |
|---|---|---|
| WebGPU | ~45 ms | ~22 |
| WebGL | ~46 ms | ~22 |
| WASM | ~154 ms | ~6,5 |
| CPU | ~5 800 ms | ~0,2 |

El backend se elige con `?backend=webgpu|webgl|wasm|cpu`.

## Ejecutar en local

```bash
python -m http.server 5500
# abre http://localhost:5500 y pulsa «Activar webcam»
```

Tests (Node 18+): `npm test`

## Limitaciones

- La cámara es 2D y no ve la profundidad: una taza *delante* del portátil cuenta igual que una al lado.
- Las personas medio tapadas pueden quedar por debajo del umbral.
- El navegador ralentiza las pestañas en segundo plano.

---

Práctica de *Inteligencia Ambiental*, Máster en Inteligencia Artificial Aplicada (UC3M), 2026. [Licencia MIT](LICENSE).
