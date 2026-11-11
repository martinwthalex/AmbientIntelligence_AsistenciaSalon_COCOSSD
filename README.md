# Asistencia en el salón con COCO-SSD

Práctica 1 de Inteligencia Ambiental (MUIAA, UC3M). Aplicación web que analiza la webcam de un salón con el modelo pre-entrenado **COCO-SSD** de **TensorFlow.js 4.22.0** y muestra tres recordatorios:

- **¿Dónde está el mando?** Recuerda la última posición del mando. Si hay una persona y el mando lleva más de un minuto sin verse, avisa y dibuja su última posición.
- **Bebida cerca del portátil.** Avisa si una taza, copa o botella está encima del portátil o muy cerca.
- **Mascota en el sofá** (funcionalidad extra). Avisa si un perro o un gato está subido al sofá.

## Ejecutar

La cámara solo funciona en un contexto seguro, así que hay que servir la carpeta en `localhost`. Hay dos formas:

- **VS Code + Live Server:** botón *Go Live*.
- **Python:**
  ```bash
  python -m http.server 5500
  ```
  Después abre <http://localhost:5500>.

Espera a que se active el botón **Activar webcam** y púlsalo.

### Elegir backend

Como en el boilerplate del curso, se elige con un parámetro en la URL:

```
http://localhost:5500/?backend=webgpu
http://localhost:5500/?backend=webgl
http://localhost:5500/?backend=wasm
http://localhost:5500/?backend=cpu
```

Debajo del vídeo se ven el backend, los FPS (media de 30 fotogramas), el tiempo de `detect()` y `tf.memory().numTensors`.

## Estructura

| Fichero | Contenido |
|---|---|
| `index.html` | Boilerplate del curso + COCO-SSD 2.2.3, vídeo con canvas superpuesto, avisos y métricas |
| `style.css` | Estilos del boilerplate + overlay y avisos |
| `index.js` | `setupTF()` y `environmentReport()` del boilerplate; webcam, bucle de detección (Tutorial 2), dibujo en canvas y avisos |
| `logic.js` | Reglas sin DOM ni TF.js: filtro de clases, geometría de cajas, ventana k-de-n, rastreador del mando, bebida/portátil y mascota/sofá |
| `tests/` | Pruebas de `logic.js` |
| `docs/memoria.md` | Borrador de la memoria |

## Tests

Hace falta Node 18 o superior; no hay dependencias que instalar.

```bash
npm test
```

## Entrega

El .zip debe llevar el código y la memoria en PDF. Por ejemplo, desde PowerShell:

```powershell
Compress-Archive -Path index.html, style.css, index.js, logic.js, memoria.pdf -DestinationPath entrega_P1.zip
```
