/** One opening JSX tag. `text` runs from `<` to its closing `>`. */
export interface Tag {
  name: string;
  text: string;
  index: number;
}

/** Replaces comments with spaces, so that positions stay the same. */
export function blankComments(source: string) {
  return source.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*/g,
    (match, text: string | undefined) => text ?? match.replace(/[^\n]/g, " "),
  );
}

/** The opening JSX tags in a file. Follows braces and strings, so `>` inside an arrow function is safe. */
export function openTags(source: string): Tag[] {
  const tags: Tag[] = [];
  for (const start of source.matchAll(/<([A-Za-z][\w.]*)(?=[\s/>])/g)) {
    let depth = 0;
    let quote = "";
    for (let at = start.index + start[0].length; at < source.length; at++) {
      const char = source[at] as string;
      if (quote) {
        if (char === "\\") at++;
        else if (char === quote) quote = "";
      } else if (char === '"' || char === "'" || char === "`") quote = char;
      else if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0) {
        tags.push({ name: start[1] as string, text: source.slice(start.index, at + 1), index: start.index });
        break;
      }
      if (depth < 0) break;
    }
  }
  return tags;
}

/** Line and column of a position, counted from 1. */
export function position(source: string, index: number) {
  const before = source.slice(0, index);
  return { line: before.split("\n").length, column: index - before.lastIndexOf("\n") };
}
