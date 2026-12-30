// Helpers for the files that the lessons show. A value you can change is
// written as ⟦name⟧.

export const lines = (text) => text.replace(/\n$/, '').split('\n');
export const filled = (text, values) => text.replace(/⟦(\w+)⟧/g, (_, k) => String(values[k]));
export const defaults = (B, rung = B.rungs.length - 1) => ({
  ...Object.fromEntries(Object.entries(B.knobs || {}).map(([k, v]) => [k, v.v ?? v.of[0]])),
  ...B.rungs[rung].with,
});

/** The note for a line: its own, or that of the closest line above it. */
export function noteFor(notes, rows, i, own = false) {
  for (let j = i; j >= 0; j--) {
    const n = notes.find(([m]) => rows[j].includes(m));
    if (n) return n[1];
    if (own) return null;
  }
  return null;
}

/** Which lines of `b` are not in `a`. */
export function added(a, b) {
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = new Set();
  let i = 0;
  for (let j = 0; j < b.length; j++) {
    while (i < a.length && a[i] !== b[j] && L[i + 1][j] >= L[i][j + 1]) i++;
    if (i < a.length && a[i] === b[j]) i++;
    else if (b[j].trim()) out.add(j);
  }
  return out;
}
