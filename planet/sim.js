// 算力花星球：规则（不含画面，可在 node 里直接跑）
(function (root) {
  const N = 8, R = 12;
  const v = {
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, v.dot(a, b))));

  // ---------- 星球网格：六边形地块（12 个五边形） ----------
  function buildPlanet() {
    const t = (1 + Math.sqrt(5)) / 2;
    const base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v.norm);
    const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const pos = [], key = new Map(), tris = [];
    const vid = p => {
      p = v.norm(p);
      const k = p.map(x => Math.round(x * 5000)).join();
      if (!key.has(k)) { key.set(k, pos.length); pos.push(p); }
      return key.get(k);
    };
    for (const [a, b, c] of faces) {
      const g = (i, j) => vid(v.add(v.add(v.mul(base[a], (N - i - j) / N), base[b], i / N), base[c], j / N));
      for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
        tris.push([g(i, j), g(i + 1, j), g(i, j + 1)]);
        if (i + j < N - 1) tris.push([g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]);
      }
    }
    const nb = pos.map(() => new Set()), around = pos.map(() => []);
    for (const tr of tris) {
      const c = v.norm(v.add(v.add(pos[tr[0]], pos[tr[1]]), pos[tr[2]]));
      for (let k = 0; k < 3; k++) { nb[tr[k]].add(tr[(k + 1) % 3]); nb[tr[k]].add(tr[(k + 2) % 3]); around[tr[k]].push(c); }
    }
    const tiles = pos.map((p, i) => {
      const x = v.norm(v.cross(Math.abs(p[1]) < .9 ? [0, 1, 0] : [1, 0, 0], p)), y = v.cross(p, x);
      const corners = around[i].sort((a, b) => Math.atan2(v.dot(a, y), v.dot(a, x)) - Math.atan2(v.dot(b, y), v.dot(b, x)));
      return { p, nb: [...nb[i]], corners };
    });
    tiles.forEach((o, i) => {
      const s = new Set(o.nb);
      for (const j of o.nb) for (const k of tiles[j].nb) s.add(k);
      s.delete(i); o.nb2 = [...s];
    });
    return tiles;
  }
  const tiles = buildPlanet();
  const nearest = p => { let b = 0, d = -2; for (let i = 0; i < tiles.length; i++) { const x = v.dot(p, tiles[i].p); if (x > d) { d = x; b = i; } } return b; };

  // ---------- 数值（都是临时的，只为试手感） ----------
  const SPECIES = {
    flower: { name: '算力花', cost: 10, tip: '产算力，也会发热' },
    cool: { name: '冷却花', cost: 25, tip: '给紧挨着的花降温' },
    melon: { name: '蓄水瓜', cost: 60, tip: '两格内的花喝到水，多产一半' },
  };
  const RESEARCH = [
    { id: 'cool', name: '冷却花', cost: 60, text: '种在发蔫的花旁边，给一圈花降温。', plant: 'cool' },
    { id: 'big1', name: '大朵算力花', cost: 300, text: '每朵花的产量翻倍。', plant: 'flower' },
    { id: 'melon', name: '蓄水瓜', cost: 700, text: '两格内的花多产一半。有水，沙漠里才种得活花。', plant: 'melon' },
    { id: 'spread', name: '花会自己长', cost: 2500, text: '算力花自己长到旁边的空地，插旗的方向长得最快。', plant: 'flower' },
    { id: 'big2', name: '重瓣算力花', cost: 12000, text: '每朵花的产量再翻倍。', need: 'big1', plant: 'flower' },
    { id: 'plan', name: '机房图纸', cost: 30000, text: '种花的小芽学会布局：哪里热补冷却花，哪里干补蓄水瓜。', need: 'spread', plant: 'cool' },
    { id: 'cool2', name: '霜心冷却花', cost: 70000, text: '一朵冷却花顶一朵半，可以少种一些。', need: 'cool', plant: 'cool' },
    { id: 'spread2', name: '花粉乘风', cost: 110000, text: '花自己长的速度变成三倍。', need: 'spread', plant: 'flower' },
    { id: 'pollen', name: '花会自己交算力', cost: 220000, text: '算力顺着根网流回来，不用再收。', need: 'plan', plant: 'flower' },
  ];
  const SHOP = [
    { id: 'bot', name: '一台小芽', text: '收算力、种花、搬石头，由你分工。', cost: s => Math.round(80 * Math.pow(1.75, Math.max(0, s.bots.length - 1)) / 5) * 5, max: 14, have: s => s.bots.length },
    { id: 'shoes', name: '跑鞋', text: '你走得更快，收得更远。', cost: s => [400, 9000][s.shoes], max: 2, have: s => s.shoes },
    { id: 'dock', name: '充电底座', text: '所有小芽动作更快。', cost: s => [3000, 40000][s.dock], max: 2, have: s => s.dock },
  ];
  const JOBS = { collect: '收算力', plant: '种花', clear: '搬石头' };
  const START = nearest([0, 1, 0]);
  const LAB = tiles[START].nb[0], SHIP = tiles[START].nb[3];
  const GIANTS = [[.62, .72, .35], [.9, -.25, .35], [-.35, -.85, .3]].map(p => nearest(v.norm(p)));
  const SHIP_AWAY = 30;

  function terrainOf(i) {
    const p = tiles[i].p;
    if (ang(p, v.norm([1, -.1, .25])) < .72) return 'desert';
    if (ang(p, v.norm([-1, .25, -.5])) < .42 || p[1] < -.62) return 'ice';
    return 'soil';
  }

  class Sim {
    constructor(save) {
      const n = tiles.length;
      let seed = 7; this.rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.ter = tiles.map((_, i) => terrainOf(i));
      this.sp = Array(n).fill(null); this.age = Array(n).fill(0); this.orb = Array(n).fill(0);
      this.rock = Array(n).fill(false); this.thaw = Array(n).fill(0);
      this.fixed = Array(n).fill(null);
      this.fixed[LAB] = 'lab'; this.fixed[SHIP] = 'ship'; GIANTS.forEach(g => this.fixed[g] = 'giant');
      tiles.forEach((t, i) => {
        const r = this.rnd(), a = ang(t.p, tiles[START].p);
        if (this.ter[i] !== 'ice' && !this.fixed[i] && !t.nb.some(j => this.fixed[j] === 'giant')) this.rock[i] = a > .28 && r < (this.ter[i] === 'desert' ? .12 : a < .6 ? .13 : .22);
      });
      this.awake = GIANTS.map(() => false);
      this.compute = 30; this.money = 0; this.done = {}; this.bots = []; this.shoes = 0; this.dock = 0;
      this.hero = { p: tiles[START].p.slice(), f: [0, 0, 1], q: [], act: 0, walking: false };
      this.flag = -1; this.ship = { here: true, t: 0 }; this.time = 0; this.goal = 0; this.won = false;
      this.stat = { planted: 0, collected: 0, sold: 0, thawed: 0 };
      this.ev = []; this.spreadT = 0; this.total = n - 2 - GIANTS.length;
      if (save && save.fromField) { // 开头种好的两块地，变成星球上的两格
        const o = save.fromField; for (const i of o.plots) { this.sp[i] = 'flower'; this.age[i] = 1; }
        this.compute = 20 + o.compute; this.time = o.time; this.stat.planted = 2; this.hero.p = o.hp.slice();
        this.bots.push({ p: o.bp.slice(), f: [0, 0, 1], job: 'collect', goal: -1, act: 0 });
      } else if (save) this.load(save);
      this.recalc();
    }
    emit(t, i, x) { this.ev.push({ t, i, x }); if (this.ev.length > 300) this.ev.shift(); }
    // ---- 布局 ----
    frozen(i) { return this.ter[i] === 'ice' && this.thaw[i] < 1; }
    open(i) { return !this.fixed[i] && !this.rock[i] && !this.frozen(i); }
    tempAt(i) {
      let t = this.ter[i] === 'desert' ? 2 : this.ter[i] === 'ice' ? -2 : 0;
      const c = this.done.cool2 ? 3 : 2;
      for (const j of tiles[i].nb) { const s = this.sp[j]; if (s === 'flower') t++; else if (s === 'cool') t -= c; }
      return t;
    }
    wetAt(i) { for (const j of tiles[i].nb2) if (this.sp[j] === 'melon') return true; return false; }
    rateAt(i) {
      if (this.sp[i] !== 'flower') return 0;
      const wet = this.wetAt(i);
      if (this.ter[i] === 'desert' && !wet) return 0;
      const t = this.tempAt(i);
      return (t <= 2 ? 1 : t === 3 ? .6 : t === 4 ? .35 : .15) * (wet ? 1.5 : 1) * this.mul * .6;
    }
    recalc() {
      this.mul = (this.done.big1 ? 2 : 1) * (this.done.big2 ? 2 : 1);
      this.awake.forEach(a => { if (a) this.mul *= 1.5; });
      this.temp = []; this.wet = []; this.rate = []; this.income = 0; this.covered = 0; this.flowers = 0; this.hot = 0;
      for (let i = 0; i < tiles.length; i++) {
        this.temp[i] = this.tempAt(i); this.wet[i] = this.wetAt(i); this.rate[i] = this.rateAt(i); this.income += this.rate[i];
        if (this.sp[i]) this.covered++;
        if (this.sp[i] === 'flower') { this.flowers++; if (this.temp[i] > 2) this.hot++; }
      }
      this.dirty = false; this.version = (this.version || 0) + 1;
    }
    // 在 i 种 sp 后，全场每秒产量会变多少
    gain(i, sp) {
      const zone = [i, ...tiles[i].nb2], old = this.sp[i];
      let a = 0, b = 0;
      for (const j of zone) a += this.rateAt(j);
      this.sp[i] = sp;
      for (const j of zone) b += this.rateAt(j);
      this.sp[i] = old;
      return b - a;
    }
    // ---- 玩家和小芽都用的动作 ----
    cost(sp) { return Math.round(SPECIES[sp].cost * Math.pow(sp === 'flower' ? 1.014 : 1.007, Math.max(0, this.covered - 12))); }
    can(i, tool) {
      if (tool === 'walk') return { ok: true, kind: 'walk', time: .01 };
      const f = this.fixed[i];
      if (f === 'lab') return { ok: false, open: 'lab', why: '种子实验室' };
      if (f === 'ship') return { ok: false, open: 'ship', why: '公司的飞船' };
      if (f === 'giant') { const k = GIANTS.indexOf(i), left = tiles[i].nb.filter(j => !this.sp[j]).length; return { ok: false, why: this.awake[k] ? '醒来的巨花：所有花多产一半' : `沉睡的巨花：再把身边 ${left} 格种上就会醒` }; }
      if (tool === 'flag') return { ok: true, kind: 'flag', label: '旗插这里' };
      if (this.rock[i]) return { ok: true, kind: 'clear', label: '搬走石头', time: 1 };
      if (this.frozen(i)) return { ok: false, why: '冻住了：紧挨着种 2 朵算力花，用花的热把它烤化' };
      if (tool === 'dig') return this.sp[i] ? { ok: true, kind: 'dig', label: '铲掉' } : { ok: false, why: '这里没有东西可铲' };
      if (!this.unlocked(tool)) return { ok: false, why: '还没研究出来' };
      if (this.sp[i] === tool) return { ok: false, same: true, why: tool === 'flower' ? this.flowerNote(i) : SPECIES[tool].name };
      if (tool !== 'melon' && this.ter[i] === 'desert' && !this.wetAt(i)) return { ok: false, why: '太干了：两格内先种一个蓄水瓜' };
      const c = this.cost(tool);
      if (this.compute < c) return { ok: false, poor: true, why: `算力不够，要 ${c}` };
      return { ok: true, kind: 'plant', label: (this.sp[i] ? '换成' : '种') + SPECIES[tool].name, cost: c, time: .28 };
    }
    flowerNote(i) {
      const t = this.temp[i];
      return `每秒产 ${this.rate[i].toFixed(1)}` + (t > 2 ? `，太热了，只剩 ${t === 3 ? 60 : t === 4 ? 35 : 15}%` : '');
    }
    unlocked(sp) { return sp === 'flower' || !!this.done[sp]; }
    apply(i, tool) {
      const c = this.can(i, tool);
      if (!c.ok) return c;
      if (c.kind === 'walk') return c;
      if (c.kind === 'flag') { this.flag = this.flag === i ? -1 : i; this.emit('flag', i); return c; }
      if (c.kind === 'clear') { this.rock[i] = false; this.money += 5; this.emit('clear', i); }
      if (c.kind === 'dig') { this.sp[i] = null; this.orb[i] = 0; this.emit('dig', i); }
      if (c.kind === 'plant') { this.compute -= c.cost; this.grow(i, tool); this.stat.planted++; }
      this.recalc(); return c;
    }
    grow(i, sp) { this.sp[i] = sp; this.age[i] = 0; this.orb[i] = 0; this.emit('plant', i, sp); this.dirty = true; }
    collect(i) {
      const x = this.orb[i]; if (x < .5) return 0;
      this.orb[i] = 0; this.compute += x; this.stat.collected += x; this.emit('collect', i, x); return x;
    }
    research(id) {
      const r = RESEARCH.find(x => x.id === id);
      if (this.done[id] || this.compute < r.cost || (r.need && !this.done[r.need])) return false;
      this.compute -= r.cost; this.done[id] = true; this.recalc(); this.emit('research', LAB, id); return true;
    }
    sell(part) {
      if (!this.ship.here) return false;
      const x = Math.floor(this.compute * part); if (x < 1) return false;
      this.compute -= x; this.money += x; this.stat.sold += x; this.ship = { here: false, t: SHIP_AWAY }; this.emit('sell', SHIP, x); return true;
    }
    buy(id) {
      const s = SHOP.find(x => x.id === id);
      if (s.have(this) >= s.max || this.money < s.cost(this)) return false;
      this.money -= s.cost(this);
      if (id === 'bot') {
        const n = { collect: 0, plant: 0, clear: 0 }; this.bots.forEach(b => n[b.job]++);
        const job = n.collect <= n.plant ? 'collect' : n.clear * 2 < n.plant ? 'clear' : 'plant';
        this.bots.push({ p: v.norm(v.add(tiles[SHIP].p, [this.rnd() * .1, 0, this.rnd() * .1])), f: [0, 0, 1], job, goal: -1, act: 0 });
      } else this[id]++;
      this.emit('buy', SHIP, id); return true;
    }
    setJob(job, d) {
      if (d > 0) {
        const n = {}; this.bots.forEach(b => n[b.job] = (n[b.job] || 0) + 1);
        const from = Object.keys(JOBS).filter(j => j !== job && n[j]).sort((a, b) => n[b] - n[a])[0];
        const b = this.bots.find(x => x.job === from); if (b) { b.job = job; b.goal = -1; b.act = 0; }
      } else {
        const b = this.bots.find(x => x.job === job), o = Object.keys(JOBS).filter(j => j !== job);
        if (b) { b.job = o[0]; b.goal = -1; b.act = 0; }
      }
    }
    backlog() {
      let full = 0, empty = 0, rocks = 0;
      for (let i = 0; i < tiles.length; i++) {
        if (this.sp[i] === 'flower' && this.rate[i] && this.orb[i] >= this.rate[i] * 11.5) full++;
        if (!this.sp[i] && this.edge(i)) { if (this.rock[i]) rocks++; else if (this.open(i) && (this.ter[i] !== 'desert' || this.wet[i] || this.done.melon)) empty++; }
      }
      return { collect: full, plant: empty, clear: rocks };
    }
    edge(i) { return tiles[i].nb.some(j => this.sp[j]); }
    // ---- 推进 ----
    move(o, to, speed, dt) {
      const a = ang(o.p, to), st = speed * dt / R;
      const d = v.add(to, o.p, -v.dot(to, o.p));
      if (v.len(d) > 1e-5) o.f = v.norm(d);
      if (a <= st) { o.p = to.slice(); return true; }
      o.p = v.norm(v.add(v.mul(o.p, Math.cos(st)), o.f, Math.sin(st)));
      return false;
    }
    heroSpeed() { return [4.6, 6.6, 9.5][this.shoes]; }
    walk(dir, dt) { // 玩家按方向键：dir 是切平面上的单位向量
      const h = this.hero; h.q.length = 0; h.act = 0; h.walking = true;
      const st = this.heroSpeed() * dt / R; h.f = dir;
      h.p = v.norm(v.add(v.mul(h.p, Math.cos(st)), dir, Math.sin(st)));
    }
    order(i, tool) {
      const h = this.hero, k = h.q.findIndex(x => x.i === i);
      if (k >= 0) { h.q.splice(k, 1); return; }
      if (h.q.length < 24) h.q.push({ i, tool });
    }
    step(dt) {
      this.time += dt;
      if (!this.flowers && this.compute < 10) this.compute = 10; // 不会卡死
      const h = this.hero;
      if (h.q.length) {
        const o = h.q[0], near = ang(h.p, tiles[o.i].p) * R < 1.15;
        h.walking = !near;
        if (!near) this.move(h, tiles[o.i].p, this.heroSpeed(), dt);
        else {
          const c = this.can(o.i, o.tool);
          if (!c.ok) { if (!c.same && !(c.poor && this.income > 0)) this.emit('no', o.i, c.why); if (!(c.poor && this.income > 0)) h.q.shift(); }
          else if ((h.act += dt) >= (c.time || .15)) { h.act = 0; h.q.shift(); this.apply(o.i, o.tool); }
        }
      }
      const reach = Math.cos((1.9 + this.shoes * .9) / R);
      for (let i = 0; i < tiles.length; i++) {
        const s = this.sp[i];
        if (s) {
          if (this.age[i] < 1) this.age[i] = Math.min(1, this.age[i] + dt / 3);
          if (s === 'flower' && this.rate[i]) {
            const x = this.rate[i] * this.age[i] * dt;
            if (this.done.pollen) { this.compute += x + this.orb[i]; this.orb[i] = 0; this.stat.collected += x; }
            else {
              this.orb[i] = Math.min(this.rate[i] * 12, this.orb[i] + x);
              if (this.orb[i] >= 1 && v.dot(h.p, tiles[i].p) > reach) this.collect(i);
            }
          }
        } else if (this.ter[i] === 'ice' && this.thaw[i] < 1) {
          let n = 0; for (const j of tiles[i].nb) if (this.sp[j] === 'flower' && this.age[j] >= 1) n++;
          if (n >= 2) { this.thaw[i] += dt * n / 14; if (this.thaw[i] >= 1) { this.stat.thawed++; this.dirty = true; this.emit('thaw', i); } }
        }
      }
      if (this.done.spread) {
        this.spreadT += dt * (this.done.spread2 ? 3 : 1);
        const every = 2.6;
        if (this.spreadT > every) {
          this.spreadT -= every;
          const c = [];
          for (let i = 0; i < tiles.length; i++) if (!this.sp[i] && this.open(i) && (this.ter[i] !== 'desert' || this.wet[i]) && tiles[i].nb.some(j => this.sp[j] === 'flower' && this.age[j] >= 1)) c.push([this.pull(i) + this.rnd() * .25, i]);
          c.sort((a, b) => a[0] - b[0]);
          c.slice(0, 1 + Math.floor(this.flowers / 160)).forEach(x => this.grow(x[1], 'flower'));
        }
      }
      for (const b of this.bots) this.stepBot(b, dt);
      if (!this.ship.here && (this.ship.t -= dt) <= 0) { this.ship.here = true; this.emit('ship', SHIP); }
      GIANTS.forEach((g, k) => {
        if (!this.awake[k] && tiles[g].nb.every(j => this.sp[j])) { this.awake[k] = true; this.dirty = true; this.emit('giant', g, k); }
      });
      if (this.dirty) this.recalc();
      if (!this.won && this.covered >= this.total) { this.won = true; this.emit('win', START); }
      while (this.goal < GOALS.length && GOALS[this.goal].ok(this)) { this.goal++; this.emit('goal'); }
    }
    pull(i) { return ang(tiles[i].p, this.flag >= 0 ? tiles[this.flag].p : tiles[START].p); }
    stepBot(b, dt) {
      const sp = [3.4, 5, 7.5][this.dock], quick = [1, 1.5, 2.4][this.dock];
      if (b.goal < 0) {
        if ((b.wait = (b.wait || 0) - dt) > 0) return;
        const g = this.pick(b); if (g < 0) { b.wait = .6; return; }
        b.goal = g; b.act = 0;
      }
      const g = b.goal;
      b.walking = ang(b.p, tiles[g].p) * R > 1;
      if (b.walking) { this.move(b, tiles[g].p, sp, dt); return; }
      b.act += dt * quick;
      if (b.job === 'collect') { if (b.act > .25) { this.collect(g); tiles[g].nb.forEach(j => this.collect(j)); b.goal = -1; } }
      else if (b.job === 'clear') { if (!this.rock[g]) b.goal = -1; else if (b.act > 2.2) { this.apply(g, 'dig'); b.goal = -1; } }
      else if (b.act > .7) { if (this.can(g, b.sp).ok && !(this.sp[g] && !b.fix)) this.apply(g, b.sp); b.goal = -1; }
    }
    pick(b) {
      const taken = new Set(this.bots.filter(x => x !== b).map(x => x.goal));
      let best = -1, score = Infinity;
      const tryIt = (i, s) => { if (s < score && !taken.has(i)) { score = s; best = i; } };
      if (b.job === 'collect') {
        if (this.done.pollen) return -1;
        for (let i = 0; i < tiles.length; i++) if (this.orb[i] > this.rate[i] * 3) {
          let x = this.orb[i]; for (const j of tiles[i].nb) x += this.orb[j];
          tryIt(i, (ang(b.p, tiles[i].p) * R + 2) / x);
        }
        return best;
      }
      if (b.job === 'clear') { for (let i = 0; i < tiles.length; i++) if (this.rock[i] && this.edge(i)) tryIt(i, ang(b.p, tiles[i].p) + this.pull(i) * (this.flag >= 0 ? 2 : .6)); return best; }
      if (this.compute < this.cost('flower') * 8) return -1;
      if (this.done.plan) { // 先修发热和缺水的地方
        let bg = this.mul * .3, bi = -1, bs;
        const cand = []; for (let i = 0; i < tiles.length; i++) if (this.sp[i] === 'flower' && this.temp[i] > 2 && this.age[i] >= 1 && !taken.has(i)) cand.push(i);
        for (let k = 0; k < 14 && cand.length; k++) {
          const i = cand[Math.floor(this.rnd() * cand.length)];
          for (const s of ['cool', 'melon']) if (this.unlocked(s) && this.compute > this.cost(s) * 4) { const g = this.gain(i, s); if (g > bg) { bg = g; bi = i; bs = s; } }
        }
        if (bi >= 0) { b.sp = bs; b.fix = true; return bi; }
      }
      b.fix = false; b.sp = 'flower';
      for (let i = 0; i < tiles.length; i++) if (!this.sp[i] && this.open(i) && this.edge(i)) {
        const dry = this.ter[i] === 'desert' && !this.wet[i];
        if (dry && !(this.done.plan && this.done.melon)) continue;
        tryIt(i, ang(b.p, tiles[i].p) + this.pull(i) * (this.flag >= 0 ? 2 : .6) + (dry ? .5 : 0));
      }
      if (best >= 0 && this.ter[best] === 'desert' && !this.wet[best]) b.sp = 'melon';
      else if (best >= 0 && this.done.plan) { let g = -Infinity; for (const s of ['flower', 'cool', 'melon']) if (this.unlocked(s)) { const x = this.gain(best, s); if (x > g) { g = x; b.sp = s; } } }
      return best;
    }
    // ---- 存档 ----
    save() {
      const { sp, age, orb, rock, thaw, awake, compute, money, done, bots, shoes, dock, flag, ship, time, goal, won, stat } = this;
      return JSON.parse(JSON.stringify({ ver: 1, sp, age, orb: orb.map(x => +x.toFixed(1)), rock, thaw, awake, compute, money, done, bots, shoes, dock, flag, ship, time, goal, won, stat, hp: this.hero.p }));
    }
    load(s) {
      if (!s || s.ver !== 1 || s.sp.length !== tiles.length) return;
      const { ver, hp, ...o } = s; Object.assign(this, JSON.parse(JSON.stringify(o))); this.hero.p = hp.slice();
    }
  }

  const GOALS = [
    { text: '现在一格就是一整块地。点旁边的空地，再种一块', ok: s => s.covered >= 3, at: s => tiles[START].nb.find(i => s.open(i) && !s.sp[i]) },
    { text: '花上冒出光球就是算力，走近就能收', ok: s => s.stat.collected >= 12 },
    { text: '用算力接着种，种到 10 块地', ok: s => s.flowers >= 10 },
    { text: '挤在一起的花会热得发蔫，去实验室研究冷却花', ok: s => s.done.cool, at: () => LAB, open: 'lab' },
    { text: '把冷却花种在发蔫的花旁边', ok: s => s.sp.includes('cool') },
    { text: '把算力卖给公司的飞船，给小芽找个伴', ok: s => s.bots.length >= 2, at: () => SHIP, open: 'ship' },
    { text: '再买一台，让小芽们分头收算力、种花', ok: s => s.bots.length >= 3, at: () => SHIP, open: 'ship' },
    { text: '远处有朵沉睡的巨花，把它身边一圈种上，叫醒它', ok: s => s.awake.some(x => x), at: () => GIANTS[0] },
    { text: '研究“花会自己长”，再插旗告诉花往哪边长', ok: s => s.done.spread && s.flag >= 0, at: s => s.done.spread ? -1 : LAB, open: 'lab' },
    { text: '研究蓄水瓜，把花种进沙漠', ok: s => s.sp.some((x, i) => x === 'flower' && s.ter[i] === 'desert'), at: s => s.done.melon ? GIANTS[1] : LAB },
    { text: '到冰原边上种花，用花的热把冰烤化', ok: s => s.stat.thawed >= 5, at: () => nearest(v.norm([-1, .25, -.5])) },
    { text: '叫醒三朵巨花', ok: s => s.awake.every(x => x), at: s => GIANTS[s.awake.findIndex(x => !x)] },
    { text: '种满整颗星球', ok: s => s.won },
  ];
  const api = { Sim, tiles, v, ang, nearest, R, SPECIES, RESEARCH, SHOP, JOBS, GOALS, START, LAB, SHIP, GIANTS, SHIP_AWAY };
  if (typeof module !== 'undefined') module.exports = api; else root.Planet = api;
})(typeof self !== 'undefined' ? self : this);
