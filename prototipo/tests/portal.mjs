// Integración en navegador contra el servidor real. Requiere Playwright.
// NEXO_URL apunta al servidor ya iniciado; NEXO_CAPTURAS es opcional.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = process.env.NEXO_URL || 'http://localhost:3000';
const output = process.env.NEXO_CAPTURAS;
if (output) fs.mkdirSync(output, { recursive: true });
for (const route of ['/', '/simulador/', '/simulador', '/simulador/portal.css']) {
  const response = await fetch(base + route);
  assert.equal(response.status, 200, `HTTP ${route}`);
}
console.log('OK HTTP: portal y simulador servidos por la misma aplicación.');
if (process.env.NEXO_EXPLICACIONES) {
  const state = await (await fetch(base + '/api/estado')).json();
  assert.equal(state.explicaciones, Number(process.env.NEXO_EXPLICACIONES), 'Las explicaciones preparadas llegan al despliegue');
}
const browser = await chromium.launch({ headless: true, ...(process.env.NEXO_BROWSER_EXECUTABLE ? { executablePath: process.env.NEXO_BROWSER_EXECUTABLE } : {}) });
const context = await browser.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });
// La prueba no genera explicaciones ni consulta servicios de IA.
await context.route('**/api/explicar', route => route.fulfill({ status: 404, json: { sinExplicacion: true } }));
const page = await context.newPage();
const errors = [], remoteSimulator = [];
page.on('pageerror', e => errors.push(e.message));
page.on('request', r => { const url = new URL(r.url()); if (url.hostname === 'simulador-derecho-k0l4.onrender.com' && url.origin !== new URL(base).origin) remoteSimulator.push(r.url()); });
const noOverflow = async label => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Desbordamiento: ${label}`);
const capture = async name => { if (output) await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true }); };
const memory = () => page.evaluate(() => JSON.parse(localStorage.getItem('nexo.v2') || '{}'));
const attempt = () => page.evaluate(() => JSON.parse(localStorage.getItem('simulador-derecho-activo') || 'null'));
try {
  await page.goto(base);
  assert.equal(await page.locator('.portal-tarjeta').count(), 2);
  for (const theme of ['light', 'dark']) {
    const isDark = await page.locator('.cambiar-tema').getAttribute('aria-pressed') === 'true';
    if (isDark !== (theme === 'dark')) await page.locator('.cambiar-tema').click();
    for (const width of [1366, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await noOverflow(`portal ${theme} ${width}`);
      if ([1366, 390].includes(width)) await capture(`portal-${theme}-${width}`);
    }
  }
  await page.setViewportSize({ width: 1366, height: 1000 });
  await page.locator('.portal-tarjeta[href="#/nexo"]').click();
  await page.locator('.law-card-3d').first().waitFor();
  assert.equal(await page.locator('.law-card-3d').count(), 8);
  await page.locator('.law-card-3d[data-ley="constitucion"]').click();
  await page.locator('.texto').waitFor();
  await page.locator('#sig').click();
  await page.waitForURL('**/#/constitucion:2');
  await page.waitForFunction(() => document.querySelector('.item.actual')?.dataset.art === 'constitucion:2');
  assert.equal((await memory()).ultimo, 'constitucion:2');
  await page.locator('.herramientas-lectura .volver-inicio').click();
  await page.locator('.portal-tarjeta').first().waitFor();
  await page.reload();
  assert.equal(await page.locator('.portal-tarjeta').count(), 2, 'La memoria no debe saltarse el portal');
  assert.equal((await memory()).ultimo, 'constitucion:2');
  await page.locator('.portal-tarjeta[href="/simulador/"]').click();
  await page.locator('.subject').first().waitFor();
  assert.equal(await page.locator('.subject').count(), 6);
  assert.equal(await page.locator('#question-data').evaluate(el => JSON.parse(el.textContent).questions.filter(q => q.active).length), 898);
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('dusk')), true, 'Tema compartido al entrar');
  await page.locator('#tema-simulador').click();
  assert.equal((await memory()).tema, 'light');
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('dusk')), false);
  for (const width of [1366, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await noOverflow(`simulador ${width}`);
  }
  await page.setViewportSize({ width: 1366, height: 1000 });
  await page.locator('.subject[data-subject="DER101"]').click();
  await page.locator('[data-count="10"]').click();
  await page.locator('.prompt').waitFor();
  // Contestar una pregunta sin depender del orden aleatorio del banco.
  for (let i = 0; i < 10 && !(await page.locator('.option').count()); i++) await page.locator(`.qgrid [data-index="${i}"]`).click();
  if (await page.locator('.option').count()) await page.locator('.option').first().click();
  const before = await attempt();
  assert.equal(before.questionIds.length, 10);
  assert(Object.keys(before.answers).length > 0, 'Se registra la respuesta');
  await page.locator('#ir-nexo').click();
  await page.locator('.law-card-3d').first().waitFor();
  const saved = await attempt();
  assert.equal(saved.paused, true, 'Salir a Nexo pausa el intento');
  assert.deepEqual(saved.answers, before.answers);
  assert.equal(saved.index, before.index);
  assert.equal((await memory()).ultimo, 'constitucion:2', 'Se conserva la memoria de lectura');
  assert.equal(await page.locator('.cambiar-tema').getAttribute('aria-pressed'), 'false');
  await page.locator('.hero-actions .volver-inicio').click();
  await page.locator('.portal-tarjeta[href="/simulador/"]').click();
  await page.locator('#resumeBtn').click();
  assert.deepEqual((await attempt()).answers, before.answers);
  assert.equal((await attempt()).index, before.index);
  assert.equal((await attempt()).paused, false);
  await page.locator('#tema-simulador').click();
  assert.equal((await attempt()).theme, 'dusk');
  await page.locator('#volver-portal').click();
  await page.locator('.portal-tarjeta').first().waitFor();
  assert.equal((await attempt()).paused, true, 'Volver al portal también guarda y pausa');
  assert.equal(await page.locator('.cambiar-tema').getAttribute('aria-pressed'), 'true');
  await page.locator('.portal-tarjeta[href="/simulador/"]').click();
  await page.locator('#resumeBtn').click();
  await page.locator('#finishSideBtn').click();
  await page.locator('.score-circle').waitFor();
  assert.equal(await attempt(), null);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('simulador-derecho-intentos')).length), 1);
  await capture('simulador-resultado');
  await page.locator('#volver-portal').click();
  await page.locator('.portal-tarjeta[href="#/nexo"]').click();
  await page.locator('.btn-nav-capsule').click();
  await page.waitForURL('**/#/constitucion:2');
  // Compatibilidad con los datos guardados por la aplicación anterior de Next.js.
  await page.goto(base + '/simulador/');
  await page.locator('.subject').first().waitFor();
  const legacy = await page.evaluate(() => {
    const ids = JSON.parse(document.querySelector('#question-data').textContent).questions.filter(q => q.active && q.subject_code === 'DER101').slice(0, 2).map(q => q.id);
    for (const key of ['simulador-derecho-activo', 'simulador-derecho-intentos', 'simulador-derecho-migracion-v1']) localStorage.removeItem(key);
    const old = { version: 1, subjectCode: 'DER101', questionIds: ids, questionIndex: 1, answers: { 0: 'A' }, submitted: { 0: true }, secondsElapsed: 123, isPaused: true, tipsEnabled: false, feedbackEnabled: true, fontSize: 'large', theme: 'dusk' };
    localStorage.setItem('aula-juridica-active-attempt', JSON.stringify(old));
    localStorage.setItem('aula-juridica-attempts', JSON.stringify([{ id: 'anterior', subject: 'DER101', subjectName: 'Introducción al Derecho', date: '2026-10-21', score: 8, total: 10, percentage: 80 }]));
    return old;
  });
  await page.reload();
  await page.locator('#resumeBtn').waitFor();
  const migrated = await attempt();
  assert.equal(migrated.index, 1);
  assert.equal(migrated.seconds, 123);
  assert.equal(migrated.answers[legacy.questionIds[0]], 'A');
  assert.equal(migrated.submitted[legacy.questionIds[0]], true);
  assert.equal(migrated.paused, true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('simulador-derecho-intentos'))[0].subject), 'Introducción al Derecho');
  await page.locator('#resumeBtn').click();
  assert.equal((await attempt()).index, 1);
  assert(await page.evaluate(() => !!localStorage.getItem('aula-juridica-active-attempt')), 'Los datos originales se conservan');
  assert.deepEqual(errors, [], 'Sin errores JavaScript');
  assert.deepEqual(remoteSimulator, [], 'El simulador funciona sin el sitio anterior de Render');
  console.log('OK: dos herramientas, temas, lectura, examen, pausa, recuperación, historial y migración de Next.js; sin errores JavaScript.');
} finally {
  await browser.close();
}
