import { blend, type Recipe, recipes, type ShippedTheme } from "./recipe";

/**
 * Where each theme lies on the map: from calm on the left to loud on the right, and from roomy at
 * the top to dense at the bottom. Every point in between is a mix of the ones around it.
 */
export const places: Record<ShippedTheme, readonly [x: number, y: number]> = {
  enqop: [0.4, 0.2],
  dusk: [0.78, 0.17],
  onyx: [0.47, 0.6],
  folio: [0.12, 0.56],
  enamel: [0.89, 0.6],
  relay: [0.68, 0.87],
};

/** Closer than this, a point is the theme itself. */
const SNAP = 0.035;

/** How much of each theme there is at a point. */
export function weightsAt(x: number, y: number): Record<ShippedTheme, number> {
  const names = Object.keys(places) as ShippedTheme[];
  const away = names.map((name) => Math.hypot(places[name][0] - x, places[name][1] - y));
  const near = names[away.findIndex((distance) => distance < SNAP)];
  const pull = names.map((name, index) => (near ? Number(name === near) : (away[index] as number) ** -3.2));
  const total = pull.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(names.map((name, index) => [name, (pull[index] as number) / total])) as Record<
    ShippedTheme,
    number
  >;
}

/** The mix at a point of the map. Both numbers go from 0 to 1. */
export function mixAt(name: string, x: number, y: number): Recipe {
  const weights = weightsAt(x, y);
  return blend(
    name,
    (Object.keys(weights) as ShippedTheme[]).map((key) => ({ recipe: recipes[key], weight: weights[key] })),
  );
}
