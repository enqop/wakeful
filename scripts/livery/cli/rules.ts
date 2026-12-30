import { checkTheme, readTokens, themeNames } from "../theme/evaluate";
import { blankComments, openTags, position } from "./scan";

export interface Problem {
  file: string;
  line: number;
  column: number;
  rule: string;
  /** The text that broke the rule. */
  found: string;
  /** What to write instead. */
  message: string;
}

export const rules = {
  palette: "Colours come from the theme",
  "raw-color": "No hex, rgb or oklch outside a theme file",
  "dark-color": "Tokens switch between light and dark by themselves",
  "native-control": "Use the component, not the bare HTML control",
  clickable: "Things that can be pressed are buttons or links",
  "focus-style": "The focus outline is never removed",
  "font-size": "Text uses one of the type styles",
  depth: "Shadows and corners come from the theme",
  theme: "A theme is complete, and readable in light and in dark",
} as const;

export type Rule = keyof typeof rules;

const hues =
  "slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const colorUtility =
  "bg|text|border|border-[trblxyse]|ring|ring-offset|outline|fill|stroke|from|via|to|decoration|shadow|inset-shadow|accent|caret|divide|placeholder";
/** Where a class name can start: after a quote, a space or a variant. */
const edge = "(?<![\\w-])";

const swaps: Record<string, string> = {
  button: "`Button`, or `IconButton` when it has no text",
  input: "`Input`, `Checkbox`, `Switch`, `RadioGroup`, `Slider` or `NumberField`",
  select: "`Select`, or `Combobox` for a long list",
  textarea: "`Textarea`",
  dialog: "`Dialog`, `AlertDialog` or `Sheet`",
  progress: "`Progress`",
  meter: "`Meter`",
};

interface Pattern {
  rule: Rule;
  pattern: RegExp;
  message: (match: RegExpMatchArray) => string;
}

const patterns: Pattern[] = [
  {
    rule: "dark-color",
    pattern: new RegExp(`${edge}dark:(?:[\\w-]+:)*(?:${colorUtility})-[\\w[(][^\\s"'\`]*`, "g"),
    message: () => "Remove the `dark:` colour. Tokens such as `bg-card` already change with the mode.",
  },
  {
    rule: "palette",
    pattern: new RegExp(
      `${edge}(?:${colorUtility})-(?:(?:${hues})-\\d{2,3}|white|black)(?:/[\\w.[\\]%]+)?(?![\\w-])`,
      "g",
    ),
    message: ([found]) => {
      if (found.startsWith("text-"))
        return "Use `text-foreground`, `text-muted-foreground` or a tone such as `text-destructive-text`.";
      if (found.startsWith("border") || found.startsWith("divide"))
        return "Use `border` on its own, `border-input` or `border-separator`.";
      if (found.startsWith("bg-"))
        return "Use `bg-background`, `bg-card`, `bg-muted`, `bg-primary` or a tone such as `bg-success-soft`.";
      return "Use a token, such as `foreground`, `muted-foreground`, `border`, `primary` or `signal`.";
    },
  },
  {
    rule: "raw-color",
    pattern: /-\[(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^\]]*\))\]/g,
    message: () => "Use a token. If the colour is part of the brand, add it to the theme file.",
  },
  {
    rule: "raw-color",
    pattern:
      /(?:color|background|backgroundColor|borderColor|fill|stroke)\s*[:=]\s*\{?\s*["'](?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^"']*\))["']/g,
    message: () => "Use a class such as `bg-card`, or `var(--card)` where only a style works.",
  },
  {
    rule: "font-size",
    pattern: new RegExp(`${edge}text-\\[(?:\\d*\\.?\\d+(?:px|rem|em)|clamp\\([^\\]]*\\))\\]`, "g"),
    message: () =>
      "Use a type style: `type-title`, `type-heading`, `type-body`, `type-small` or `type-caption`.",
  },
  {
    rule: "depth",
    pattern: new RegExp(
      `${edge}(?:shadow-(?:2xs|xs|sm|md|lg|xl|2xl)|shadow-\\[[^\\]]+\\]|rounded(?:-[trblse]{1,2})?-(?:\\[[\\d.]+(?:px|rem|em)\\]|xs|xl|2xl|3xl|4xl))(?![\\w-])`,
      "g",
    ),
    message: ([found]) =>
      found.startsWith("shadow")
        ? "Use `shadow-surface` or `shadow-overlay`, so a flat theme stays flat."
        : "Use `rounded-surface`, `rounded-control`, `rounded-field` or `rounded-item`, so corners follow the theme.",
  },
];

/** Looks for code that goes around the design system. `defaults` are the tokens from `tokens.css`. */
export function checkFile(file: string, source: string, defaults: Record<string, string>): Problem[] {
  const problems: Problem[] = [];
  const lines = source.split("\n");
  const add = (rule: Rule, index: number, found: string, message: string) => {
    const at = position(source, index);
    const near = `${lines[at.line - 2] ?? ""}\n${lines[at.line - 1] ?? ""}`;
    if (new RegExp(`livery-allow\\s+(?:[\\w-]+,\\s*)*${rule}\\b`).test(near)) return;
    problems.push({ file, ...at, rule, found: found.replace(/\s+/g, " ").slice(0, 60), message });
  };

  if (file.endsWith(".css")) {
    for (const name of themeNames(source)) {
      const own = readTokens(source, (selector) =>
        new RegExp(`\\[data-theme=["']?${name}["']?\\]`).test(selector),
      );
      // A block that sets a few tokens adjusts a theme. Only a whole one can be checked.
      if (!("background" in own && "primary" in own)) continue;
      const index = source.search(new RegExp(`\\[data-theme=["']?${name}["']?\\]`));
      for (const { message } of checkTheme(own, defaults))
        add("theme", index, `[data-theme="${name}"]`, message);
    }
    return problems;
  }

  const code = blankComments(source);
  for (const { rule, pattern, message } of patterns) {
    for (const match of code.matchAll(pattern)) {
      const inDark = rule === "palette" && /dark:(?:[\w-]+:)*$/.test(code.slice(0, match.index));
      if (!inDark) add(rule, match.index, match[0], message(match));
    }
  }
  for (const match of code.matchAll(/(?<![\w-])(?:[\w-]+:)*outline-(?:none|hidden)(?![\w-])/g)) {
    const start = Math.max(
      code.lastIndexOf('"', match.index),
      code.lastIndexOf("`", match.index),
      code.lastIndexOf("'", match.index),
    );
    const end = code.slice(match.index).search(/["'`]/);
    const list = code.slice(start, end < 0 ? undefined : match.index + end);
    if (/focus(?:-visible|-within)?:(?:outline|ring|border|bg|shadow)/.test(list.replace(match[0], "")))
      continue;
    add("focus-style", match.index, match[0], "Remove it. The theme draws one focus style for everything.");
  }
  for (const tag of openTags(code)) {
    if (
      tag.name in swaps &&
      !/type=["'{]+(?:hidden|file|color)/.test(tag.text) &&
      !/\bhidden\b(?!=)/.test(tag.text)
    ) {
      add("native-control", tag.index, `<${tag.name}>`, `Use ${swaps[tag.name]} from components/ui.`);
    }
    const plain = /^(?:div|span|li|p|section|article|td|tr|img|svg)$/.test(tag.name);
    if (plain && /\bonClick=/.test(tag.text) && !/\brole=/.test(tag.text)) {
      add(
        "clickable",
        tag.index,
        `<${tag.name} onClick>`,
        "Keyboards can't reach it. Use `Button` or a link.",
      );
    }
  }
  return problems.sort((a, b) => a.line - b.line || a.column - b.column);
}
