import { existsSync, globSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, styleText } from "node:util";
import {
  amounts,
  checkTheme,
  choices,
  createTheme,
  fontsOf,
  fromCode,
  invent,
  type Recipe,
  readTokens,
  recipes,
  type ShippedTheme,
  toCode,
  typefaces,
} from "../theme/index";
import { checkFile, rules } from "./rules";

const help = `Makes themes for Livery, and checks the code that uses it

  bun scripts/livery/cli theme <name> --signal "#ffb238" [settings]     a new theme
  bun scripts/livery/cli theme <name> --from relay [settings]           one of ours, changed
  bun scripts/livery/cli theme <code or link> [settings]                what the theme studio copied
  bun scripts/livery/cli theme <file.css> [settings]                    changes a theme you have
  bun scripts/livery/cli theme <name> --surprise                        one by chance, that belongs together
      Writes a whole theme that is readable in light and in dark.
      --out <file>        default: <name>.css
      --force             writes over a file that is there

      Colour    --signal, --primary, --grip, --base  hex or oklch()
                --tint, --day, --night, --contrast  0 to 1
      Surface   --depth ${choices.depth.join("|")}      --lift, --glass  0 to 1
                --edges ${choices.edges.join("|")}      --header ${choices.header.join("|")}
                --canvas ${choices.canvas.join("|")}
      Shape     --hold ${choices.hold.join("|")}         --radius  0 to 1
                --corner ${choices.corner.join("|")}
      Type      --display, --body, --code           ${Object.keys(typefaces)
        .join(", ")
        .replace(/(.{38,58}), /g, "$1,\n                                                    ")}
                                                    or a font-family of your own
                --scale  0 to 1    --weight, --width
      Pace      --density, --motion                 0 to 1

  bun scripts/livery/cli check [paths] [--json]
      Finds code that goes around the design system, and themes that can't be read.
      Exits with 1 when it finds something. To keep a line, write a comment above it:
      livery-allow <rule>: <reason>
`;

const read = (path: string) => readFileSync(path, "utf8");
const defaults = () =>
  readTokens(read(fileURLToPath(new URL("../styles/tokens.css", import.meta.url))), () => true);

function fail(message: string): never {
  console.error(styleText("red", message));
  process.exit(1);
}

type Look = Partial<Record<Exclude<keyof Recipe, "name">, string | number | undefined>>;

/** The recipe inside a theme file, and whether the file is still what that recipe makes. */
function open(file: string) {
  const css = read(file);
  const code = readTokens(css, () => true).recipe?.replace(/^["']|["']$/g, "");
  if (!code)
    fail(`${file} doesn't say how it was made. Only files made by this command can be changed this way.`);
  const recipe = fromCode(code);
  const plain = (text: string) => text.replace(/\s+/g, "");
  return { recipe, touched: plain(css) !== plain(createTheme(recipe)) };
}

function theme(
  what: string | undefined,
  look: Look,
  { from, surprise, force, out }: { from?: string; surprise: boolean; force: boolean; out?: string },
) {
  const given = Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined));
  let start: Recipe | undefined;
  let file = out;
  let mayReplace = force;
  if (what?.endsWith(".css")) {
    if (!existsSync(what)) fail(`There is no ${what}.`);
    const { recipe, touched } = open(what);
    if (touched && !force && !out) {
      fail(`${what} was changed by hand, or made by another version. Add --force to write over it.`);
    }
    start = recipe;
    mayReplace ||= !out;
    file ??= what;
  } else if (what && /[.#=/]/.test(what)) {
    start = fromCode(what);
  } else if (what) {
    if (from && !(from in recipes))
      fail(`There is no theme "${from}". Choose ${Object.keys(recipes).join(", ")}.`);
    const base = surprise ? invent() : from ? recipes[from as ShippedTheme] : undefined;
    if (base || given.signal) start = { ...base, ...(given as Partial<Recipe>), name: what } as Recipe;
  }
  if (!start) fail('A theme needs a name and one colour: theme moss --signal "#ffb238"');

  const recipe = { ...start, ...(given as Partial<Recipe>) };
  const css = createTheme(recipe);
  file ??= `${recipe.name}.css`;
  if (existsSync(file) && !mayReplace) fail(`${file} already exists. Choose another --out, or add --force.`);
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, css);
  console.log(`${styleText("green", "Wrote")} ${file} ${styleText("dim", toCode(recipe))}`);
  for (const { message } of checkTheme(
    readTokens(css, () => true),
    defaults(),
  ))
    console.log(`  ${message}`);
  console.log(`Import it after the styles of Livery and put data-theme="${recipe.name}" on <html>.`);
  const packages = [...new Set(fontsOf(recipe))].map((name) => `@fontsource-variable/${name}`);
  if (packages.length) console.log(`It uses these typefaces: npm install ${packages.join(" ")}`);
}

function check(paths: string[], json: boolean) {
  const files = paths.flatMap((path) => {
    if (!existsSync(path)) fail(`There is no ${path}.`);
    if (statSync(path).isFile()) return [path];
    return globSync("**/*.{tsx,jsx,css}", {
      cwd: path,
      exclude: (entry) =>
        /^(?:node_modules|dist|build|out|coverage|\..+)$/.test(String(entry).replace(/^.*[\\/]/, "")),
    }).map((file) => join(path, file));
  });
  // The copies of Livery itself are where native controls belong.
  const own = /(?:^|\/)components\/(?:ui|studio|styles)\//;
  const tokens = defaults();
  const problems = files
    .filter((file) => !own.test(file.replaceAll("\\", "/")))
    .flatMap((file) => checkFile(relative(process.cwd(), resolve(file)), read(file), tokens));
  if (json) {
    console.log(JSON.stringify({ files: files.length, problems }, null, 2));
  } else {
    for (const { file, line, column, rule, found, message } of problems) {
      console.log(
        `${styleText("cyan", `${file}:${line}:${column}`)} ${found} ${styleText("dim", rule)}\n  ${message}`,
      );
    }
    const count = `${files.length} ${files.length === 1 ? "file" : "files"}`;
    if (problems.length === 0) console.log(styleText("green", `Nothing to fix in ${count}.`));
    else {
      const broken = [...new Set(problems.map((problem) => problem.rule))] as (keyof typeof rules)[];
      console.log(`\n${problems.length} to fix in ${count}.`);
      for (const rule of broken) console.log(styleText("dim", `  ${rule}: ${rules[rule]}`));
    }
  }
  process.exitCode = problems.length ? 1 : 0;
}

type Setting = Exclude<keyof Recipe, "name">;
const numbers = [...Object.keys(amounts), "weight", "width"] as Setting[];
const words = [
  "signal",
  "primary",
  "grip",
  "base",
  "display",
  "body",
  "code",
  ...Object.keys(choices),
] as Setting[];
const isNumber = new Set<Setting>(numbers);
const settings = [...words, ...numbers];

const { values, positionals } = (() => {
  try {
    const text = { type: "string" } as const;
    return parseArgs({
      allowPositionals: true,
      allowNegative: true,
      options: {
        help: { type: "boolean", short: "h" },
        json: { type: "boolean", default: false },
        surprise: { type: "boolean", default: false },
        force: { type: "boolean", default: false },
        from: text,
        out: text,
        ...(Object.fromEntries(settings.map((name) => [name, text])) as Record<Setting, typeof text>),
      },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\n\n${help}`);
  }
})();

const [command, ...rest] = positionals;
try {
  const { help: wantsHelp, json, from, surprise, force, out } = values;
  if (wantsHelp || !command) console.log(help);
  else if (command === "theme") {
    const look = Object.fromEntries(
      settings.map((name) => {
        const value = values[name];
        return [name, value !== undefined && isNumber.has(name) ? Number(value) : value];
      }),
    );
    theme(rest[0], look, { from, surprise, force, out });
  } else if (command === "check") check(rest.length ? rest : ["."], json);
  else fail(`There is no command "${command}".\n\n${help}`);
} catch (error) {
  fail((error as Error).message);
}
