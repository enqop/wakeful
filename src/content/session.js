// One incident being worked on, as plain data. A simulated second is always the
// same second, so a list of actions and a time is the whole incident. That is
// how the browser, the command line and Claude Code can look at the same one.

import { start, tick, act } from '../engine/index.js';
import { exec, clock } from '../shell/index.js';
import { untilPaged, healthy, LIMIT, placeName, causeName } from './desk.js';

export const isSession = (s) =>
  s?.v === 1 && typeof s.id === 'string' && Number.isFinite(s.t) && Array.isArray(s.acts) && Array.isArray(s.typed);
/** Is anybody still in it? An incident nobody has touched for two hours is not running any more. */
export const running = (s, now = Date.now()) => isSession(s) && !s.over && now - s.at < 2 * 3600e3;

export class Session {
  /** @param saved what `save()` returned earlier, or nothing for a new page */
  constructor(inc, saved = null) {
    this.inc = inc;
    this.w = start(inc.scn);
    untilPaged(this.w, inc);
    this.paged = this.w.t;
    this.sh = {};
    this.healed = null;
    Object.assign(this, { acts: [], typed: [], notes: [], hyp: null, hints: 0, over: false, by: 'terminal' });
    if (!saved) return;
    for (const k of ['typed', 'notes', 'hyp', 'hints', 'over', 'by']) if (saved[k] !== undefined) this[k] = saved[k];
    const todo = [...saved.acts].sort((a, b) => a.at - b.at);
    while (this.w.t < Math.min(saved.t, LIMIT)) {
      while (todo.length && todo[0].at <= this.w.t) this.#act(todo.shift());
      this.step();
    }
    for (const a of todo) this.#act(a);
    if (saved.host) this.sh.host = saved.host;
  }
  #act(a) {
    this.acts.push(a);
    act(this.w, a);
  }
  step() {
    tick(this.w, this.inc.scn);
    if (this.w.t > this.paged + 20 && healthy(this.w, this.inc)) this.healed ??= this.w.t;
    else this.healed = null;
  }
  wait(secs) {
    for (let i = 0; i < secs && this.w.t < LIMIT; i++) this.step();
  }
  /** Run a line. With `look`, anything that would change the system is refused instead. */
  run(line, look = false) {
    const r = exec(this.w, line, look ? { ...this.sh } : this.sh);
    if (look)
      return r.acts.length
        ? { out: 'That would change the system. Only the person holding the pager does that.', acts: [], bad: true }
        : r;
    this.typed.push([this.w.t, line]);
    for (const a of r.acts) this.#act({ at: this.w.t, line, ...a });
    return r;
  }
  call(where, cause, conf) {
    this.hyp = { where, cause, conf, t: this.w.t };
    this.note(`Hypothesis: ${placeName(where)}, ${causeName(cause)} (${conf}% sure)`);
  }
  note(text) {
    this.notes.push([this.w.t, text]);
  }
  hint() {
    if (this.hints >= this.inc.hints.length) return null;
    this.note(`Asked for hint ${this.hints + 1}`);
    return this.inc.hints[this.hints++];
  }
  get clock() {
    return clock(this.w.t);
  }
  save() {
    const { acts, typed, notes, hyp, hints, over, by, paged, healed } = this;
    return {
      v: 1,
      id: this.inc.id,
      by,
      at: Date.now(),
      t: this.w.t,
      paged,
      healed,
      over,
      hyp,
      hints,
      notes,
      typed,
      acts,
      host: this.sh.host || null,
    };
  }
}
