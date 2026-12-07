import { FINAL_COUNT, finalQuestions, shuffle } from "./exam.mjs";

const finalMode = location.pathname.startsWith("/simulador/examen-final");
const title = finalMode ? "Simulador examen final" : "Simulador por asignaturas";
const finalSubject = { code: "examen-final", name: "Examen final" };
const draftKey = finalMode ? "simulador-derecho-s2-final" : "simulador-derecho-s2-asignaturas";
const previousDraftKey = "simulador-derecho-activo";
const historyKey = "simulador-derecho-intentos";
const root = document.querySelector("#app");
const themeButton = document.querySelector("#tema-simulador");
const simulatorThemeKey = "simulador-derecho-tema";
const modeIcon = finalMode ? "portal-examen-final.webp" : "portal-asignaturas.webp";
document.title = `${title} · Derecho`;

const previousSubjects = [
  { code: "DER101", name: "Introducción al Derecho" },
  { code: "DER102", name: "Lógica y Dialéctica Jurídica" },
  { code: "DER104", name: "Teoría General del Estado y Sociología Jurídica" },
  { code: "DER105", name: "Expresión Oral y Redacción Jurídica" },
  { code: "DER106", name: "Historia y Filosofía del Derecho" },
  { code: "C10", name: "Investigación" },
];
const subjectIcons = {
  constitucional: "sim-constitucional.webp",
  internacional: "sim-internacional.webp",
  "derechos-humanos": "sim-derechos-humanos.webp",
  "legislacion-social": "sim-legislacion-social.webp",
  sistemas: "sim-sistemas.webp",
  sujetos: "sim-sujetos.webp",
};

function illustration(file, className) {
  return `<img class="${className}" src="/img/${file}" alt="" width="96" height="96">`;
}

function subjectIcon(code) {
  return Object.hasOwn(subjectIcons, code) ? subjectIcons[code] : "portal-asignaturas.webp";
}

let subjects = [];
let bank = [];
let previousBank;
const state = {
  screen: "home", subject: null, questions: [], index: 0, answers: {}, submitted: {},
  seconds: 0, paused: false, tips: true, feedback: true, font: "medium", timer: null,
};
let message = "";

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const button = (id, listener) => {
  document.getElementById(id)?.addEventListener("click", listener);
};

function storage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function attempts() {
  const saved = storage(historyKey, []);
  return Array.isArray(saved) ? saved : [];
}

function migratePreviousAttempts() {
  if (localStorage.getItem("simulador-derecho-migracion-v1")) return;
  const prior = storage("aula-juridica-active-attempt", null);
  if (!storage(previousDraftKey, null) && prior?.version === 1 && Array.isArray(prior.questionIds) && prior.questionIds.length) {
    const answers = {};
    const submitted = {};
    prior.questionIds.forEach((id, i) => {
      if (Object.hasOwn(prior.answers ?? {}, i)) answers[id] = prior.answers[i];
      if (prior.submitted?.[i]) submitted[id] = true;
    });
    localStorage.setItem(previousDraftKey, JSON.stringify({
      subjectCode: prior.subjectCode, questionIds: prior.questionIds, index: prior.questionIndex,
      answers, submitted, seconds: prior.secondsElapsed, paused: true,
      tips: prior.tipsEnabled, feedback: prior.feedbackEnabled, font: prior.fontSize,
    }));
  }

  const oldResults = storage("aula-juridica-attempts", []);
  if (!localStorage.getItem(historyKey) && Array.isArray(oldResults)) {
    localStorage.setItem(historyKey, JSON.stringify(oldResults.map(result => ({
      ...result, subject: result.subjectName || result.subject,
    }))));
  }
  localStorage.setItem("simulador-derecho-migracion-v1", "1");
}

function setTheme() {
  const dark = storage(simulatorThemeKey, "light") === "dark";
  document.body.classList.toggle("dusk", dark);
  document.body.classList.toggle("font-small", state.font === "small");
  document.body.classList.toggle("font-large", state.font === "large");
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  themeButton.setAttribute("aria-pressed", String(dark));
  const label = dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro";
  themeButton.setAttribute("aria-label", label);
  themeButton.title = label;
  themeButton.innerHTML = dark
    ? '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/></svg>'
    : '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.5 14.2A8.8 8.8 0 0 1 9.8 3.5a8.8 8.8 0 1 0 10.7 10.7Z"/></svg>';
  const internal = document.querySelector("#themeBtn");
  if (internal) internal.textContent = dark ? "Tema claro" : "Tema oscuro";
}

function toggleTheme() {
  const nextTheme = document.body.classList.contains("dusk") ? "light" : "dark";
  localStorage.setItem(simulatorThemeKey, JSON.stringify(nextTheme));
  setTheme();
}

function formatTime(seconds = 0) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function persist() {
  const { activeKey, subject, questions, index, answers, submitted, seconds, paused, tips, feedback, font } = state;
  localStorage.setItem(activeKey, JSON.stringify({
    subjectCode: subject.code, questionIds: questions.map(question => question.id),
    index, answers, submitted, seconds, paused, tips, feedback, font,
  }));
}

function stopTimer() {
  clearInterval(state.timer);
  state.timer = null;
}

function startTimer() {
  stopTimer();
  state.timer = setInterval(() => {
    state.seconds++;
    document.querySelector("#clock").textContent = formatTime(state.seconds);
    persist();
  }, 1000);
}

function saveBeforeLeaving() {
  if (state.screen !== "exam") return;
  state.paused = true;
  stopTimer();
  persist();
}

function savedSubject(key, saved) {
  if (key === previousDraftKey) return previousSubjects.find(subject => subject.code === saved?.subjectCode);
  if (finalMode) return saved?.subjectCode === finalSubject.code ? finalSubject : undefined;
  return subjects.find(subject => subject.code === saved?.subjectCode);
}

function renderHome() {
  stopTimer();
  state.screen = "home";
  setTheme();
  const keys = finalMode ? [draftKey] : [draftKey, previousDraftKey];
  const saved = keys.map((key, index) => {
    const attempt = storage(key, null);
    const subject = savedSubject(key, attempt);
    if (!subject || !Array.isArray(attempt.questionIds) || !attempt.questionIds.length) return "";
    const summary = key === previousDraftKey ? "Intento guardado · Primer semestre" : "Intento guardado";
    return `<section class="resume-box">
      <span><small>${summary}</small><strong>${esc(subject.name)}</strong>
        <em>Pregunta ${esc((attempt.index ?? 0) + 1)} · ${esc(formatTime(attempt.seconds))} empleados</em></span>
      <div class="resume-actions">
        <button class="btn primary" id="${index ? "resumeLegacyBtn" : "resumeBtn"}" data-resume="${key}">Continuar donde quedé</button>
        <button class="btn" data-close-saved="${key}">Cerrar intento</button>
      </div>
    </section>`;
  }).join("");
  const history = attempts().filter(attempt => (attempt.mode === "final") === finalMode).slice(0, 6);
  const historyItems = history.map(attempt => `<span class="attempt-chip">${esc(attempt.subject)} · <b>${esc(attempt.percentage)}%</b></span>`).join("");
  const options = finalMode
    ? `<section class="final-start"><p>${FINAL_COUNT} preguntas en bloques por asignatura.</p>
        <button type="button" class="btn primary" id="startFinal">Empezar examen final</button></section>`
    : `<section class="subjects" aria-label="Asignaturas">${subjects.map(subject => `
        <button type="button" class="subject" data-subject="${subject.code}">
          ${illustration(subjectIcon(subject.code), "subject-icon")}
          <span><strong>${esc(subject.name)}</strong><em>${subject.total} preguntas disponibles</em></span>
        </button>`).join("")}</section>`;
  root.innerHTML = `<header class="top"><div class="title">${illustration(modeIcon, "mode-icon")}
    <h1>${title}</h1><p>Segundo semestre</p></div></header>
    <main class="home">
      ${message ? `<p class="home-notice" role="alert">${esc(message)}</p>` : ""}
      ${saved}${options}
      <section class="history"><span class="history-label">Intentos recientes</span>
        <div class="attempts">${historyItems || '<span class="history-label">Todavía no hay resultados guardados.</span>'}</div>
      </section>
    </main>`;
  root.querySelectorAll("[data-subject]").forEach(element => {
    element.onclick = () => openCount(subjects.find(subject => subject.code === element.dataset.subject));
  });
  root.querySelectorAll("[data-resume]").forEach(element => {
    element.onclick = () => resume(element.dataset.resume, element);
  });
  root.querySelectorAll("[data-close-saved]").forEach(element => {
    element.onclick = () => closeAttempt(element.dataset.closeSaved);
  });
  button("startFinal", startFinal);
}

function openCount(subject) {
  const dialog = document.createElement("dialog");
  dialog.className = "dialog";
  const counts = [...new Set([10, 20, 30, subject.total])].filter(count => count <= subject.total);
  dialog.innerHTML = `<button class="close" aria-label="Cerrar">×</button>
    <h2>${esc(subject.name)}</h2><p>Elige cuántas preguntas tendrá este intento.</p>
    <div class="counts">${counts.map(count => `
      <button data-count="${count}"><strong>${count}</strong><span>preguntas</span></button>`).join("")}</div>`;
  document.body.append(dialog);
  dialog.setAttribute("aria-label", `Configurar intento de ${subject.name}`);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.querySelectorAll("[data-count]").forEach(element => {
    element.onclick = () => {
      dialog.close();
      const questions = shuffle(bank.filter(question => question.subject_code === subject.code)).slice(0, Number(element.dataset.count));
      begin(subject, questions);
    };
  });
  dialog.showModal();
}

function startFinal() {
  try {
    begin(finalSubject, finalQuestions(subjects, bank));
  } catch (error) {
    message = error.message;
    renderHome();
  }
}

function begin(subject, questions) {
  if (storage(draftKey, null) && !confirm("¿Quieres reemplazar el intento guardado por uno nuevo?")) return;
  openAttempt(draftKey, subject, questions, {});
}

async function loadBank(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("No se pudo cargar el banco de preguntas. Intenta de nuevo.");
  return response.json();
}

async function resume(key, action) {
  const saved = storage(key, null);
  const subject = savedSubject(key, saved);
  if (!subject || !Array.isArray(saved.questionIds)) return;
  action.disabled = true;
  try {
    const fromPrevious = key === previousDraftKey;
    if (fromPrevious && !previousBank) {
      previousBank = (await loadBank("/simulador/preguntas-primer.json")).questions.filter(question => question.active);
    }
    const indexed = new Map((fromPrevious ? previousBank : bank).map(question => [question.id, question]));
    const questions = saved.questionIds.map(id => indexed.get(id));
    if (!questions.length || questions.some(question => !question)) {
      throw new Error("El intento guardado contiene preguntas que el banco no pudo recuperar.");
    }
    openAttempt(key, subject, questions, saved);
  } catch (error) {
    message = error.message;
    renderHome();
  }
}

function openAttempt(activeKey, subject, questions, saved) {
  message = "";
  Object.assign(state, {
    activeKey, subject, questions, screen: "exam",
    index: Math.max(0, Math.min(Number(saved.index) || 0, questions.length - 1)),
    answers: saved.answers || {}, submitted: saved.submitted || {}, initialOrders: {},
    seconds: Number(saved.seconds) || 0, paused: false,
    tips: saved.tips !== false, feedback: saved.feedback !== false, font: saved.font || "medium",
  });
  renderExam();
  startTimer();
}

function selected(question) {
  return state.answers[question.id];
}

function hasAnswer(question) {
  const value = selected(question);
  if (question.question_type === "matching") return Boolean(value && question.answer.pairs.every(pair => value[pair.left]));
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

function isCorrect(question) {
  if (!hasAnswer(question)) return false;
  const value = selected(question);
  const { answer, question_type: type } = question;
  if (type === "matching") return answer.pairs.every(pair => value[pair.left] === pair.right);
  if (type === "ordering") return JSON.stringify(value) === JSON.stringify(answer.ordered_items);
  if (type === "multiple_choice") return JSON.stringify([...value].sort()) === JSON.stringify([...answer.option_ids].sort());
  return value === answer.option_ids[0];
}

function renderNavigation() {
  const entries = [];
  let previousCode;
  state.questions.forEach((item, index) => {
    if (finalMode && item.subject_code !== previousCode) {
      entries.push(`<span class="qgrid-subject">${esc(subjectName(item))}</span>`);
      previousCode = item.subject_code;
    }
    entries.push(`<button data-index="${index}" class="${index === state.index ? "current " : ""}${hasAnswer(item) ? "answered" : ""}"
      ${index === state.index ? 'aria-current="step"' : ""} aria-label="Pregunta ${index + 1}">${index + 1}</button>`);
  });
  return entries.join("");
}

function subjectName(question) {
  return finalMode ? subjects.find(subject => subject.code === question.subject_code)?.name : state.subject.name;
}

function renderExam(focusQuestion = false) {
  const q = state.questions[state.index];
  const done = Boolean(state.submitted[q.id]);
  const answered = state.questions.filter(hasAnswer).length;
  persist();
  const oldNavigation = root.querySelector(".qgrid")?.scrollTop ?? 0;
  const paused = state.paused
    ? '<div class="pause-screen"><strong>Intento en pausa</strong><p>Tu progreso está guardado.</p><button class="btn primary" id="continueOverlay">Continuar intento</button></div>'
    : "";
  root.innerHTML = `<section class="exam${finalMode ? " final-exam" : ""}">
    <header class="exam-head">
      <button class="exam-brand" id="homeBtn">${illustration(modeIcon, "mode-icon")}<strong>${title}</strong></button>
      <div class="identity"><small>Asignatura</small><strong>${esc(subjectName(q))}</strong></div>
      <div class="tools">
        <div class="toolset" aria-label="Tamaño de letra">${["small", "medium", "large"].map((font, i) => `
          <button data-font="${font}" class="${state.font === font ? "active" : ""}" aria-label="Letra ${["pequeña", "mediana", "grande"][i]}">A</button>`).join("")}
        </div>
        <button class="theme-btn" id="themeBtn"></button>
        <div class="clock"><small>${state.paused ? "Cronómetro pausado" : "Tiempo empleado"}</small><strong id="clock">${formatTime(state.seconds)}</strong></div>
      </div>
    </header>
    <div class="progress"><span style="width:${100 * (state.index + 1) / state.questions.length}%"></span></div>
    <div class="exam-main">
      <aside class="side">
        <div class="side-title"><strong>Preguntas</strong><span>${answered}/${state.questions.length}</span></div>
        <div class="attempt-controls">
          <button class="attempt-control" id="pauseBtn">${state.paused ? "Continuar" : "Pausar"}</button>
          <button class="attempt-control" id="saveExitBtn" aria-label="Guardar y salir">Guardar</button>
          <button class="attempt-control finish" id="finishSideBtn" aria-label="Terminar y ver resultado">Terminar</button>
          <button class="attempt-control close-attempt" id="closeAttemptBtn" aria-label="Cerrar intento">Cerrar</button>
        </div>
        <div class="session">
          ${q.tip ? `<label><input id="tipsToggle" type="checkbox" ${state.tips ? "checked" : ""}> Consejos</label>` : ""}
          <label><input id="feedbackToggle" type="checkbox" ${state.feedback ? "checked" : ""}> Retroalimentación</label>
        </div>
        <div class="qgrid" aria-label="Navegación de preguntas">${renderNavigation()}</div>
      </aside>
      <article class="panel">
        ${paused}
        <div ${state.paused ? "inert" : ""}>
          <div class="labels"><span class="current-subject">${illustration(subjectIcon(q.subject_code), "subject-icon")}${esc(subjectName(q))}</span><span>Pregunta ${state.index + 1} de ${state.questions.length}</span></div>
          <h1 class="prompt" tabindex="-1">${esc(q.prompt)}</h1>
          ${state.tips && q.tip ? `<details class="tip"><summary>Consejo</summary><p>${esc(q.tip)}</p></details>` : ""}
          <div id="answerArea">${answerMarkup(q, done)}</div>
          ${done && state.feedback ? feedbackMarkup(q) : ""}
          <div class="actions">
            <button class="btn" id="prevBtn" ${state.index === 0 ? "disabled" : ""}>Anterior</button>
            <div class="actions-right">
              ${done ? "" : `<button class="btn primary" id="submitBtn" ${hasAnswer(q) ? "" : "disabled"}>Comprobar</button>`}
              ${state.index === state.questions.length - 1 ? '<button class="btn primary" id="finishBtn">Finalizar intento</button>' : '<button class="btn primary" id="nextBtn">Siguiente</button>'}
            </div>
          </div>
        </div>
      </article>
    </div>
  </section>`;
  setTheme();
  const grid = root.querySelector(".qgrid");
  grid.scrollTop = oldNavigation;
  revealCurrentQuestion();
  if (focusQuestion) root.querySelector(".prompt").focus({ preventScroll: true });
  bindExam(q, done);
}

function revealCurrentQuestion() {
  const grid = root.querySelector(".qgrid");
  const current = grid?.querySelector(".current");
  if (!current) return;
  const bounds = grid.getBoundingClientRect();
  const item = current.getBoundingClientRect();
  if (item.top < bounds.top) grid.scrollTop -= bounds.top - item.top;
  else if (item.bottom > bounds.bottom) grid.scrollTop += item.bottom - bounds.bottom;
  if (item.left < bounds.left) grid.scrollLeft -= bounds.left - item.left;
  else if (item.right > bounds.right) grid.scrollLeft += item.right - bounds.right;
}

function orderItems(q) {
  if (selected(q)) return selected(q);
  state.initialOrders[q.id] ??= shuffle(q.answer.ordered_items);
  return state.initialOrders[q.id];
}

function matchChoices(q) {
  state.matchChoices ??= {};
  const options = q.answer.pairs.map(pair => pair.right);
  if (options.length !== new Set(options).size) return [...new Set(options)];
  return state.matchChoices[q.id] ??= shuffle(options);
}

function answerMarkup(q, done) {
  const value = selected(q);
  const disabled = done ? "disabled" : "";
  if (q.question_type === "matching") {
    const choices = matchChoices(q);
    return `<div class="matching">${done ? "" : `<div class="match-bank">${choices.map(right =>
      `<span class="match-token" draggable="true" data-match-token="${esc(right)}">${esc(right)}</span>`).join("")}</div>`}
      ${q.answer.pairs.map(({ left }) => `<div class="match-row">
        <span class="match-left">${esc(left)}</span><span aria-hidden="true" class="match-arrow">→</span>
        <div class="match-choice">
          <div class="match-drop ${value?.[left] ? "filled" : ""}" data-drop-left="${esc(left)}">${esc(value?.[left] || "Arrastra aquí una opción")}</div>
          <select data-match="${esc(left)}" aria-label="${esc(left)}" ${disabled}>
            <option value="">Selecciona una opción</option>
            ${choices.map(right => `<option value="${esc(right)}" ${value?.[left] === right ? "selected" : ""}>${esc(right)}</option>`).join("")}
          </select>
        </div>
      </div>`).join("")}</div>`;
  }
  if (q.question_type === "ordering") {
    const items = orderItems(q);
    return `<div class="ordering">${items.map((item, i) => `<div class="order-item" draggable="${!done}" data-order="${i}">
      <span class="order-num">${i + 1}</span><span class="order-text">${esc(item)}</span>
      <span class="order-actions">
        <button data-up="${i}" ${done || i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
        <button data-down="${i}" ${done || i === items.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
      </span></div>`).join("")}</div>`;
  }
  return `<div class="options">${q.options.map(option => {
    const chosen = q.question_type === "multiple_choice" ? value?.includes(option.id) : option.id === value;
    const result = done ? (q.answer.option_ids.includes(option.id) ? " right" : chosen ? " wrong" : "") : "";
    return `<button class="option${chosen ? " selected" : ""}${result}" data-option="${esc(option.id)}" aria-pressed="${Boolean(chosen)}" ${disabled}>
      <span class="letter">${esc(option.id)}</span><span class="text">${esc(option.text)}</span></button>`;
  }).join("")}</div>`;
}

function answerText(q, value) {
  if (!value) return "Sin respuesta";
  if (q.question_type === "matching") return Object.entries(value).map(([left, right]) => `${left} → ${right}`).join(" · ");
  if (q.question_type === "ordering") return value.join(" → ");
  return [value].flat().map(id => `${id}. ${q.options.find(option => option.id === id)?.text ?? ""}`).join(" · ");
}

function feedbackMarkup(q) {
  const ok = isCorrect(q);
  const correct = q.answer.pairs ? Object.fromEntries(q.answer.pairs.map(pair => [pair.left, pair.right]))
    : q.answer.ordered_items ?? q.answer.option_ids;
  const value = selected(q);
  const explanation = q.explanation || q.feedback_correct;
  const reason = q.why_options_are_wrong?.[value] || q.feedback_incorrect;
  const source = q.answer_source;
  return `<div class="feedback ${ok ? "good" : "bad"}">
    <b>${ok ? "✓ ¡Correcto!" : "× Esta vez no es correcto."}</b>
    ${ok ? "" : `<p class="answer-line"><b>Tu respuesta:</b> ${esc(answerText(q, value))}</p>`}
    <p class="answer-line"><b>Respuesta correcta:</b> ${esc(answerText(q, correct))}</p>
    ${explanation ? `<p><b>Por qué:</b> ${esc(explanation)}</p>` : ""}
    ${!ok && reason ? `<p><b>Por qué no corresponde:</b> ${esc(reason)}</p>` : ""}
    ${q.memory_key || q.tip ? `<p class="memory"><b>Para recordar:</b> ${esc(q.memory_key || q.tip)}</p>` : ""}
    ${q.common_confusion ? `<p><b>No confundir:</b> ${esc(q.common_confusion)}</p>` : ""}
    ${source?.url?.startsWith("https://") ? `<p><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></p>` : ""}
  </div>`;
}

function bindExam(q, done) {
  button("homeBtn", saveAndExit);
  button("saveExitBtn", saveAndExit);
  button("themeBtn", toggleTheme);
  button("pauseBtn", togglePause);
  button("continueOverlay", togglePause);
  button("finishSideBtn", finishExam);
  button("closeAttemptBtn", () => closeAttempt(state.activeKey));
  if (state.paused) return;

  const navigate = index => { state.index = index; renderExam(true); };
  root.querySelectorAll("[data-index]").forEach(element => {
    element.onclick = () => navigate(Number(element.dataset.index));
  });
  root.querySelectorAll("[data-font]").forEach(element => {
    element.onclick = () => { state.font = element.dataset.font; renderExam(); };
  });
  root.querySelectorAll("#tipsToggle, #feedbackToggle").forEach(element => {
    element.onchange = () => {
      state[element.id === "tipsToggle" ? "tips" : "feedback"] = element.checked;
      renderExam();
    };
  });
  button("prevBtn", () => navigate(state.index - 1));
  button("nextBtn", () => navigate(state.index + 1));
  button("finishBtn", finishExam);
  if (done) return;

  function answer(value) {
    state.answers[q.id] = value;
    renderExam();
  }

  button("submitBtn", () => { state.submitted[q.id] = true; renderExam(); });
  root.querySelectorAll("[data-option]").forEach(element => {
    element.onclick = () => {
      const { option } = element.dataset;
      if (q.question_type !== "multiple_choice") return answer(option);
      const chosen = selected(q) || [];
      answer(chosen.includes(option) ? chosen.filter(id => id !== option) : [...chosen, option]);
    };
  });
  root.querySelectorAll("[data-match]").forEach(element => {
    element.onchange = () => answer({ ...selected(q), [element.dataset.match]: element.value });
  });
  root.querySelectorAll("[data-match-token]").forEach(element => {
    element.ondragstart = event => event.dataTransfer.setData("text/plain", element.dataset.matchToken);
  });
  root.querySelectorAll("[data-drop-left]").forEach(element => {
    element.ondragover = event => event.preventDefault();
    element.ondrop = event => {
      event.preventDefault();
      const value = event.dataTransfer.getData("text/plain");
      if (matchChoices(q).includes(value)) answer({ ...selected(q), [element.dataset.dropLeft]: value });
    };
  });
  function move(from, to) {
    const items = [...orderItems(q)];
    if (!Number.isInteger(from) || from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return;
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    answer(items);
  }
  root.querySelectorAll("[data-up], [data-down]").forEach(element => {
    element.onclick = () => {
      const index = Number(element.dataset.up ?? element.dataset.down);
      move(index, element.hasAttribute("data-up") ? index - 1 : index + 1);
    };
  });
  root.querySelectorAll("[data-order]").forEach(element => {
    element.ondragstart = event => event.dataTransfer.setData("text/plain", element.dataset.order);
    element.ondragover = event => event.preventDefault();
    element.ondrop = event => {
      event.preventDefault();
      const index = event.dataTransfer.getData("text/plain");
      if (index) move(Number(index), Number(element.dataset.order));
    };
  });
}

function togglePause() {
  state.paused = !state.paused;
  renderExam();
  if (state.paused) stopTimer();
  else startTimer();
}

function saveAndExit() {
  saveBeforeLeaving();
  renderHome();
}

function closeAttempt(key) {
  if (!confirm("¿Cerrar este intento? Se perderán el progreso y las respuestas guardadas.")) return;
  localStorage.removeItem(key);
  renderHome();
}

function finishExam() {
  if (state.screen !== "exam") return;
  stopTimer();
  const score = state.questions.filter(isCorrect).length;
  const total = state.questions.length;
  const result = {
    id: Date.now(), subject: state.subject.name, score, total, percentage: Math.round(score / total * 100),
    durationSeconds: state.seconds, date: new Date().toLocaleString("es-EC"), mode: finalMode ? "final" : "subject",
  };
  localStorage.setItem(historyKey, JSON.stringify([result, ...attempts()].slice(0, 20)));
  localStorage.removeItem(state.activeKey);
  state.screen = "results";
  root.innerHTML = `<main class="results"><section class="result-card">
    ${illustration(finalMode ? modeIcon : subjectIcon(state.subject.code), "mode-icon")}
    <small>Intento finalizado</small><h1>${esc(result.subject)}</h1>
    <div class="score-circle"><strong>${result.percentage}%</strong><span>${score} de ${total} correctas</span></div>
    <p>Tiempo empleado <b>${formatTime(state.seconds)}</b>. Resultado guardado en este navegador.</p>
    <div class="result-actions"><button class="btn" id="homeResult">Volver al inicio</button><button class="btn primary" id="repeatResult">Nuevo intento</button></div>
  </section></main>`;
  button("homeResult", renderHome);
  button("repeatResult", () => {
    if (finalMode) startFinal();
    else if (state.activeKey === previousDraftKey) renderHome();
    else openCount(state.subject);
  });
}

button("volver-portal", saveBeforeLeaving);
button("ir-nexo", saveBeforeLeaving);
themeButton.onclick = toggleTheme;
addEventListener("resize", revealCurrentQuestion);
addEventListener("pagehide", saveBeforeLeaving);
addEventListener("pageshow", event => {
  if (event.persisted && state.screen === "exam") renderExam();
});

setTheme();
root.innerHTML = '<p class="home-notice" role="status">Cargando preguntas…</p>';
try {
  const data = await loadBank("/simulador/preguntas-segundo.json");
  bank = data.questions;
  subjects = data.subjects.map(subject => ({
    ...subject, total: bank.filter(q => q.subject_code === subject.code).length,
  }));
  if (!finalMode) migratePreviousAttempts();
  renderHome();
} catch (error) {
  root.innerHTML = `<p class="home-notice" role="alert">${esc(error.message)}</p>`;
}
