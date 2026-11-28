export const FINAL_COUNT = 40;

export function shuffle(items, random = Math.random) {
  const shuffled = items.slice();
  for (let current = shuffled.length - 1; current > 0; current--) {
    const index = Math.floor(random() * (current + 1));
    [shuffled[current], shuffled[index]] = [shuffled[index], shuffled[current]];
  }
  return shuffled;
}

export function finalQuestions(subjects, questions, random = Math.random) {
  const pools = subjects.map(subject => questions.filter(question => question.subject_code === subject.code));
  if (!pools.length || pools.length > FINAL_COUNT || pools.some(pool => !pool.length)
      || pools.reduce((total, pool) => total + pool.length, 0) < FINAL_COUNT) {
    throw new Error("El banco no permite componer un examen de 40 preguntas con todas las asignaturas.");
  }

  const minimum = Math.max(1, Math.floor(FINAL_COUNT / pools.length) - 1);
  const maximum = Math.ceil(FINAL_COUNT / pools.length) + 1;
  const counts = pools.map(pool => Math.min(minimum, pool.length));
  const indexes = pools.map((_, index) => index);
  for (let assigned = counts.reduce((sum, count) => sum + count, 0); assigned < FINAL_COUNT; assigned++) {
    const withSpace = indexes.filter(index => counts[index] < pools[index].length);
    const balanced = withSpace.filter(index => counts[index] < maximum);
    const eligible = balanced.length ? balanced : withSpace;
    counts[eligible[Math.floor(random() * eligible.length)]]++;
  }
  return pools.flatMap((pool, index) => shuffle(pool, random).slice(0, counts[index]));
}
