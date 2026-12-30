import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge<"type">({
  extend: {
    theme: {
      radius: ["control", "surface", "field", "item"],
      text: ["ui"],
      shadow: ["control", "fill", "surface", "overlay"],
    },
    classGroups: {
      type: [
        {
          type: [
            "display",
            "title",
            "heading",
            "subheading",
            "lead",
            "body",
            "small",
            "label",
            "caption",
            "figure",
          ],
        },
      ],
    },
  },
});

/** Joins class names. Later Tailwind classes win over earlier ones that set the same thing. */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
