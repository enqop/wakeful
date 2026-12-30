import { distance, fromLab, type Lab, parseColor, toGamut, toHex, toLab } from "./color";
import type { Recipe } from "./recipe";

interface Group {
  color: Lab;
  share: number;
}

/** Gathers similar colours. Starts from colours far apart, so the same picture gives the same groups. */
function gather(points: Lab[], count: number): Group[] {
  const average = (list: Lab[]): Lab => {
    const sum: Lab = [0, 0, 0];
    for (const [l, a, b] of list) {
      sum[0] += l;
      sum[1] += a;
      sum[2] += b;
    }
    return [sum[0] / list.length, sum[1] / list.length, sum[2] / list.length];
  };
  const centres: Lab[] = [average(points)];
  while (centres.length < count) {
    let far = points[0] as Lab;
    let most = -1;
    for (const point of points) {
      const nearest = Math.min(...centres.map((centre) => distance(centre, point)));
      if (nearest > most) {
        most = nearest;
        far = point;
      }
    }
    if (most < 4) break;
    centres.push(far);
  }
  let groups: Lab[][] = [];
  for (let round = 0; round < 8; round++) {
    groups = centres.map(() => []);
    for (const point of points) {
      let nearest = 0;
      for (let index = 1; index < centres.length; index++) {
        if (distance(centres[index] as Lab, point) < distance(centres[nearest] as Lab, point))
          nearest = index;
      }
      groups[nearest]?.push(point);
    }
    groups.forEach((group, index) => {
      if (group.length) centres[index] = average(group);
    });
  }
  return groups.flatMap((group) =>
    group.length ? [{ color: average(group), share: group.length / points.length }] : [],
  );
}

/**
 * The colours of a theme from the pixels of a logo, a photo or a screenshot. `pixels` has red,
 * green, blue and alpha for each one, as a canvas gives them. A small copy is enough: 64 by 64.
 * Says nothing about `signal` when the picture has no colour.
 */
export function fromPixels(
  pixels: ArrayLike<number>,
): Partial<Pick<Recipe, "signal" | "primary" | "base" | "tint">> {
  const points: Lab[] = [];
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if ((pixels[index + 3] as number) < 128) continue;
    const hex = [0, 1, 2].map((part) => (pixels[index + part] as number).toString(16).padStart(2, "0"));
    const color = parseColor(`#${hex.join("")}`);
    if (color) points.push(toLab(color));
  }
  if (points.length === 0) return {};

  const groups = gather(points, 8).map(({ color, share }) => ({ ...fromLab(color), share }));
  const away = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  // A small bright spot says more about a brand than a large pale area.
  const bright = groups
    .filter(({ c, l }) => c > 0.055 && l > 0.25)
    .sort((a, b) => b.c * b.share ** 0.25 - a.c * a.share ** 0.25);
  const [signal] = bright;
  if (!signal) return { tint: 0 };

  const second = groups
    .filter((group) => group.c > 0.04 && group.l < 0.68 && away(group.h, signal.h) > 35)
    .sort((a, b) => b.c * b.share ** 0.4 - a.c * a.share ** 0.4)[0];
  const [largest] = [...groups].sort((a, b) => b.share - a.share);
  const ground = largest && largest.c > 0.012 ? largest : (second ?? signal);
  const write = (group: { l: number; c: number; h: number; a: number }) => toHex(toGamut(group));
  return {
    signal: write(signal),
    primary: second && write(second),
    base: write(ground),
    tint: Number(Math.min(0.8, 0.12 + ground.c * 4).toFixed(2)),
  };
}
