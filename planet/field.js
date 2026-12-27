// 开头：亲手种一块地，一样样教会小芽，再把隔壁那块整个交给它。只有规则，不含画面
(function (root) {
  const P = typeof module !== 'undefined' ? require('./sim.js') : root.Planet, { tiles, v, ang, R, START } = P;
  const PLOTS = [START, tiles[START].nb.find(i => i !== P.LAB && i !== P.SHIP)], SIZE = .15;
  // 坑的状态：0 硬土 1 松土 2 刚播种，等水 3 发芽 4 小苗，又渴了 5 长大 6 开花
  const NEED = { 0: 'till', 1: 'sow', 2: 'water', 4: 'water', 6: 'harvest' };
  const WORK = { till: ['锄地', .5], sow: ['播种', .3], water: ['浇水', .4], harvest: ['收花', .28] };
  const COST = [24, 40, 50, 50], YIELD = 4;
  const SAY = {
    start: '这里就是我们的地。好硬。', watch: '我在旁边看着，先记下来。', thirsty: '它又渴了。每朵要浇两遍，我数着呢。', harvest: '亮的这些……就是算力？',
    water: '浇水我会了。水壶给我。', sow: '一个坑一粒，我记住了。', till: '原来要这么用力。我来。', harvestOk: '轻轻地拿，花就不会断。',
    all: '你会的，我都会了。', hand: '整块都给我？……好。你歇着。', done: '种好了。你看看。',
  };
  const spots = PLOTS.flatMap((t, plot) => {
    const p = tiles[t].p, c = v.norm(v.add(tiles[t].corners[0], p, -v.dot(tiles[t].corners[0], p))), d = v.cross(p, c);
    const at = (r, a) => v.norm(v.add(v.add(v.mul(p, R), c, r * Math.cos(a)), d, r * Math.sin(a)));
    const list = [at(0, 0)]; for (let k = 0; k < 6; k++) list.push(at(.33, k * Math.PI / 3 + Math.PI / 6)); for (let k = 0; k < 6; k++) list.push(at(.6, k * Math.PI / 3));
    return list.map(q => ({ p: q, plot }));
  });
  const dist = (a, b) => ang(a, b) * R;
  class Field {
    constructor(save) {
      this.s = spots.map(() => 0); this.t = spots.map(() => 0); this.skills = {}; this.compute = 0; this.time = 0; this.handed = false; this.done = false; this.said = {}; this.harvested = 0;
      const edge = v.norm(v.add(v.mul(tiles[START].p, R), v.norm(v.add(tiles[START].corners[2], tiles[START].p, -1)), .5));
      this.hero = { p: v.norm(v.add(spots[0].p, spots[2].p)), f: [0, 0, 1], q: [], act: 0, walking: false, doing: null };
      this.bot = { p: edge, f: [0, 0, 1], goal: -1, act: 0, walking: false, doing: null };
      this.ev = [];
      if (save) { const { hp, bp, ...o } = JSON.parse(JSON.stringify(save)); Object.assign(this, o); this.hero.p = hp; this.bot.p = bp; }
    }
    save() { const { s, t, skills, compute, time, handed, done, said, harvested } = this; return JSON.parse(JSON.stringify({ s, t, skills, compute, time, handed, done, said, harvested, hp: this.hero.p, bp: this.bot.p })); }
    say(k) { if (this.said[k]) return; this.said[k] = 1; this.ev.push({ t: 'say', x: SAY[k] }); }
    known() { return Object.keys(this.skills).length; }
    price() { return COST[this.known()]; }
    lessons() { return this.known() < 4 && this.compute >= this.price() ? Object.keys(WORK).filter(w => !this.skills[w]) : []; }
    teach(w) {
      if (!this.lessons().includes(w)) return false;
      this.compute -= this.price(); this.skills[w] = true; this.ev.push({ t: 'learn', x: w }); this.say(w === 'harvest' ? 'harvestOk' : w); return true;
    }
    canHand() { return this.known() === 4 && !this.handed && P.nearest(this.hero.p) === PLOTS[1]; }
    hand() { if (!this.canHand()) return false; this.handed = true; this.bot.goal = -1; this.say('hand'); this.ev.push({ t: 'hand' }); return true; }
    need(i) { return spots[i].plot && !this.handed ? null : NEED[this.s[i]] || null; }
    count(w) { let n = 0; for (let i = 0; i < 13; i++) if (NEED[this.s[i]] === w) n++; return n; }
    goal() {
      if (this.done) return '';
      if (this.handed) return `看小芽自己种，长好了 ${this.s.slice(13).filter(x => x === 6).length} / 13`;
      if (this.known() === 4) return P.nearest(this.hero.p) === PLOTS[1] ? '对小芽说一句：这块交给你' : '小芽全学会了。走到隔壁那块荒地去';
      if (this.lessons().length) return '算力够教小芽一件事了，挑一件你最不想干的';
      const text = { till: '把硬土锄松', sow: '在松土里播种', water: '给渴了的花浇水', harvest: '花开了，把算力收下来' };
      for (const w of ['harvest', 'water', 'sow', 'till']) if (!this.skills[w] && this.count(w)) { const first = w === 'sow' && this.count('till') && !this.skills.till ? 'till' : w; return `${text[first]}，还有 ${this.count(first)} 个坑`; }
      return this.known() ? '小芽在忙，等一等花' : '等花长大';
    }
    next() { // 提示箭头指向哪个坑
      let b = -1, d = 9; const g = Object.keys(WORK).filter(w => !this.skills[w]);
      for (const w of ['harvest', 'water', 'till', 'sow']) { if (!g.includes(w)) continue; for (let i = 0; i < 13; i++) if (NEED[this.s[i]] === w) { const x = dist(this.hero.p, spots[i].p); if (x < d) { d = x; b = i; } } if (b >= 0) return b; }
      return b;
    }
    find(p, r = .17) { let b = -1, d = r; spots.forEach((s, i) => { const x = dist(p, s.p); if (x < d) { d = x; b = i; } }); return b; }
    allowed(p) { const t = P.nearest(p); return t === PLOTS[0] || t === PLOTS[1]; }
    order(o) { const q = this.hero.q; if (o.p) { q.length = 0; q.push(o); return; } const k = q.findIndex(x => x.i === o.i); if (k >= 0) q.splice(k, 1); else { if (q[0] && q[0].p) q.length = 0; q.push(o); } }
    walk(dir, dt) { const h = this.hero, st = 4.6 * SIZE * dt / R; h.q.length = 0; h.act = 0; h.doing = null; h.f = dir; h.walking = true; const p = v.norm(v.add(v.mul(h.p, Math.cos(st)), dir, Math.sin(st))); if (this.allowed(p)) h.p = p; }
    step1(i, w, who) {
      const s = this.s[i]; this.t[i] = 0;
      this.s[i] = s === 6 ? 0 : s + 1; this.ev.push({ t: w, i, who });
      if (w === 'harvest') { this.compute += YIELD; this.harvested++; this.say('harvest'); }
      if (w === 'till' && who === 'hero') this.say('watch');
    }
    go(o, to, speed, dt, near) { if (dist(o.p, to) <= near) { o.walking = false; const d = v.add(to, o.p, -v.dot(to, o.p)); if (v.len(d) > 1e-6) o.f = v.norm(d); return true; } o.walking = true; P.Sim.prototype.move(o, to, speed * SIZE, dt); return false; }
    step(dt) {
      if (this.done) return; this.time += dt; this.say('start');
      const h = this.hero, b = this.bot;
      for (let i = 0; i < 26; i++) if (this.s[i] === 3 || this.s[i] === 5) { this.t[i] += dt; if (this.t[i] > (spots[i].plot ? 3 : 7)) { this.s[i]++; this.t[i] = 0; this.ev.push({ t: 'grow', i }); if (this.s[i] === 4 && !spots[i].plot) this.say('thirsty'); } }
      if (h.q.length) {
        const o = h.q[0];
        if (o.p) { if (this.go(h, o.p, 4.6, dt, .03)) h.q.shift(); }
        else { const w = this.need(o.i); if (!w) { h.q.shift(); h.act = 0; h.doing = null; h.walking = false; } else if (this.go(h, spots[o.i].p, 4.6, dt, .16)) { h.doing = w; if ((h.act += dt) > WORK[w][1]) { h.act = 0; h.doing = null; h.q.shift(); this.step1(o.i, w, 'hero'); } } }
      } else { h.doing = null; h.act = 0; }
      // 小芽：会的就去做，不会的就跟在旁边看
      const from = this.handed ? 13 : 0, quick = this.handed ? 2.1 : .8 + this.known() * .15;
      if (b.goal >= 0 && !(this.can(b.goal))) { b.goal = -1; b.act = 0; }
      if (b.goal < 0) { let d = 9; for (let i = from; i < from + 13; i++) if (this.can(i) && !(h.q[0] && h.q[0].i === i)) { const x = dist(b.p, spots[i].p); if (x < d) { d = x; b.goal = i; } } b.act = 0; }
      if (b.goal >= 0) { const w = NEED[this.s[b.goal]]; if (this.go(b, spots[b.goal].p, 4.2 * quick, dt, .15)) { b.doing = w; if ((b.act += dt * quick) > WORK[w][1] * 1.2) { this.step1(b.goal, w, 'bot'); b.goal = -1; b.act = 0; b.doing = null; } } else b.doing = null; }
      else { b.doing = null; const d = dist(b.p, h.p); if (!this.handed && d > .45) this.go(b, h.p, 3.6, dt, .36); else { b.walking = false; const f = v.add(h.p, b.p, -v.dot(h.p, b.p)); if (v.len(f) > 1e-6) b.f = v.norm(f); } }
      if (this.known() === 4) this.say('all');
      if (this.handed && this.s.slice(13).every(x => x === 6)) { this.done = true; this.say('done'); this.ev.push({ t: 'done' }); }
    }
    can(i) { const w = NEED[this.s[i]]; if (this.handed) return spots[i].plot === 1 && w && w !== 'harvest'; return spots[i].plot === 0 && w && this.skills[w]; }
  }
  const api = { Field, PLOTS, SIZE, spots, WORK, dist };
  if (typeof module !== 'undefined') module.exports = api; else root.Opening = api;
})(typeof self !== 'undefined' ? self : this);
