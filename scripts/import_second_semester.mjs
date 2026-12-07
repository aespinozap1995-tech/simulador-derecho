import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const semesterDirectory = process.argv[2];
if (!semesterDirectory) {
  throw new Error("Indica la carpeta del segundo semestre.");
}

const catalog = [
  { code: "constitucional", folder: "Derecho constitucional", name: "Derecho Constitucional I", icon: "landmark" },
  { code: "internacional", folder: "Derecho Internacional Público", name: "Derecho Internacional Público I", icon: "globe" },
  { code: "derechos-humanos", folder: "Derechos humanos", name: "Derechos Humanos", icon: "book" },
  { code: "legislacion-social", folder: "Legislación Social I", name: "Legislación Social I", icon: "scales" },
  { code: "sistemas", folder: "Sistemas Jurídicos Contemporáneos", name: "Sistemas Jurídicos Contemporáneos", icon: "scales" },
  { code: "sujetos", folder: "Sujetos de Derecho", name: "Sujetos de Derecho", icon: "person" },
];

function importQuestion(id, block, subjectCode) {
  const prompt = block.trimStart().split(/\r?\n\r?\n/, 1)[0];
  if (!prompt) throw new Error(`Falta el enunciado de ${id}.`);

  const externalSource = /^(?:\*Fuente\.\* |\*Verificación externa\.\* .+)\[([^\]]+)\]\((https:\/\/[^)]+)\)$/m.exec(block);
  const source = externalSource && { title: externalSource[1], url: externalSource[2] };
  const explanation = /^\*\*Explicación\.\*\* (.+)$/m.exec(block)?.[1];
  const fields = {
    id, subject_code: subjectCode, prompt,
    ...(source && { answer_source: source }),
    ...(explanation && { explanation }),
  };

  const correct = /^\*\*Respuesta correcta\.\*\* ([A-E])\. (.+)$/m.exec(block);
  if (correct) {
    const options = [...block.matchAll(/^- ([A-E])\. (.+)$/gm)].map(([, id, text]) => ({ id, text }));
    if (!/^ABCDE?$/.test(options.map(o => o.id).join("")) || options.find(o => o.id === correct[1])?.text !== correct[2]) {
      throw new Error(`Opciones o clave inconsistentes en ${id}.`);
    }
    return { ...fields, question_type: "single_choice", options, answer: { option_ids: [correct[1]] } };
  }

  const pairs = [...block.matchAll(/^- (.+) → (.+)$/gm)].map(([, left, right]) => ({ left, right }));
  if (pairs.length < 2 || new Set(pairs.map(p => p.left)).size !== pairs.length
      || new Set(pairs.map(p => p.right)).size !== pairs.length) {
    throw new Error(`Faltan las correspondencias de ${id}.`);
  }
  return { ...fields, question_type: "matching", answer: { pairs } };
}

const subjects = [];
const questions = [];
for (const { folder, ...subject } of catalog) {
  const directory = join(semesterDirectory, folder, "Simuladores");
  const files = await readdir(directory).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const banks = files.filter(file => /^Banco de preguntas.*\.md$/i.test(file));
  if (!banks.length) continue;
  if (banks.length !== 1) throw new Error(`Hay varios bancos en ${directory}.`);

  const text = await readFile(join(directory, banks[0]), "utf8");
  const parts = text.split(/^## ([A-Z0-9]+-\d+)\r?$/m).slice(1);
  if (!parts.length) throw new Error(`No se encontraron preguntas en ${banks[0]}.`);
  subjects.push(subject);
  for (let i = 0; i < parts.length; i += 2) {
    questions.push(importQuestion(parts[i], parts[i + 1], subject.code));
  }
}

if (!subjects.length || new Set(questions.map(question => question.id)).size !== questions.length) {
  throw new Error("El banco está vacío o contiene identificadores repetidos.");
}
const output = [
  "{",
  `  "subjects": [${subjects.map(subject => JSON.stringify(subject)).join(",\n    ")}],`,
  '  "questions": [',
  questions.map(question => `    ${JSON.stringify(question)}`).join(",\n"),
  "  ]",
  "}",
  "",
].join("\n");
await writeFile(new URL("../prototipo/nexo/public/simulador/preguntas-segundo.json", import.meta.url), output);
console.log(`${questions.length} preguntas en ${subjects.length} asignaturas.`);
