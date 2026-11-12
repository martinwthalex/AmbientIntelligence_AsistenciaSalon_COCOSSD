# Asistencia en el salón con COCO-SSD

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
