import { chartColors } from "./charts";
import { type Color, contrast, formatColor, mix, over, parseColor, toGamut } from "./color";
import { spring } from "./motion";
import { type CompleteRecipe, complete, type Recipe, toCode } from "./recipe";
import { fontFiles, typeface, typefaces } from "./typefaces";

type Values = [name: string, value: string][];
/** One colour in light and in dark. */
interface Both {
  light: Color;
  dark: Color;
}

const white: Color = { l: 1, c: 0, h: 0, a: 1 };
const black: Color = { l: 0, c: 0, h: 0, a: 1 };
const clear: Color = { l: 0, c: 0, h: 0, a: 0 };

const between = (from: number, to: number, share: number) => from + (to - from) * share;
const limit = (value: number, [least, most]: readonly [number, number]) =>
  Math.min(most, Math.max(least, value));
const rem = (value: number) => `${Number(value.toFixed(4))}rem`;
const px = (value: number) => `${Number(value.toFixed(2))}px`;
const ms = (value: number) => `${Math.round(value)}ms`;
const see = (color: Color, a: number): Color => ({ ...color, a });

/** `light-dark(…)`, or one colour when both are the same. */
function write({ light, dark }: Both) {
  const [one, two] = [formatColor(light), formatColor(dark)];
  return one === two ? one : `light-dark(${one}, ${two})`;
}

/** Moves the lightness until `least` holds against every colour in `on`. */
function readable(start: Color, on: Color[], least: number, direction: "darker" | "lighter"): Color {
  const step = direction === "darker" ? -0.005 : 0.005;
  let current = start;
  while (
    on.some((surface) => contrast(current, surface) < least) &&
    current.l + step >= 0 &&
    current.l + step <= 1
  ) {
    current = toGamut({ ...start, l: current.l + step });
  }
  return current;
}

interface Sheen {
  top: number;
  bottom: number;
}

/**
 * The colour of a button and of the text on it: as close to `start` as possible, visible on the
 * page and readable, also under the light on its edge. A pointer moves most buttons away from the
 * colour of their text. `meets` is for the one that moves towards it, and has to be readable then.
 */
function fill(
  start: Color,
  texts: Color[],
  on: Color[],
  sheen: Sheen,
  meets = false,
): { fill: Color; text: Color } {
  const works = (candidate: Color, text: Color) =>
    on.every((surface) => contrast(candidate, surface) >= 3.05) &&
    [candidate, meets ? mix(candidate, 0.9, text) : candidate].every(
      (shown) =>
        contrast(text, over(see(white, sheen.top), shown)) >= 4.55 &&
        contrast(text, over(see(black, sheen.bottom), shown)) >= 4.55,
    );
  for (let distance = 0; distance <= 1; distance += 0.005) {
    for (const l of [start.l - distance, start.l + distance]) {
      if (l < 0 || l > 1) continue;
      const candidate = toGamut({ ...start, l });
      const best = [...texts].sort((a, b) => contrast(b, candidate) - contrast(a, candidate));
      for (const text of best) if (works(candidate, text)) return { fill: candidate, text };
    }
  }
  // Nothing is both visible and readable, so readable wins.
  const text = texts.find((color) => color.l < 0.5) ?? black;
  return { fill: readable(start, [text], 4.6, "lighter"), text };
}

function sheenOf({ depth, lift }: CompleteRecipe): Sheen {
  return depth === "lit" ? { top: 0.2 * lift, bottom: 0.1 * lift } : { top: 0, bottom: 0 };
}

/* ---- Colour ---- */

function colours(recipe: CompleteRecipe) {
  const { tint, day, night, contrast: stand } = recipe;
  const base = parseColor(recipe.base) as Color;
  const signalColor = toGamut({ ...(parseColor(recipe.signal) as Color), a: 1 });
  const primaryColor = recipe.primary
    ? toGamut({ ...(parseColor(recipe.primary) as Color), a: 1 })
    : undefined;
  const pure = base.c < 0.004;
  const grey = (l: number, c: number) => toGamut({ l, c: pure ? 0 : c * tint, h: base.h, a: 1 });

  const page: Both = {
    light: grey(between(0.87, 1, day), between(0.058, 0.004, day)),
    dark: grey(between(0.25, 0.1, night), between(0.076, 0.034, night)),
  };
  const lightCard = between(0.975, 1, Math.min(1, day * 1.5));
  const darkCard = page.dark.l + between(0.055, 0.042, night);
  const darkTint = between(0.082, 0.04, night);
  const card: Both = {
    light: grey(lightCard, between(0.02, 0, Math.min(1, day * 1.5))),
    dark: grey(darkCard, darkTint),
  };
  const popover: Both = { light: card.light, dark: grey(darkCard + 0.032, darkTint) };
  const muted: Both = {
    light: grey(lightCard - 0.045, between(0.034, 0.018, day)),
    dark: grey(darkCard + 0.058, darkTint),
  };
  const secondary: Both = {
    light: grey(lightCard - between(0.12, 0.075, day), between(0.07, 0.034, day)),
    dark: grey(darkCard + 0.1, darkTint * 1.1),
  };
  const surfaces = {
    light: [page.light, card.light, muted.light],
    dark: [page.dark, card.dark, popover.dark, muted.dark],
  };

  const text: Both = {
    light: grey(between(0.28, 0.13, stand), 0.1),
    dark: grey(between(0.9, 0.985, stand), 0.022),
  };
  // Dark text on a coloured fill, and light text on one.
  const ink = grey(0.17, 0.07);
  const paper = grey(0.995, 0.003);

  const line: Both = {
    light: see(text.light, between(0.07, 0.19, stand)),
    dark: see(text.dark, between(0.065, 0.155, stand)),
  };
  const dim = page.dark.l > 0.2;
  const inked: Both = {
    light: text.light,
    dark: dim ? grey(0.12, 0.05) : mix(text.dark, 0.5, card.dark),
  };
  const lift = (color: Both, by: number): Both => ({
    light: see(color.light, color.light.a * by),
    dark: see(color.dark, color.dark.a * by),
  });
  const edges = {
    line: { border: line, edge: lift(line, 1.5), separator: line, stroke: 1 },
    ink: {
      border: inked,
      edge: inked,
      separator: line,
      stroke: 1.5,
    },
    none: {
      border: { light: see(text.light, 0.045), dark: see(text.dark, 0.05) },
      edge: line,
      separator: line,
      stroke: 1,
    },
  }[recipe.edges];

  const stands = 3.1 + Math.max(0, stand - 0.5) * 3;
  const input: Both =
    recipe.edges === "ink"
      ? { light: text.light, dark: readable(grey(0.5, 0.06), surfaces.dark, stands, "lighter") }
      : {
          light: readable(grey(0.72, 0.05), surfaces.light, stands, "darker"),
          dark: readable(grey(0.4, 0.05), surfaces.dark, stands, "lighter"),
        };

  const sheen = sheenOf(recipe);
  // A main action in dark ink is as light as text on a dark page. In between it would be grey.
  const inky = primaryColor !== undefined && primaryColor.l < 0.34 && primaryColor.c < 0.075;
  const main = (mode: "light" | "dark") =>
    primaryColor && !(inky && mode === "dark")
      ? fill(primaryColor, [ink, paper], [page[mode], card[mode]], sheen, true)
      : { fill: text[mode], text: mode === "light" ? paper : page.dark };
  const primary = { light: main("light"), dark: main("dark") };
  const lamp = fill(signalColor, [ink, paper], [], sheen);
  // A signal that carries white text is a deep colour. On a dark page it would hardly glow, so there
  // it is lighter and carries dark text.
  const glowing = lamp.text === paper ? { ...signalColor, l: Math.max(0.68, signalColor.l) } : signalColor;
  const signal = { light: lamp, dark: fill(glowing, [ink, paper], [card.dark], sheen) };

  const gripColor = recipe.grip ? toGamut({ ...(parseColor(recipe.grip) as Color), a: 1 }) : undefined;
  const grip: Both | undefined = gripColor && {
    light: readable(gripColor, [page.light, card.light], 3.05, "darker"),
    dark: readable(gripColor, [page.dark, card.dark], 3.05, "lighter"),
  };

  const held = hold(recipe, { card, text, signal, primary, surfaces });
  const soft = {
    light: [mix(signal.light.fill, 0.26, card.light), over(held.large.light, card.light)],
    dark: [mix(signal.dark.fill, 0.17, card.dark), over(held.large.dark, card.dark)],
  };
  const quiet = between(4.7, 7.4, stand);
  const mutedText: Both = {
    light: readable(
      readable(grey(0.68, 0.055), [page.light, card.light], quiet, "darker"),
      [...surfaces.light, ...soft.light],
      4.65,
      "darker",
    ),
    dark: readable(
      readable(grey(0.5, 0.05), [page.dark, card.dark], quiet, "lighter"),
      [...surfaces.dark, ...soft.dark],
      4.65,
      "lighter",
    ),
  };
  const link: Both | undefined =
    primaryColor && primaryColor.c > 0.04 && !inky
      ? {
          light: readable(primaryColor, [page.light, card.light], 4.65, "darker"),
          dark: readable(primaryColor, [page.dark, card.dark, popover.dark], 4.65, "lighter"),
        }
      : undefined;

  const tone = (hue: number, chroma: number, lightness = 0.55): Both => ({
    light: toGamut({ l: lightness, c: chroma, h: hue, a: 1 }),
    dark: toGamut({ l: 0.78, c: chroma * 0.95, h: hue, a: 1 }),
  });
  const danger = {
    light: fill(toGamut({ l: 0.55, c: 0.21, h: 26, a: 1 }), [ink, white], [card.light], sheen),
    dark: fill(toGamut({ l: 0.62, c: 0.21, h: 25, a: 1 }), [ink, white], [card.dark], sheen),
  };
  // A series starts with the product's own colour, or with the opposite of the signal.
  const charts = chartColors({
    start: Math.round(primaryColor && primaryColor.c > 0.03 ? primaryColor.h : (signalColor.h + 180) % 360),
    avoid: signalColor.c > 0.02 ? signalColor.h : undefined,
    cards: card,
  });

  const values: Values = [
    ["background", write(page)],
    ["foreground", write(text)],
    ["card", write(card)],
    [
      "popover",
      write({
        light: see(popover.light, 1 - 0.26 * recipe.glass),
        dark: see(popover.dark, 1 - 0.3 * recipe.glass),
      }),
    ],
    ["muted", write(muted)],
    ["muted-foreground", write(mutedText)],
    ["border", write(edges.border)],
    ["separator", write(edges.separator)],
    ["edge", write(edges.edge)],
    ["input", write(input)],
    ["primary", write({ light: primary.light.fill, dark: primary.dark.fill })],
    ["primary-foreground", write({ light: primary.light.text, dark: primary.dark.text })],
    ["secondary", write(secondary)],
    ["signal", write({ light: signal.light.fill, dark: signal.dark.fill })],
    ["signal-foreground", write({ light: signal.light.text, dark: signal.dark.text })],
    ...(grip ? ([["grip", write(grip)]] as Values) : []),
    ...(link ? ([["link", write(link)]] as Values) : []),
    ["destructive", write({ light: danger.light.fill, dark: danger.dark.fill })],
    ["destructive-foreground", write({ light: danger.light.text, dark: danger.dark.text })],
    ["success", write(tone(158, 0.135))],
    ["warning", write(tone(68, 0.155, 0.74))],
    ["info", write(tone(248, 0.145, 0.54))],
    ...charts.map((chart, index): [string, string] => [`chart-${index + 1}`, write(chart)]),
  ];
  return { values, held, page, text, ink, stroke: edges.stroke, signal };
}

type Palette = ReturnType<typeof colours>;

/* ---- The hold ---- */

function hold(
  recipe: CompleteRecipe,
  {
    card,
    text,
    signal,
    primary,
    surfaces,
  }: {
    card: Both;
    text: Both;
    signal: { light: { fill: Color; text: Color }; dark: { fill: Color; text: Color } };
    primary: { light: { fill: Color; text: Color }; dark: { fill: Color; text: Color } };
    surfaces: { light: Color[]; dark: Color[] };
  },
) {
  if (recipe.hold === "loud") {
    const both = (light: Color, dark: Color): Both => ({ light, dark });
    return {
      small: both(signal.light.fill, signal.dark.fill),
      smallText: both(signal.light.text, signal.dark.text),
      large: both(mix(signal.light.fill, 0.24, card.light), mix(signal.dark.fill, 0.16, card.dark)),
      edge: text,
      values: [["gauge-radius", recipe.radius === 0 ? "0px" : "62.5rem"]] as Values,
    };
  }
  // The edge has the signal colour, moved until it can be seen. A yellow that would have to turn
  // brown for that leaves it to the text colour.
  const lamp: Both = {
    light: readable(signal.light.fill, surfaces.light, 3.05, "darker"),
    dark: readable(signal.dark.fill, surfaces.dark, 3.05, "lighter"),
  };
  if (recipe.hold === "solid") {
    return {
      small: { light: primary.light.fill, dark: primary.dark.fill },
      smallText: { light: primary.light.text, dark: primary.dark.text },
      large: {
        light: mix(signal.light.fill, 0.11, card.light),
        dark: mix(signal.dark.fill, 0.15, card.dark),
      },
      edge: lamp,
      values: [
        ["gauge-height", "0.5rem"],
        ["gauge-radius", "62.5rem"],
      ] as Values,
    };
  }
  const seen = (mode: "light" | "dark") => Math.abs(lamp[mode].l - signal[mode].fill.l) < 0.12;
  const wash = (mode: "light" | "dark") =>
    mode === "dark"
      ? see(text.dark, 0.17)
      : seen("light")
        ? see(mix(lamp.light, 0.35, text.light), 0.15)
        : see(signal.light.fill, 0.34);
  return {
    small: { light: wash("light"), dark: wash("dark") },
    smallText: text,
    large: { light: see(wash("light"), wash("light").a * 0.55), dark: see(wash("dark"), 0.09) },
    edge: {
      light: seen("light") ? lamp.light : text.light,
      dark: seen("dark") ? lamp.dark : text.dark,
    },
    values: [
      ["gauge", "var(--foreground)"],
      ["gauge-tip", "var(--hold-edge)"],
      ["gauge-height", recipe.radius === 0 ? "0.25rem" : "0.375rem"],
      ["gauge-radius", recipe.radius === 0 ? "0px" : "62.5rem"],
    ] as Values,
  };
}

/* ---- Light, shadow and texture ---- */

function surface(recipe: CompleteRecipe, { page, text, ink, signal }: Palette): Values {
  const { depth, lift, glass, header, canvas } = recipe;
  const shade = (light: number, dark: number) =>
    write({ light: see(text.light, light * 2 * lift), dark: see(black, Math.min(0.9, dark * 2 * lift)) });
  const rim = (light: number, dark: number) =>
    `inset 0 1px 0 ${write({ light: see(white, Math.min(1, light * 2 * lift)), dark: see(white, dark * 2 * lift) })}`;
  const values: Values = [];

  if (depth === "flat") {
    const small = write({ light: see(text.light, 0.06), dark: see(black, 0.4) });
    const large = write({ light: see(text.light, 0.18), dark: see(black, 0.7) });
    values.push(["depth-overlay", `0 1px 2px ${small}, 0 16px 40px -12px ${large}`]);
  }
  if (depth === "lit") {
    const sheen = sheenOf(recipe);
    values.push(
      ["depth-control", `${rim(0.5, 0.06)}, 0 1px 2px ${shade(0.09, 0.5)}`],
      ["depth-fill", `${rim(0.24, 0.3)}, 0 1px 2px ${shade(0.18, 0.5)}`],
      [
        "depth-surface",
        `${rim(0.5, 0.055)}, 0 1px 1px ${shade(0.04, 0.3)}, 0 8px 20px -12px ${shade(0.1, 0.5)}`,
      ],
      [
        "depth-overlay",
        `${rim(0.5, 0.08)}, 0 2px 4px ${shade(0.05, 0.3)}, 0 24px 64px -16px ${shade(0.26, 0.8)}`,
      ],
      [
        "sheen-surface",
        `linear-gradient(${write({ light: clear, dark: see(white, 0.055 * lift) })}, transparent 9rem)`,
      ],
      [
        "sheen-fill",
        `linear-gradient(${formatColor(see(white, sheen.top))}, ${formatColor(see(black, sheen.bottom))})`,
      ],
    );
  }
  if (depth === "soft") {
    values.push(
      ["depth-control", `0 1px 2px ${shade(0.09, 0.35)}`],
      ["depth-fill", `0 1px 2px ${shade(0.12, 0.35)}, 0 6px 14px -6px ${shade(0.26, 0.5)}`],
      ["depth-surface", `0 1px 2px ${shade(0.035, 0.25)}, 0 10px 28px -10px ${shade(0.1, 0.45)}`],
      ["depth-overlay", `0 2px 6px ${shade(0.05, 0.25)}, 0 32px 72px -20px ${shade(0.28, 0.7)}`],
    );
  }
  if (depth === "hard") {
    const drop = Math.round(1 + lift * 4);
    const edge = write({ light: see(text.light, 0.4), dark: see(black, 0.6) });
    values.push(
      ["depth-control", `0 ${drop}px 0 ${edge}`],
      ["depth-fill", `0 ${drop}px 0 ${edge}`],
      ["depth-surface", `0 ${drop}px 0 ${edge}`],
      ["depth-overlay", `0 ${drop * 2}px 0 ${edge}`],
      ["press-shift", `${drop}px`],
    );
  } else {
    values.push(["press-scale", String(Number((1 - 0.035 * (0.4 + recipe.motion)).toFixed(3)))]);
  }

  if (glass > 0)
    values.push(["frost", `blur(${px(6 + glass * 18)}) saturate(${(1 + glass * 0.6).toFixed(2)})`]);
  if (canvas === "light") {
    const glow = write({ light: see(white, 0.95), dark: see(mix(white, 0.86, signal.dark.fill), 0.075) });
    // By day the light comes from one side, and the other side is a little darker.
    const far = write({ light: see(mix(signal.light.fill, 0.3, text.light), 0.055), dark: clear });
    values.push([
      "canvas",
      `radial-gradient(80rem 34rem at 40% -14rem, ${glow}, transparent), linear-gradient(155deg, transparent 30%, ${far})`,
    ]);
  }
  if (canvas === "grid" || canvas === "dots") {
    const strength = page.dark.l > 0.2 ? 0.075 : 0.06;
    const mark = write({ light: see(text.light, 0.085), dark: see(text.dark, strength) });
    values.push(
      canvas === "grid"
        ? [
            "canvas",
            `linear-gradient(${mark} 1px, transparent 1px), linear-gradient(90deg, ${mark} 1px, transparent 1px)`,
          ]
        : ["canvas", `radial-gradient(circle, ${mark.replaceAll("0.085", "0.2")} 1px, transparent 1.5px)`],
      ["canvas-size", "26px 26px"],
    );
  }
  if (header === "filled") {
    values.push(
      ["card-header", formatColor(toGamut({ ...ink, l: Math.min(0.2, page.dark.l) }))],
      ["card-header-foreground", formatColor(text.dark)],
      ["card-header-scheme", "dark"],
      ["card-header-pad", "0.625rem"],
    );
  }
  return values;
}

/* ---- Shape ---- */

function shape({ radius, corner }: CompleteRecipe, stroke: number): { values: Values; drawn: Values } {
  // Even steps up to 0.8. From there the corners of a button close in on a half circle.
  const control = radius <= 0.8 ? radius * 0.9 : between(0.72, 1.5, (radius - 0.8) / 0.2);
  const card = radius * 1.6;
  const values: Values = [
    ["control-radius", radius === 1 ? "62.5rem" : rem(control)],
    ["surface-radius", rem(card)],
    ["border-width", `${stroke}px`],
  ];
  if (corner === "round" || radius === 0) return { values, drawn: [] };
  if (corner === "squircle") {
    // A superellipse looks tighter than a circle with the same radius.
    return {
      values,
      drawn: [
        ["control-radius", radius === 1 ? "62.5rem" : rem(control * 1.6)],
        ["surface-radius", rem(card * 1.7)],
        ["corner", "squircle"],
      ],
    };
  }
  // Cut corners look nothing like round ones, so other browsers get almost square ones.
  return {
    values: [
      ["control-radius", rem(Math.min(0.125, control))],
      ["surface-radius", rem(Math.min(0.1875, card))],
      ["border-width", `${stroke}px`],
    ],
    drawn: [
      ["control-radius", rem(Math.min(1, control * 1.2))],
      ["surface-radius", rem(card * 1.2)],
      ["corner", corner === "tab" ? "square bevel square square" : corner],
    ],
  };
}

/* ---- Type ---- */

function type(recipe: CompleteRecipe): Values {
  const { scale } = recipe;
  const heading = typeface(recipe.display);
  const largest = between(3, 6.5, scale);
  const title = between(1.625, 3.25, scale);
  const size = (value: number) => rem(value * heading.size);
  /** From the smallest phone to a wide screen. */
  const fluid = (least: number, most: number) => {
    const slope = ((most - least) / (80 - 22.5)) * 100;
    const start = least - (slope / 100) * 22.5;
    return `clamp(${size(least)}, ${size(start)} + ${Number((slope * heading.size).toFixed(3))}vw, ${size(most)})`;
  };
  return [
    ["font-body", typeface(recipe.body).stack],
    ["font-display", heading.stack],
    ["font-code", typeface(recipe.code).stack],
    ["display-weight", String(Math.round(limit(recipe.weight ?? heading.weight, heading.weights)))],
    ["display-stretch", `${limit(recipe.width ?? heading.width, heading.widths)}%`],
    ["display-tracking", `${heading.tracking}em`],
    ["display-leading", String(heading.leading)],
    ["size-display", fluid(largest * 0.56, largest)],
    ["size-title", fluid(title * 0.76, title)],
    ["size-heading", size(between(1.1875, 1.625, scale))],
    ["size-subheading", size(between(1, 1.1875, scale))],
    ["size-figure", size(between(1.625, 2.5, scale))],
  ];
}

/* ---- Room and motion ---- */

function rhythm({ density, motion }: CompleteRecipe): Values {
  const bounce = Math.max(0, motion - 0.5) * 0.7;
  return [
    ["spacing", rem(0.25 + (density - 0.5) * 0.06)],
    // Even pixels, so that icons and text sit in the middle.
    ["control-height", rem(Math.round((2.25 + (density - 0.5) * 0.9) * 8) / 8)],
    ["ui-text", rem(Math.round((0.875 + (density - 0.5) * 0.125) * 32) / 32)],
    ["duration-fast", ms(between(40, 150, motion))],
    ["duration-base", ms(between(80, 280, motion))],
    ["duration-slow", ms(between(140, 520, motion))],
    ["ease-settle", spring(bounce)],
    ["enter-shift", rem(between(0, 1.5, motion))],
    ["enter-scale", String(Number((1 - Math.max(0, motion - 0.5) * 0.12).toFixed(3)))],
    ["enter-gap", ms(between(12, 65, motion))],
  ];
}

/* ---- The file ---- */

const list = (values: Values, indent: string) =>
  values.map(([name, value]) => `${indent}--${name}: ${value};`).join("\n");

/** The typefaces from this package that a recipe uses. */
export function fontsOf(recipe: Recipe): string[] {
  const { display, body, code } = complete(recipe);
  return [...new Set([body, display, code])].filter((name) => name in typefaces && name !== "system");
}

export interface CreateOptions {
  /** What the block applies to. @default `[data-theme="name"]` */
  selector?: string;
  /** Whether the file imports its typefaces. @default true */
  fonts?: boolean;
}

/**
 * Works out a whole theme. Text always reaches 4.5:1 and edges 3:1, in light and in dark, with
 * light on them and with a pointer over them. Returns the CSS file.
 */
export function createTheme(recipe: Recipe, options: CreateOptions = {}): string {
  const full = complete(recipe);
  const palette = colours(full);
  const { held } = palette;
  const { values: corners, drawn } = shape(full, palette.stroke);
  const groups: [string, Values][] = [
    [
      "This theme in one word. The studio and the `theme` command open it",
      [["recipe", `"${toCode(recipe)}"`]],
    ],
    ["Colour: light-dark(light, dark)", palette.values],
    [
      "The hold",
      [
        ["hold", write(held.small)],
        ["hold-foreground", write(held.smallText)],
        ["hold-soft", write(held.large)],
        ["hold-edge", write(held.edge)],
        ...held.values,
      ],
    ],
    ["Light and shadow", surface(full, palette)],
    ["Shape", corners],
    ["Type", type(full)],
    ["Room and motion", rhythm(full)],
  ];
  const selector = options.selector ?? `[data-theme="${full.name}"]`;
  const body = groups.map(([title, values]) => `    /* ${title} */\n${list(values, "    ")}`).join("\n\n");
  const faces = options.fonts === false ? [] : fontsOf(full).flatMap(fontFiles);
  const imports = faces.map((file) => `@import "${file}";\n`);
  const shaped = drawn.length
    ? `\n  @supports (corner-shape: squircle) {\n    ${selector} {\n${list(drawn, "      ")}\n    }\n  }\n`
    : "";
  // Without the condition, build tools rewrite light-dark() for older browsers. See `tokens.css`.
  return `${imports.join("")}${imports.length ? "\n" : ""}@supports (color: light-dark(white, black)) {\n  ${selector} {\n${body}\n  }\n${shaped}}\n`;
}
