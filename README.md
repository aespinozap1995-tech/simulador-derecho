# Portal de estudio jurídico

En la portada del sitio hay tres accesos:

- **Nexo Legal** para consultar leyes y explicaciones.
- **Simulador por asignaturas** para elegir una materia y cuántas preguntas practicar.
- **Simulador examen final** para resolver 40 preguntas sin repetir en un intento. Cada asignatura disponible aparece en un bloque identificado. Con las seis asignaturas actuales, los bloques tienen de 5 a 8 preguntas elegidas al azar. El bloque de Legislación Social I usa las cinco preguntas disponibles.

Los dos modos usan el banco del segundo semestre y guardan el progreso por separado en el navegador. Desde la práctica por asignaturas también se puede continuar un intento del primer semestre que ya estuviera guardado en el mismo navegador.

## Ejecutar el portal

Desde `prototipo`, usa `npm start`. El servidor arranca en `http://localhost:3000` y acepta la variable `PORT`. Requiere Node 22.13.0 o posterior.

Para el servicio existente en Render:

- Root Directory: `prototipo`
- Build Command: `npm ci && npm run build`
- Start Command: `npm start`

## Actualizar el banco

Desde la raíz del repositorio, ejecuta `node scripts/import_second_semester.mjs "ruta/al/Segundo semestre"`. El importador busca un banco Markdown dentro de `Simuladores` en cada asignatura y genera `prototipo/nexo/public/simulador/preguntas-segundo.json`. Ejecuta `npm test` desde `prototipo` para validar el banco y la composición del examen final.

Los PDF de origen se conservan fuera del repositorio.

## Archivo del primer semestre

El simulador original de Next.js puede compilarse con `npm run build:simulador` y ejecutarse con `npm run start:simulador` desde `prototipo`. El archivo `simulador-examen-final.html` corresponde a esa versión y se puede abrir sin conexión. Para reconstruir ese archivo, ejecuta `node scripts/build_standalone.mjs` desde la raíz del repositorio.
