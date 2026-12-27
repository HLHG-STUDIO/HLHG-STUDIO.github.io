// 算力花星球：画面、操作、界面。规则都在 sim.js
{
const P = Planet, { tiles, v, R, SPECIES, RESEARCH, SHOP, JOBS, GOALS, LAB, SHIP, GIANTS, START } = P;
const $ = id => document.getElementById(id);
const KEY = 'planet-proto-2';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const T3 = THREE, V = (a, k = 1) => new T3.Vector3(a[0] * k, a[1] * k, a[2] * k);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const O = Opening, S0 = O.SIZE; let field = null, leave = 0; // field：开头那块地；leave：镜头拉远的进度
let sim = new P.Sim(), playing = false, tool = 'flower', speed = 1, sound = true;

// ---------- 小工具：把几块形状拼成一个带颜色的形状 ----------
const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T3.Matrix4().compose(new T3.Vector3(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz, 'YXZ')), new T3.Vector3(sx, sy, sz));
function merge(parts) {
  const pos = [], nor = [], col = [];
  for (const [geo, color, m, paint] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m || M()), c = new T3.Color(color), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
      const k = paint ? new T3.Color(paint(p.getX(i), p.getY(i), p.getZ(i))) : c; col.push(k.r, k.g, k.b);
    }
  }
  const o = new T3.BufferGeometry();
  o.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
  return o;
}
const bead = new T3.SphereGeometry(1, 8, 5), ball = new T3.SphereGeometry(1, 12, 9), box = new T3.BoxGeometry(1, 1, 1), tube = new T3.CylinderGeometry(1, 1, 1, 10), cone = new T3.ConeGeometry(1, 1, 8);
const paintMat = new T3.MeshLambertMaterial({ vertexColors: true });

// ---------- 场景 ----------
const canvas = $('c');
const ren = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true });
ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.shadowMap.enabled = true; ren.shadowMap.type = T3.PCFSoftShadowMap;
const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(45, 1, .1, 400);
const hemi = new T3.HemisphereLight(0xeafcff, 0xb07a6a, 1.7), sun = new T3.DirectionalLight(0xfff0cf, 2.3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
scene.add(hemi, sun, sun.target);
{ // 星空和远处的星球
  const p = []; for (let i = 0; i < 700; i++) { const a = v.norm([Math.random() - .5, Math.random() - .5, Math.random() - .5]); p.push(a[0] * 180, a[1] * 180, a[2] * 180); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3));
  scene.add(new T3.Points(g, new T3.PointsMaterial({ color: 0xe8fff6, size: 1.8, sizeAttenuation: false, transparent: true, opacity: .7 })));
  for (const [d, r, c] of [[[.6, .5, -1], 9, 0xffb59e], [[-1, .1, .5], 6, 0xf7dd8c], [[.3, -1, .4], 12, 0x86cfc4]]) { const m = new T3.Mesh(new T3.SphereGeometry(r, 32, 20), new T3.MeshLambertMaterial({ color: c })); m.position.copy(V(v.norm(d), 130)); scene.add(m); }
}
scene.add(new T3.Mesh(new T3.SphereGeometry(R * 1.1, 48, 32), new T3.ShaderMaterial({
  transparent: true, side: T3.BackSide, depthWrite: false, blending: T3.AdditiveBlending,
  vertexShader: 'varying vec3 n,e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: 'varying vec3 n,e;void main(){float f=clamp(-dot(normalize(n),normalize(e)),0.,1.);gl_FragColor=vec4(.62,1.,.88,pow(f*2.1,2.6)*.42);}',
})));

// ---------- 地面 ----------
const high = tiles.map((t, i) => R + (P.ang(t.p, tiles[START].p) < .35 ? .06 : sim.fixed[i] ? .05 : ((i * 7919) % 100) / 100 * .13 + (sim.ter[i] === 'ice' ? .1 : 0)));
const faces = [];
const span = [], gpos = [], gnor = [];
tiles.forEach((t, i) => {
  const from = gpos.length / 3, c = t.corners.map(x => v.norm(v.add(v.mul(x, .955), t.p, .045))), n = c.length;
  const put = (a, b, d) => { const e = v.norm(v.cross(v.add(b, a, -1), v.add(d, a, -1))); for (const q of [a, b, d]) { gpos.push(...q); gnor.push(...e); } };
  const rim = c.map(x => v.mul(x, high[i] - .05)), top = c.map(x => v.mul(v.norm(v.add(v.mul(x, .93), t.p, .07)), high[i])), low = c.map(x => v.mul(x, R - .4)), mid = v.mul(t.p, high[i]);
  faces.push(top.map((a, k) => { const m = v.norm(v.cross(v.add(a, mid, -1), v.add(top[(k + 1) % n], mid, -1))); return [m, v.dot(m, mid)]; }));
  for (let k = 0; k < n; k++) { const l = (k + 1) % n; put(mid, top[k], top[l]); put(top[k], rim[k], rim[l]); put(top[k], rim[l], top[l]); put(rim[k], low[k], low[l]); put(rim[k], low[l], rim[l]); }
  span.push([from, gpos.length / 3]);
});
const surf = p => { let h = 99; for (const [m, d] of faces[P.nearest(p)]) h = Math.min(h, d / v.dot(m, p)); return h; }; // 脚下的真实高度
const ground = new T3.BufferGeometry(), gcol = new T3.Float32BufferAttribute(new Float32Array(gpos.length), 3);
ground.setAttribute('position', new T3.Float32BufferAttribute(gpos, 3)); ground.setAttribute('normal', new T3.Float32BufferAttribute(gnor, 3)); ground.setAttribute('color', gcol);
const land = new T3.Mesh(ground, paintMat); land.receiveShadow = true; scene.add(land);
scene.add(new T3.Mesh(new T3.SphereGeometry(R - .3, 48, 32), new T3.MeshLambertMaterial({ color: 0x5a3a3f })));
const C = Object.fromEntries(Object.entries({ soil: '#b07c66', soil2: '#a5715e', green: '#79bd5b', green2: '#6bb158', desert: '#e8bd6c', dgreen: '#b3bd55', ice: '#e4f4fa', thaw: '#86a9a6', igreen: '#5fb58a', hot: '#e8502e', wet: '#2f8f68', pad: '#d9e4e0' }).map(([k, c]) => [k, new T3.Color(c)]));
const shown = tiles.map(() => new T3.Color(0, 0, 0)), want = tiles.map(() => new T3.Color());
let recolor = true;
function wantColors() {
  tiles.forEach((t, i) => {
    const o = want[i], ter = sim.ter[i], even = i % 3 === 0;
    if (sim.fixed[i] && sim.fixed[i] !== 'giant') { o.copy(C.pad); return; }
    if (sim.sp[i]) {
      o.copy(ter === 'desert' ? C.dgreen : ter === 'ice' ? C.igreen : even ? C.green2 : C.green);
      if (sim.wet[i]) o.lerp(C.wet, .32);
      if (sim.sp[i] === 'flower' && sim.temp[i] > 2) o.lerp(C.hot, clamp((sim.temp[i] - 2) * .2, 0, .7));
    } else o.copy(ter === 'desert' ? C.desert : ter === 'ice' ? (sim.frozen(i) ? C.ice : C.thaw) : even ? C.soil2 : C.soil);
  });
  recolor = true;
}
function paintGround(dt) {
  if (!recolor) return; recolor = false;
  const k = Math.min(1, dt * 4), a = gcol.array;
  for (let i = 0; i < tiles.length; i++) {
    const s = shown[i], w = want[i];
    if (Math.abs(s.r - w.r) + Math.abs(s.g - w.g) + Math.abs(s.b - w.b) < .004) continue;
    s.lerp(w, k); recolor = true;
    for (let j = span[i][0]; j < span[i][1]; j++) { a[j * 3] = s.r; a[j * 3 + 1] = s.g; a[j * 3 + 2] = s.b; }
  }
  gcol.needsUpdate = true;
}

// ---------- 植物、石头、冰 ----------
const petals = (n, r, len, w, y, tilt, c) => Array.from({ length: n }, (_, k) => { const a = k / n * 6.283; return [bead, c, M(Math.sin(a) * r, y, Math.cos(a) * r, w, .045, len, tilt, a)]; });
const stem = (h, c = '#3f8f4f') => [[tube, c, M(0, h / 2, 0, .045, h, .045)], [bead, c, M(.17, .16, .03, .17, .035, .08, 0, 0, .5)], [bead, c, M(-.17, .22, -.03, .17, .035, .08, 0, 0, -.5)]];
const chip = y => [[box, '#ffcf4a', M(0, y, 0, .25, .12, .25, 0, .4)], [box, '#8a4a2a', M(0, y + .06, 0, .13, .04, .13, 0, .4)]];
const flowerGeo = [
  merge([...stem(.55), ...petals(6, .23, .2, .13, .58, -.3, '#ff8795'), ...chip(.62)]),
  merge([...stem(.62), ...petals(8, .29, .25, .13, .64, -.3, '#ff7488'), ...chip(.69)]),
  merge([...stem(.66), ...petals(8, .32, .27, .14, .66, -.22, '#ff637d'), ...petals(7, .2, .19, .11, .74, -.7, '#ffc0b4'), ...chip(.78)]),
];
const geos = {
  cool: merge([...stem(.6, '#3b8f8a'), [ball, '#bfeaff', M(0, .62, 0, .13, .13, .13)], [ball, '#5fb6f0', M(0, .5, 0, .16, .1, .16)]]),
  blade: merge([...petals(4, .3, .26, .15, 0, 0, '#6cc4ff'), ...petals(4, .3, .12, .06, .04, 0, '#e6f8ff')].map(([g, c, m]) => [g, c, m.multiply(M(0, 0, 0, 1, 1, 1, 0, 0, .5))])),
  melon: merge([[new T3.SphereGeometry(1, 20, 14), '#3da35d', M(0, .36, 0, .46, .38, .46), (x, y, z) => Math.sin(Math.atan2(z, x) * 8) > .1 ? '#8edb6a' : '#2f8f57'], [tube, '#5a7a3a', M(0, .78, 0, .05, .14, .05, 0, 0, .3)], [ball, '#63c8f2', M(.2, .8, 0, .11, .14, .11)], [ball, '#4fa850', M(-.18, .74, .05, .22, .04, .12, 0, 0, -.3)]]),
  rock: (() => { const g = new T3.DodecahedronGeometry(1); return merge([[g, '#8d8088', M(0, .26, 0, .48, .4, .44, .3, .5)], [g, '#a3969b', M(.36, .13, .24, .22, .2, .2, 1, .2)], [g, '#786c76', M(-.34, .1, .3, .17, .15, .16, .2, 1)]]); })(),
  ice: merge([[new T3.ConeGeometry(1, 1, 5), '#bfe9f7', M(0, .38, 0, .2, .95, .2)], [new T3.ConeGeometry(1, 1, 5), '#a5dcf0', M(.27, .22, .1, .14, .6, .14, 0, 0, -.35)], [new T3.ConeGeometry(1, 1, 5), '#d5f3fb', M(-.22, .2, .16, .13, .5, .13, .2, 0, .4)]]),
};
const inst = (g, mat = paintMat, shadow = true) => { const m = new T3.InstancedMesh(g, mat, tiles.length); m.count = 0; m.castShadow = shadow; m.receiveShadow = shadow; m.frustumCulled = false; scene.add(m); return m; };
const I = { flower: inst(flowerGeo[0]), cool: inst(geos.cool), blade: inst(geos.blade), melon: inst(geos.melon), rock: inst(geos.rock), ice: inst(geos.ice),
  orb: inst(ball, new T3.MeshBasicMaterial({ color: 0xfff4a8 }), false), halo: inst(ball, new T3.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: .28, blending: T3.AdditiveBlending, depthWrite: false }), false) };
const place = tiles.map((t, i) => {
  const up = V(t.p), a = (i * 2.4) % 6.283, x = V(v.norm(v.cross(Math.abs(t.p[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t.p))).applyAxisAngle(up, a);
  return { q: new T3.Quaternion().setFromRotationMatrix(new T3.Matrix4().makeBasis(x, up, new T3.Vector3().crossVectors(x, up))), at: V(t.p, high[i]), up };
});
const mm = new T3.Matrix4(), mq = new T3.Quaternion(), ms = new T3.Vector3(), mp = new T3.Vector3(), Y = new T3.Vector3(0, 1, 0), cc = new T3.Color(), WHITE = new T3.Color(1, 1, 1), WILT = new T3.Color('#c98a4a');
const put = (m, i, lift, sx, sy, spin = 0) => {
  const o = place[i]; mq.copy(o.q); if (spin) mq.multiply(new T3.Quaternion().setFromAxisAngle(Y, spin));
  m.setMatrixAt(m.count++, mm.compose(mp.copy(o.at).addScaledVector(o.up, lift), mq, ms.set(sx, sy, sx)));
};
const pop = a => a >= 1 ? 1 : 1 + 2.7 * Math.pow(a - 1, 3) + 1.7 * Math.pow(a - 1, 2);
let seen = -1, still = false;
function plants(time) {
  const changed = seen !== sim.version;
  if (changed) { seen = sim.version; wantColors(); still = false; }
  if (!still) {
    still = true;
    for (const k of ['flower', 'cool', 'melon', 'rock', 'ice']) I[k].count = 0;
    I.flower.geometry = flowerGeo[(sim.done.big1 ? 1 : 0) + (sim.done.big2 ? 1 : 0)];
    for (let i = 0; i < tiles.length; i++) {
      const s = sim.sp[i], g = .15 + .85 * pop(sim.age[i]);
      if (s) {
        if (sim.age[i] < 1) still = false;
        const hot = s === 'flower' ? clamp((sim.temp[i] - 2) / 4, 0, 1) : 0, dry = s === 'flower' && !sim.rate[i];
        put(I[s], i, 0, g * 1.12, g * 1.12 * (1 - hot * .45));
        if (s === 'flower') I.flower.setColorAt(I.flower.count - 1, cc.copy(WHITE).lerp(WILT, dry ? 1 : hot * .9));
      }
      if (sim.rock[i]) put(I.rock, i, 0, 1, 1);
      if (sim.frozen(i) && !sim.fixed[i]) { const k = 1 - sim.thaw[i] * .85; if (sim.thaw[i] > 0) still = false; if (i % 2 || sim.thaw[i] > 0) put(I.ice, i, 0, k, k); }
    }
    for (const k of ['flower', 'cool', 'melon', 'rock', 'ice']) I[k].instanceMatrix.needsUpdate = true;
    if (I.flower.instanceColor) I.flower.instanceColor.needsUpdate = true;
  }
  I.blade.count = I.orb.count = I.halo.count = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (sim.sp[i] === 'cool') { const g = .15 + .85 * pop(sim.age[i]); put(I.blade, i, .76 * g, g * 1.05, g, time * 2.2 + i); }
    if (sim.orb[i] > .3 && sim.rate[i]) {
      const f = clamp(sim.orb[i] / (sim.rate[i] * 12), 0, 1), r = (.06 + .13 * Math.sqrt(f)) * (f > .97 ? 1 + .12 * Math.sin(time * 6 + i) : 1), y = 1.12 + .06 * Math.sin(time * 2 + i);
      put(I.orb, i, y, r, r); put(I.halo, i, y, r * 1.9, r * 1.9);
    } else if (sim.done.pollen && sim.rate[i]) { const r = .07 + .02 * Math.sin(time * 3 + i); put(I.orb, i, 1.05, r, r); }
  }
  for (const k of ['blade', 'orb', 'halo']) I[k].instanceMatrix.needsUpdate = true;
}

// ---------- 建筑、巨花、人物 ----------
const solid = parts => { const m = new T3.Mesh(merge(parts), paintMat); m.castShadow = m.receiveShadow = true; return m; };
const stand = (o, i) => { o.position.copy(place[i].at); o.quaternion.copy(place[i].q); scene.add(o); return o; };
stand(solid([[tube, '#f4f7f2', M(0, .4, 0, .72, .8, .72)], [tube, '#ff8a6b', M(0, .1, 0, .76, .2, .76)], [new T3.SphereGeometry(1, 20, 10, 0, 6.283, 0, 1.571), '#22a39a', M(0, .8, 0, .78, .66, .78)], [box, '#1c6169', M(0, .36, .7, .36, .6, .1)], [ball, '#ffe27a', M(0, .82, .74, .1)], [tube, '#3f8f4f', M(0, 1.6, 0, .04, .4, .04)], [ball, '#6bd06f', M(.17, 1.84, 0, .2, .06, .11, 0, 0, .5)], [ball, '#6bd06f', M(-.17, 1.84, 0, .2, .06, .11, 0, 0, -.5)]]), LAB);
stand(solid([[tube, '#7f9a9c', M(0, .03, 0, .78, .08, .78)], [tube, '#ffc93c', M(0, .08, 0, .6, .02, .6)], [tube, '#7f9a9c', M(0, .1, 0, .48, .02, .48)]]), SHIP);
const ship = stand(new T3.Group(), SHIP);
ship.add(solid([[tube, '#f7f9f6', M(0, 1.05, 0, .4, 1.2, .4)], [cone, '#ff6f61', M(0, 2.05, 0, .41, .82, .41)], [ball, '#1c6169', M(0, 1.3, .32, .17, .17, .12)], [tube, '#ffc93c', M(0, .52, 0, .42, .12, .42)], ...[0, 1, 2].map(k => [box, '#ff6f61', M(Math.sin(k * 2.094) * .46, .42, Math.cos(k * 2.094) * .46, .08, .7, .36, .25, k * 2.094)])]));
const fire = new T3.Mesh(cone, new T3.MeshBasicMaterial({ color: 0xffd23c })); fire.rotation.x = Math.PI; fire.position.y = .1; fire.scale.set(.25, .8, .25); ship.add(fire);
const giants = GIANTS.map((g, k) => {
  const o = stand(new T3.Group(), g), top = new T3.Group(), hue = ['#ffd65c', '#ff9d5c', '#9fe6ff'][k];
  o.add(solid([[tube, '#6f8f6a', M(0, 1.3, 0, .16, 2.6, .16)], [ball, '#7fae72', M(.5, .7, 0, .6, .1, .3, 0, 0, .5)], [ball, '#7fae72', M(-.5, 1.1, 0, .6, .1, .3, 0, 0, -.5)]]));
  top.position.y = 2.6; o.add(top);
  const core = new T3.Mesh(ball, new T3.MeshBasicMaterial({ color: hue })); core.scale.setScalar(.34); top.add(core);
  const mat = new T3.MeshLambertMaterial({ color: '#9b8f9c' }), leaf = [];
  for (let i = 0; i < 9; i++) { const h = new T3.Group(), p = new T3.Mesh(ball, mat); p.scale.set(.36, .15, .8); p.position.set(0, -.24, .72); p.castShadow = true; h.rotation.order = 'YXZ'; h.rotation.y = i / 9 * 6.283; h.add(p); top.add(h); leaf.push(h); }
  return { o, mat, leaf, open: 0, core, hue: new T3.Color(['#ffb52e', '#ff6a4d', '#6fc7ff'][k]), grey: new T3.Color('#9b8f9c') };
});
function person() { // 草帽、双辫、红围巾、蓝背带裤
  const o = new T3.Group(), leg = () => { const l = solid([[tube, '#3f6fb5', M(0, -.1, 0, .09, .22, .09)], [ball, '#3f9a58', M(0, -.23, .03, .11, .09, .15)]]); l.position.y = .32; return l; }, a = leg(), b = leg(); a.position.x = .11; b.position.x = -.11;
  const body = solid([[ball, '#3f6fb5', M(0, .5, 0, .25, .26, .2)], [ball, '#fff4e2', M(0, .64, 0, .23, .15, .19)], [box, '#3f6fb5', M(0, .62, .17, .22, .16, .06)], [new T3.TorusGeometry(1, .38, 8, 16), '#e6493f', M(0, .79, 0, .14, .14, .16, 1.571)], [ball, '#e6493f', M(.1, .7, .19, .06, .12, .04)],
    [ball, '#ffd9bd', M(0, 1.02, 0, .27, .25, .25)], [ball, '#7a4a2f', M(0, 1.06, -.05, .29, .25, .25)], [ball, '#2c2a33', M(.1, 1.0, .235, .032, .05, .02)], [ball, '#2c2a33', M(-.1, 1.0, .235, .032, .05, .02)], [ball, '#ff9c8d', M(.17, .94, .2, .04, .025, .02)], [ball, '#ff9c8d', M(-.17, .94, .2, .04, .025, .02)],
    ...[1, -1].flatMap(s => [0, 1, 2].map(k => [ball, '#7a4a2f', M(s * (.27 + k * .02), .9 - k * .12, -.02, .075 - k * .012)])),
    [tube, '#f0cf83', M(0, 1.2, 0, .5, .035, .5)], [ball, '#f0cf83', M(0, 1.22, 0, .27, .22, .27)], [tube, '#4fa85a', M(0, 1.25, 0, .275, .07, .275)]]);
  o.add(a, b, body); o.a = a; o.b = b; o.body = body;
  o.tools = { till: solid([[tube, '#b9793f', M(0, .3, 0, .03, .95, .03)], [box, '#8fa3a8', M(0, .76, .12, .2, .05, .26)]]), water: solid([[tube, '#2f9fb0', M(0, .1, .1, .15, .26, .15)], [tube, '#2f9fb0', M(0, .14, .32, .035, .3, .035, 1)]]), sow: solid([[ball, '#d9b07a', M(0, .08, .1, .14, .17, .12)]]) };
  for (const k in o.tools) { const t = o.tools[k]; t.position.set(.3, .5, .15); t.visible = false; body.add(t); } scene.add(o); return o;
}
const JOBC = { collect: '#ffc93c', plant: '#46b86a', clear: '#a08fb0' }, botGeo = {};
for (const j in JOBC) botGeo[j] = merge([[ball, '#f8fbfa', M(0, .38, 0, .27, .27, .25)], [tube, JOBC[j], M(0, .28, 0, .272, .09, .255)], [tube, '#4c6b6e', M(0, .1, 0, .13, .22, .13, 0, 0, 1.571)], [ball, '#14373c', M(0, .43, .14, .2, .14, .13)], [ball, '#9dffca', M(.075, .45, .255, .03, .045, .02)], [ball, '#9dffca', M(-.075, .45, .255, .03, .045, .02)], [tube, '#3f8f4f', M(0, .7, 0, .025, .18, .025)], [ball, '#5fcf6a', M(.1, .8, 0, .12, .035, .07, 0, 0, .5)], [ball, '#5fcf6a', M(-.1, .8, 0, .12, .035, .07, 0, 0, -.5)]]);
const hero = person(), bots = [];
const flag = solid([[tube, '#f7f9f6', M(0, .9, 0, .04, 1.8, .04)], [cone, '#ff6f61', M(.32, 1.55, 0, .26, .6, .06, 0, 0, -1.571)]]); flag.visible = false; scene.add(flag);
const arrow = new T3.Mesh(merge([[cone, '#ffc93c', M(0, .3, 0, .3, .6, .3, 3.1416)], [tube, '#ffc93c', M(0, .8, 0, .11, .5, .11)]]), new T3.MeshBasicMaterial({ vertexColors: true })); scene.add(arrow);
function pose(o, p, f, lift = 0) {
  const h = surf(p); o.h = o.h ? lerp(o.h, h, .3) : h; o.scale.setScalar(eye.s);
  const up = V(p), z = V(f).addScaledVector(up, -v.dot(f, p)).normalize(), x = new T3.Vector3().crossVectors(up, z);
  o.position.copy(up).multiplyScalar(o.h + lift * eye.s);
  const q = new T3.Quaternion().setFromRotationMatrix(new T3.Matrix4().makeBasis(x, up, z));
  if (o.set) o.quaternion.slerp(q, .25); else { o.quaternion.copy(q); o.set = 1; }
}
// 鼠标指着的格子、排队的格子
const ringGeo = new T3.BufferGeometry(); ringGeo.setAttribute('position', new T3.Float32BufferAttribute(new Float32Array(7 * 6 * 3), 3));
const ring = new T3.Mesh(ringGeo, new T3.MeshBasicMaterial({ color: 0xffffff, side: T3.DoubleSide })); ring.frustumCulled = false; scene.add(ring);
function ringAt(i) {
  const c = tiles[i].corners, a = ringGeo.attributes.position; let n = 0;
  for (let k = 0; k < c.length; k++) {
    const h = high[i] + .04, A = c[k], B = c[(k + 1) % c.length], inn = x => v.mul(v.norm(v.add(v.mul(x, .88), tiles[i].p, .12)), h), out = x => v.mul(x, h);
    for (const q of [inn(A), out(A), out(B), inn(A), out(B), inn(B)]) a.setXYZ(n++, ...q);
  }
  ringGeo.setDrawRange(0, n); a.needsUpdate = true;
}
const marks = new T3.InstancedMesh(merge([[new T3.TorusGeometry(1, .2, 6, 18), '#fff', M(0, .1, 0, .36, .36, .36, 1.571)]]), new T3.MeshBasicMaterial({ color: 0xffe27a }), 24); marks.frustumCulled = false; scene.add(marks);

// ---------- 光点 ----------
const sparks = [], sparkM = new T3.InstancedMesh(ball, new T3.MeshBasicMaterial({ color: 0xffffff }), 260); sparkM.frustumCulled = false; scene.add(sparkM); sparkM.setColorAt(0, WHITE);
function burst(i, n, color, power = 1, toHero = false) { burstAt(place[i], n, color, power, toHero, 1); }
function burstAt(o, n, color, power, toHero, k0) {
  for (let k = 0; k < n && sparks.length < 260; k++) {
    const d = new T3.Vector3(Math.random() - .5, Math.random() * .5, Math.random() - .5).multiplyScalar(2.2 * power * k0).applyQuaternion(o.q).addScaledVector(o.up, 1.6 * power * k0);
    sparks.push({ p: o.at.clone().addScaledVector(o.up, (toHero ? 1.1 : .5) * k0), d, k0, up: o.up, t: 0, life: toHero ? .5 : .7 + Math.random() * .4, c: new T3.Color(color), toHero });
  }
}
function moveSparks(dt) {
  sparkM.count = 0;
  for (let k = sparks.length - 1; k >= 0; k--) {
    const s = sparks[k]; s.t += dt; if (s.t > s.life) { sparks.splice(k, 1); continue; }
    if (s.toHero) s.p.lerp(hero.position.clone().addScaledVector(V(sim.hero.p), .7 * eye.s), Math.min(1, dt * 9)); else { s.p.addScaledVector(s.d, dt); s.d.addScaledVector(s.up, -3.5 * dt * s.k0); }
    sparkM.setMatrixAt(sparkM.count, mm.compose(s.p, mq.identity(), ms.setScalar(.075 * s.k0 * (1 - s.t / s.life * .7)))); sparkM.setColorAt(sparkM.count++, s.c);
  }
  sparkM.instanceMatrix.needsUpdate = true; sparkM.instanceColor.needsUpdate = true;
}

// ---------- 声音 ----------
let ac; const lastBeep = {};
function beep(name, f, len = .1, type = 'sine', vol = .06, slide = 1) {
  if (!sound || !ac) return; const t = ac.currentTime; if (t - (lastBeep[name] || 0) < .05) return; lastBeep[name] = t;
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
const tune = (name, notes) => notes.forEach((f, k) => setTimeout(() => beep(name + k, f, .3, 'triangle', .08), k * 110));

// ---------- 镜头 ----------
const eye = { F: tiles[START].p.slice(), T: [0, 0, -1], z: 1, zw: 1, s: 1, sw: 1, sunT: null, pitch: .72, free: false, look: null, fz: 1 };
eye.T = v.norm(v.add(eye.T, eye.F, -v.dot(eye.T, eye.F)));
function turnTo(p, k = 1) { // 把视线中心挪到 p，前方向跟着平移，过极点也不会乱转
  const a = P.ang(eye.F, p) * k; if (a < 1e-6) return;
  let ax = v.cross(eye.F, p); if (v.len(ax) < 1e-6) ax = eye.T; ax = v.norm(ax);
  const q = new T3.Quaternion().setFromAxisAngle(V(ax), a);
  eye.F = v.norm(V(eye.F).applyQuaternion(q).toArray()); const t = V(eye.T).applyQuaternion(q).toArray(); eye.T = v.norm(v.add(t, eye.F, -v.dot(t, eye.F)));
}
const right = () => v.cross(eye.T, eye.F);
function drag(dx, dy) {
  if (leave) return;
  if (!field && eye.zw > .35) { eye.free = true; eye.look = null; const s = lerp(.003, .005, eye.zw); turnTo(v.norm(v.add(v.add(eye.F, right(), -dx * s), eye.T, dy * s))); }
  else { eye.T = v.norm(V(eye.T).applyAxisAngle(V(eye.F), -dx * .006).toArray()); eye.pitch = clamp(eye.pitch + dy * .004, .3, 1.35); }
}
function camera(dt) {
  const k = 1 - Math.exp(-dt * 7);
  eye.z = lerp(eye.z, eye.zw, 1 - Math.exp(-dt * 5));
  if (!leave) eye.s = Math.exp(lerp(Math.log(eye.s), Math.log(eye.sw), 1 - Math.exp(-dt * 1.7)));
  if (eye.look) { turnTo(eye.look.p, 1 - Math.exp(-dt * 4)); if ((eye.look.t -= dt) < 0) { eye.zw = eye.look.back; eye.look = null; } }
  else if (!playing && !sim.won) turnTo(v.norm(v.add(eye.F, right(), dt * .12)));
  else if (!eye.free) turnTo(sim.hero.p, k);
  const S = eye.s, z = eye.z, tall = innerWidth < innerHeight, pitch = lerp(field ? eye.pitch - .14 * clamp((.6 - S) * 3, 0, 1) : eye.pitch, 1.5, Math.pow(z, .8)), dist = lerp(10.5 * S * (field ? eye.fz : 1), 40, z * z * .6 + z * .4) * (tall ? lerp(1.15, 1.6, z) : 1);
  const c = Math.cos(pitch), s = Math.sin(pitch), F = V(eye.F), T = V(eye.T), at = F.clone().multiplyScalar((R + .06 + .64 * S) * (1 - z) * (1 - z * .3));
  cam.position.copy(at).addScaledVector(T, -c * dist).addScaledVector(F, s * dist); { const n = clamp(dist * .02, .015, .5); if (Math.abs(cam.near - n) > n * .1) { cam.near = n; cam.updateProjectionMatrix(); } } cam.up.copy(T).multiplyScalar(s).addScaledVector(F, c); cam.lookAt(at);
  hemi.position.copy(F);
  const w = lerp(11 * S * (S < .9 ? 1.5 : 1), 15, z); sun.shadow.bias = -.0006 * Math.min(1, w / 11); sun.shadow.normalBias = .04 * Math.min(1, w / 11); if (Math.abs(sun.shadow.camera.right - w) > .02) { Object.assign(sun.shadow.camera, { left: -w, right: w, top: w, bottom: -w }); sun.shadow.camera.updateProjectionMatrix(); }
  sun.target.position.copy(F).multiplyScalar(R * (1 - z)); sun.position.copy(sun.target.position).addScaledVector(F, 24).addScaledVector(V(v.cross(sunT(), eye.F)), -13).addScaledVector(V(sunT()), 9);
}
function sunT() { // 种地时太阳不跟着镜头转，拉远后再慢慢对上
  if (!eye.sunT) return eye.T; const k = clamp((eye.s - .4) / .6, 0, 1); if (k >= 1 && !field) return eye.T;
  const m = v.add(v.mul(eye.sunT, 1 - k), eye.T, k); return v.norm(v.add(m, eye.F, -v.dot(m, eye.F)));
}
function resize() { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const ray = new T3.Raycaster(), globe = new T3.Sphere(new T3.Vector3(), R + .1);
function tileAt(x, y) { ray.setFromCamera(new T3.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); const h = ray.ray.intersectSphere(globe, new T3.Vector3()); return h ? P.nearest(h.normalize().toArray()) : -1; }
function screen(p) { const q = p.clone().project(cam); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight, front: q.z < 1 && p.clone().normalize().dot(cam.position.clone().sub(p).normalize()) > -.05 }; }

// ---------- 操作 ----------
const keys = {}, ptr = new Map(); let hover = -1, mouse = null, moved = 0, pinch = 0, lastStep = -1;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) moved = 0; else { moved = 99; pinch = 0; } canvas.focus({ preventScroll: true }); });
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom((pinch - d) * .004); pinch = d; return; }
  const was = moved; moved += Math.abs(dx) + Math.abs(dy); if (moved > 7 && playing) drag(was > 7 ? dx : 0, was > 7 ? dy : 0);
});
const up = e => { const had = ptr.delete(e.pointerId); if (had && !ptr.size && moved <= 7 && e.type === 'pointerup' && playing) click(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { mouse = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
function zoom(d) { if (field) { if (!leave) eye.fz = clamp(eye.fz * Math.exp(d * 1.6), .6, 2.4); return; } eye.zw = clamp(eye.zw + d, 0, 1); if (eye.zw < .12) eye.free = false; }
canvas.addEventListener('wheel', e => { e.preventDefault(); if (playing) zoom(clamp(e.deltaY, -120, 120) * .0011); }, { passive: false });
addEventListener('keydown', e => {
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') { openPanel(null); return; }
  if (/^(Key[WASD]|Arrow|Space)/.test(e.code)) { if (e.code === 'Space' && e.target.tagName === 'BUTTON') return; keys[e.code] = 1; e.preventDefault(); if (e.code === 'Space' && !e.repeat) { lastStep = -1; } }
  const n = +e.key, list = trayList(); if (!field && n && list[n - 1]) setTool(list[n - 1]);
});
addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
function click(x, y) {
  if (field) { fieldClick(x, y); return; }
  const i = tileAt(x, y); if (i < 0) { openPanel(null); return; }
  const c = sim.can(i, tool);
  if (c.open) { openPanel(c.open); return; }
  if (tool === 'flag') { sim.apply(i, 'flag'); setTool('flower'); return; }
  if (c.ok || c.poor) { sim.order(i, tool); beep('tap', 520, .05); if (c.poor && !sim.income) toast(c.why); }
  else if (c.same) { sim.order(i, 'walk'); toast(c.why); }
  else toast(c.why);
}
function walk(dt) {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (f || r) {
    eye.free = false; eye.look = null; if (!field && eye.zw > .6) eye.zw = .25;
    const h = (field || sim).hero.p; let d = v.add(v.mul(eye.T, f), right(), r); d = v.norm(v.add(d, h, -v.dot(d, h))); (field || sim).walk(d, dt); if (field) return;
  } else if (field) { if (!field.hero.q.length) field.hero.walking = false; if (keys.Space && !field.hero.q.length) { const i = nearJob(); if (i >= 0) field.order({ i }); } return; }
  else if (!sim.hero.q.length) sim.hero.walking = false;
  if (keys.Space) { const i = P.nearest(sim.hero.p); if (i !== lastStep) { const c = sim.can(i, tool); if (c.ok && c.kind !== 'flag') { sim.apply(i, tool); } else if (lastStep === -1 && !c.same) toast(c.why || ''); lastStep = i; } }
}

// ---------- 界面 ----------
const num = x => x < 1000 ? String(Math.floor(x)) : x < 1e4 ? Math.floor(x).toLocaleString('en-US') : x < 1e8 ? (x / 1e4).toFixed(x < 1e5 ? 2 : 1) + ' 万' : (x / 1e8).toFixed(2) + ' 亿';
const clock = t => `${Math.floor(t / 60)} 分 ${Math.floor(t % 60)} 秒`;
const ICON = {
  flower: '<svg width="34" height="34" viewBox="0 0 34 34"><g fill="#ff7488"><circle cx="17" cy="8" r="6"/><circle cx="25" cy="14" r="6"/><circle cx="22" cy="24" r="6"/><circle cx="12" cy="24" r="6"/><circle cx="9" cy="14" r="6"/></g><rect x="12" y="12" width="10" height="10" rx="2" fill="#ffc93c"/></svg>',
  cool: '<svg width="34" height="34" viewBox="0 0 34 34"><g fill="#5fb6f0"><ellipse cx="17" cy="8" rx="5" ry="7"/><ellipse cx="17" cy="26" rx="5" ry="7"/><ellipse cx="8" cy="17" rx="7" ry="5"/><ellipse cx="26" cy="17" rx="7" ry="5"/></g><circle cx="17" cy="17" r="5" fill="#dff5ff"/></svg>',
  melon: '<svg width="34" height="34" viewBox="0 0 34 34"><ellipse cx="17" cy="20" rx="13" ry="11" fill="#3da35d"/><path d="M17 9c-5 6-5 16 0 22M17 9c5 6 5 16 0 22" stroke="#a9ea86" stroke-width="3" fill="none"/><path d="M17 10c0-4 2-6 5-7" stroke="#5a7a3a" stroke-width="3" fill="none"/></svg>',
  dig: '<svg width="34" height="34" viewBox="0 0 34 34"><path d="M25 5 15 17" stroke="#b9793f" stroke-width="4" stroke-linecap="round"/><path d="m10 14 9 8-4 6c-5 3-9 1-10-1s0-8 5-13z" fill="#7f9a9c"/></svg>',
  flag: '<svg width="34" height="34" viewBox="0 0 34 34"><path d="M9 4v26" stroke="#12383d" stroke-width="3" stroke-linecap="round"/><path d="M11 5h17l-5 6 5 6H11z" fill="#ff6f61"/></svg>',
  lab: '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 14a10 10 0 0 1 20 0z" fill="#22a39a"/><path d="M5 14h18v11H5z" fill="#c9dad6"/><path d="M11 17h6v8h-6z" fill="#1c6169"/></svg>',
  ship: '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M14 2c5 4 6 9 6 18H8C8 11 9 6 14 2z" fill="#c9dad6"/><path d="M14 2c3 2 4 4 5 7H9c1-3 2-5 5-7zM8 15l-5 8h5zM20 15l5 8h-5z" fill="#ff6f61"/><circle cx="14" cy="14" r="3" fill="#1c6169"/></svg>',
  bots: '<svg width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="17" r="9" fill="#c9dad6"/><rect x="7" y="13" width="14" height="8" rx="4" fill="#14373c"/><circle cx="11" cy="17" r="1.6" fill="#9dffca"/><circle cx="17" cy="17" r="1.6" fill="#9dffca"/><path d="M14 8V5m0 0c1-3 4-3 6-2-1 2-3 3-6 2zm0 0c-1-3-4-3-6-2 1 2 3 3 6 2z" stroke="#3f9a58" fill="#5fcf6a"/></svg>',
  menu: '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 8h18M5 14h18M5 20h18" stroke="#12383d" stroke-width="3" stroke-linecap="round"/></svg>',
};
const html = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
let toastT; function toast(t) { if (!t) return; $('toast').textContent = t; $('toast').style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => $('toast').style.opacity = 0, 2600); }
const trayList = () => ['flower', ...['cool', 'melon'].filter(x => sim.done[x]), ...(sim.done.cool ? ['dig'] : []), ...(sim.done.spread || sim.bots.length > 1 ? ['flag'] : [])];
function setTool(t) { tool = t; if (t === 'flag') toast('点一个地方插旗，花和小芽会先往那边去。再点同一处就收旗。'); hud(); }
$('tray').onclick = e => { const b = e.target.closest('button'); if (b) { setTool(b.dataset.t); canvas.focus({ preventScroll: true }); } };
$('side').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.p === 'back') { eye.free = false; eye.zw = 0; } else openPanel(panel === b.dataset.p ? null : b.dataset.p); };
$('goal').onclick = () => {
  if (field) return;
  const g = GOALS[sim.goal]; if (!g) return; const i = g.at ? g.at(sim) : -1;
  if (i >= 0) { eye.look = { p: tiles[i].p, t: 3, back: eye.look ? eye.look.back : eye.zw }; eye.zw = Math.max(.3, eye.zw); eye.free = false; }
  if (g.open) openPanel(g.open);
};
let panel = null;
function openPanel(p) { panel = p; $('panel').hidden = !p; $('panel')._h = ''; if (p) { drawPanel(); $('panel').scrollTop = 0; } hud(); }
const head = (t, p) => `<header><h2>${t}</h2><button class="x" data-a="close" aria-label="关闭">×</button></header>${p ? `<p>${p}</p>` : ''}`;
const buy = (a, id, cost) => `<button class="buy" data-a="${a}" data-id="${id}" data-cost="${cost}"><s></s><span>${num(cost)}</span></button>`;
function drawPanel() {
  if (!panel) return; const el = $('panel'); let h = '';
  if (panel === 'lab') {
    const open = RESEARCH.filter(r => !sim.done[r.id]);
    h = head('种子实验室', '花掉算力，研究新的花。') + open.map(r => r.need && !sim.done[r.need]
      ? `<div class="row lock"><b>还看不清是什么</b><span></span><small>先研究“${RESEARCH.find(x => x.id === r.need).name}”</small></div>`
      : `<div class="row"><b>${r.name}</b>${buy('research', r.id, r.cost)}<small>${r.text}</small></div>`).join('') + (open.length ? '' : '<p>都研究完了。</p>');
  }
  if (panel === 'ship') {
    h = head('公司的飞船', '卖出的算力就不能拿来研究了。飞船装完货会飞走，半分钟后回来。')
      + `<div class="sell">${[[.25, '卖四分之一'], [.5, '卖一半'], [1, '全卖掉']].map(([x, t]) => `<button data-a="sell" data-id="${x}">${t}<br><b data-sell="${x}"></b></button>`).join('')}</div>`
      + SHOP.map(s => { const n = s.have(sim), full = n >= s.max; return `<div class="row"><b>${s.name}${s.id === 'bot' && n ? `（已有 ${n}）` : ''}</b>${full ? '<span class="done">买齐了</span>' : buy('buy', s.id, s.cost(sim))}<small>${s.text}</small></div>`; }).join('');
  }
  if (panel === 'bots') {
    const n = { collect: 0, plant: 0, clear: 0 }; sim.bots.forEach(b => n[b.job]++);
    const why = { collect: ['朵花满了没人收', 6], plant: ['块空地等着种', 25], clear: ['块石头挡着路', 5] }, b = sim.backlog();
    h = head('小芽的分工', sim.bots.length ? '红字是现在堵住的地方，多派几台过去。' : '还没有小芽。把算力卖给飞船，就能买一台。')
      + (sim.bots.length ? Object.keys(JOBS).map(j => `<div class="row"><b><span class="dot" style="background:${JOBC[j]}"></span>${JOBS[j]}</b><span class="step"><button data-a="job" data-id="${j}" data-d="-1" ${n[j] ? '' : 'disabled'} aria-label="减少">−</button><span class="big">${n[j]}</span><button data-a="job" data-id="${j}" data-d="1" ${n[j] < sim.bots.length ? '' : 'disabled'} aria-label="增加">+</button></span><small class="${b[j] > why[j][1] * (1 + n[j]) ? 'alert' : ''}">${j === 'collect' && sim.done.pollen ? '花会自己交算力，不用收了' : b[j] + ' ' + why[j][0]}</small></div>`).join('') + '<p style="margin-top:8px">种花的小芽会留着大部分算力给你，不会花光。</p>' : '');
  }
  if (panel === 'menu') h = head('菜单') + `<p>${field ? 'WASD 走路，按住空格干身边的活，点土块走过去干。<br>拖动转视角，滚轮拉近拉远。</p><button class="plain" data-a="skip">跳过开头，直接到星球</button><p hidden>' : ''}WASD 走路，空格在脚下种，点地块走过去种。<br>拖动转视角，滚轮或双指拉远看整颗星球。<br>点花走过去收，数字键换手里的东西。</p><button class="plain" data-a="sound">声音：${sound ? '开' : '关'}</button><button class="plain" data-a="speed">试玩速度：${speed} 倍</button><button class="plain" data-a="reset">${resetT ? '再点一次，清空重来' : '重新开始'}</button>`;
  html(el, h);
  el.querySelectorAll('[data-cost]').forEach(b => { const have = b.dataset.a === 'buy' ? sim.money : sim.compute, c = +b.dataset.cost; b.disabled = have < c; b.firstChild.style.width = have < c ? have / c * 100 + '%' : '0'; });
  el.querySelectorAll('[data-sell]').forEach(b => { b.textContent = sim.ship.here ? '得 ' + num(sim.compute * b.dataset.sell) : Math.ceil(sim.ship.t) + ' 秒后回来'; b.parentNode.disabled = !sim.ship.here || sim.compute < 4; });
}
let resetT = null;
$('panel').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const { a, id, d } = b.dataset;
  if (a === 'close') return openPanel(null);
  if (a === 'research' && sim.research(id) && SPECIES[id]) setTool(id);
  if (a === 'sell') sim.sell(+id);
  if (a === 'buy') sim.buy(id);
  if (a === 'job') sim.setJob(id, +d);
  if (a === 'skip') return begin(skipped());
  if (a === 'sound') sound = !sound;
  if (a === 'speed') speed = speed === 1 ? 3 : 1;
  if (a === 'reset') { if (resetT) { clearTimeout(resetT); resetT = null; begin({ field: true }); return; } resetT = setTimeout(() => { resetT = null; drawPanel(); }, 3000); }
  drawPanel(); hud();
};
function hud() {
  if (field) { fieldHud(); return; }
  $('side').hidden = $('tray').hidden = $('pWrap').hidden = $('nR').hidden = $('cWrap').hidden = false;
  $('nC').textContent = num(sim.compute); $('nR').textContent = sim.income ? `每秒产 ${sim.income < 100 ? sim.income.toFixed(1) : num(sim.income)}` : '';
  $('mWrap').hidden = !(sim.money || sim.stat.sold); $('nM').textContent = num(sim.money);
  const pc = sim.covered / sim.total; $('nP').textContent = `种满 ${pc < 1 ? (pc * 100).toFixed(pc < .1 ? 1 : 0) : 100}%`; $('arc').setAttribute('stroke-dasharray', `${pc * 50.3} 60`);
  const g = GOALS[sim.goal]; $('goal').hidden = !g; if (g) $('goalT').textContent = g.text;
  html($('tray'), trayList().map(t => `<button data-t="${t}" class="${t === tool ? 'on' : ''}" title="${SPECIES[t] ? SPECIES[t].tip : ''}">${ICON[t]}<span>${SPECIES[t] ? SPECIES[t].name : t === 'dig' ? '铲子' : '插旗'}</span><small>${SPECIES[t] ? num(sim.cost(t)) : t === 'dig' ? '铲掉' : '指方向'}</small></button>`).join(''));
  const canLab = RESEARCH.some(r => !sim.done[r.id] && (!r.need || sim.done[r.need]) && sim.compute >= r.cost), canShop = SHOP.some(s => s.have(sim) < s.max && sim.money >= s.cost(sim));
  const items = [['lab', '研究', canLab], ...(sim.done.cool || sim.money ? [['ship', '飞船', canShop]] : []), ...(sim.bots.length ? [['bots', '小芽', false]] : []), ['menu', '菜单', false]];
  html($('side'), items.map(([p, t, dot]) => `<button data-p="${p}" class="${panel === p ? 'on' : ''}">${ICON[p]}${t}${dot ? '<i></i>' : ''}</button>`).join('') + (eye.free ? '<button data-p="back">回到<br>身边</button>' : ''));
}
let tipKey = '';
function hint() {
  if (field) { fieldHint(); return; }
  hover = playing && mouse && !ptr.size && !eye.look ? tileAt(mouse.x, mouse.y) : -1; const tip = $('tip');
  if (hover < 0) { tip.hidden = true; ring.visible = false; tipKey = ''; return; }
  const k = [hover, tool, sim.version, sim.compute >= (SPECIES[tool] ? sim.cost(tool) : 0)].join();
  if (k !== tipKey) {
    tipKey = k; const c = sim.can(hover, tool); ringAt(hover); ring.material.color.set(c.ok ? 0xffffff : c.same || c.open ? 0xffe27a : 0xff8a78);
    let t = c.ok ? c.label : c.why;
    if (c.ok && c.kind === 'plant') { const g = sim.gain(hover, tool); t += `<br><b class="${g < -.05 ? 'bad' : ''}">每秒 ${g < 0 ? '−' : '+'}${num2(Math.abs(g))}</b>` + (tool === 'cool' && g < .05 ? '，这里还不热' : ''); }
    tip.innerHTML = t;
  }
  ring.visible = true; tip.hidden = false; tip.style.transform = `translate(${Math.min(mouse.x + 18, innerWidth - 250)}px,${Math.min(mouse.y + 18, innerHeight - 70)}px)`;
}
const num2 = x => x < 100 ? x.toFixed(1) : num(x);
const floats = [];
function float(text, p) {
  if (floats.length > 9) return; const el = document.createElement('div'); el.className = 'float'; el.textContent = text; document.body.append(el); floats.push({ el, p, t: 0 });
}
function moveFloats(dt) {
  for (let k = floats.length - 1; k >= 0; k--) { const f = floats[k]; f.t += dt; if (f.t > 1) { f.el.remove(); floats.splice(k, 1); continue; } const s = screen(f.p); f.el.style.transform = `translate(${s.x - 14}px,${s.y - f.t * 46}px)`; f.el.style.opacity = s.front ? 1 - f.t * f.t : 0; }
}

// ---------- 事件反馈 ----------
let bag = 0, bagT = 0, giantLook = null;
function events() {
  for (const e of sim.ev.splice(0)) {
    if (e.t === 'plant') { burst(e.i, 5, e.x === 'cool' ? '#9fdcff' : e.x === 'melon' ? '#a9ea86' : '#ffc0c8', .7); beep('plant', 330 + Math.random() * 90, .12, 'triangle', .05, 1.6); }
    if (e.t === 'collect') { const near = P.ang(tiles[e.i].p, sim.hero.p) * R < 4; burst(e.i, near ? 3 : 2, '#ffe27a', .6, near); if (near) { bag += e.x; beep('col', 620 + Math.random() * 200, .09, 'sine', .04, 1.3); } }
    if (e.t === 'clear') { burst(e.i, 10, '#b7a9b0'); beep('clear', 150, .15, 'square', .03, .6); }
    if (e.t === 'dig') burst(e.i, 5, '#b07c66');
    if (e.t === 'thaw') { burst(e.i, 8, '#d5f3fb'); beep('thaw', 900, .2, 'sine', .04, .7); }
    if (e.t === 'no') toast(e.x);
    if (e.t === 'research') { tune('res', [523, 659, 784]); burst(LAB, 24, '#8ff0a8', 1.4); const r = RESEARCH.find(x => x.id === e.x); toast('研究好了：' + r.name); }
    if (e.t === 'sell') { tune('sell', [440, 660]); float('+' + num(e.x) + ' 钱', place[SHIP].at.clone().multiplyScalar(1.1)); }
    if (e.t === 'buy') { tune('buy', [392, 523]); burst(SHIP, 14, '#ffc93c'); if (e.x === 'bot') toast('新的小芽来了：' + JOBS[sim.bots[sim.bots.length - 1].job]); }
    if (e.t === 'giant') { tune('giant', [392, 523, 659, 784, 1047]); burst(e.i, 60, '#ffe27a', 2.4); toast('巨花醒了，所有花多产一半'); }
    if (e.t === 'goal') { $('goal').classList.remove('new'); void $('goal').offsetWidth; $('goal').classList.add('new'); }
    if (e.t === 'win') { tune('win', [392, 494, 587, 784, 988, 1175]); eye.zw = 1; eye.free = true; openPanel(null); setTimeout(ending, 2500); }
  }
}
function ending() {
  playing = false; $('hud').hidden = true; $('cover').hidden = false; $('cvT').textContent = '整颗星球都亮了';
  $('cvP').textContent = `用了 ${clock(sim.time)}，你和小芽种了 ${sim.stat.planted} 棵，一共收了 ${num(sim.stat.collected)} 算力。`;
  $('cvB').innerHTML = '<button id="b1">接着逛逛</button><button id="b2" class="alt">从头再来</button>'; $('b1').onclick = () => begin(sim.save()); $('b2').onclick = () => begin({ field: true });
}

// ---------- 开头那块地：画面和操作（规则在 field.js） ----------
const spotAt = O.spots.map((s, i) => { const up = V(s.p), base = place[O.PLOTS[s.plot]].q; return { up, at: up.clone().multiplyScalar(surf(s.p)), q: new T3.Quaternion().setFromUnitVectors(V(tiles[O.PLOTS[s.plot]].p), up).multiply(base).multiply(new T3.Quaternion().setFromAxisAngle(Y, i * 2.4)) }; });
const soilGeo = (() => {
  const clod = c => Array.from({ length: 5 }, (_, k) => [new T3.DodecahedronGeometry(1), c, M(Math.sin(k * 1.9) * .3, .06, Math.cos(k * 1.9) * .3, .2 - k * .02, .12, .17, k, k)]);
  const bed = (c, d) => [[ball, c, M(0, 0, 0, .62, .13, .62)], ...Array.from({ length: 7 }, (_, k) => [bead, d, M(Math.sin(k * .9) * .42, .08, Math.cos(k * .9) * .42, .15, .1, .15)])];
  return { raw: merge([[ball, '#96654f', M(0, -.03, 0, .6, .09, .6)], ...clod('#c39079'), [cone, '#9aa04e', M(.24, .16, -.2, .04, .34, .04, 0, 0, -.3)], [cone, '#9aa04e', M(.16, .14, -.26, .04, .28, .04, 0, 0, .2)]]), dry: merge(bed('#8a5a44', '#9c6a52')), wet: merge(bed('#5a3a33', '#6a463c')) };
})();
const cropGeo = {
  2: merge([[bead, '#ffe9a8', M(0, .15, 0, .07, .07, .07)], [bead, '#ffe9a8', M(.13, .13, .06, .05, .05, .05)]]),
  3: merge([[tube, '#6bbf5c', M(0, .2, 0, .03, .2, .03)], [bead, '#7fd36a', M(.1, .32, 0, .13, .04, .07, 0, 0, .4)], [bead, '#7fd36a', M(-.1, .32, 0, .13, .04, .07, 0, 0, -.4)]]),
  4: merge([[tube, '#8fae58', M(0, .3, 0, .035, .42, .035)], [bead, '#a5b862', M(.15, .3, 0, .18, .04, .09, 0, 0, -.45)], [bead, '#a5b862', M(-.15, .36, 0, .18, .04, .09, 0, 0, .45)], [ball, '#c9b27a', M(0, .54, 0, .08, .11, .08)]]),
  5: merge([[tube, '#4fa850', M(0, .38, 0, .04, .6, .04)], [bead, '#5fc05c', M(.18, .34, 0, .21, .045, .1, 0, 0, .4)], [bead, '#5fc05c', M(-.18, .42, 0, .21, .045, .1, 0, 0, -.4)], [ball, '#ff9aa6', M(0, .74, 0, .13, .18, .13)]]),
  6: merge([[flowerGeo[0], '#fff', M(0, .05, 0, 1.25)]].map(([g, , m]) => { const c = g.attributes.color, k = []; for (let i = 0; i < c.count; i++) k.push('#' + new T3.Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString()); let n = 0; return [g, '#fff', m, () => k[n++]]; })),
};
const patch = new T3.Group(); patch.visible = false; scene.add(patch);
const beadMat = { water: new T3.MeshBasicMaterial({ color: 0x6cc4ff }), harvest: new T3.MeshBasicMaterial({ color: 0xfff4a8 }) };
const crops = spotAt.map(o => {
  const g = new T3.Group(), soil = new T3.Mesh(soilGeo.raw, paintMat), plant = new T3.Mesh(cropGeo[2], paintMat), sign = new T3.Mesh(ball, beadMat.water);
  soil.receiveShadow = plant.castShadow = plant.receiveShadow = soil.castShadow = true; g.add(soil, plant, sign); g.position.copy(o.at); g.quaternion.copy(o.q); patch.add(g); return { g, soil, plant, sign, last: -1, t: 1 };
});
{ // 两块地之间的木板桥
  const a = V(tiles[O.PLOTS[0]].p), b = V(tiles[O.PLOTS[1]].p), up = a.clone().add(b).normalize(), z = b.clone().sub(a).addScaledVector(up, -b.clone().sub(a).dot(up)).normalize();
  const m = solid([-1, 0, 1].map(k => [box, k ? '#c08a55' : '#d09a63', M(k * .1, .012, 0, .092, .02, .34)])); m.position.copy(up).multiplyScalar(R + .045); m.quaternion.setFromRotationMatrix(new T3.Matrix4().makeBasis(new T3.Vector3().crossVectors(up, z), up, z)); patch.add(m);
}
const pal = new T3.Mesh(botGeo.collect, paintMat); pal.castShadow = true; pal.visible = false; scene.add(pal);
let sayT = 0, idle = 0, overSpot = -1, merged = false;
function openField(save) {
  field = new O.Field(save); patch.visible = pal.visible = true; patch.scale.setScalar(1); leave = 0; merged = false; idle = 0; pal.set = hero.set = 0; crops.forEach(c => { c.last = -1; c.g.scale.setScalar(.27); });
  eye.F = field.hero.p.slice(); const away = v.add(tiles[O.PLOTS[1]].p, tiles[START].p, -1); eye.T = v.norm(v.add(away, eye.F, -v.dot(away, eye.F))); eye.sunT = eye.T.slice();
  eye.s = .8; eye.sw = S0; eye.fz = 1; eye.z = .5; eye.zw = 0; eye.pitch = .72; $('line').textContent = ''; $('chips')._h = '';
}
function closeField() { field = null; leave = 0; patch.visible = pal.visible = false; $('talk').hidden = true; $('cap').style.opacity = 0; for (const k in hero.tools) hero.tools[k].visible = false; }
const landed = () => ({ fromField: { plots: O.PLOTS, compute: Math.min(40, Math.floor(field.compute)), time: field.time, hp: field.hero.p, bp: field.bot.p } });
function skipped() { const f = new O.Field(); return { fromField: { plots: O.PLOTS, compute: 0, time: 0, hp: f.hero.p, bp: f.bot.p } }; }
const nearJob = () => { let b = -1, d = .42; O.spots.forEach((s, i) => { if (!field.need(i)) return; const x = O.dist(field.hero.p, s.p); if (x < d) { d = x; b = i; } }); return b; };
function groundAt(x, y) { ray.setFromCamera(new T3.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); const h = ray.ray.intersectSphere(new T3.Sphere(new T3.Vector3(), R + .055), new T3.Vector3()); return h ? h.normalize().toArray() : null; }
function fieldClick(x, y) {
  const p = groundAt(x, y); if (!p || leave) return; const i = field.find(p);
  if (i >= 0 && field.need(i)) { field.order({ i }); beep('tap', 520, .05); return; }
  if (i >= 0 && !O.spots[i].plot) { toast({ 3: '正在发芽', 5: '快开了' }[field.s[i]] || ''); return; }
  if (field.allowed(p)) field.order({ p }); else toast('先把脚下这块地种好');
}
function fieldHint() {
  const tip = $('tip'); ring.visible = false; overSpot = -1; tip.hidden = true; if (!playing || leave || !mouse || ptr.size) return;
  const p = groundAt(mouse.x, mouse.y), i = p ? field.find(p) : -1; if (i < 0) return;
  const w = field.need(i); overSpot = i; tip.textContent = w ? O.WORK[w][0] : O.spots[i].plot ? '一整块荒地' : '在长了'; tip.hidden = false; tip.style.transform = `translate(${Math.min(mouse.x + 18, innerWidth - 120)}px,${mouse.y + 18}px)`;
}
function fieldMarks() {
  const add = (o, k) => marks.setMatrixAt(marks.count++, mm.compose(o.at, o.q, ms.setScalar(k)));
  for (const o of field.hero.q) if (o.i >= 0 && marks.count < 20) add(spotAt[o.i], .4); if (overSpot >= 0 && !leave) add(spotAt[overSpot], .44);
}
function fieldHud() {
  $('side').hidden = !!leave; html($('side'), `<button data-p="menu" class="${panel ? 'on' : ''}">${ICON.menu}菜单</button>`);
  $('tray').hidden = $('pWrap').hidden = $('nR').hidden = true; $('mWrap').hidden = true; $('cWrap').hidden = !field.harvested; $('nC').textContent = num(field.compute);
  const g = leave ? '' : field.goal(); $('goal').hidden = !g; $('goalT').textContent = g;
  const l = leave ? [] : field.lessons(); html($('chips'), field.canHand() && !leave ? '<button data-h="1">这块交给你</button>' : l.map(w => `<button data-w="${w}">教它${O.WORK[w][0]}<small>${field.price()} 算力</small></button>`).join(''));
}
$('chips').onclick = e => { const b = e.target.closest('button'); if (!b || !field) return; if (b.dataset.h) field.hand(); else field.teach(b.dataset.w); fieldHud(); canvas.focus({ preventScroll: true }); };
function fieldTick(dt) {
  const f = field, h = f.hero;
  for (const e of f.ev.splice(0)) {
    const o = e.i >= 0 ? spotAt[e.i] : null, near = e.who === 'hero';
    if (o && WORKFX[e.t]) WORKFX[e.t](o, near);
    if (e.t === 'say') { $('line').textContent = e.x; sayT = 4.2; beep('say', 740, .08, 'triangle', .04, 1.2); }
    if (e.t === 'learn') { tune('res', [523, 659, 784]); burstAt({ at: pal.position, up: V(f.bot.p), q: pal.quaternion }, 18, '#8ff0a8', 1.2, false, S0); }
    if (e.t === 'hand') tune('hand', [392, 523, 659]);
    if (e.t === 'done') { leave = .001; panel = null; $('panel').hidden = true; h.q.length = 0; h.walking = false; h.doing = null; tune('win', [392, 494, 587, 784]); }
  }
  if ((sayT -= dt) < 0) $('line').textContent = '';
  Object.assign(sim.hero, { p: h.p, f: h.f, walking: h.walking, act: h.act });
  for (const k in hero.tools) hero.tools[k].visible = k === h.doing;
  // 坑和苗
  crops.forEach((c, i) => {
    const s = f.s[i]; if (c.last !== s) { if (c.last >= 0) c.t = 0; c.last = s; c.soil.geometry = s === 0 ? soilGeo.raw : s === 3 || s === 5 || s === 6 ? soilGeo.wet : soilGeo.dry; c.plant.visible = s > 1; if (s > 1) c.plant.geometry = cropGeo[s]; }
    c.t = Math.min(1, c.t + dt * 2.5); c.plant.scale.setScalar(.4 + .6 * pop(c.t)); c.plant.rotation.z = s > 2 ? .05 * Math.sin(clockT * 1.8 + i) : 0;
    const w = f.need(i), show = !merged && (s === 4 || (s === 2 && w) || s === 6); c.sign.visible = !!show; if (show) { c.sign.material = s === 6 ? beadMat.harvest : beadMat.water; c.sign.position.y = (s === 6 ? 1.2 : s === 4 ? .95 : .5) + .06 * Math.sin(clockT * 3 + i); c.sign.scale.set(.1, s === 6 ? .1 : .13, .1); }
  });
  const b = f.bot, busy = !!b.doing; pose(pal, b.p, b.f, busy ? Math.abs(Math.sin(clockT * 13)) * .16 : b.walking ? Math.abs(Math.sin(clockT * 9)) * .05 : 0);
  // 提示箭头
  idle = h.q.length || h.walking ? 0 : idle + dt; let to = null; if (playing && !leave) { if (f.known() === 4 && !f.handed && !f.canHand()) to = spotAt[13]; else if (idle > .8 && !f.lessons().length) { const n = f.next(); if (n >= 0) to = spotAt[n]; } }
  fieldArrow = to;
  // 小芽头上的话和按钮
  const q = pal.position.clone().addScaledVector(V(b.p), 1.05 * eye.s), at = screen(q), half = Math.min(200, innerWidth / 2 - 12), chips = $('chips').childElementCount;
  $('talk').hidden = !playing || (leave > 2.5) || !($('line').textContent || chips);
  $('talk').style.transform = `translate(${clamp(at.x, chips ? half + 12 : 140, innerWidth - (chips ? half + 12 : 140))}px,${clamp(at.y, 190, innerHeight - 30)}px)`;
  if (leave) pullBack(dt);
}
let fieldArrow = null;
const DROPS = '#8fd6ff', WORKFX = {
  till: (o, near) => { burstAt(o, 5, '#a5715e', .8, false, S0); beep('till', 130 + Math.random() * 30, .1, 'square', near ? .03 : .012, .6); },
  sow: (o, near) => { burstAt(o, 3, '#ffe9a8', .5, false, S0); beep('sow', 420, .07, 'triangle', near ? .05 : .02, 1.3); },
  water: (o, near) => { burstAt(o, 9, DROPS, .8, false, S0); beep('water', 900, .16, 'sine', near ? .035 : .015, .6); },
  harvest: (o, near) => { burstAt(o, 5, '#ffe27a', .7, near, S0); beep('col', 640 + Math.random() * 200, .12, 'sine', near ? .06 : .025, 1.4); if (near) float('+4', o.at.clone().addScaledVector(o.up, .25)); },
};
// 一镜到底：从脚下这块地一直拉远到整颗星球，两块地缩成两格
function pullBack(dt) {
  const was = leave; leave += dt; const k = clamp((leave - 2.2) / 5, 0, 1), e = k * k * (3 - 2 * k);
  eye.s = Math.exp(lerp(Math.log(S0), 0, e)); eye.z = eye.zw = .72 * clamp((e - .45) / .55, 0, 1); eye.fz = lerp(eye.fz, 1, 1 - Math.exp(-dt * 2));
  if (leave > 4.9 && !merged) { merged = true; for (const i of O.PLOTS) { sim.grow(i, 'flower'); burst(i, 16, '#ffc0c8', 1); } sim.recalc(); tune('merge', [523, 784]); }
  if (merged) { for (const i of O.PLOTS) sim.age[i] = Math.min(1, sim.age[i] + dt * 1.2); crops.forEach(c => c.g.scale.multiplyScalar(Math.exp(-dt * 5))); }
  if (was < 5.6 && leave >= 5.6) { $('cap').textContent = '你种过的那一整块地，在这颗星球上只是一格。'; $('cap').style.opacity = 1; }
  if (was < 10.5 && leave >= 10.5) { // 接上星球玩法，镜头不断
    const save = landed(), z = eye.z, F = eye.F, T = eye.T; closeField(); sim = new P.Sim(save); seen = -1; eye.s = eye.sw = 1; eye.z = z; eye.zw = 0; eye.F = F; eye.T = T;
    bots.forEach(b => b.set = 0); $('tray')._h = $('side')._h = ''; hud(); store(); toast('接下来，一格一格地种满它');
  }
}

// ---------- 每一帧 ----------
let clockT = 0, uiT = 0, saveT = 0;
function tick(dt) {
  clockT += dt;
  if (playing && !leave) { walk(dt); for (let k = 0; k < speed; k++) (field || sim).step(dt); }
  if (field) fieldTick(dt); else events();
  if ((bagT += dt) > .35) { bagT = 0; if (bag >= 1) float('+' + num(bag), hero.position.clone().multiplyScalar(1.13)); bag = 0; }
  const h = sim.hero, sw = h.walking ? Math.sin(clockT * 13) : 0;
  pose(hero, h.p, h.f, Math.abs(sw) * .05); hero.a.rotation.x = sw * .7; hero.b.rotation.x = -sw * .7; hero.body.rotation.x = h.act > 0 ? .35 + .2 * Math.sin(clockT * 20) : 0; hero.body.scale.y = 1 + (h.walking ? 0 : .012 * Math.sin(clockT * 2.4));
  sim.bots.forEach((b, k) => {
    if (!bots[k]) { bots[k] = new T3.Mesh(botGeo[b.job], paintMat); bots[k].castShadow = true; scene.add(bots[k]); }
    bots[k].visible = true; bots[k].geometry = botGeo[b.job]; pose(bots[k], b.p, b.f, b.goal >= 0 && !b.walking ? Math.abs(Math.sin(clockT * 12)) * .12 : 0);
  });
  for (let k = sim.bots.length; k < bots.length; k++) bots[k].visible = false;
  const away = sim.ship.here ? 0 : Math.min(P.SHIP_AWAY - sim.ship.t, sim.ship.t) * 1.0, y = away * away * 1.6; ship.children[0].position.y = y; fire.position.y = y - .1; ship.visible = y < 60; fire.visible = !sim.ship.here; fire.scale.y = .8 + .3 * Math.sin(clockT * 40);
  giants.forEach((g, k) => {
    g.open = lerp(g.open, sim.awake[k] ? 1 : 0, 1 - Math.exp(-dt * 1.8)); g.mat.color.copy(g.grey).lerp(g.hue, g.open);
    const near = tiles[GIANTS[k]].nb.filter(j => sim.sp[j]).length / 6;
    g.leaf.forEach((l, i) => l.rotation.x = -lerp(1.42 - near * .3, .25, g.open) + (sim.awake[k] ? .05 * Math.sin(clockT * 1.6 + i) : 0)); g.core.scale.setScalar(.2 + .06 * Math.sin(clockT * 2) * (1 - g.open) + g.open * .3);
  });
  flag.visible = sim.flag >= 0; if (flag.visible) { flag.position.copy(place[sim.flag].at); flag.quaternion.copy(place[sim.flag].q); }
  const goal = GOALS[sim.goal], ai = playing && !field && goal && goal.at ? goal.at(sim) : -1; arrow.visible = ai >= 0;
  if (ai >= 0) { arrow.position.copy(place[ai].at).addScaledVector(place[ai].up, (sim.fixed[ai] === 'giant' ? 4.2 : sim.fixed[ai] ? 2.9 : 1.2) + .2 * Math.sin(clockT * 4)); arrow.quaternion.copy(place[ai].q); arrow.scale.setScalar(1); }
  if (field && fieldArrow) { arrow.visible = true; arrow.position.copy(fieldArrow.at).addScaledVector(fieldArrow.up, .2 + .03 * Math.sin(clockT * 4)); arrow.quaternion.copy(fieldArrow.q); arrow.scale.setScalar(.15); }
  marks.count = 0; if (field) fieldMarks(); else for (const o of h.q) marks.setMatrixAt(marks.count++, mm.compose(place[o.i].at, place[o.i].q, ms.setScalar(1))); marks.instanceMatrix.needsUpdate = true;
  plants(clockT); paintGround(dt); moveSparks(dt); camera(dt); cam.updateMatrixWorld(); hint(); moveFloats(dt);
  if ((uiT += dt) > .2) { uiT = 0; if (playing) { hud(); if (!field) drawPanel(); } }
  if (playing && (saveT += dt) > 8) { saveT = 0; store(); }
}
const state = () => field ? { ver: 1, field: field.save() } : sim.save();
function store() { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (e) {} }
addEventListener('pagehide', () => { if (playing) store(); });
// save 为空：直接从星球开始；{field} ：从开头那块地开始或接着种
function begin(save) {
  closeField(); const open = save && save.field;
  sim = new P.Sim(open ? null : save); seen = -1; tool = 'flower'; panel = null; $('panel').hidden = true; $('cover').hidden = true; $('hud').hidden = false; $('tray')._h = $('side')._h = '';
  playing = true; eye.zw = 0; eye.free = false; eye.look = null; eye.s = eye.sw = 1; eye.pitch = .72; hero.set = 0; if (open) openField(save.field === true ? null : save.field); bots.forEach(b => b.set = 0); 
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {}
  if (!save || save.field === true) setTimeout(() => toast(matchMedia('(pointer:coarse)').matches ? field ? '点地上的土块干活，拖动转视角' : '点地块种花，拖动转视角，双指拉远看整颗星球' : field ? '点地上的土块干活，或者 WASD 走过去按住空格' : '点地块种花，WASD 走路，拖动转视角，滚轮拉远'), 1400);
  hud(); store(); canvas.focus({ preventScroll: true });
}
function boot(data) {
  let save = data && data.sim; if (!save) try { save = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (save && (save.ver !== 1 || !(save.field || (save.sp && save.sp.length === tiles.length)))) save = null;
  if (data && data.sim && save) { begin(save); return; }
  if (save && !save.field) { sim = new P.Sim(save); seen = -1; }
  $('cvB').innerHTML = (save ? '<button id="b1">接着种</button>' : '') + `<button id="b2" ${save ? 'class="alt"' : ''}>${save ? '从头开始' : '开始种地'}</button><button id="b3" class="alt">跳过开头</button>`;
  if (save) $('b1').onclick = () => begin(save); $('b2').onclick = () => begin({ field: true }); $('b3').onclick = () => begin(skipped());
}
let last = performance.now(), auto = true;
function frame(now) { if (!auto) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; tick(dt); ren.render(scene, cam); }
window.PlanetView = { get sim() { return sim; }, get field() { return field; }, get leave() { return leave; }, eye, begin, tick, draw: () => ren.render(scene, cam), stop: () => { auto = false; }, openPanel, setTool, screen, place, high, spotAt };
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => playing ? { sim: state() } : {});
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
if (calm) eye.z = eye.zw;
requestAnimationFrame(frame);
}
