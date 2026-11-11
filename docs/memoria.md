# Práctica 1 — Asistencia en el salón con COCO-SSD

**Asignatura:** Inteligencia Ambiental · Máster Universitario en Inteligencia Artificial Aplicada (UC3M)
**Autor:** [TU NOMBRE]
**Fecha:** [FECHA]

> Borrador. Los huecos entre corchetes (`[CAPTURA: …]`, `[FPS]`, `[OBSERVACIÓN]`) los tienes que rellenar tú con pruebas hechas con tu webcam. Los datos que ya aparecen se midieron en tu portátil desde el navegador integrado, sin cámara (ver sección 2.1).

---

## 1. Funcionamiento de la aplicación

### 1.1 Arquitectura

La aplicación parte del **boilerplate del curso** y sigue el flujo del **Tutorial 2**:

1. `setupTF()` elige el backend según el parámetro `?backend=` de la URL y espera a `tf.ready()`. `environmentReport()` muestra la versión de TF.js, el backend activo y si hay contexto seguro y WebGPU.
2. `app()` comprueba que el navegador admite `getUserMedia`, carga COCO-SSD con `cocoSsd.load()` y activa el botón **Activar webcam**.
3. Al pulsarlo, `tf.data.webcam(video)` crea un iterador que devuelve cada fotograma de la cámara como un tensor.
4. Bucle de detección: `webcam.capture()` → `model.detect(frame, 20, 0.3)` → `frame.dispose()` → reglas → dibujo → `tf.nextFrame()`.
5. Las detecciones se dibujan en un `<canvas>` superpuesto al `<video>` con `strokeRect()` y `fillText()` (ejercicio 5 del Tutorial 2), sin crear elementos del DOM en cada fotograma.

Las reglas de los recordatorios están en `logic.js`, separadas del DOM y de TensorFlow.js. Así se han podido probar con 21 tests automáticos (`npm test`) sin necesidad de cámara.

[CAPTURA: vista general de la aplicación con la webcam activa y varias detecciones]

### 1.2 Objetos del salón

De las 80 clases que reconoce COCO-SSD (ids 1–90 en `classes.ts`), la aplicación solo muestra estas 19, propias de un salón:

`person, remote, tv, couch, laptop, cup, wine glass, bottle, cell phone, book, chair, potted plant, clock, vase, cat, dog, keyboard, mouse, teddy bear`

Se piden al modelo todos los candidatos con score ≥ 0.3. Después:

- Para **mostrar** un objeto se exige score ≥ **0.66**, el umbral del Tutorial 2.
- Para el **mando** basta score ≥ **0.40**. Es un objeto pequeño y su score suele ser bajo; los falsos positivos se compensan con el filtrado temporal (sección 1.3).
- Si en el mismo fotograma una caja de `remote` y otra de `cell phone` se solapan con IoU > 0.5, solo se conserva la de mayor score. Es una mitigación sencilla de la confusión entre mando y móvil.

Colores de las cajas: personas en azul, mando en amarillo, portátil y bebidas en rojo, sofá y mascotas en turquesa, resto en gris.

[CAPTURA: detección de objetos del salón (tele, sofá, portátil, taza…)]

### 1.3 ¿Dónde está el mando?

- **Cuándo doy por buena una detección:** el mando debe aparecer en **3 de los últimos 10 fotogramas** (ventana deslizante). Un 30 % tolera que el modelo no lo vea en la mayoría de fotogramas, porque es pequeño y se tapa con facilidad. Aun así exige más que una detección aislada, que suele ser un falso positivo. Al confirmarse, se guardan su caja y la hora.
- **Cuándo lo considero perdido:** tras **30 fotogramas seguidos** sin detección confirmada (entre 1 y 3 s a la velocidad de WebGPU/WebGL). Así no se declara perdido por un simple parpadeo del detector.
- **Aviso:** si el mando está perdido, **hay una persona** en la escena (score ≥ 0.66) y han pasado **más de 60 s** desde la última vez que se vio, aparece el aviso discreto *"El mando se vio por última vez hace X minutos"* y se dibuja un **recuadro discontinuo** en su última posición conocida.
- El aviso desaparece en cuanto el mando vuelve a confirmarse.
- Si el mando no se ha visto nunca desde que arrancó la aplicación, no hay aviso, porque no existe una "última vez".

[CAPTURA: aviso del mando con el recuadro discontinuo en su última posición]

### 1.4 Bebida cerca del portátil

- **Bebidas:** `cup`, `wine glass` y `bottle`.
- **Zona de peligro:** la caja del portátil **ampliada un 25 %** de su anchura a izquierda y derecha y un 25 % de su altura arriba y abajo.
- **Condición:** la caja de una bebida se cruza con la zona de peligro, lo que incluye estar encima del portátil.
- **Estabilidad:** el aviso solo aparece si la condición se cumple en **3 de los últimos 5 fotogramas**, para que no parpadee.
- **Justificación del umbral:** al ser relativo al tamaño de la caja del portátil, funciona igual con el portátil cerca o lejos de la cámara. Para un portátil de unos 33 cm de ancho, el 25 % son unos 8 cm: la distancia a la que un golpe con el codo puede volcar la bebida sobre el teclado.

Mensaje: *"Cuidado: tienes una bebida muy cerca del portátil."*

[CAPTURA: aviso con una taza junto al portátil]

### 1.5 Funcionalidad extra: mascota en el sofá

- **Mascotas:** `dog` y `cat`. **Sofá:** `couch`.
- **Condición:** al menos el **50 % del área de la caja de la mascota** queda dentro de la caja del sofá. No se usa el IoU porque la mascota es mucho más pequeña que el sofá: incluso con el animal entero encima, el IoU sería muy bajo.
- **Estabilidad:** 3 de los últimos 5 fotogramas.
- **Mensajes:** *"Tu perro está subido al sofá."* / *"Tu gato está subido al sofá."*
- **Motivación:** el Tutorial 2 pone como ejemplo de cámara inteligente avisar cuando el perro está en una zona de la casa donde no debería estar.

[CAPTURA: aviso de mascota en el sofá. Si no tienes mascota, puedes enseñar a la cámara una foto en el móvil o la tablet e indicarlo]

---

## 2. Backend y rendimiento

### 2.1 Medidas de `detect()` (sin cámara)

Medidas tomadas en este portátil con una imagen de 600×399 (`coco-ssd/demo/image2.jpg`), descartando las dos primeras ejecuciones de calentamiento:

| Backend | `detect()` (mediana) | FPS teóricos solo de inferencia |
|---|---|---|
| WebGPU | ~45 ms | ~22 |
| WebGL | ~46 ms | ~22 |
| WASM | ~154 ms | ~6,5 |
| CPU | ~5 800 ms | ~0,2 |

Observaciones:

- **WebGPU y WebGL** rinden prácticamente igual con este modelo tan ligero (`lite_mobilenet_v2`).
- **WASM** es unas 3,5 veces más lento. La página no está aislada entre orígenes (*cross-origin isolated: no*), así que WASM se ejecuta en un solo hilo.
- **CPU** (JavaScript puro) no sirve para tiempo real.
- El número de tensores (`tf.memory().numTensors`) se mantiene **estable** entre fotogramas gracias a `frame.dispose()`.

### 2.2 FPS con la webcam

[RELLENAR: abre la aplicación con cada `?backend=…`, deja la webcam unos 30 s y anota los FPS y los ms de `detect()` que salen debajo del vídeo]

| Backend | FPS con webcam | `detect()` | numTensors |
|---|---|---|---|
| WebGPU | [FPS] | [ms] | [n] |
| WebGL | [FPS] | [ms] | [n] |
| WASM | [FPS] | [ms] | [n] |
| CPU | [FPS] | [ms] | [n] |

**Backend utilizado:** [WebGPU / WebGL], el backend por defecto en mi navegador. Ronda los [FPS] FPS.

[CAPTURA: línea de métricas con el backend y los FPS]

---

## 3. Limitaciones observadas del modelo COCO-SSD

**Observadas durante el desarrollo:**

- **Personas parcialmente ocultas:** en la imagen de prueba, una persona tapada por los perros obtuvo un score de 0.56. Con el umbral de 0.66 no se muestra, así que en el salón una persona medio tapada por un cojín o tumbada en el sofá podría no contar como "persona presente".
- **Cámara 2D, sin profundidad:** que dos cajas se solapen en la imagen no implica que los objetos se toquen. Una taza delante del portátil, más cerca de la cámara, o un perro en el suelo delante del sofá activan igualmente los avisos.
- **Pestaña en segundo plano:** el navegador ralentiza las pestañas ocultas, así que la detección baja mucho de FPS si la aplicación no está visible.

**A comprobar con la webcam** (confirma, corrige o elimina cada punto según lo que observes):

- [OBSERVACIÓN] **El mando es pequeño:** ¿a qué distancia de la cámara deja de detectarse? ¿Se pierde cuando está sobre el sofá, entre cojines o en la mano?
- [OBSERVACIÓN] **Confusión mando ↔ móvil:** ¿el modelo etiqueta el mando como `cell phone` o al revés? ¿Con qué frecuencia?
- [OBSERVACIÓN] **Poca luz:** ¿qué pasa con las detecciones al bajar la luz del salón?
- [OBSERVACIÓN] **Reflejos de la pantalla:** con la tele o el portátil encendidos, ¿aparecen falsos positivos (objetos detectados *dentro* de la pantalla)?
- [OBSERVACIÓN] **Ocupación del sofá:** ¿el sofá se sigue detectando cuando hay alguien sentado o tiene mantas y cojines encima?
- [OBSERVACIÓN] **Tazas y vasos:** ¿se confunden `cup`, `wine glass`, `bottle` y `vase`?

---

## 4. Posibles mejoras

- **Seguimiento entre fotogramas** (asociar cajas por IoU de un fotograma al siguiente), para mantener la identidad de cada objeto y suavizar posiciones, en lugar de la simple ventana k-de-n.
- **Modelo más preciso:** COCO-SSD admite `cocoSsd.load({ base: "mobilenet_v2" })`, más lento pero más preciso que el `lite_mobilenet_v2` por defecto. También se podrían usar modelos más modernos con LiteRT.js o Transformers.js, que se ven más adelante en la asignatura.
- **Reentrenamiento por transferencia** con fotos del propio salón, sobre todo para el mando, que es el objeto más difícil.
- **Zonas definidas por el usuario:** dibujar a mano la zona del sofá o de la mesa del portátil, en lugar de depender de que el modelo detecte esos muebles en cada fotograma.
- **Persistencia** de la última posición del mando (por ejemplo en `localStorage`), para que sobreviva a recargar la página.
- **Notificaciones** del sistema o sonido opcional cuando aparezca un aviso.
- **Aislamiento entre orígenes** (cabeceras COOP/COEP) para que el backend WASM use varios hilos.

---

## 5. Cómo ejecutar

Ver `README.md`: hay que servir la carpeta en `localhost` (Live Server o `python -m http.server 5500`), abrir el navegador y pulsar **Activar webcam**. El backend se elige con `?backend=webgpu|webgl|wasm|cpu`.
