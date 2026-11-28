// Nexo Legal — servidor local sin dependencias externas (Node 18+)
// Sirve la interfaz, los datos legales y las explicaciones.
// Las explicaciones salen de la caché (importadas desde un chat o generadas por la API).
// La API de Anthropic es opcional: sin clave, la app funciona con la ficha del artículo y las explicaciones importadas.
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { cargarCorpus } from "./scripts/corpus.mjs";
import { SISTEMA, promptUno, extraerJSON, validar, claveCache } from "./scripts/explicaciones.mjs";

const RAIZ = path.dirname(fileURLToPath(import.meta.url));

// ---------- Configuración (.env) ----------
try {
  for (const l of fs.readFileSync(path.join(RAIZ, ".env"), "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}
const PUERTO = +(process.env.PORT || process.env.PUERTO) || 3000;
const CLAVE = process.env.ANTHROPIC_API_KEY || "";
const MODELO = process.env.MODELO || "claude-sonnet-5-5";
const LIMITE_HORA = +process.env.LIMITE_POR_HORA || 40;

// ---------- Datos ----------
const DIR_DATOS = path.join(RAIZ, "data");
const ARCHIVO_CACHE = path.join(DIR_DATOS, "cache", "explicaciones.json");
let corpus = cargarCorpus(DIR_DATOS);

let cache = {};
try { cache = JSON.parse(fs.readFileSync(ARCHIVO_CACHE, "utf8")); }
catch {
  // El despliegue incluye las explicaciones preparadas; la caché escrita en
  // ejecución permanece separada de los archivos versionados.
  try { cache = JSON.parse(fs.readFileSync(path.join(DIR_DATOS, "explicaciones-iniciales.json"), "utf8")); } catch {}
}
// Las fichas del antiguo "motor local" no son explicaciones: se descartan
for (const [k, v] of Object.entries(cache)) if (v?.modelo === "motor-local") delete cache[k];
let guardando = null;
function guardarCache() {
  clearTimeout(guardando);
  guardando = setTimeout(async () => {
    await fsp.mkdir(path.dirname(ARCHIVO_CACHE), { recursive: true });
    await fsp.writeFile(ARCHIVO_CACHE, JSON.stringify(cache));
  }, 500);
}
const cuantasExplicaciones = () => Object.keys(cache).length;
// Cuáles artículos tienen explicación (para marcarlos en la interfaz)
const conExplicacion = () => {
  const ids = {};
  for (const [k, v] of Object.entries(cache)) {
    const [id] = k.split("|");
    const art = corpus.articulos.get(id);
    if (art && claveCache(art) === k) ids[id] = v.revisada ? "revisada" : "sin-revisar";
  }
  return ids;
};

// ---------- Límite de uso por IP (solo para llamadas a la API) ----------
const usos = new Map();
function permitido(ip) {
  const ahora = Date.now(), ventana = 3600_000;
  const lista = (usos.get(ip) || []).filter(t => ahora - t < ventana);
  if (lista.length >= LIMITE_HORA) { usos.set(ip, lista); return false; }
  lista.push(ahora); usos.set(ip, lista); return true;
}

// ---------- API (opcional) ----------
async function llamarIA(mensajes, maxTokens = 2000) {
  const r = await fetch(`${process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com"}/v1/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": CLAVE, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODELO, max_tokens: maxTokens, system: SISTEMA, messages: mensajes }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message || `Error ${r.status} de la API`);
  return d.content.filter(c => c.type === "text").map(c => c.text).join("");
}

// ---------- HTTP ----------
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2" };

function enviar(res, codigo, cuerpo, tipo = "application/json; charset=utf-8") {
  res.writeHead(codigo, { "content-type": tipo, "cache-control": "no-store" });
  res.end(typeof cuerpo === "string" || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}
// Archivos de texto comprimidos (las leyes pesan varios MB en JSON); se guardan en memoria por fecha de modificación
const comprimidos = new Map();
async function archivo(res, ruta, req) {
  try {
    const tipo = TIPOS[path.extname(ruta)] || "application/octet-stream";
    const acepta = /\bgzip\b/.test(req?.headers["accept-encoding"] || "") && /json|javascript|css|html/.test(tipo);
    if (!acepta) return enviar(res, 200, await fsp.readFile(ruta), tipo);
    const { mtimeMs } = await fsp.stat(ruta);
    let c = comprimidos.get(ruta);
    if (!c || c.mtimeMs !== mtimeMs) { c = { mtimeMs, buf: zlib.gzipSync(await fsp.readFile(ruta)) }; comprimidos.set(ruta, c); }
    res.writeHead(200, { "content-type": tipo, "content-encoding": "gzip", "cache-control": "no-cache", vary: "accept-encoding" });
    res.end(c.buf);
  } catch { enviar(res, 404, { error: "No encontrado" }); }
}
async function leerCuerpo(req) {
  let s = "";
  for await (const c of req) { s += c; if (s.length > 20000) throw new Error("Solicitud demasiado grande"); }
  return s ? JSON.parse(s) : {};
}
const esLocal = ip => ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = decodeURIComponent(url.pathname);
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress;
  try {
    if (req.method === "GET") {
      if (p === "/") return archivo(res, path.join(RAIZ, "public", "index.html"), req);
      if (["/simulador", "/simulador/", "/simulador/examen-final", "/simulador/examen-final/"].includes(p)) {
        return archivo(res, path.join(RAIZ, "public", "simulador", "index.html"), req);
      }
      if (p === "/simulador/preguntas-primer.json") {
        return archivo(res, path.join(RAIZ, "..", "public", "questions.json"), req);
      }
      if (p === "/vendor/cytoscape.min.js") return archivo(res, path.join(RAIZ, "node_modules", "cytoscape", "dist", "cytoscape.min.js"), req);
      if (p === "/api/estado") return enviar(res, 200, { ia: !!CLAVE, modelo: CLAVE ? MODELO : null, leyes: corpus.leyes.size, articulos: corpus.articulos.size, explicaciones: cuantasExplicaciones(), conExplicacion: conExplicacion() });
      if (/^\/data\/[\w-]+\.json$/.test(p)) return archivo(res, path.join(DIR_DATOS, path.basename(p)), req);
      const segura = path.normalize(path.join(RAIZ, "public", p));
      if (segura.startsWith(path.join(RAIZ, "public"))) return archivo(res, segura, req);
      return enviar(res, 404, { error: "No encontrado" });
    }

    if (req.method === "POST" && (p === "/api/explicar" || p === "/api/preguntar")) {
      const cuerpo = await leerCuerpo(req);
      const art = corpus.articulos.get(cuerpo.id);
      if (!art) return enviar(res, 404, { error: "Artículo no encontrado" });

      if (p === "/api/explicar") {
        const clave = claveCache(art);
        if (cache[clave] && !(cuerpo.regenerar && CLAVE)) return enviar(res, 200, { ...cache[clave], cache: true });
        if (!CLAVE) return enviar(res, 404, { sinExplicacion: true, error: "Este artículo todavía no tiene explicación." });
        if (!permitido(ip)) return enviar(res, 429, { error: "Llegaste al límite de explicaciones por hora. Intenta más tarde." });
        const t = await llamarIA([{ role: "user", content: promptUno(art, corpus.contexto(art)) }]);
        const v = validar(extraerJSON(t));
        if (!v.ok) throw new Error("La respuesta de la IA vino incompleta. Intenta de nuevo.");
        const datos = { ...v.datos, origen: "api", modelo: MODELO, revisada: false, generado: new Date().toISOString() };
        cache[clave] = datos; guardarCache();
        return enviar(res, 200, datos);
      }

      // Pregunta libre: solo con API
      if (!CLAVE) return enviar(res, 503, { error: "El tutor necesita la IA, que no está activa en esta instalación." });
      const pregunta = String(cuerpo.pregunta || "").slice(0, 800).trim();
      if (!pregunta) return enviar(res, 400, { error: "Escribe una pregunta" });
      if (!permitido(ip)) return enviar(res, 429, { error: "Llegaste al límite de consultas por hora. Intenta más tarde." });
      const { ley, ruta, relacionados } = corpus.contexto(art);
      const historial = (Array.isArray(cuerpo.historial) ? cuerpo.historial : []).slice(-6)
        .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
      const base = `Estoy estudiando ${ley.nombre}, ${art.etiqueta}${art.rotulo ? " (" + art.rotulo + ")" : ""}. Ubicación: ${ruta}.\nTexto: """${art.texto.slice(0, 8000)}"""${relacionados.length ? "\nRelacionados:\n" + relacionados.join("\n") : ""}\n\nResponde de forma breve y clara (máximo 200 palabras), en texto plano.`;
      const mensajes = historial.length
        ? [{ role: "user", content: base + "\n\nPrimera pregunta: " + historial[0].content }, ...historial.slice(1), { role: "user", content: pregunta }]
        : [{ role: "user", content: base + "\n\nPregunta: " + pregunta }];
      const t = await llamarIA(mensajes, 700);
      return enviar(res, 200, { respuesta: t.trim() });
    }

    // Marcar una explicación como revisada (solo desde esta computadora)
    if (req.method === "POST" && p === "/api/revisar" && esLocal(ip)) {
      const cuerpo = await leerCuerpo(req);
      const art = corpus.articulos.get(cuerpo.id);
      const clave = art && claveCache(art);
      if (!clave || !cache[clave]) return enviar(res, 404, { error: "No hay explicación para ese artículo" });
      cache[clave].revisada = !!cuerpo.revisada; guardarCache();
      return enviar(res, 200, { ok: true, revisada: cache[clave].revisada });
    }

    if (req.method === "POST" && p === "/api/recargar" && esLocal(ip)) {
      corpus = cargarCorpus(DIR_DATOS);
      try { cache = JSON.parse(fs.readFileSync(ARCHIVO_CACHE, "utf8")); } catch {}
      return enviar(res, 200, { ok: true, articulos: corpus.articulos.size, explicaciones: cuantasExplicaciones() });
    }
    enviar(res, 404, { error: "No encontrado" });
  } catch (e) {
    console.error(e);
    enviar(res, 500, { error: e.message || "Error interno" });
  }
});

servidor.listen(PUERTO, () => {
  console.log(`\nNexo Legal en http://localhost:${PUERTO}`);
  console.log(`  ${corpus.articulos.size} artículos de ${corpus.leyes.size} cuerpos legales`);
  console.log(`  ${cuantasExplicaciones()} explicaciones guardadas`);
  console.log(CLAVE ? `  API de IA activa (${MODELO})` : "  Sin API de IA: se muestran la ficha del artículo y las explicaciones importadas (npm run importar)");
  if (!corpus.articulos.size) console.log("  ! No hay datos todavía: ejecuta  npm run ingesta");
});
