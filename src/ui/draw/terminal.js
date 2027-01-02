// The terminal. It reads the world, and hands any changes to whoever owns the clock.

import { h, add } from './dom.js';
import { exec, complete } from '../../shell/index.js';

export class Terminal {
  /** @param o { world: () => w, act: (acts, line) => void, typed?: (line) => void, hello?, chips?: string[] } */
  constructor(o) {
    this.o = o;
    this.sh = {};
    this.past = [];
    this.i = 0;
    this.out = h('div.tout', { role: 'log', 'aria-label': 'Terminal output', tabindex: '0' });
    this.ps = h('span.ps', 'on-call $');
    this.in = h('input', {
      type: 'text',
      id: `term-${Math.floor(performance.now())}`,
      'aria-label': 'Command',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: false,
      enterkeyhint: 'go',
    });
    this.form = h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          this.run(this.in.value);
          this.in.value = '';
        },
      },
      h('label', { for: this.in.id }, this.ps),
      this.in,
    );
    this.chips = h('div.chips');
    this.offer(o.chips || []);
    this.edge = h('div.tmore', { 'aria-hidden': 'true' }, '›');
    this.root = h('div.term', this.out, this.edge, this.form, o.chips ? this.chips : null);
    this.in.addEventListener('keydown', (e) => this.key(e));
    this.root.addEventListener('click', (e) => {
      if (!getSelection().toString() && !e.target.closest('button') && matchMedia('(pointer: fine)').matches)
        this.in.focus({ preventScroll: true });
    });
    this.out.addEventListener('scroll', () => this.cue(), { passive: true });
    new ResizeObserver(() => this.cue()).observe(this.out);
    if (o.hello) this.print(o.hello, 'dim');
  }
  offer(list) {
    this.chips.replaceChildren(...list.map((c) => h('button', { type: 'button', onclick: () => this.run(c) }, c)));
  }
  /** Says so when lines are cut off on the right. */
  cue() {
    const { scrollLeft, clientWidth, scrollWidth, clientHeight } = this.out;
    this.root.toggleAttribute('data-more', scrollLeft + clientWidth < scrollWidth - 6);
    this.edge.style.height = `${clientHeight}px`;
  }
  key(e) {
    if (e.key === 'Tab' && !e.shiftKey && this.in.value.trim()) {
      const r = complete(this.o.world(), this.in.value);
      if (r.line !== this.in.value || r.hits.length) {
        e.preventDefault();
        this.in.value = r.line;
        if (r.hits.length) this.print(r.hits.join('   '), 'dim');
      }
    } else if (e.key === 'ArrowUp' && this.i > 0) {
      e.preventDefault();
      this.in.value = this.past[--this.i];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.i = Math.min(this.past.length, this.i + 1);
      this.in.value = this.past[this.i] || '';
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      this.out.replaceChildren();
    } else if (e.key === 'c' && e.ctrlKey && !getSelection().toString()) this.in.value = '';
  }
  print(text, cls) {
    const near = this.out.scrollHeight - this.out.scrollTop - this.out.clientHeight < 80;
    const p = h('pre', { class: cls || null }, text);
    this.out.append(p);
    this.cue();
    while (this.out.children.length > 160) this.out.firstChild.remove();
    if (near || cls === 'cmd') this.out.scrollTop = this.out.scrollHeight;
    return p;
  }
  run(line) {
    const l = line.trim();
    if (!l) return;
    this.past.push(l);
    this.i = this.past.length;
    if (l === 'clear') {
      this.out.replaceChildren();
      return;
    }
    this.print(`${this.ps.textContent} ${l}`, 'cmd');
    const was = this.sh.host;
    const r = exec(this.o.world(), l, this.sh);
    this.o.typed?.(l);
    if (r.out) this.print(r.out, r.bad ? 'err' : null);
    if (r.acts.length) this.o.act(r.acts, l);
    this.out.scrollTop = this.out.scrollHeight;
    // On another computer other commands are useful.
    if (this.sh.host !== was) this.offer(this.sh.host ? ['df -h', 'top', 'dmesg', 'free', 'exit'] : this.o.chips || []);
    this.ps.textContent = this.sh.host ? `${this.sh.host.replace('ip-', '')} $` : 'on-call $';
  }
}

/** One command and its output, for the lessons. */
export function shown(w, line) {
  const l = line
    .replace('<node>', () => (w.nodes.find((n) => n.pressure || n.deadAt === null) || w.nodes[0]).name)
    .replace('<name>', () => (w.pods.find((p) => p.last) || w.pods[0]).name);
  const r = exec(w, l, {});
  return add(
    h('div.term.one'),
    h('div.tout', h('pre.cmd', `$ ${l}`), h('pre', { class: r.bad ? 'err' : null }, r.out)),
  );
}
