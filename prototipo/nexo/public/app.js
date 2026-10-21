// Nexo Legal — interfaz minimalista
// Portal → Nexo Legal o simulador; Nexo conserva sus leyes y artículos.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const app = $("#app");
const pantallaMovil = matchMedia("(max-width: 820px)");
const movil = () => pantallaMovil.matches;

const ICONO = {
  volver: '<svg class="i" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  plegar: '<svg class="i" viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6M19 4v16"/></svg>',
  ant: '<svg class="i" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  sig: '<svg class="i" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  buscar: '<svg class="i" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg>',
  relacionar: '<svg class="i" viewBox="0 0 24 24"><circle cx="6" cy="7" r="2.6"/><circle cx="18" cy="7" r="2.6"/><circle cx="12" cy="18" r="2.6"/><path d="M8.3 8.6 10.6 15.7M15.7 8.6 13.4 15.7M8.6 7h6.8"/></svg>',
  ejemplos: '<svg class="i" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/></svg>',
  indice: '<svg class="i" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  cerrar: '<svg class="i" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  sol: '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  luna: '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M20.5 14.2A8.8 8.8 0 0 1 9.8 3.5a8.8 8.8 0 1 0 10.7 10.7Z"/></svg>',
};

// ---------- Memoria (por navegador) ----------
const mem = (() => { try { return JSON.parse(localStorage.getItem("nexo.v2") || "{}"); } catch { return {}; } })();
mem.porLey ||= {};
const guardar = () => { try { localStorage.setItem("nexo.v2", JSON.stringify(mem)); } catch {} };

// Sin elección manual, el tema sigue la preferencia del dispositivo.
const preferenciaOscura = matchMedia("(prefers-color-scheme: dark)");
if (mem.tema === "light" || mem.tema === "dark") document.documentElement.dataset.theme = mem.tema;
const temaOscuro = () => document.documentElement.dataset.theme
  ? document.documentElement.dataset.theme === "dark" : preferenciaOscura.matches;
function botonTema() {
  const oscuro = temaOscuro();
  return `<button type="button" class="cambiar-tema" aria-label="Tema oscuro" aria-pressed="${oscuro}" title="Cambiar a tema ${oscuro ? "claro" : "oscuro"}">${ICONO[oscuro ? "sol" : "luna"]}</button>`;
}
function actualizarBotonesTema() {
  const oscuro = temaOscuro();
  document.querySelectorAll(".cambiar-tema").forEach(boton => {
    boton.innerHTML = ICONO[oscuro ? "sol" : "luna"];
    boton.setAttribute("aria-pressed", String(oscuro));
    boton.title = `Cambiar a tema ${oscuro ? "claro" : "oscuro"}`;
  });
}
app.addEventListener("click", e => {
  if (!e.target.closest(".cambiar-tema")) return;
  mem.tema = temaOscuro() ? "light" : "dark";
  document.documentElement.dataset.theme = mem.tema;
  guardar();
  actualizarBotonesTema();
});
preferenciaOscura.addEventListener("change", actualizarBotonesTema);

// ---------- Datos ----------
const E = { indice: null, leyes: new Map(), arts: new Map(), nodos: new Map(), entrantes: new Map(), explicaciones: new Map(), conExp: {}, ley: null, art: null, extra: null };
const cargando = new Map();
function cargarLey(id) {
  if (E.leyes.has(id)) return Promise.resolve(E.leyes.get(id));
  if (cargando.has(id)) return cargando.get(id);
  const p = fetch(`/data/${id}.json`).then(r => r.json()).then(d => {
    E.leyes.set(id, d);
    for (const a of d.articulos) E.arts.set(a.id, a);
    const recorrer = n => { E.nodos.set(n.id, n); n.hijos.forEach(recorrer); };
    recorrer(d.estructura);
    for (const a of d.articulos) for (const r of a.refs || []) if (r.a) {
      if (!E.entrantes.has(r.a)) E.entrantes.set(r.a, new Set());
      E.entrantes.get(r.a).add(a.id);
    }
    // orden de lectura = orden de la estructura
    d.orden = [];
    const seguir = n => { d.orden.push(...n.arts); n.hijos.forEach(seguir); };
    seguir(d.estructura);
    return d;
  });
  cargando.set(id, p);
  return p;
}
const infoLey = id => E.indice.leyes.find(l => l.id === id);
const leyDe = artId => artId.split(":")[0];

// Una explicación larga comparte el scroll de la página, sin scroll interno.
function actualizarExplicacionFija() {
  const caja = $(".explica");
  if (caja) caja.classList.toggle("cabe-en-pantalla", caja.getBoundingClientRect().height <= innerHeight - 64);
}
const observadorExplicacion = new ResizeObserver(actualizarExplicacionFija);
addEventListener("resize", actualizarExplicacionFija);

function sincronizarPanel() {
  const ley = $(".ley"), panel = $(".panel"), lectura = $("#lectura");
  if (!ley) return;
  if (!movil()) ley.classList.remove("movil-abierto");
  const abierto = movil() && ley.classList.contains("movil-abierto");
  panel.inert = movil() && !abierto;
  lectura.inert = abierto;
  $(".abrir-panel")?.setAttribute("aria-expanded", String(abierto));
  $(".plegar")?.setAttribute("aria-expanded", String(!ley.classList.contains("cerrado")));
}
function cerrarPanel(devolverFoco = true) {
  $(".ley")?.classList.remove("movil-abierto");
  sincronizarPanel();
  if (devolverFoco && movil()) $(".abrir-panel")?.focus();
}
pantallaMovil.addEventListener("change", () => {
  const focoEnPanel = $(".panel")?.contains(document.activeElement);
  sincronizarPanel();
  if (movil() && focoEnPanel) $(".abrir-panel")?.focus();
});

// ---------- Etiquetas ----------
const ORD = { primera: 1, segunda: 2, tercera: 3, cuarta: 4, quinta: 5, sexta: 6, septima: 7, octava: 8, novena: 9, decima: 10, unica: 1 };
function corta(a, pos) {
  if (a.preambulo) return "Pre";
  if (a.regimenTransicion) return `RT${a.num.replace(/\D/g, "")}`;
  if (a.disposicion) {
    const tipo = norm(a.etiqueta).match(/transitori|general|derogatori|reformatori|final|interpretativ/)?.[0] || "d";
    return { transitori: "T", general: "G", derogatori: "D", reformatori: "R", final: "F", interpretativ: "I" }[tipo] + (pos ?? "");
  }
  return a.num;
}
const quitarNota = t => t.replace(/^\((?:Reformad|Agregad|Sustituid|Derogad|Añadid|Incorporad|Interpretad|Renumerad)[^)]*\)\.?\s*[-–—]*\s*/i, "");
const nombreArt = a => a.rotulo || (a.preambulo ? a.etiqueta : quitarNota(a.texto).replace(/\s+/g, " ").slice(0, 70));

// ---------- Rutas ----------
function ir(hash) { if (location.hash !== hash) location.hash = hash; else enrutar(); }
async function enrutar() {
  const hashSolicitado = location.hash;
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  if (!h || h === "inicio") return portal();
  try { await prepararNexo(); } catch {
    app.innerHTML = `<section class="portal-error"><h1>No se pudo cargar Nexo Legal</h1><p>Comprueba la conexión y vuelve a intentarlo.</p><a href="#/">Volver al inicio</a></section>`;
    return;
  }
  if (location.hash !== hashSolicitado) return;
  if (["nexo", "leyes", "destacados", "progreso"].includes(h)) {
    portadas();
    if (h !== "nexo") document.getElementById(h)?.scrollIntoView();
    return;
  }
  const leyId = h.includes(":") ? leyDe(h) : h;
  if (!infoLey(leyId)) return portadas();
  await cargarLey(leyId);
  if (location.hash !== hashSolicitado) return;
  const d = E.leyes.get(leyId);
  let artId = h.includes(":") ? h : (mem.porLey[leyId] || primerArticulo(d));
  if (!E.arts.has(artId)) artId = primerArticulo(d);
  mostrarArticulo(leyId, artId);
  // el resto de leyes, en segundo plano, para las relaciones entre leyes
  for (const l of E.indice.leyes) cargarLey(l.id).then(() => { if (E.extra === "relacionar" && E.art) pintarExtra(); });
}
const primerArticulo = d => (d.articulos.find(a => a.num === "1" && !a.disposicion && !a.regimenTransicion) || d.articulos.find(a => !a.preambulo) || d.articulos[0]).id;
addEventListener("hashchange", enrutar);

// ---------- Portal común ----------
function portal() {
  E.ley = null; E.art = null; E.extra = null;
  observadorExplicacion.disconnect();
  delete document.documentElement.dataset.ley;
  document.title = "Tu espacio de estudio jurídico";
  const libro = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 12c-6-5-13-5-19-3v28c6-2 13-2 19 3 6-5 13-5 19-3V9c-6-2-13-2-19 3Z"/><path d="M24 12v28M11 17c3-1 5 0 7 1m-7 6c3-1 5 0 7 1m12-7c2-1 4-2 7-1m-7 8c2-1 4-2 7-1"/></svg>';
  const examen = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 9H9v34h30V9h-7M18 5h12v8H18zM26 22h7m-7 11h7M14 22l3 3 5-6m-8 14 3 3 5-6"/></svg>';
  app.innerHTML = `<div class="portal">
    <header class="portal-nav">
      <a class="portal-marca" href="#/" aria-label="Inicio de estudio jurídico"><span class="portal-logo" aria-hidden="true">N</span><span>Estudio jurídico<small>Derecho · Ecuador</small></span></a>
      ${botonTema()}
    </header>
    <section class="portal-presentacion" aria-labelledby="portal-titulo">
      <p class="portal-eyebrow">UN ESPACIO PARA APRENDER</p>
      <h1 id="portal-titulo">Lee, comprende<br>y pon a prueba lo que sabes.</h1>
      <p>Elige cómo quieres estudiar hoy. Tus leyes y tu práctica, en un mismo lugar.</p>
    </section>
    <section class="portal-tarjetas" aria-label="Herramientas de estudio">
      <a class="portal-tarjeta" href="#/nexo">
        <div class="portal-tarjeta-cab"><span class="portal-ilustracion">${libro}</span><span class="portal-numero">01 / CONSULTA</span></div>
        <h2>Nexo Legal</h2><p>Explora las leyes de Ecuador artículo por artículo, con explicaciones sencillas y conexiones entre normas.</p>
        <ul class="portal-detalles"><li>Lectura de leyes</li><li>Explicaciones y ejemplos</li></ul>
        <span class="portal-entrar">Entrar a Nexo Legal <span aria-hidden="true">↗</span></span>
      </a>
      <a class="portal-tarjeta" href="/simulador/">
        <div class="portal-tarjeta-cab"><span class="portal-ilustracion">${examen}</span><span class="portal-numero">02 / PRÁCTICA</span></div>
        <h2>Simulador de Derecho</h2><p>Practica por asignatura, resuelve preguntas y revisa tus resultados para preparar el examen final.</p>
        <ul class="portal-detalles"><li>6 asignaturas</li><li>Intentos y resultados</li></ul>
        <span class="portal-entrar">Entrar al simulador <span aria-hidden="true">↗</span></span>
      </a>
    </section>
    <footer class="portal-pie"><span>Dos formas de estudiar. Un mismo objetivo.</span><span>A tu ritmo, desde cualquier dispositivo.</span></footer>
  </div>`;
  scrollTo(0, 0);
}

const enlaceInicio = () => `<a href="#/" class="volver-inicio" aria-label="Volver al inicio">${ICONO.volver}<span>Inicio</span></a>`;

// ---------- Portadas ----------
const ICONO_LEY = {
  "constitucion": "/img/ley-constitucion.png",
  "coip": "/img/ley-coip.png",
  "codigo-civil": "/img/ley-civil.png",
  "cogep": "/img/ley-cogep.png",
  "codigo-trabajo": "/img/ley-trabajo.png",
  "codigo-tributario": "/img/ley-tributario.png",
  "lrti": "/img/ley-lrti.png",
  "ley-seguridad-social": "/img/ley-seguridad-social.png"
};

function portadas() {
  E.ley = null; E.art = null;
  observadorExplicacion.disconnect();
  delete document.documentElement.dataset.ley;
  document.title = "Nexo Legal — Plataforma de Estudio Jurídico";
  const ult = mem.ultimo && E.arts.get(mem.ultimo);
  const ultInfo = mem.ultimo && infoLey(leyDe(mem.ultimo));

  app.innerHTML = `<div class="inicio-frame">
    <!-- HERO WAVE BANNER -->
    <header class="hero-wave-section">
      <div class="hero-glow-1"></div>
      <div class="hero-glow-2"></div>

      <!-- Barra de navegación -->
      <nav class="hero-nav" aria-label="Navegación principal">
        <a class="brand-group" href="#/nexo">
          <div class="brand-icon-box">
            <svg viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
          </div>
          <div class="brand-text">
            Nexo Legal
            <span class="brand-badge">Ecuador</span>
          </div>
        </a>

        <div class="hero-actions">${enlaceInicio()}<div class="nav-links">
          <a href="#leyes" class="nav-link">Cuerpos Legales</a>
          <a href="#destacados" class="nav-link">Artículos Clave</a>
          <a href="#progreso" class="nav-link">Mi Sesión</a>
          ${mem.ultimo && ultInfo ? `<a class="btn-nav-capsule" href="#/${esc(mem.ultimo)}">Continuar: ${esc(ultInfo.corto)}</a>` : `<button class="btn-nav-capsule" onclick="location.hash='#/coip:140'">Explorar COIP</button>`}
        </div>${botonTema()}</div>
      </nav>

      <!-- Hero Body: Texto izquierda, Avatar 3D derecha -->
      <div class="hero-body">
        <div class="hero-text-col">
          <div class="hero-tag">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            Plataforma de Estudio Jurídico
          </div>
          <h1 class="hero-title">Estudia el Derecho ecuatoriano como un mapa vivo</h1>
          <p class="hero-subtitle">Navega 8 cuerpos legales consolidados con sus últimas reformas oficiales, descubre conexiones directas entre artículos y comprende la doctrina con explicaciones claras.</p>

          <div class="hero-features-row">
            <div class="feature-item">
              <div class="feature-icon-circle">
                <svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>
              </div>
              <span>Leyes oficiales vigentes</span>
            </div>
            <div class="feature-item">
              <div class="feature-icon-circle">
                <svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>
              </div>
              <span>8 Códigos consolidados</span>
            </div>
            <div class="feature-item">
              <div class="feature-icon-circle">
                <svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>
              </div>
              <span>Explicaciones pedagógicas</span>
            </div>
            <div class="feature-item">
              <div class="feature-icon-circle">
                <svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>
              </div>
              <span>100% interactivo</span>
            </div>
          </div>
        </div>

        <!-- Avatar 3D y Portal Neón -->
        <div class="hero-avatar-wrapper">
          <div class="avatar-portal-halo">
            <img src="/img/hero-avatar.png" alt="Estudiante de Derecho en el Portal Neón con burbujas de leyes" class="avatar-img">
          </div>
        </div>
      </div>

      <!-- Divisor Ondulado -->
      <svg class="wave-divider" viewBox="0 0 1440 60" preserveAspectRatio="none">
        <path d="M0,0 C320,55 720,60 1100,25 C1260,10 1360,35 1440,55 L1440,60 L0,60 Z"></path>
      </svg>
    </header>

    <!-- CUERPOS LEGALES OFICIALES (8 LEYES CON ICONOS 3D) -->
    <section class="laws-section" id="leyes">
      <div class="section-header-row">
        <div>
          <h2 class="sec-title">Cuerpos Legales Oficiales</h2>
          <p class="sec-subtitle">Selecciona una ley para explorar su índice sistemático y el mapa de conexiones</p>
        </div>
        <span class="sec-tag-counter">8 Leyes Vigentes</span>
      </div>

      <div class="laws-grid-3d">${E.indice.leyes.map(l => {
        const anio = (l.version || "").match(/\d{4}/)?.[0];
        const iconSrc = ICONO_LEY[l.id] || "/img/ley-constitucion.png";
        return `<a class="law-card-3d" href="#/${esc(l.id)}" data-ley="${esc(l.id)}">
          <div class="law-icon-box">
            <span class="law-area-pill">${esc(l.area || "")}</span>
            <img src="${iconSrc}" alt="Icono 3D ${esc(l.nombre)}" class="law-icon-img">
          </div>
          <h3 class="law-title-text">${esc(l.nombre)}</h3>
          <div class="law-meta-footer">
            <span class="law-count-bold">${l.articulos.toLocaleString("es-EC")} arts</span>
            ${l.desactualizada ? '<span class="law-version-badge warning" title="Revisión sugerida">Edición anterior</span>' : `<span class="law-version-badge" title="${esc(l.version || '')}">${anio ? 'Ref. ' + anio : 'Vigente'}</span>`}
          </div>
        </a>`;
      }).join("")}</div>
    </section>

    <!-- ARTÍCULOS DESTACADOS Y WIDGET DE PROGRESO -->
    <section class="featured-section" id="destacados">
      <div class="section-header-row">
        <div>
          <h2 class="sec-title">Artículos y Temas Destacados</h2>
          <p class="sec-subtitle">Casos esenciales para preparación de exámenes de grado y litigación</p>
        </div>
      </div>

      <div class="featured-layout">
        <!-- Trío de Tarjetas de Artículos -->
        <div class="cards-trio-grid">
          <!-- Tarjeta 1: CRE 66 -->
          <a class="featured-card" href="#/constitucion:66">
            <div class="featured-photo-box">
              <img src="/img/estudiante-constitucion.png" alt="Estudiante de Derecho Constitucional" class="featured-photo-img">
            </div>
            <h4 class="featured-card-title">CRE Art. 66 · Vida Digna</h4>
            <p class="featured-card-desc">Inviolabilidad de la vida y derechos fundamentales. Base dogmática del sistema constitucional ecuatoriano.</p>
            <div class="featured-card-foot">
              <div class="star-rating">★★★★★</div>
              <span class="btn-card-action">Estudiar</span>
            </div>
          </a>

          <!-- Tarjeta 2: COIP 140 -->
          <a class="featured-card" href="#/coip:140">
            <div class="featured-photo-box">
              <img src="/img/estudiante-coip.png" alt="Estudiante de Derecho Penal" class="featured-photo-img">
            </div>
            <h4 class="featured-card-title">COIP Art. 140 · Asesinato</h4>
            <p class="featured-card-desc">Tipo penal cualificado de 26 a 30 años de privación de libertad. Análisis detallado de sus 10 causales taxativas.</p>
            <div class="featured-card-foot">
              <div class="star-rating">★★★★★</div>
              <span class="btn-card-action">Estudiar</span>
            </div>
          </a>

          <!-- Tarjeta 3: Código del Trabajo -->
          <a class="featured-card" href="#/codigo-trabajo">
            <div class="featured-photo-box">
              <img src="/img/profesional-trabajo.png" alt="Estudiante de Derecho Laboral" class="featured-photo-img">
            </div>
            <h4 class="featured-card-title">Código del Trabajo</h4>
            <p class="featured-card-desc">Contratos individuales, jornada laboral y despidos intempestivos bajo la última codificación ministerial.</p>
            <div class="featured-card-foot">
              <div class="star-rating">★★★★☆</div>
              <span class="btn-card-action">Estudiar</span>
            </div>
          </a>
        </div>

        <!-- Widget Azul Marino de Progreso -->
        <aside class="progress-widget-card" id="progreso">
          <img src="/img/wave-glass.png" alt="Onda de cristal" class="widget-wave-decor">

          <div>
            <h3 class="widget-title">Mi Sesión de Estudio</h3>

            <div class="widget-icon-row">
              <div class="widget-circle-icon active" title="Artículos revisados">
                <svg viewBox="0 0 24 24"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/></svg>
              </div>
              <div class="widget-circle-icon" title="Conexiones de grafo">
                <svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="8" r="3"/><circle cx="12" cy="18" r="3"/><path d="m8.5 7.5 7 1M8 8.5l3 7M16.5 10.5l-3 5"/></svg>
              </div>
              <div class="widget-circle-icon" title="Explicaciones pedagógicas">
                <svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              </div>
              <div class="widget-circle-icon" title="Notas personales">
                <svg viewBox="0 0 24 24"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
              </div>
            </div>

            <!-- Stepper de avance -->
            <div class="stepper-container">
              <div class="stepper-line-bg">
                <div class="stepper-line-active" id="progressLine" style="width: 65%;"></div>
              </div>
              <div class="stepper-dots-row">
                <span class="stepper-dot active" data-pct="25"></span>
                <span class="stepper-dot active" data-pct="50"></span>
                <span class="stepper-dot active" data-pct="65"></span>
                <span class="stepper-dot" data-pct="85"></span>
                <span class="stepper-dot" data-pct="100"></span>
              </div>
            </div>
          </div>

          <div class="widget-foot-box">
            <p class="widget-sub-label">Has explorado 18 de 25 artículos de la sección de Delitos contra la Vida. ¡Estás a un 65% de completar el módulo!</p>
            <a class="btn-cyan-cta" href="${mem.ultimo ? '#/' + esc(mem.ultimo) : '#/coip:140'}">
              ${mem.ultimo ? 'Continuar Estudio' : 'Explorar COIP Art. 140'}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
            </a>
          </div>
        </aside>
      </div>
    </section>

    <!-- Paginación estética inferior -->
    <footer class="pagination-dots">
      <span class="page-dot active"></span>
      <span class="page-dot"></span>
      <span class="page-dot"></span>
      <span class="page-dot"></span>
    </footer>
  </div>`;

  // Interactividad de los puntos del stepper
  document.querySelectorAll(".stepper-dot").forEach(dot => {
    dot.addEventListener("click", () => {
      const pct = dot.dataset.pct;
      const line = $("#progressLine");
      if (line) line.style.width = pct + "%";
      document.querySelectorAll(".stepper-dot").forEach(d => {
        d.classList.toggle("active", Number(d.dataset.pct) <= Number(pct));
      });
    });
  });

  scrollTo(0, 0);
}

// ---------- Ley y artículo ----------
function pintarLey(leyId) {
  const d = E.leyes.get(leyId), l = infoLey(leyId);
  E.ley = leyId;
  document.documentElement.dataset.ley = leyId;
  document.documentElement.style.removeProperty("--c");
  app.innerHTML = `<div class="ley${mem.panel === "cerrado" ? " cerrado" : ""}">
    <aside class="panel" id="panel-articulos" aria-label="Artículos de ${esc(l.nombre)}">
      <div class="panel-cab">
        <a class="volver" href="#/nexo" title="Todas las leyes" aria-label="Volver a todas las leyes">${ICONO.volver}</a>
        <div class="titulo"><b>${esc(l.nombre)}</b><small>${l.articulos.toLocaleString("es-EC")} artículos</small></div>
        <button class="plegar" title="Mostrar u ocultar nombres" aria-controls="lista" aria-expanded="${mem.panel !== "cerrado"}" aria-label="Mostrar u ocultar los nombres de los artículos">${ICONO.plegar}</button>
        <button class="cerrar-panel" aria-label="Cerrar lista de artículos">${ICONO.cerrar}</button>
      </div>
      <label class="filtro">${ICONO.buscar}<span class="oculto">Buscar artículo</span><input id="filtro" type="search" placeholder="Número o palabra" autocomplete="off"></label>
      <nav class="lista" id="lista"></nav>
    </aside>
    <div class="velo"></div>
    <section class="lectura" id="lectura"></section>
  </div>`;
  pintarLista();
  $(".plegar").onclick = () => { const c = $(".ley").classList.toggle("cerrado"); mem.panel = c ? "cerrado" : "abierto"; guardar(); sincronizarPanel(); $(".item.actual")?.scrollIntoView({ block: "center" }); };
  $(".velo").onclick = () => cerrarPanel();
  $(".cerrar-panel").onclick = () => cerrarPanel();
  let t; $("#filtro").oninput = e => { clearTimeout(t); t = setTimeout(() => pintarLista(e.target.value), 120); };
  $("#lista").onclick = e => {
    const b = e.target.closest("[data-art]"); if (!b) return;
    cerrarPanel();
    if ($("#filtro").value) { $("#filtro").value = ""; E.art = E.arts.get(b.dataset.art); pintarLista(); }
    ir(`#/${b.dataset.art}`);
  };
}

function pintarLista(filtro = "") {
  const d = E.leyes.get(E.ley), f = norm(filtro.trim());
  const coincide = a => !f || norm(a.num) === f || norm(a.num).startsWith(f + ".") || norm(a.rotulo + " " + a.texto.slice(0, 400)).includes(f);
  let html = "";
  const recorrer = (n, ruta) => {
    const r = n.tipo === "ley" ? [] : [...ruta, `${n.etiqueta}${n.nombre ? " · " + n.nombre : ""}`];
    const items = n.arts.map(id => E.arts.get(id)).filter(a => a && coincide(a));
    if (items.length) {
      if (r.length) html += `<div class="grupo">${esc(r.at(-1))}</div>`;
      const disp = n.arts.map(id => E.arts.get(id)).filter(a => a?.disposicion);
      html += items.map(a => `<button class="item${a.id === E.art?.id ? " actual" : ""}" ${a.id === E.art?.id ? 'aria-current="true"' : ""} data-art="${a.id}" title="${esc(a.etiqueta)}${a.rotulo ? " · " + esc(a.rotulo) : ""}">
        <span class="n">${esc(corta(a, a.disposicion ? disp.indexOf(a) + 1 : null))}</span><span class="t">${esc(nombreArt(a))}</span>${E.conExp[a.id] ? '<span class="exp" title="Tiene explicación"></span>' : ""}</button>`).join("");
    }
    n.hijos.forEach(h => recorrer(h, r));
  };
  recorrer(d.estructura, []);
  $("#lista").innerHTML = html || `<p class="grupo">Sin resultados para «${esc(filtro)}».</p>`;
}

function mostrarArticulo(leyId, artId) {
  if (E.ley !== leyId || !$(".ley")) pintarLey(leyId);
  const a = E.arts.get(artId), d = E.leyes.get(leyId), l = infoLey(leyId);
  E.art = a; E.extra = null;
  mem.ultimo = a.id; mem.porLey[leyId] = a.id; guardar();
  document.title = `${l.sigla} ${a.etiqueta} · Nexo Legal`;
  if (location.hash !== `#/${a.id}`) history.replaceState(null, "", `#/${a.id}`);

  document.querySelectorAll(".item.actual").forEach(x => { x.classList.remove("actual"); x.removeAttribute("aria-current"); });
  const it = $(`.item[data-art="${CSS.escape(a.id)}"]`);
  if (it) { it.classList.add("actual"); it.setAttribute("aria-current", "true"); it.scrollIntoView({ block: "nearest" }); }

  const i = d.orden.indexOf(a.id), ant = d.orden[i - 1], sig = d.orden[i + 1];
  const ruta = a.ruta.map(id => E.nodos.get(id)).filter(Boolean);
  $("#lectura").innerHTML = `<article class="hoja-art">
    <div class="herramientas-lectura">${enlaceInicio()}<button class="abrir-panel" aria-controls="panel-articulos" aria-expanded="false">${ICONO.indice}Artículos</button>${botonTema()}</div>
    <div class="ruta">${ruta.map(n => `<span>${esc(n.etiqueta)}${n.nombre ? ` · ${esc(n.nombre)}` : ""}</span>`).join("") || `<span>${esc(l.nombre)}</span>`}</div>
    <div class="encabezado">
      <div><h1><span class="sig">${esc(l.sigla)}</span>${esc(a.etiqueta.replace(/^Art\./, "Artículo"))}</h1>${a.rotulo ? `<p class="rotulo">${esc(a.rotulo)}</p>` : ""}</div>
      <div class="pasos">
        <button id="ant" ${ant ? "" : "disabled"} aria-label="Artículo anterior" title="Anterior (←)">${ICONO.ant}</button>
        <button id="sig" ${sig ? "" : "disabled"} aria-label="Artículo siguiente" title="Siguiente (→)">${ICONO.sig}</button>
      </div>
    </div>
    ${l.version ? `<p class="version${l.desactualizada ? " vieja" : ""}">Texto ${esc(l.version)}${l.desactualizada ? ". Puede haber reformas posteriores." : ""}</p>` : ""}
    <div class="cuerpo">
    <div class="texto">${textoHTML(a)}</div>
    <section class="explica">
      <div id="explicacion"><h2>En palabras sencillas</h2><p class="vacio">Cargando…</p></div>
      <div class="iconos">
        <button id="b-relacionar" aria-pressed="false" aria-controls="extra" data-tip="Relacionar con otras leyes" aria-label="Relacionar con otras leyes">${ICONO.relacionar}<span>Relacionar</span><span class="cuenta" id="cuenta-rel" hidden></span></button>
        <button id="b-ejemplos" aria-pressed="false" aria-controls="extra" data-tip="Ver ejemplos" aria-label="Ver ejemplos">${ICONO.ejemplos}<span>Ejemplos</span></button>
      </div>
      <div class="extra" id="extra" hidden></div>
    </section>
    </div>
    <p class="aviso">Verifica la versión vigente en el Registro Oficial. Las explicaciones son apoyo de estudio generado con IA, no asesoría legal.</p>
  </article>`;
  $("#lectura").scrollTop = 0; scrollTo(0, 0);
  $("#ant").onclick = () => ant && ir(`#/${ant}`);
  $("#sig").onclick = () => sig && ir(`#/${sig}`);
  $(".abrir-panel").onclick = () => { $(".ley").classList.add("movil-abierto"); sincronizarPanel(); $(".cerrar-panel").focus(); $(".item.actual")?.scrollIntoView({ block: "center" }); };
  sincronizarPanel();
  observadorExplicacion.disconnect();
  observadorExplicacion.observe($(".explica"));
  $("#b-relacionar").onclick = () => alternarExtra("relacionar");
  $("#b-ejemplos").onclick = () => alternarExtra("ejemplos");
  contarRelaciones();
  cargarExplicacion(a);
}

function textoHTML(a) {
  const porNum = new Map();
  for (const r of a.refs || []) if (r.a) { const n = r.a.split(":")[1]; if (!porNum.has(n) || leyDe(r.a) === a.ley) porNum.set(n, r.a); }
  const re = /\b(art[íi]culos?|arts?\.)(\s+)(\d+(?:\.\d+)?(?:(?:\s*,\s*|\s+y\s+|\s+e\s+|\s+o\s+|\s+(?:al|a|hasta(?:\s+el)?)\s+|\s*[-–]\s*)\d+(?:\.\d+)?)*)/gi;
  const enlazar = t => esc(t).replace(re, (m, pal, sp, nums) => pal + sp + nums.replace(/\d+(?:\.\d+)?/g, n => porNum.has(n) ? `<a class="ref" href="#/${porNum.get(n)}">${n}</a>` : n));
  const out = [];
  for (const par of a.texto.split("\n")) {
    const nota = par.match(/^\((?:Reformad|Agregad|Sustituid|Derogad|Añadid|Incorporad|Interpretad|Renumerad)[^)]*\)\.?\s*[-–—]*\s*/i);
    if (nota) { out.push(`<p class="nota">${esc(nota[0].replace(/[.\s\-–—]+$/, ""))}</p>`); const resto = par.slice(nota[0].length); if (resto) out.push(`<p>${enlazar(resto)}</p>`); continue; }
    if (/^Nota:/i.test(par) || /^(?:Mediante|De conformidad con)\s+(?:Sentencia|Resoluci)/i.test(par)) { out.push(`<p class="nota">${esc(par)}</p>`); continue; }
    out.push(`<p${/^(\d+(\.\d+)?[.)]|[a-z]\))\s/.test(par) ? ' class="num"' : ""}>${enlazar(par)}</p>`);
  }
  return out.join("");
}

// ---------- Explicación ----------
async function cargarExplicacion(a) {
  let d = E.explicaciones.get(a.id);
  if (d === undefined) {
    try {
      const r = await fetch("/api/explicar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: a.id }) });
      d = r.ok ? await r.json() : null;
    } catch { d = null; }
    E.explicaciones.set(a.id, d);
  }
  if (E.art?.id !== a.id) return;
  const caja = $("#explicacion");
  const parrafos = s => String(s || "").split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");
  caja.innerHTML = d
    ? `<h2>En palabras sencillas</h2>${d.idea_central ? `<p class="idea">${esc(d.idea_central)}</p>` : ""}<div class="sencillo">${parrafos(d.sencillo)}</div>
       <p class="meta">${d.revisada ? "Explicación revisada" : "Explicación generada con IA, sin revisar"}.</p>`
    : `<h2>En palabras sencillas</h2><p class="vacio">Este artículo todavía no tiene explicación. Mientras tanto, revisa con qué otras normas se relaciona.</p>`;
  const nEj = d?.ejemplos?.length || 0;
  $("#b-ejemplos").dataset.tip = nEj ? `Ver ${nEj} ejemplo${nEj > 1 ? "s" : ""}` : "Sin ejemplos todavía";
}

// ---------- Relacionar / Ejemplos ----------
function relaciones(a) {
  const sale = (a.refs || []).filter(r => r.a).map(r => r.a);
  const entra = [...(E.entrantes.get(a.id) || [])];
  const todas = new Map();
  for (const id of sale) todas.set(id, "cita");
  for (const id of entra) todas.set(id, todas.has(id) ? "mutua" : "citado");
  return [...todas].filter(([id]) => E.arts.has(id) || !E.leyes.has(leyDe(id)));
}
function contarRelaciones() {
  const n = relaciones(E.art).length;
  const c = $("#cuenta-rel"); if (!c) return;
  c.hidden = !n; c.textContent = n;
}
function alternarExtra(tipo) {
  E.extra = E.extra === tipo ? null : tipo;
  $("#b-relacionar").setAttribute("aria-pressed", E.extra === "relacionar");
  $("#b-ejemplos").setAttribute("aria-pressed", E.extra === "ejemplos");
  pintarExtra();
  if (E.extra) $("#extra").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
}
function pintarExtra() {
  const caja = $("#extra"); if (!caja) return;
  const a = E.art;
  if (!E.extra) { caja.hidden = true; return; }
  caja.hidden = false;
  contarRelaciones();
  if (E.extra === "ejemplos") {
    const d = E.explicaciones.get(a.id);
    caja.innerHTML = `<h3>Ejemplos</h3>` + (d?.ejemplos?.length
      ? d.ejemplos.map(x => `<div class="ejemplo"><b>${esc(x.titulo)}</b><p>${esc(x.caso)}</p><p class="aplica">${esc(x.aplicacion)}</p></div>`).join("")
      : `<p class="externas">Este artículo todavía no tiene ejemplos.</p>`);
    return;
  }
  const rel = relaciones(a).filter(([id]) => E.arts.has(id));
  const grupos = new Map();
  for (const [id, tipo] of rel) { const l = leyDe(id); if (!grupos.has(l)) grupos.set(l, []); grupos.get(l).push([id, tipo]); }
  const orden = [...grupos.keys()].sort((x, y) => (x === a.ley) - (y === a.ley));
  const etiqueta = { cita: "este artículo lo cita", citado: "cita a este artículo", mutua: "se citan mutuamente" };
  const externas = [...new Set((a.refs || []).filter(r => r.externa && !/^Ley\s+(?:s\/n|No\.?|N[°º])/i.test(r.externa)).map(r => `${r.externa}, art. ${r.num}`))];
  // Sin citas directas: buscar el tema (rótulo) en las demás leyes
  const tema = a.rotulo && a.rotulo.length >= 5 && a.rotulo.split(/\s+/).length <= 6 ? norm(a.rotulo) : "";
  const menciones = [];
  if (tema) for (const [lid, d] of E.leyes) {
    if (lid === a.ley) continue;
    for (const x of d.articulos) {
      if (menciones.length >= 6) break;
      if (norm(x.rotulo).includes(tema) || norm(x.texto).includes(tema)) menciones.push(x);
    }
  }
  const pendientes = E.indice.leyes.length - E.leyes.size;
  caja.innerHTML = `<h3>Relación con otras normas</h3>` +
    (orden.length ? orden.map(lid => `<div class="rel-ley"><b>${esc(lid === a.ley ? `Dentro de ${infoLey(lid).corto}` : infoLey(lid).nombre)}</b>
      ${grupos.get(lid).map(([id, tipo]) => { const x = E.arts.get(id); return `<a class="rel" href="#/${id}"><strong>${esc(x.etiqueta)}${x.rotulo ? " · " + esc(x.rotulo) : ""}</strong><em>${etiqueta[tipo]}</em><span>${esc(quitarNota(x.texto).slice(0, 170))}…</span></a>`; }).join("")}</div>`).join("")
      : `<p class="externas">No encontramos citas directas entre este artículo y otros artículos cargados.</p>`) +
    (menciones.length ? `<div class="rel-tema"><p>Otras leyes que mencionan «${esc(a.rotulo.toLowerCase())}»:</p>${menciones.map(x => `<a class="rel" href="#/${x.id}"><strong>${esc(infoLey(x.ley).corto)} · ${esc(x.etiqueta)}${x.rotulo ? " · " + esc(x.rotulo) : ""}</strong><span>${esc(fragmento(x.texto, tema))}</span></a>`).join("")}</div>` : "") +
    (externas.length ? `<p class="externas">También menciona: ${externas.map(esc).join("; ")} (normas aún no incluidas).</p>` : "") +
    (pendientes > 0 ? `<p class="externas">Cargando ${pendientes} ley${pendientes > 1 ? "es" : ""} más…</p>` : "");
}

function fragmento(texto, tema) {
  const t = quitarNota(texto).replace(/\s+/g, " "), i = norm(t).indexOf(tema);
  if (i < 0) return t.slice(0, 170) + "…";
  const ini = Math.max(0, i - 70);
  return (ini ? "…" : "") + t.slice(ini, ini + 190) + "…";
}

// ---------- Teclado ----------
addEventListener("keydown", e => {
  if (movil() && $(".ley.movil-abierto")) {
    if (e.key === "Escape") { e.preventDefault(); cerrarPanel(); }
    if (e.key === "Tab") {
      const controles = [...$(".panel").querySelectorAll('a[href], button, input')].filter(x => !x.disabled && x.getClientRects().length);
      const primero = controles[0], ultimo = controles.at(-1);
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo?.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero?.focus(); }
    }
    return;
  }
  if (!E.art || /input|textarea/i.test(document.activeElement?.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowLeft") $("#ant")?.click();
  if (e.key === "ArrowRight") $("#sig")?.click();
});

// Nexo carga sus datos al entrar; el portal y el simulador no dependen de ellos.
let preparandoNexo;
function prepararNexo() {
  if (E.indice) return Promise.resolve();
  return preparandoNexo ||= (async () => {
    try {
      const respuesta = await fetch("/data/indice.json");
      if (!respuesta.ok) throw new Error("Índice no disponible");
      E.indice = await respuesta.json();
      try { E.conExp = (await (await fetch("/api/estado")).json()).conExplicacion || {}; } catch {}
    } catch (error) { preparandoNexo = null; throw error; }
  })();
}
enrutar();
