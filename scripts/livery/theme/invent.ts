import { inGamut, parseColor, toGamut, toHex } from "./color";
import type { Recipe } from "./recipe";

type Range = readonly [number, number];

/** A way of looking. Its choices agree with each other, so whatever is picked looks meant. */
interface Character {
  depth: readonly NonNullable<Recipe["depth"]>[];
  edges: readonly NonNullable<Recipe["edges"]>[];
  canvas: readonly NonNullable<Recipe["canvas"]>[];
  corner: readonly NonNullable<Recipe["corner"]>[];
  hold: readonly NonNullable<Recipe["hold"]>[];
  header?: readonly NonNullable<Recipe["header"]>[];
  /** Headings and text. */
  type: readonly (readonly [display: string, body: string, more?: Pick<Recipe, "weight" | "width">])[];
  tint: Range;
  day: Range;
  night: Range;
  contrast: Range;
  lift: Range;
  glass?: Range;
  radius: Range;
  scale: Range;
  density: Range;
  motion: Range;
}

const characters: Character[] = [
  // An instrument: dense, exact, nothing extra.
  {
    depth: ["flat"],
    edges: ["line"],
    canvas: ["plain", "plain", "grid", "dots"],
    corner: ["tab", "bevel", "round"],
    hold: ["loud", "quiet"],
    type: [
      ["martian-mono", "funnel-sans"],
      ["commit-mono", "mona-sans"],
      ["funnel-sans", "funnel-sans"],
    ],
    tint: [0.05, 0.4],
    day: [0.5, 0.9],
    night: [0.6, 0.95],
    contrast: [0.5, 0.75],
    lift: [0.5, 0.5],
    radius: [0.1, 0.45],
    scale: [0.15, 0.4],
    density: [0.05, 0.3],
    motion: [0.05, 0.3],
  },
  // A publication: a serif, thin rules, air around the words.
  {
    depth: ["flat"],
    edges: ["line"],
    canvas: ["plain"],
    corner: ["round"],
    hold: ["quiet"],
    type: [
      ["newsreader", "instrument-sans"],
      ["newsreader", "mona-sans"],
      ["newsreader", "atkinson-hyperlegible-next", { weight: 340 }],
    ],
    tint: [0.25, 0.6],
    day: [0.35, 0.85],
    night: [0.5, 0.85],
    contrast: [0.5, 0.75],
    lift: [0.5, 0.5],
    radius: [0, 0.18],
    scale: [0.65, 0.95],
    density: [0.5, 0.75],
    motion: [0.25, 0.45],
  },
  // A workshop at night: dark metal with light from above.
  {
    depth: ["lit"],
    edges: ["line"],
    canvas: ["light", "light", "plain", "dots"],
    corner: ["squircle"],
    hold: ["quiet"],
    type: [
      ["mona-sans", "mona-sans"],
      ["instrument-sans", "instrument-sans"],
      ["mona-sans", "mona-sans", { width: 118, weight: 640 }],
    ],
    tint: [0.05, 0.35],
    day: [0.6, 0.95],
    night: [0.65, 1],
    contrast: [0.45, 0.65],
    lift: [0.4, 0.85],
    glass: [0.3, 0.8],
    radius: [0.35, 0.75],
    scale: [0.4, 0.7],
    density: [0.4, 0.6],
    motion: [0.5, 0.75],
  },
  // A cloud: no lines, soft shadows, glass.
  {
    depth: ["soft"],
    edges: ["none", "none", "line"],
    canvas: ["plain", "light"],
    corner: ["squircle", "round"],
    hold: ["quiet", "quiet", "loud"],
    type: [
      ["figtree", "figtree"],
      ["jost", "figtree"],
      ["mona-sans", "mona-sans", { width: 100, weight: 600 }],
    ],
    tint: [0.3, 0.7],
    day: [0.55, 0.85],
    night: [0.4, 0.7],
    contrast: [0.35, 0.55],
    lift: [0.5, 0.9],
    glass: [0.5, 1],
    radius: [0.65, 1],
    scale: [0.45, 0.65],
    density: [0.55, 0.8],
    motion: [0.65, 1],
  },
  // A poster: large, narrow, inked.
  {
    depth: ["flat", "hard"],
    edges: ["ink"],
    canvas: ["plain"],
    corner: ["round"],
    hold: ["loud"],
    header: ["plain", "filled"],
    type: [
      ["special-gothic", "special-gothic"],
      ["mona-sans", "mona-sans", { width: 75, weight: 780 }],
      ["mona-sans", "instrument-sans", { width: 125, weight: 800 }],
    ],
    tint: [0.35, 0.85],
    day: [0.05, 0.6],
    night: [0.2, 0.7],
    contrast: [0.6, 0.85],
    lift: [0.3, 0.6],
    radius: [0, 0.25],
    scale: [0.7, 1],
    density: [0.4, 0.6],
    motion: [0.1, 0.35],
  },
  // A toy: round, outlined, and it springs back.
  {
    depth: ["hard"],
    edges: ["ink"],
    canvas: ["plain", "dots", "grid"],
    corner: ["round", "squircle"],
    hold: ["loud"],
    header: ["plain", "plain", "filled"],
    type: [
      ["jost", "figtree", { weight: 600 }],
      ["figtree", "figtree", { weight: 760 }],
      ["special-gothic", "figtree", { width: 100, weight: 700 }],
    ],
    tint: [0.45, 0.85],
    day: [0, 0.35],
    night: [0.1, 0.4],
    contrast: [0.5, 0.7],
    lift: [0.4, 0.85],
    radius: [0.45, 0.95],
    scale: [0.45, 0.7],
    density: [0.55, 0.75],
    motion: [0.6, 1],
  },
];

const names: readonly (readonly [until: number, ...string[]])[] = [
  [15, "cherry", "rosehip", "ruby"],
  [38, "paprika", "kiln", "poppy"],
  [68, "ember", "apricot", "clay"],
  [100, "lantern", "saffron", "honey"],
  [128, "citron", "pollen", "lime"],
  [155, "moss", "basil", "fern"],
  [185, "jade", "mint", "clover"],
  [225, "lagoon", "kelp", "heron"],
  [262, "fjord", "harbour", "glacier"],
  [290, "cobalt", "iris", "larkspur"],
  [325, "plum", "thistle", "lupin"],
  [361, "orchid", "peony", "fuchsia"],
];

/** A name that fits a colour: `moss` for a green, `ember` for an orange. */
export function nameFor(signal: string, random: () => number = () => 0): string {
  const color = parseColor(signal);
  if (!color || color.c < 0.03) return "graphite";
  const [, ...found] = names.find(([until]) => color.h < until) as (typeof names)[number];
  return found[Math.floor(random() * found.length)] as string;
}

/** The most colourful colour of a hue that a screen can show. */
function vivid(hue: number) {
  let best = { l: 0.7, c: 0, h: hue, a: 1 };
  for (let l = 0.56; l <= 0.9; l += 0.02) {
    const color = toGamut({ l, c: 0.4, h: hue, a: 1 });
    if (color.c > best.c) best = color;
  }
  return { ...best, c: Math.min(best.c * 0.96, 0.23) };
}

/** A whole theme by chance, whose parts belong together. */
export function invent(random: () => number = Math.random): Recipe {
  const one = <Value>(values: readonly Value[]) => values[Math.floor(random() * values.length)] as Value;
  const within = ([from, to]: Range) => Number((from + (to - from) * random()).toFixed(2));
  const character = one(characters);
  const hue = random() * 360;
  const signal = toHex(vivid(hue));
  // Greys lean to the other side, to the side of it, or to the signal itself.
  const turn = one([180, 180, 150, 210, 120, 0]);
  const lean = (hue + turn + (random() - 0.5) * 24 + 360) % 360;
  // Dark yellow is brown or olive. A little of it is warm, a lot of it is mud.
  const muddy = lean > 62 && lean < 128;
  const deep = { l: 0.38 + random() * 0.18, c: 0.09 + random() * 0.12, h: lean, a: 1 };
  const [display, body, more] = one(character.type);
  return {
    name: nameFor(signal, random),
    signal,
    primary:
      turn !== 0 && !muddy && random() < 0.55 ? toHex(inGamut(deep) ? deep : toGamut(deep)) : undefined,
    base: toHex(toGamut({ l: 0.55, c: 0.08, h: lean, a: 1 })),
    tint: Number((within(character.tint) * (muddy ? 0.45 : 1)).toFixed(2)),
    day: within(character.day),
    night: within(character.night),
    contrast: within(character.contrast),
    depth: one(character.depth),
    lift: within(character.lift),
    glass: character.glass ? within(character.glass) : 0,
    edges: one(character.edges),
    header: character.header ? one(character.header) : "plain",
    canvas: one(character.canvas),
    radius: within(character.radius),
    corner: one(character.corner),
    hold: one(character.hold),
    display,
    body,
    ...more,
    scale: within(character.scale),
    density: within(character.density),
    motion: within(character.motion),
  };
}
