import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FINAL_COUNT, finalQuestions } from "../nexo/public/simulador/exam.mjs";

const { subjects, questions } = JSON.parse(await readFile(
  new URL("../nexo/public/simulador/preguntas-segundo.json", import.meta.url), "utf8",
));

test("second semester items use unique IDs and supported questions", () => {
  assert.equal(new Set(questions.map(item => item.id)).size, questions.length);
  for (const subject of subjects) assert(questions.some(item => item.subject_code === subject.code));
  for (const item of questions) {
    assert(subjects.some(subject => subject.code === item.subject_code));
    assert(item.prompt);
    if (item.question_type === "matching") {
      assert(item.answer.pairs.every(pair => pair.left && pair.right));
      assert.equal(new Set(item.answer.pairs.map(pair => pair.right)).size, item.answer.pairs.length);
    } else {
      assert.equal(item.question_type, "single_choice");
      assert.match(item.options.map(option => option.id).join(""), /^ABCDE?$/);
      assert.equal(item.answer.option_ids.length, 1);
      assert(item.options.some(option => option.id === item.answer.option_ids[0]));
    }
  }
});

test("final draws forty distinct questions in contiguous blocks and varies the draw", () => {
  const draws = new Set();
  const distributions = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    let step = seed;
    const random = () => {
      step = (Math.imul(step, 1664525) + 1013904223) >>> 0;
      return step / 4294967296;
    };
    const exam = finalQuestions(subjects, questions, random);
    assert.equal(exam.length, FINAL_COUNT);
    assert.equal(new Set(exam.map(item => item.id)).size, FINAL_COUNT);
    const blockCodes = exam.filter((item, index) => item.subject_code !== exam[index - 1]?.subject_code).map(item => item.subject_code);
    assert.deepEqual(blockCodes, subjects.map(subject => subject.code));
    const counts = subjects.map(subject => exam.filter(item => item.subject_code === subject.code).length);
    assert(counts.every(count => count >= Math.floor(FINAL_COUNT / subjects.length) - 1
      && count <= Math.ceil(FINAL_COUNT / subjects.length) + 1));
    draws.add(exam.map(item => item.id).join(","));
    distributions.add(counts.join(","));
  }
  assert.equal(draws.size, 60);
  assert(distributions.size > 1);
});

test("final keeps a subject with few questions and fills the remaining places", () => {
  const reduced = questions.filter(item => item.subject_code !== subjects[0].code
    || item.id === questions.find(question => question.subject_code === subjects[0].code).id);
  const exam = finalQuestions(subjects, reduced, () => 0.25);
  assert.equal(exam.length, FINAL_COUNT);
  assert.equal(exam.filter(item => item.subject_code === subjects[0].code).length, 1);
  assert.throws(() => finalQuestions(subjects, reduced.slice(0, 5)), /40 preguntas/);
});
