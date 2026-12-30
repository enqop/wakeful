import { type Color, contrast, difference, distance, type Lab, simulate, toGamut, toLab } from "./color";

/** What two series that can touch have to reach. */
export const chartLimits = { apart: 15, apartWhenColourBlind: 8, contrast: 3 } as const;

/** How far apart two series look, with full colour vision and with the worse of two kinds of colour blindness. */
export function chartDistance(one: Color, two: Color) {
  return {
    normal: difference(one, two),
    colourBlind: Math.min(
      difference(simulate(one, "protan"), simulate(two, "protan")),
      difference(simulate(one, "deutan"), simulate(two, "deutan")),
    ),
  };
}

interface Candidate {
  color: Color;
  /** As everyone sees it, and as people with two kinds of colour blindness do. */
  normal: Lab;
  protan: Lab;
  deutan: Lab;
}

const lightness = { light: [0.46, 0.53, 0.6, 0.67], dark: [0.56, 0.63, 0.7, 0.77] };

/** The studio makes a theme for every step of a slider, so each candidate is worked out once. */
const known = new Map<string, Candidate>();

function candidate(l: number, hue: number, card: Color): Candidate | undefined {
  const key = `${l} ${hue}`;
  let found = known.get(key);
  if (!found) {
    found = describe(toGamut({ l, c: 0.165, h: hue, a: 1 }));
    known.set(key, found);
  }
  return found.color.c < 0.104 || contrast(found.color, card) < 3.05 ? undefined : found;
}

function describe(color: Color): Candidate {
  return {
    color,
    normal: toLab(color),
    protan: toLab(simulate(color, "protan")),
    deutan: toLab(simulate(color, "deutan")),
  };
}

/** Above 1, a pair is safe side by side. */
function quality(one: Candidate, two: Candidate) {
  return Math.min(
    distance(one.normal, two.normal) / 17,
    distance(one.protan, two.protan) / 10,
    distance(one.deutan, two.deutan) / 10,
  );
}

interface Path {
  hues: number[];
  light: Candidate[];
  dark: Candidate[];
  score: number;
}

/**
 * Five series colours that stay apart for people with and without colour blindness, in light and
 * in dark. The first has the hue `start`, give or take; a series keeps its hue in both modes. Hues near `avoid`,
 * the signal, are left out, so a line in a chart never looks like the current thing.
 */
export function chartColors({
  start: from,
  avoid,
  cards,
}: {
  start: number;
  avoid?: number;
  cards: { light: Color; dark: Color };
}): { light: Color; dark: Color }[] {
  const start = (Math.round(from / 5) * 5) % 360;
  const away = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  const options = Array.from({ length: 24 }, (_, index) => (start + index * 15) % 360)
    .filter((hue) => hue === start || avoid === undefined || away(hue, avoid) > 22)
    .flatMap((hue) =>
      lightness.light.flatMap((light) => {
        const one = candidate(light, hue, cards.light);
        if (!one) return [];
        return lightness.dark.flatMap((dark) => {
          const two = candidate(dark, hue, cards.dark);
          return two ? [{ hue, light: one, dark: two }] : [];
        });
      }),
    );

  let paths: Path[] = options
    .filter((option) => option.hue === start)
    .map((option) => ({ hues: [option.hue], light: [option.light], dark: [option.dark], score: 9 }));
  if (paths.length === 0) return chartColors({ start: (start + 15) % 360, avoid, cards });

  for (let slot = 1; slot < 5; slot++) {
    const longer: { path: Path; option: (typeof options)[number]; score: number }[] = [];
    // A path below the best thirty so far can't come back.
    let least = 0;
    for (const path of paths) {
      for (const option of options) {
        if (path.hues.some((hue) => away(hue, option.hue) < 40)) continue;
        let score = path.score;
        for (let index = 0; index < slot && score > least; index++) {
          // Neighbours touch in a stacked bar, so they count in full. The rest only cross.
          const weight = index === slot - 1 ? 1 : 1.7;
          const pair = Math.min(
            quality(path.light[index] as Candidate, option.light),
            quality(path.dark[index] as Candidate, option.dark),
          );
          score = Math.min(score, pair * weight);
        }
        if (score <= least) continue;
        longer.push({ path, option, score });
        if (longer.length < 300) continue;
        longer.sort((a, b) => b.score - a.score).length = 30;
        least = longer[29]?.score ?? 0;
      }
    }
    paths = longer
      .sort((a, b) => b.score - a.score)
      .slice(0, 30)
      .map(({ path, option, score }) => ({
        hues: [...path.hues, option.hue],
        light: [...path.light, option.light],
        dark: [...path.dark, option.dark],
        score,
      }));
  }

  const best = paths[0] as Path;
  return best.light.map((light, index) => ({
    light: light.color,
    dark: (best.dark[index] as Candidate).color,
  }));
}
