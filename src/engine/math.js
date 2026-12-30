// The small amount of probability the simulator needs. No dependencies.

export const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/**
 * Stateless noise in [0, 1): the same (seed, name, t) always gives the same
 * number, whatever happened before it. That is what makes "what if I had done
 * something else?" a fair comparison: both timelines meet identical weather.
 */
export function noise(seed, name, t = 0) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (t | 0), 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const jitter = (seed, name, t, amp) => 1 + amp * (2 * noise(seed, name, t) - 1);

function erf(x) {
  const s = x < 0 ? -1 : 1;
  const z = Math.abs(x);
  const k = 1 / (1 + 0.3275911 * z);
  const poly = ((((1.061405429 * k - 1.453152027) * k + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k;
  return s * (1 - poly * Math.exp(-z * z));
}
export const cdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/** Inverse normal CDF (Acklam's rational approximation). */
export function probit(p) {
  if (p <= 0) return -8;
  if (p >= 1) return 8;
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239,
  ];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425 || p > 0.97575) {
    const q = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p));
    const x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    return p < 0.5 ? x : -x;
  }
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

// Latency is carried around as { p50, p99 } and read as a lognormal, which is
// the usual shape of service latency: a body, and a long right tail.
const Z99 = 2.3263;
const spread = (d) => clamp(Math.log(Math.max(d.p99, d.p50 * 1.01) / d.p50) / Z99, 0.004, 1.7);

/** Share of requests slower than `ms`. */
export const tailOver = (d, ms) => 1 - cdf(Math.log(ms / d.p50) / spread(d));
/** The latency at quantile p. */
export const quantile = (d, p) => (p <= 0 ? 0 : d.p50 * Math.exp(spread(d) * probit(p)));
export const meanOf = (d) => d.p50 * Math.exp(spread(d) ** 2 / 2);

/**
 * Mean time spent waiting for one of `c` servers, when each job takes `ms` and
 * the servers are `rho` busy. Sakasegawa's approximation. With c = 1 it is
 * exactly M/M/1: ms * rho / (1 - rho). This one line is why a system at 95%
 * is not "5% worse" than a system at 90%.
 */
export function waitFor(ms, rho, c) {
  const r = clamp(rho, 0, 0.97);
  return (ms * r ** (Math.sqrt(2 * (c + 1)) - 1)) / (c * (1 - r));
}
