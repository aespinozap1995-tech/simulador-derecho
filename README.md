# Portal de estudio jurídico

La página principal permite elegir entre Nexo Legal y el Simulador de Derecho. Ambas herramientas se sirven desde `prototipo/nexo/` con `npm start` ejecutado en `prototipo/`.

## Render: conservar la configuración existente

- Root Directory: `prototipo`
- Build Command: `npm ci && npm run build`
- Start Command: `npm start`

El servidor admite `PORT`, como requiere Render. Incluye leyes, imágenes y explicaciones preparadas; no necesita una clave de IA para consultar el contenido. Los intentos guardados de la aplicación anterior se migran al abrir el simulador, conservando los originales.

La implementación original de Next.js se conserva; puede compilarse con `npm run build:simulador` y ejecutarse con `npm run start:simulador`.

# Simulador de examen final — Carrera de Derecho

Proyecto académico y aplicación beta de un simulador de exámenes para seis asignaturas de la carrera de Derecho.

La aplicación desplegable se encuentra en `prototipo/`. Consulta su README para ejecutar y desplegar el simulador.

## Versión individual sin instalación

El archivo `simulador-examen-final.html` contiene la interfaz y el banco de preguntas completo. Puede copiarse a otra computadora y abrirse con doble clic, sin servidor ni conexión a internet.

Para reconstruirlo después de actualizar el banco:

```bash
node scripts/build_standalone.mjs
```

## Render

- Root Directory: `prototipo`
- Build Command: `npm ci && npm run build`
- Start Command: `npm start`
- Node: `22.13.0` o posterior

Los PDF y las fuentes originales se mantienen fuera del repositorio.
