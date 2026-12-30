/** A spring as a CSS easing. `bounce` 0 arrives softly, 0.4 passes its goal and comes back. */
export function spring(bounce: number): string {
  if (bounce <= 0) return "cubic-bezier(0.2, 0.8, 0.2, 1)";
  const damping = 1 - bounce;
  const frequency = 9 / damping;
  const swing = frequency * Math.sqrt(1 - damping * damping);
  const at = (time: number) =>
    1 -
    Math.exp(-damping * frequency * time) *
      (Math.cos(swing * time) + ((damping * frequency) / swing) * Math.sin(swing * time));
  const points = Array.from({ length: 21 }, (_, index) => Number(at(index / 20).toFixed(3)));
  points[0] = 0;
  points[20] = 1;
  return `linear(${points.join(", ")})`;
}
