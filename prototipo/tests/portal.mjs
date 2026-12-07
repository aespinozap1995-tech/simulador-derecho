// Browser integration against a running portal. Requires Playwright.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const base = process.env.NEXO_URL || "http://localhost:3000";
const captures = process.env.NEXO_CAPTURAS;
if (captures) await mkdir(captures, { recursive: true });
for (const route of ["/", "/simulador", "/simulador/", "/simulador/examen-final", "/simulador/examen-final/", "/simulador/portal.css", "/simulador/simulator.mjs", "/simulador/exam.mjs"]) {
  const response = await fetch(base + route);
  assert.equal(response.status, 200, `HTTP ${route}`);
}
if (process.env.NEXO_EXPLICACIONES) {
  const status = await (await fetch(base + "/api/estado")).json();
  assert.equal(status.explicaciones, Number(process.env.NEXO_EXPLICACIONES));
}
const bank = await (await fetch(base + "/simulador/preguntas-segundo.json")).json();
const old = await (await fetch(base + "/simulador/preguntas-primer.json")).json();
const byId = new Map(bank.questions.map(question => [question.id, question]));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.NEXO_BROWSER_EXECUTABLE ? { executablePath: process.env.NEXO_BROWSER_EXECUTABLE } : {}),
});
const context = await browser.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: "light", reducedMotion: "reduce" });
await context.route("**/api/explicar", route => route.fulfill({ status: 404, json: { sinExplicacion: true } }));
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), key);
const draft = "simulador-derecho-s2-asignaturas";
const final = "simulador-derecho-s2-final";
const legacy = "simulador-derecho-activo";
const history = "simulador-derecho-intentos";
const capture = name => captures ? page.screenshot({ path: join(captures, name + ".png"), fullPage: true }) : undefined;
const noOverflow = async label => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label);
const card = label => page.getByRole("link", { name: label, exact: true });
const openPractice = () => card("Simulador por asignaturas").click();
const openFinal = () => card("Simulador examen final").click();
const answerFirst = async () => {
  await page.locator(".option").first().click();
  await page.locator("#submitBtn").click();
  await page.locator(".feedback .answer-line").first().waitFor();
};

try {
  await page.goto(base);
  for (const theme of ["dark", "light"]) {
    await card("Nexo Legal").click();
    await page.locator(".law-card-3d").first().waitFor();
    assert.equal(await page.locator(".law-card-3d").count(), 8);
    const toggle = page.locator(".hero-actions .cambiar-tema");
    if ((await toggle.getAttribute("aria-pressed") === "true") !== (theme === "dark")) await toggle.click();
    await page.locator(".hero-actions .volver-inicio").click();
    await page.locator(".portal-tarjeta").first().waitFor();
    const texts = ["Nexo Legal", "Simulador por asignaturas", "Simulador examen final"];
    assert.deepEqual(await page.locator(".portal-tarjeta").allTextContents().then(items => items.map(item => item.trim())), texts);
    assert.deepEqual((await page.locator("#app").innerText()).split("\n").map(line => line.trim()).filter(Boolean), texts);
    for (const width of [1366, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(`Portada ${theme} a ${width}px`);
      if ([1366, 390].includes(width)) await capture(`portada-${theme}-${width}`);
    }
    await page.setViewportSize({ width: 1366, height: 1000 });
  }

  await card("Nexo Legal").click();
  await page.locator('.law-card-3d[data-ley="constitucion"]').click();
  await page.locator(".texto").waitFor();
  await page.locator("#sig").click();
  await page.waitForURL("**/#/constitucion:2");
  await page.waitForFunction(() => document.querySelector(".item.actual")?.dataset.art === "constitucion:2");
  assert.equal((await read("nexo.v2")).ultimo, "constitucion:2");
  await page.locator(".herramientas-lectura .volver-inicio").click();
  await page.reload();
  await page.locator(".portal-tarjeta").first().waitFor();
  assert.equal((await read("nexo.v2")).ultimo, "constitucion:2");

  const landingBackground = await page.locator(".portal").evaluate(element => getComputedStyle(element).backgroundImage);
  await openPractice();
  await page.locator(".subject").first().waitFor();
  assert.equal(await page.locator("body").evaluate(element => getComputedStyle(element).backgroundImage), landingBackground);
  assert.equal(await page.locator(".subject").count(), bank.subjects.length);
  const subjectIcons = await page.locator(".subject img").evaluateAll(async images => {
    await Promise.all(images.map(image => image.decode()));
    return images.map(image => image.naturalWidth);
  });
  assert.equal(subjectIcons.length, bank.subjects.length);
  assert(subjectIcons.every(width => width > 0));
  for (const width of [1366, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(`Asignaturas a ${width}px`);
    if ([1366, 390].includes(width)) await capture(`simulador-asignaturas-${width}`);
  }
  await page.setViewportSize({ width: 1366, height: 1000 });
  const legislationBank = bank.questions.filter(question => question.subject_code === "legislacion-social");
  await page.locator('[data-subject="legislacion-social"]').click();
  await page.locator(`[data-count="${legislationBank.length}"]`).click();
  const legislation = await read(draft);
  assert.equal(legislation.questionIds.length, legislationBank.length);
  assert(legislation.questionIds.every(id => byId.get(id).subject_code === "legislacion-social"));
  const fifthChoice = legislation.questionIds.findIndex(id => byId.get(id).answer.option_ids[0] === "E");
  await page.locator(`.qgrid [data-index="${fifthChoice}"]`).click();
  await page.locator('[data-option="E"]').click();
  await page.locator("#submitBtn").click();
  assert.match(await page.locator(".feedback").innerText(), /¡Correcto!/);
  const sourcedId = legislation.questionIds.find(id => byId.get(id).explanation && byId.get(id).answer_source);
  const authored = byId.get(sourcedId);
  await page.locator(`.qgrid [data-index="${legislation.questionIds.indexOf(sourcedId)}"]`).click();
  await page.locator(`[data-option="${authored.answer.option_ids[0]}"]`).click();
  await page.locator("#submitBtn").click();
  assert((await page.locator(".feedback").innerText()).includes(authored.explanation));
  assert.equal(await page.locator(".feedback a").getAttribute("href"), authored.answer_source.url);
  await page.locator("#finishSideBtn").click();
  assert.equal((await read(history))[0].score, 2);
  await page.locator("#homeResult").click();

  await page.locator('[data-subject="constitucional"]').click();
  await page.locator('[data-count="10"]').click();
  await answerFirst();
  const practice = await read(draft);
  assert.equal(practice.questionIds.length, 10);
  assert(practice.questionIds.every(id => byId.get(id).subject_code === "constitucional"));
  await page.locator("#pauseBtn").click();
  await page.locator("#continueOverlay").waitFor();
  assert.equal((await read(draft)).paused, true);
  await page.locator("#continueOverlay").click();
  await page.locator("#saveExitBtn").click();
  await page.locator('[data-subject="internacional"]').click();
  page.once("dialog", dialog => dialog.dismiss());
  await page.locator('[data-count="10"]').click();
  assert.deepEqual((await read(draft)).questionIds, practice.questionIds);
  await page.locator("#resumeBtn").click();
  assert.deepEqual((await read(draft)).answers, practice.answers);
  await page.locator("#tema-simulador").click();
  assert.equal(await read("simulador-derecho-tema"), "dark");
  await page.locator("#ir-nexo").click();
  await page.locator(".law-card-3d").first().waitFor();
  assert.equal((await read(draft)).paused, true);
  assert.equal(await page.locator(".hero-actions .cambiar-tema").getAttribute("aria-pressed"), "false");
  await page.locator(".hero-actions .volver-inicio").click();

  await openFinal();
  await page.locator("#startFinal").waitFor();
  assert.equal(await page.locator("#tema-simulador").getAttribute("aria-pressed"), "true");
  await page.locator("#tema-simulador").click();
  assert.equal(await page.locator("body").evaluate(element => getComputedStyle(element).backgroundImage), landingBackground);
  await page.locator(".title .mode-icon").evaluate(image => image.decode());
  await capture("simulador-examen-inicio");
  await page.locator("#startFinal").click();
  const first = await read(final);
  assert.equal(first.questionIds.length, 40);
  assert.equal(new Set(first.questionIds).size, 40);
  const codes = first.questionIds.map(id => byId.get(id).subject_code);
  assert.deepEqual(codes.filter((code, i) => code !== codes[i - 1]), bank.subjects.map(subject => subject.code));
  const legislationBlock = codes.filter(code => code === "legislacion-social");
  assert(legislationBlock.length >= 5 && legislationBlock.length <= 8);
  assert.deepEqual(await page.locator(".qgrid-subject").allTextContents(), bank.subjects.map(subject => subject.name));
  for (const subject of bank.subjects) {
    const i = codes.indexOf(subject.code);
    await page.locator(`.qgrid [data-index="${i}"]`).click();
    assert.equal(await page.locator(".current-subject").innerText(), subject.name);
  }
  for (const width of [1366, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(`Examen final a ${width}px`);
    if ([1366, 390].includes(width)) await capture(`examen-final-${width}`);
  }
  await page.setViewportSize({ width: 1366, height: 1000 });
  await page.locator("#volver-portal").click();
  await openFinal();
  await page.locator("#resumeBtn").click();
  assert.deepEqual((await read(final)).questionIds, first.questionIds);
  assert.deepEqual((await read(draft)).questionIds, practice.questionIds);
  await page.locator("#finishSideBtn").click();
  await page.locator(".score-circle").waitFor();
  assert.equal((await read(history))[0].score, 0);
  assert.equal((await read(history))[0].total, 40);
  await page.locator(".result-card .mode-icon").evaluate(image => image.decode());
  await capture("simulador-examen-resultados");
  assert.equal(await read(final), null);
  await page.locator("#repeatResult").click();
  await page.locator(".prompt").waitFor();
  assert.notDeepEqual((await read(final)).questionIds, first.questionIds);
  await page.locator("#volver-portal").click();

  await openPractice();
  await page.locator("#resumeBtn").click();
  await page.locator("#finishSideBtn").click();
  await page.locator(".score-circle").waitFor();
  await page.locator("#homeResult").click();
  const match = bank.questions.find(question => question.question_type === "matching");
  const matchingSubjectTotal = bank.questions.filter(question => question.subject_code === match.subject_code).length;
  await page.locator(`[data-subject="${match.subject_code}"]`).click();
  await page.locator(`[data-count="${matchingSubjectTotal}"]`).click();
  const matchIndex = (await read(draft)).questionIds.indexOf(match.id);
  await page.locator(`.qgrid [data-index="${matchIndex}"]`).click();
  for (const { left, right } of match.answer.pairs) {
    await page.getByRole("combobox", { name: left, exact: true }).selectOption(right);
  }
  await page.locator("#submitBtn").click();
  assert.match(await page.locator(".feedback").innerText(), /¡Correcto!/);
  await page.locator("#finishSideBtn").click();

  const ids = old.questions.filter(item => item.active && item.subject_code === "DER101" && item.question_type === "single_choice").slice(0, 2).map(item => item.id);
  await page.evaluate(ids => {
    localStorage.removeItem("simulador-derecho-migracion-v1");
    localStorage.setItem("aula-juridica-active-attempt", JSON.stringify({
      version: 1, subjectCode: "DER101", questionIds: ids, questionIndex: 1, answers: { 0: "A" },
      submitted: { 0: true }, secondsElapsed: 123,
    }));
  }, ids);
  await page.goto(base + "/simulador/");
  await page.locator("#resumeLegacyBtn").click();
  assert.match(await page.locator(".current-subject").innerText(), /Introducción al Derecho/);
  assert.equal((await read(legacy)).answers[ids[0]], "A");
  assert.equal((await read(legacy)).submitted[ids[0]], true);
  assert(await read("aula-juridica-active-attempt"));
  assert.deepEqual(errors, [], "Sin errores JavaScript");
  console.log("OK: tres accesos, lectura de Nexo Legal, dos modos, bloques de 40, guardado, calificación, correspondencias y migración.");
} finally {
  await browser.close();
}
