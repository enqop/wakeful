// A world with a clock.

import { start, tick, act } from '../../engine/index.js';
import { frame } from './frame.js';

export class Live {
  constructor(scn, { speed = 1, onframe } = {}) {
    this.scn = scn;
    this.speed = speed;
    this.onframe = onframe;
    this.log = [];
    this.reset();
  }
  reset() {
    this.log = [];
    this.w = start(this.scn);
    this.f = frame(this.w);
    this.onframe?.(this.f, this.w);
  }
  /** Do something now. Everything done is logged, so the run can be replayed without it. */
  act(acts, line) {
    for (const a of [].concat(acts)) {
      this.log.push({ at: this.w.t, line, ...a });
      act(this.w, a);
    }
    this.f = frame(this.w);
    this.onframe?.(this.f, this.w);
  }
  step(n = 1) {
    for (let i = 0; i < n; i++) {
      tick(this.w, this.scn);
      this.onstep?.(this.w);
    }
    this.f = frame(this.w);
    this.onframe?.(this.f, this.w);
  }
  play() {
    this.stop();
    if (this.speed)
      this.timer = setInterval(
        () => {
          if (!document.hidden) this.step(this.speed > 5 ? Math.round(this.speed / 5) : 1);
        },
        this.speed > 5 ? 200 : 1000 / this.speed,
      );
  }
  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
  pace(s) {
    this.speed = s;
    if (s) this.play();
    else this.stop();
  }
}
