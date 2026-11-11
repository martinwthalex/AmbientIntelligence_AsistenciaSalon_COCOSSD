# Diseño — Asistencia en el salón con COCO-SSD

Práctica 1 de Inteligencia Ambiental (MUIAA, UC3M). Entrega: domingo 15-nov, 23:55, en Aula Global (.zip con código + memoria en PDF).

## Intención

Aplicación web que analiza en tiempo real la webcam de un salón con COCO-SSD (TensorFlow.js) y genera recordatorios útiles a partir de los objetos detectados. El objetivo docente es conocer las posibilidades y limitaciones de un modelo pre-entrenado prefabricado en un contexto concreto.

## Objetivos

1. Detectar y mostrar **solo objetos propios de un salón**.
2. **¿Dónde está el mando?** — recordar la última posición del mando y avisar si se pierde.
3. **Bebida cerca del portátil** — avisar si una taza/copa/botella está encima o muy cerca del portátil.
4. **Funcionalidad extra (elegida): mascota en el sofá** — avisar si un perro o gato está subido al sofá.
5. Mostrar backend, FPS y nº de tensores para la memoria.
6. Borrador de memoria con huecos para capturas y medidas.

## No-objetivos

- Reentrenar o cambiar de modelo (solo COCO-SSD 2.2.3).
- Persistencia entre sesiones, notificaciones push, backend de servidor.
- Frameworks o build tools: HTML + CSS + JS plano, como en el boilerplate.

## Restricciones (de los apuntes y el boilerplate)

- Base: **boilerplate del curso** (`index.html`, `index.js` como `type="module"`, `style.css`), con `setupTF()`, `environmentReport()` y `app()`.
- TF.js **4.22.0** fijado; backends WebGPU y WASM cargados aparte; WebGL y CPU incluidos.
- Backend elegido por URL, como ya hace el boilerplate: `?backend=webgpu|webgl|wasm|cpu`.
- COCO-SSD **2.2.3** desde jsDelivr (línea comentada en el boilerplate).
- Flujo del **Tutorial 2**: botón *Enable webcam* (deshabilitado hasta cargar el modelo) → `tf.data.webcam(video)` → bucle `webcam.capture()` → `model.detect()` → `frame.dispose()` → `tf.nextFrame()`.
- Ejercicios del Tutorial 2 incorporados: **canvas** superpuesto con `strokeRect`/`fillText` (ej. 5), **FPS con `performance.now()`** (ej. 4), **`tf.memory().numTensors`** (ej. 6).
- Requiere contexto seguro (localhost / Live Server) para la cámara.

## Clases del salón

De las 80 clases de `classes.ts` (ids 1–90), se muestran estas 19:

`person, remote, tv, couch, laptop, cup, wine glass, bottle, cell phone, book, chair, potted plant, clock, vase, cat, dog, keyboard, mouse, teddy bear`

El resto se descarta antes de dibujar y antes de aplicar cualquier regla.

## Umbrales de confianza

- `model.detect(frame, 20, 0.3)`: se piden candidatos con score ≥ 0.3 para no perder el mando (por defecto la librería corta en 0.5).
- Para **mostrar** un objeto: score ≥ **0.66** (valor del Tutorial 2).
- Para el **mando**: score ≥ **0.40** (es pequeño y su score suele ser bajo; el filtrado temporal k-de-n compensa los falsos positivos). *Decisión mía.*
- **Mando vs. móvil**: si en el mismo fotograma una caja `remote` y una `cell phone` se solapan con IoU > 0.5, se queda solo la de mayor score. *Decisión mía, mitigación simple de la confusión que cita el enunciado.*

## Funcionalidad 1 — ¿Dónde está el mando?

Estado: `lastBox`, `lastSeenAt`, ventana de los últimos `n` fotogramas, contador de fotogramas seguidos sin mando.

- **Detección confirmada**: el mando aparece (score ≥ 0.40) en **k = 3 de los últimos n = 10 fotogramas**. Al confirmarse, se guarda la caja más reciente como `lastBox` y la hora como `lastSeenAt`.
- **Perdido**: **30 fotogramas consecutivos** sin detección (≈ 1–3 s según el backend). Evita declararlo perdido por un parpadeo del detector.
- **Aviso**: si está perdido, **hay una persona** en escena (score ≥ 0.66) y `ahora − lastSeenAt > 60 s` → aviso discreto *"El mando se vio por última vez hace X minutos"* (X = minutos enteros, mínimo 1) y **recuadro discontinuo** en `lastBox`.
- El aviso desaparece en cuanto el mando vuelve a confirmarse.

Justificación de k/n: un 30 % de aparición en 10 fotogramas tolera que el mando falle en la mayoría de fotogramas (es pequeño y se ocluye), pero exige más que una detección aislada, que suele ser un falso positivo.

## Funcionalidad 2 — Bebida cerca del portátil

- Bebidas: `cup`, `wine glass`, `bottle` (score ≥ 0.66). Portátil: `laptop` (score ≥ 0.66).
- **Zona de peligro**: la caja del portátil **ampliada un 25 %** de su anchura a izquierda y derecha y un 25 % de su altura arriba y abajo.
- **Condición**: la caja de la bebida intersecta la zona de peligro (incluye solaparse con el propio portátil).
- **Estabilidad**: el aviso se muestra si la condición se cumple en **3 de los últimos 5 fotogramas**.
- Mensaje: *"Cuidado: tienes una bebida muy cerca del portátil."*

Justificación del umbral: al ser relativo al tamaño de la caja del portátil, funciona igual con el portátil cerca o lejos de la cámara. Un 25 % de la anchura de un portátil de ~33 cm son ~8 cm: la distancia a la que un golpe del codo vuelca la taza sobre el teclado.

## Funcionalidad 3 (extra) — Mascota en el sofá

- Mascota: `dog` o `cat` (score ≥ 0.66). Sofá: `couch` (score ≥ 0.66).
- **Condición**: al menos el **50 % del área de la caja de la mascota** está dentro de la caja del sofá (intersección / área de la mascota ≥ 0.5). Se usa el área de la mascota y no el IoU porque la mascota es mucho más pequeña que el sofá: con IoU nunca superaría un umbral razonable.
- **Estabilidad**: 3 de los últimos 5 fotogramas.
- Mensaje: *"Tu perro está subido al sofá."* / *"Tu gato está subido al sofá."*
- Limitación a documentar: es una cámara 2D; una mascota en el suelo **delante** del sofá también solapa su caja.

## Interfaz

- Título, `#status` del boilerplate (informe del entorno: versión, backend, WebGPU…), mensaje de estado, botón *Activar webcam*.
- Vídeo 640×480 con **canvas superpuesto** (`position: absolute`), redibujado cada fotograma. Color por grupo: personas, mando, bebidas/portátil, mascotas/sofá, resto.
- Panel de avisos (`aria-live="polite"`) con los recordatorios activos; discretos, no modales.
- Línea de métricas: backend, FPS (media de los últimos 30 fotogramas), ms de `detect()`, `numTensors`.
- Textos de la interfaz en español.

## Estructura de ficheros

```
index.html     boilerplate + COCO-SSD + vídeo/canvas/avisos
style.css      boilerplate + overlay y avisos
index.js       boilerplate (setupTF, environmentReport) + app(), webcam, bucle, dibujo
logic.js       funciones puras: filtro de clases, IoU, ampliar caja, ventana k-de-n,
               rastreador del mando, reglas bebida/mascota (importado por index.js)
tests/         pruebas de logic.js con `node --test` (sin dependencias)
docs/memoria   borrador de la memoria con huecos para capturas y FPS
```

Separar `logic.js` permite probar las reglas sin cámara. *Decisión mía.*

## Enfoques considerados

1. **Seguir el Tutorial 2 tal cual (divs + p en el DOM)** — es lo más literal, pero los apuntes presentan el canvas como "la forma habitual" y el ejercicio 5 lo pide. Descartado.
2. **Boilerplate + flujo del Tutorial 2 + canvas + lógica separada en `logic.js`** — **elegido**: respeta el código del curso, cumple los ejercicios y permite probar las reglas.
3. **Usar `requestAnimationFrame` + `model.detect(video)` directamente** — más simple, pero se aleja de `tf.data.webcam`/`frame.dispose()`, que es lo que enseña el tutorial. Descartado.

## Lo que queda al implementador

- Paleta concreta de colores y estilo de los avisos.
- Redacción exacta de los textos de estado.
- Valores finos (k, n, márgenes) pueden ajustarse tras probar con la cámara real; los cambios se documentan en la memoria.

## Lo que tiene que hacer el alumno

- Probar con su webcam y hacer las capturas.
- Medir FPS con cada backend (`?backend=...`) y rellenarlos en la memoria.
- Exportar la memoria a PDF y comprimir el entregable.
