/**
 * Whoever writes a question likes to put the right answer in the same place.
 * Move it, so that nobody learns that instead. It is the same place every time.
 */
export function shuffle(questions) {
  questions.forEach((c, i) => {
    const to = (i + (i >> 2)) % c.of.length;
    const of = [...c.of];
    [of[c.a], of[to]] = [of[to], of[c.a]];
    c.of = of;
    c.a = to;
  });
}
