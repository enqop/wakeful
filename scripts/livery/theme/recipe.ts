import { type Color, mix, parseColor, toGamut, toHex } from "./color";
import type { TypefaceName } from "./typefaces";

/**
 * A whole theme as a few decisions. Colour, light, shape, type and rhythm are worked out from it
 * by `createTheme`. Only `name` and `signal` are needed.
 */
export interface Recipe {
  /** Lowercase letters, digits and hyphens. Becomes `[data-theme="name"]`. */
  name: string;

  /** The colour of what is current or live, and of nothing else. Any hex or `oklch()` colour. */
  signal: string;
  /** The colour of the main action. Left out, the main action is as dark or as light as text. */
  primary?: string;
  /** The colour of what can be moved by hand: the ball of a slider, the end of a dial. Left out, the colour of the lights. */
  grip?: string;
  /** The colour that pages, greys and text lean toward. @default primary, or signal */
  base?: string;
  /** How far they lean. 0 is pure grey. @default 0.3 */
  tint?: number;
  /** The page in light mode: 0 is coloured paper, 1 is white. @default 0.8 */
  day?: number;
  /** The page in dark mode: 0 is dim, 1 is black. @default 0.75 */
  night?: number;
  /** How far text and lines stand out from the page. Text is always readable. @default 0.5 */
  contrast?: number;

  /**
   * What surfaces are made of. `flat` has lines only. `lit` catches light from above. `soft`
   * floats on a shadow. `hard` stands on a solid edge and travels when pressed. @default "lit"
   */
  depth?: "flat" | "lit" | "soft" | "hard";
  /** How strong that is. @default 0.5 */
  lift?: number;
  /** How much shows through menus, dialogs and the site header. @default 0 */
  glass?: number;
  /** `line` is a faint line, `ink` a dark one, `none` leaves it to light and shadow. @default "line" */
  edges?: "line" | "ink" | "none";
  /** `filled` gives cards a dark header. @default "plain" */
  header?: "plain" | "filled";
  /** What is on the page behind everything. @default "plain" */
  canvas?: "plain" | "light" | "grid" | "dots";

  /** 0 is square, 1 is a pill. @default 0.5 */
  radius?: number;
  /** How corners are drawn, in browsers that can. `tab` cuts one of the four. @default "round" */
  corner?: "round" | "squircle" | "bevel" | "scoop" | "tab";
  /**
   * How the current thing is held. `quiet` puts a soft wash behind it. `loud` fills it with
   * the signal colour. `solid` fills it with the colour of the main action, so there is nothing
   * darker on the page. @default "quiet"
   */
  hold?: "quiet" | "loud" | "solid";

  /** The typeface of headings: one of `typefaces`, or a CSS font-family list. @default body */
  display?: TypefaceName | (string & {});
  /** The typeface of text and controls. @default "mona-sans" */
  body?: TypefaceName | (string & {});
  /** The typeface of code. @default "commit-mono" */
  code?: TypefaceName | (string & {});
  /** Weight of headings. Left out, what suits the typeface. */
  weight?: number;
  /** Width of headings in percent, for typefaces that have one. Left out, what suits the typeface. */
  width?: number;
  /** How much larger headings are than text: 0 is a tool, 1 is a poster. @default 0.5 */
  scale?: number;

  /** How much room there is: 0 is dense, 1 is generous. @default 0.5 */
  density?: number;
  /** 0 is immediate, 0.5 is calm, 1 is springy. @default 0.5 */
  motion?: number;
}

export type CompleteRecipe = Required<Omit<Recipe, "primary" | "grip" | "weight" | "width">> &
  Pick<Recipe, "primary" | "grip" | "weight" | "width">;

/** The choices of every setting that has a fixed list. */
export const choices = {
  depth: ["flat", "lit", "soft", "hard"],
  edges: ["line", "ink", "none"],
  header: ["plain", "filled"],
  canvas: ["plain", "light", "grid", "dots"],
  corner: ["round", "squircle", "bevel", "scoop", "tab"],
  hold: ["quiet", "loud", "solid"],
} as const satisfies { [Key in keyof Recipe]?: readonly Recipe[Key][] };

/** Every setting that is a number from 0 to 1, with its default. */
export const amounts = {
  tint: 0.3,
  day: 0.8,
  night: 0.75,
  contrast: 0.5,
  lift: 0.5,
  glass: 0,
  radius: 0.5,
  scale: 0.5,
  density: 0.5,
  motion: 0.5,
} as const;

export type Amount = keyof typeof amounts;

/** Fills in what a recipe leaves out, and says what is wrong with it. */
export function complete(recipe: Recipe): CompleteRecipe {
  if (!/^[a-z][a-z0-9-]*$/.test(recipe.name)) {
    throw new Error(`"${recipe.name}" can't be a theme name. Use lowercase letters, digits and hyphens.`);
  }
  for (const key of ["signal", "primary", "grip", "base"] as const) {
    const value = recipe[key];
    if (key === "signal" ? !parseColor(value ?? "") : value !== undefined && !parseColor(value)) {
      throw new Error(`Can't read the ${key} colour "${value}". Write it as #0b6e4f or oklch(0.5 0.1 160).`);
    }
  }
  for (const [key, allowed] of Object.entries(choices)) {
    const value = recipe[key as keyof typeof choices];
    if (value !== undefined && !(allowed as readonly string[]).includes(value)) {
      throw new Error(`"${value}" isn't a ${key}. Use ${allowed.join(", ")}.`);
    }
  }
  const numbers = {} as Record<Amount, number>;
  for (const [key, usual] of Object.entries(amounts) as [Amount, number][]) {
    const value = recipe[key] ?? usual;
    if (!Number.isFinite(value)) throw new Error(`${key} has to be a number from 0 to 1.`);
    numbers[key] = Math.min(1, Math.max(0, value));
  }
  const body = recipe.body || "mona-sans";
  return {
    name: recipe.name,
    signal: recipe.signal,
    primary: recipe.primary,
    grip: recipe.grip,
    base: recipe.base ?? recipe.primary ?? recipe.signal,
    ...numbers,
    depth: recipe.depth ?? "lit",
    edges: recipe.edges ?? "line",
    header: recipe.header ?? "plain",
    canvas: recipe.canvas ?? "plain",
    corner: recipe.corner ?? "round",
    hold: recipe.hold ?? "quiet",
    body,
    display: recipe.display || body,
    code: recipe.code || "commit-mono",
    weight: recipe.weight,
    width: recipe.width,
  };
}

/** The themes that come with the package. Start from one, or mix them. */
export const recipes = {
  /** White shapes that float, green ink, emerald and a touch of orange. For products people touch. */
  enqop: {
    name: "enqop",
    signal: "#0e855c",
    primary: "#162b24",
    grip: "#ee7c4b",
    base: "#1f7a5c",
    tint: 0.2,
    day: 0.8,
    night: 0.62,
    contrast: 0.5,
    depth: "soft",
    lift: 0.65,
    glass: 0.5,
    edges: "none",
    canvas: "light",
    radius: 1,
    hold: "solid",
    body: "mona-sans",
    weight: 680,
    width: 100,
    scale: 0.62,
    density: 0.62,
    motion: 0.86,
  },
  /** Black, one lamp and light from above. For tools that are open all night. */
  onyx: {
    name: "onyx",
    signal: "#ffd026",
    base: "#8a8578",
    tint: 0.07,
    day: 0.8,
    night: 0.8,
    contrast: 0.55,
    depth: "lit",
    lift: 0.5,
    glass: 0.4,
    canvas: "light",
    radius: 0.5,
    corner: "squircle",
    hold: "quiet",
    body: "mona-sans",
    scale: 0.55,
    motion: 0.6,
  },
  /** Indigo and peach, pills and a lot of room. For reading and learning. */
  dusk: {
    name: "dusk",
    signal: "#ffb08d",
    primary: "#4a3fd0",
    tint: 0.75,
    day: 0.74,
    night: 0.42,
    contrast: 0.45,
    depth: "soft",
    lift: 0.45,
    radius: 1,
    hold: "loud",
    display: "jost",
    body: "atkinson-hyperlegible-next",
    scale: 0.6,
    density: 0.72,
    motion: 0.62,
  },
  /** Mint tiles, ink outlines and buttons that travel. For practice and tools with character. */
  enamel: {
    name: "enamel",
    signal: "#f97316",
    base: "#0d5c4d",
    tint: 0.5,
    day: 0.05,
    night: 0.12,
    contrast: 0.6,
    depth: "hard",
    lift: 0.5,
    edges: "ink",
    header: "filled",
    canvas: "grid",
    radius: 0.3,
    hold: "loud",
    body: "special-gothic",
    scale: 0.6,
    motion: 0.2,
  },
  /** Graphite and one hot pink, dense, one cut corner. For operations and long tables. */
  relay: {
    name: "relay",
    signal: "#ff5fae",
    base: "#4d6f8a",
    tint: 0.16,
    day: 0.55,
    night: 0.68,
    contrast: 0.6,
    depth: "flat",
    radius: 0.42,
    corner: "tab",
    hold: "loud",
    display: "martian-mono",
    body: "funnel-sans",
    code: "martian-mono",
    scale: 0.35,
    density: 0.12,
    motion: 0.1,
  },
  /** Warm paper, a serif and thin rules. For publishing, hospitality and anything with a voice. */
  folio: {
    name: "folio",
    signal: "#c8402a",
    base: "#a07848",
    tint: 0.42,
    day: 0.62,
    night: 0.62,
    contrast: 0.6,
    depth: "flat",
    radius: 0,
    hold: "quiet",
    display: "newsreader",
    body: "instrument-sans",
    scale: 0.8,
    density: 0.62,
    motion: 0.35,
  },
} as const satisfies Record<string, Recipe>;

export type ShippedTheme = keyof typeof recipes;

/* ---- Mixing ---- */

/** Mixes colours without turning them grey on the way. */
function mixColors(parts: { color: Color; weight: number }[]): Color | undefined {
  let total = 0;
  let chroma = 0;
  let mixed: Color | undefined;
  for (const { color, weight } of parts) {
    if (weight <= 0) continue;
    mixed = mixed ? mix(mixed, total / (total + weight), color) : color;
    chroma += color.c * weight;
    total += weight;
  }
  // Colours from opposite sides pass through grey. Giving back their chroma keeps them alive.
  return mixed && toGamut({ ...mixed, c: mixed.c < 0.004 ? mixed.c : chroma / total });
}

/** One recipe out of several. The heaviest one decides what can't be in between, such as typefaces. */
export function blend(name: string, parts: { recipe: Recipe; weight: number }[]): Recipe {
  const all = parts
    .filter(({ weight }) => weight > 0)
    .map(({ recipe, weight }) => ({ recipe: complete(recipe), weight }))
    .sort((a, b) => b.weight - a.weight);
  const [main] = all;
  if (!main) throw new Error("There is nothing to mix.");
  const total = all.reduce((sum, { weight }) => sum + weight, 0);
  const average = (key: Amount) =>
    Number((all.reduce((sum, { recipe, weight }) => sum + recipe[key] * weight, 0) / total).toFixed(3));
  const color = (key: "signal" | "primary" | "grip" | "base") => {
    const known = all.flatMap(({ recipe, weight }) => {
      const parsed = parseColor(recipe[key] ?? "");
      return parsed ? [{ color: parsed, weight }] : [];
    });
    const mixed = mixColors(known);
    return mixed && toHex(mixed);
  };
  /** Half of the mix or more has to have one, or the mix has none. */
  const most = (key: "primary" | "grip") =>
    all.reduce((sum, { recipe, weight }) => sum + (recipe[key] ? weight : 0), 0) * 2 > total
      ? color(key)
      : undefined;
  const numbers = {} as Record<Amount, number>;
  for (const key of Object.keys(amounts) as Amount[]) numbers[key] = average(key);
  return {
    ...main.recipe,
    ...numbers,
    name,
    signal: color("signal") ?? main.recipe.signal,
    base: color("base"),
    primary: most("primary"),
    grip: most("grip"),
  };
}

/* ---- Short codes, for links and the command line ---- */

const letters = {
  signal: "s",
  primary: "p",
  grip: "j",
  base: "b",
  tint: "t",
  day: "y",
  night: "n",
  contrast: "c",
  depth: "m",
  lift: "l",
  glass: "g",
  edges: "e",
  header: "h",
  canvas: "v",
  radius: "r",
  corner: "k",
  hold: "o",
  display: "f",
  body: "x",
  code: "z",
  weight: "w",
  width: "u",
  scale: "a",
  density: "d",
  motion: "q",
} as const satisfies Record<Exclude<keyof Recipe, "name">, string>;

/** Writes a recipe as one word that fits in a link: `moss.sffb238.p0b6e4f.r80`. */
export function toCode(recipe: Recipe): string {
  const full = complete(recipe);
  const usual = complete({ name: "x", signal: recipe.signal, primary: recipe.primary, body: recipe.body });
  const parts = (Object.keys(letters) as (keyof typeof letters)[]).flatMap((key) => {
    const value = full[key];
    if (
      value === undefined ||
      (key !== "signal" && key !== "primary" && key !== "body" && value === usual[key])
    )
      return [];
    if (key === "body" && value === "mona-sans") return [];
    if (key === "signal" || key === "primary" || key === "grip" || key === "base") {
      const color = parseColor(value as string);
      return color ? [letters[key] + toHex(color).slice(1)] : [];
    }
    if (key in amounts) return [letters[key] + Math.round((value as number) * 100)];
    return [letters[key] + encodeURIComponent(String(value)).replaceAll(".", "%2E")];
  });
  return [recipe.name, ...parts].join(".");
}

/** Reads what `toCode` wrote, or a link that ends with it. */
export function fromCode(code: string): Recipe {
  const [name = "", ...parts] = code
    .trim()
    .replace(/^.*[#=/]/, "")
    .split(".");
  const recipe: Record<string, unknown> = { name };
  for (const part of parts) {
    const key = (Object.keys(letters) as (keyof typeof letters)[]).find((key) => letters[key] === part[0]);
    if (!key) continue;
    const value = decodeURIComponent(part.slice(1));
    if (key === "signal" || key === "primary" || key === "grip" || key === "base") recipe[key] = `#${value}`;
    else if (key in amounts) recipe[key] = Number(value) / 100;
    else recipe[key] = key === "weight" || key === "width" ? Number(value) : value;
  }
  if (!recipe.signal) throw new Error(`"${code}" isn't a theme code. Copy it from the theme studio.`);
  complete(recipe as unknown as Recipe);
  return recipe as unknown as Recipe;
}
