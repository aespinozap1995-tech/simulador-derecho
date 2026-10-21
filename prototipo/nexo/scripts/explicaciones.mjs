// Piezas compartidas para las explicaciones: el servidor (API opcional) y los scripts
// exportar/importar (explicaciones generadas con una suscripción de chat, sin API).
import crypto from "node:crypto";

export const VERSION_FORMATO = 1;

// La explicación queda atada al texto exacto del artículo: si una reforma cambia el texto, se invalida sola.
export const huella = texto => crypto.createHash("sha1").update(texto).digest("hex").slice(0, 10);
export const claveCache = art => `${art.id}|${huella(art.texto)}`;

export const SISTEMA = `Eres un tutor de Derecho ecuatoriano para estudiantes universitarios de primeros niveles.
Explicas normas con lenguaje claro, preciso y sin perder rigor jurídico.
Reglas:
- Trabaja solo con el texto normativo que se te entrega. No inventes números de artículos, sentencias, autores ni doctrina. Si mencionas otro artículo, que sea uno de los relacionados entregados.
- Los ejemplos son casos hipotéticos y cotidianos en Ecuador, con nombres genéricos (Ana, Luis, una empresa de Guayaquil...). Deja claro qué parte del artículo se aplica.
- Si el artículo es ambiguo o su aplicación depende de otras normas no entregadas, dilo con una frase.
- No des asesoría legal sobre casos reales; es material de estudio.
- Responde en español neutro de Ecuador.`;

export const FORMATO = `{
 "sencillo": "explicación en 2 a 4 párrafos cortos, como se lo explicarías a una compañera de clase",
 "idea_central": "una sola frase que resuma el artículo",
 "puntos_clave": ["3 a 5 elementos que hay que recordar para un examen"],
 "ejemplos": [{"titulo": "título breve", "caso": "situación hipotética", "aplicacion": "cómo se aplica el artículo"}],
 "errores_comunes": ["1 a 3 confusiones típicas de estudiantes"],
 "repaso": [{"pregunta": "pregunta de examen", "respuesta": "respuesta breve"}],
 "conexiones": "1 o 2 frases sobre cómo se relaciona con los artículos relacionados entregados (cadena vacía si no hay)"
}`;

// ctx: { ley, ruta, relacionados: [texto] }
export function bloqueArticulo(art, ctx) {
  return `Cuerpo legal: ${ctx.ley.nombre}${ctx.ley.version ? ` (versión: ${ctx.ley.version})` : ""}
Ubicación: ${ctx.ruta || "—"}
${art.etiqueta}${art.rotulo ? " — " + art.rotulo : ""}
Texto:
"""${art.texto.slice(0, 9000)}"""
${ctx.relacionados.length ? "\nArtículos relacionados (citados por este):\n" + ctx.relacionados.join("\n") : ""}`;
}

export function promptUno(art, ctx) {
  return `${bloqueArticulo(art, ctx)}

Devuelve SOLO un objeto JSON válido, sin texto antes ni después, con esta forma:
${FORMATO}
Incluye 2 ejemplos y 3 preguntas de repaso.`;
}

// Lote para pegar en un chat: varias explicaciones en una sola respuesta
export function promptLote(items) {
  return `${SISTEMA}

Vas a explicar ${items.length} artículos. Para CADA uno genera un objeto con esta forma, más el campo "id" exactamente como aparece en su encabezado:
${FORMATO}
Incluye 2 ejemplos y 3 preguntas de repaso por artículo.

Responde SOLO con un arreglo JSON válido [ {...}, {...} ], sin texto antes ni después y sin bloques de código.

${items.map(({ art, ctx }) => `=== id: ${art.id} ===\n${bloqueArticulo(art, ctx)}`).join("\n\n")}`;
}

export function extraerJSON(t) {
  const limpio = String(t).replace(/```(?:json)?/gi, "");
  const iObj = limpio.indexOf("{"), iArr = limpio.indexOf("[");
  const esArr = iArr >= 0 && (iObj < 0 || iArr < iObj);
  const a = esArr ? iArr : iObj, b = limpio.lastIndexOf(esArr ? "]" : "}");
  if (a < 0 || b < a) throw new Error("No se encontró JSON en la respuesta.");
  return JSON.parse(limpio.slice(a, b + 1));
}

// Valida y normaliza; devuelve { ok, datos, faltan }
export function validar(x) {
  const arr = v => (Array.isArray(v) ? v : []);
  const datos = {
    idea_central: String(x?.idea_central || "").trim(),
    sencillo: String(x?.sencillo || "").trim(),
    puntos_clave: arr(x?.puntos_clave).map(String).filter(Boolean),
    ejemplos: arr(x?.ejemplos).filter(e => e && (e.caso || e.aplicacion)).map(e => ({ titulo: String(e.titulo || "Ejemplo"), caso: String(e.caso || ""), aplicacion: String(e.aplicacion || "") })),
    errores_comunes: arr(x?.errores_comunes).map(String).filter(Boolean),
    repaso: arr(x?.repaso).filter(r => r && r.pregunta).map(r => ({ pregunta: String(r.pregunta), respuesta: String(r.respuesta || "") })),
    conexiones: String(x?.conexiones || "").trim(),
  };
  const faltan = ["idea_central", "sencillo"].filter(k => !datos[k]).concat(datos.puntos_clave.length ? [] : ["puntos_clave"]);
  return { ok: faltan.length === 0, datos, faltan };
}
