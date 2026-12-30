import { chartDistance, chartLimits } from "./charts";
import { type Color, contrast, mix, over, parseColor } from "./color";
import { contract, type Pair, pairs } from "./contract";

type Mode = "light" | "dark";
export type Tokens = Record<string, string>;

/** Splits on `separator`, but not inside parentheses. */
function split(text: string, separator: "," | " ") {
  const parts: string[] = [];
  let depth = 0;
  let part = "";
  for (const char of text) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (depth === 0 && (separator === "," ? char === "," : /\s/.test(char))) {
      if (part.trim()) parts.push(part.trim());
      part = "";
    } else part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

/** The colour a token has in one mode. Undefined when it can't be read. */
export function resolve(tokens: Tokens, name: string, mode: Mode, seen: string[] = []): Color | undefined {
  const value = tokens[name];
  if (value === undefined || seen.includes(name)) return undefined;

  const read = (text: string): Color | undefined => {
    const call = /^([a-z-]+)\((.*)\)$/s.exec(text.trim());
    const inside = call?.[2] ?? "";
    switch (call?.[1]) {
      case "var": {
        const [reference = "", fallback] = split(inside, ",");
        return (
          resolve(tokens, reference.slice(2), mode, [...seen, name]) ??
          (fallback ? read(fallback) : undefined)
        );
      }
      case "light-dark":
        return read(split(inside, ",")[mode === "light" ? 0 : 1] ?? "");
      case "color-mix": {
        const [space, first = "", second = ""] = split(inside, ",");
        if (!space?.endsWith("oklab")) return undefined;
        const [colorOne = "", shareOne] = split(first, " ");
        const [colorTwo = "", shareTwo] = split(second, " ");
        const one = read(colorOne);
        const two = read(colorTwo);
        const share = shareOne
          ? Number.parseFloat(shareOne) / 100
          : shareTwo
            ? 1 - Number.parseFloat(shareTwo) / 100
            : 0.5;
        return one && two && mix(one, share, two);
      }
      default:
        return parseColor(text);
    }
  };
  return read(value);
}

/** Reads the custom properties of every block whose selector matches, later ones winning. */
export function readTokens(css: string, matches: (selector: string) => boolean): Tokens {
  const tokens: Tokens = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, selector = "", body = ""] of clean.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    if (!matches(selector.trim())) continue;
    for (const [, name = "", value = ""] of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);?/g)) {
      tokens[name] = value.replace(/\s+/g, " ").trim();
    }
  }
  return tokens;
}

/** The names of the themes a stylesheet defines. */
export function themeNames(css: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [
    ...new Set(
      [...clean.matchAll(/\[data-theme=["']?([\w-]+)["']?\][^{};]*\{/g)].map((match) => match[1] ?? ""),
    ),
  ];
}

export interface Finding {
  kind: "missing" | "unreadable" | "contrast" | "charts";
  message: string;
  pair?: Pair;
  mode?: Mode;
  ratio?: number;
}

function checkCharts(tokens: Tokens, mode: Mode): Finding[] {
  const findings: Finding[] = [];
  const card = resolve(tokens, "card", mode);
  const series = [1, 2, 3, 4, 5].map((slot) => resolve(tokens, `chart-${slot}`, mode));
  series.forEach((color, index) => {
    const slot = index + 1;
    if (!color || !card) return;
    const ratio = contrast(color, card);
    if (ratio < chartLimits.contrast) {
      const message = `--chart-${slot} on --card is ${ratio.toFixed(2)}:1 in ${mode} mode. It needs ${chartLimits.contrast}:1.`;
      findings.push({ kind: "contrast", mode, ratio, message });
    }
    const next = series[slot];
    if (!next) return;
    const { normal, colourBlind } = chartDistance(color, next);
    if (normal < chartLimits.apart || colourBlind < chartLimits.apartWhenColourBlind) {
      const who = normal < chartLimits.apart ? "" : " for colour-blind readers";
      findings.push({
        kind: "charts",
        mode,
        message: `--chart-${slot} and --chart-${slot + 1} look too much alike${who} in ${mode} mode. Change the hue or the lightness of one.`,
      });
    }
  });
  return findings;
}

/**
 * Checks a theme: nothing required is missing, and every combination the components use has
 * enough contrast in light and in dark, and chart colours that touch can be told apart. `defaults` are the tokens from Livery's `tokens.css`.
 */
export function checkTheme(theme: Tokens, defaults: Tokens): Finding[] {
  const findings: Finding[] = [];
  for (const token of Object.values(contract).flat()) {
    if (token.required && !(token.name in theme)) {
      findings.push({ kind: "missing", message: `--${token.name} is not set. ${token.use}.` });
    }
  }
  const tokens = { ...defaults, ...theme };
  for (const mode of ["light", "dark"] as const) {
    const page = resolve(tokens, "background", mode);
    findings.push(...checkCharts(tokens, mode));
    for (const pair of pairs) {
      const text = resolve(tokens, pair.text, mode);
      const on = resolve(tokens, pair.on, mode);
      if (!text || !on || !page) {
        const name = text ? pair.on : pair.text;
        if (tokens[name] !== undefined && !findings.some((f) => f.message.startsWith(`--${name} can't`))) {
          findings.push({
            kind: "unreadable",
            message: `--${name} can't be read. Use oklch(), a hex colour, var(), light-dark() or color-mix(in oklab, …).`,
          });
        }
        continue;
      }
      if (on.a === 0) continue;
      const under = (pair.over ?? []).flatMap((name) => resolve(tokens, name, mode) ?? []);
      const ratio = Math.min(
        ...[page, ...under].map((surface) => contrast(text, over(on, over(surface, page)))),
      );
      if (ratio < pair.least) {
        findings.push({
          kind: "contrast",
          pair,
          mode,
          ratio,
          message: `--${pair.text} on --${pair.on} is ${ratio.toFixed(2)}:1 in ${mode} mode. It needs ${pair.least}:1.`,
        });
      }
    }
  }
  return findings;
}
