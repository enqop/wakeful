/** Just enough colour maths to read, solve and check a theme. No dependencies. */

/** OKLCH: lightness 0 to 1, chroma from 0, hue in degrees, alpha 0 to 1. */
export interface Color {
  l: number;
  c: number;
  h: number;
  a: number;
}

/** A colour as lightness and two axes, where distances mean something. */
export type Lab = [number, number, number];
type Triple = Lab;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export function toLab({ l, c, h }: Color): Triple {
  const angle = (h * Math.PI) / 180;
  return [l, c * Math.cos(angle), c * Math.sin(angle)];
}

export function fromLab([l, a, b]: Triple, alpha = 1): Color {
  return { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, a: alpha };
}

function toLinear(color: Color): Triple {
  const [l, a, b] = toLab(color);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

function fromLinear([r, g, b]: Triple, alpha = 1): Color {
  const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const medium = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return fromLab(
    [
      0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
      1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
      0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
    ],
    alpha,
  );
}

const decode = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const encode = (value: number) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Whether a screen without a wide gamut can show it. */
export function inGamut(color: Color) {
  return toLinear(color).every((value) => value >= -0.0005 && value <= 1.0005);
}

/** The same colour with as much chroma as fits sRGB. */
export function toGamut(color: Color): Color {
  if (inGamut(color)) return color;
  let low = 0;
  let high = color.c;
  for (let step = 0; step < 18; step++) {
    const middle = (low + high) / 2;
    if (inGamut({ ...color, c: middle })) low = middle;
    else high = middle;
  }
  return { ...color, c: low };
}

/** Reads `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `oklch()`. */
export function parseColor(text: string): Color | undefined {
  const value = text.trim().toLowerCase();
  if (value === "transparent") return { l: 0, c: 0, h: 0, a: 0 };
  if (value === "white") return { l: 1, c: 0, h: 0, a: 1 };
  if (value === "black") return { l: 0, c: 0, h: 0, a: 1 };

  const hex = /^#([0-9a-f]{3,8})$/.exec(value)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
    if (full.length !== 6 && full.length !== 8) return undefined;
    const [r = 0, g = 0, b = 0, alpha = 255] =
      full.match(/../g)?.map((pair) => Number.parseInt(pair, 16)) ?? [];
    return fromLinear([decode(r / 255), decode(g / 255), decode(b / 255)], alpha / 255);
  }

  const call = /^(oklch|oklab|rgba?)\(([^()]*)\)$/.exec(value);
  if (!call) return undefined;
  const [first, second, third, fourth] = (call[2] ?? "").split(/[\s,/]+/).filter(Boolean);
  const number = (part: string | undefined, whole: number) => {
    if (part === undefined || part === "none") return 0;
    const parsed = Number.parseFloat(part);
    return part.endsWith("%") ? (parsed / 100) * whole : parsed;
  };
  const alpha = fourth === undefined ? 1 : number(fourth, 1);
  if (call[1] === "oklab") return fromLab([number(first, 1), number(second, 0.4), number(third, 0.4)], alpha);
  const color: Color =
    call[1] === "oklch"
      ? { l: number(first, 1), c: number(second, 0.4), h: number(third, 360), a: alpha }
      : fromLinear(
          [
            decode(number(first, 255) / 255),
            decode(number(second, 255) / 255),
            decode(number(third, 255) / 255),
          ],
          alpha,
        );
  return [color.l, color.c, color.h, color.a].every(Number.isFinite) ? color : undefined;
}

/** Writes `oklch(…)`. */
export function formatColor({ l, c, h, a }: Color) {
  const chroma = round(c, 3);
  const hue = chroma === 0 ? 0 : round(h, 1);
  return `oklch(${round(l, 3)} ${chroma} ${hue}${a < 1 ? ` / ${round(a, 3)}` : ""})`;
}

/** Writes `#rrggbb`. */
export function toHex(color: Color) {
  return `#${toLinear(color)
    .map((value) =>
      Math.round(clamp(encode(clamp(value))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** What `color-mix(in oklab, one share%, two)` gives. */
export function mix(one: Color, share: number, two: Color): Color {
  const alpha = one.a * share + two.a * (1 - share);
  if (alpha === 0) return { l: 0, c: 0, h: 0, a: 0 };
  const a = toLab(one);
  const b = toLab(two);
  const channel = (index: 0 | 1 | 2) => (a[index] * one.a * share + b[index] * two.a * (1 - share)) / alpha;
  return fromLab([channel(0), channel(1), channel(2)], alpha);
}

/** `top` as it looks when painted on `under`. */
export function over(top: Color, under: Color): Color {
  if (top.a >= 1) return top;
  const one = toLinear(top).map((value) => encode(clamp(value)));
  const two = toLinear(under).map((value) => encode(clamp(value)));
  const channel = (index: number) => decode((one[index] ?? 0) * top.a + (two[index] ?? 0) * (1 - top.a));
  return fromLinear([channel(0), channel(1), channel(2)]);
}

function luminance(color: Color) {
  const [r, g, b] = toLinear(color).map(clamp) as Triple;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2 contrast ratio, from 1 to 21. */
export function contrast(one: Color, two: Color) {
  const a = luminance(over(one, two));
  const b = luminance(two);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** How far apart two colours look: 2 is barely visible, 15 is clearly different. */
export function difference(one: Color, two: Color) {
  return distance(toLab(one), toLab(two));
}

/** The same for colours that are already `Lab`. */
export function distance(a: Lab, b: Lab) {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) * 100;
}

const blindness: Record<"protan" | "deutan", [Triple, Triple, Triple]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

/** The colour as someone with red (protan) or green (deutan) colour blindness sees it. */
export function simulate(color: Color, kind: keyof typeof blindness): Color {
  const [r, g, b] = toLinear(color).map(clamp) as Triple;
  const row = (index: 0 | 1 | 2) => {
    const [x, y, z] = blindness[kind][index];
    return clamp(x * r + y * g + z * b);
  };
  return fromLinear([row(0), row(1), row(2)], color.a);
}
