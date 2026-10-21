// Carga los datos procesados (data/*.json) y arma el contexto de un artículo.
import fs from "node:fs";
import path from "node:path";

export function cargarCorpus(dirDatos) {
  const leyes = new Map(), articulos = new Map(), nodos = new Map();
  let indice;
  try { indice = JSON.parse(fs.readFileSync(path.join(dirDatos, "indice.json"), "utf8")); }
  catch { return { leyes, articulos, nodos, contexto: () => null }; }
  for (const l of indice.leyes) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(dirDatos, `${l.id}.json`), "utf8"));
      leyes.set(l.id, d);
      for (const a of d.articulos) articulos.set(a.id, a);
      const recorrer = n => { nodos.set(n.id, n); n.hijos.forEach(recorrer); };
      recorrer(d.estructura);
    } catch (e) { console.warn(`No se pudo cargar ${l.id}: ${e.message}`); }
  }
  function contexto(art) {
    const ley = leyes.get(art.ley);
    const ruta = art.ruta.map(id => nodos.get(id)).filter(Boolean).map(n => `${n.etiqueta}${n.nombre ? ": " + n.nombre : ""}`).join(" › ");
    const relacionados = (art.refs || []).filter(r => r.a && articulos.has(r.a)).slice(0, 5).map(r => {
      const x = articulos.get(r.a);
      return `- ${leyes.get(x.ley)?.corto} ${x.etiqueta}${x.rotulo ? " (" + x.rotulo + ")" : ""}: ${x.texto.slice(0, 700)}`;
    });
    return { ley, ruta, relacionados };
  }
  return { leyes, articulos, nodos, contexto };
}
