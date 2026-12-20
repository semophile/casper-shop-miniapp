// Движок фона: парящие предметы (сигареты, булавки) с физикой касаний, живой дым
// из тлеющих кончиков, свечение огонька и редкие искры. Всё в одном WebGL-холсте,
// без единого обновления React-состояния.
import type { AssetKind, LayerName, ParallaxConfig, SlotConfig } from './config';

export interface ScrollSource { y: number; epoch: number }

export interface EngineOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  onHit?: () => void;
}

// ---------- шум ----------

function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440670441);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w) * 2 - 1;
}
function potential(x: number, y: number, t: number) {
  return noise3(x, y, t) + 0.5 * noise3(x * 2.13 + 5.2, y * 2.13 + 1.3, t * 1.31);
}
/** вихревое (бездивергентное) поле — дым закручивается, а не «расползается» */
function curl(x: number, y: number, t: number, out: Float32Array) {
  const e = 0.35;
  out[0] = (potential(x, y + e, t) - potential(x, y - e, t)) / (2 * e);
  out[1] = -(potential(x + e, y, t) - potential(x - e, y, t)) / (2 * e);
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = () => Math.random();

// ---------- шейдеры ----------

const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const OBJ_VS = `
attribute vec2 a_uv;
uniform vec2 u_res, u_center, u_size;
uniform float u_rot, u_flip, u_yaw;
varying vec2 v_uv;
void main() {
  vec2 p = (a_uv - 0.5) * u_size;
  p.x *= cos(u_yaw) * u_flip;
  p.y *= 1.0 + 0.06 * sin(u_yaw) * (a_uv.x - 0.5) * 2.0;
  float c = cos(u_rot), s = sin(u_rot);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + u_center;
  gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0);
  v_uv = a_uv;
}`;
const OBJ_FS = HEAD + `
uniform sampler2D u_tex;
uniform float u_opacity, u_tint, u_bias;
varying vec2 v_uv;
void main() {
  vec4 c = texture2D(u_tex, v_uv, u_bias);
  c.rgb *= u_tint;
  gl_FragColor = c * u_opacity;
}`;

const SMOKE_VS = `
attribute vec2 a_pos;
attribute vec3 a_d; // радиус (css px), прозрачность, зерно
uniform vec2 u_res;
uniform float u_dpr, u_maxPt;
varying vec2 v_d;
void main() {
  gl_Position = vec4(a_pos.x / u_res.x * 2.0 - 1.0, 1.0 - a_pos.y / u_res.y * 2.0, 0.0, 1.0);
  gl_PointSize = min(u_maxPt, a_d.x * 2.0 * u_dpr);
  v_d = a_d.yz;
}`;
const SMOKE_FS = HEAD + `
uniform sampler2D u_noise;
varying vec2 v_d;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float g = (exp(-r2 * 3.0) - 0.0498) / 0.9502;          // мягкий гауссов край
  float n = texture2D(u_noise, gl_PointCoord * 0.45 + vec2(v_d.y, fract(v_d.y * 7.31))).r;
  float a = g * (0.45 + 1.1 * (n - 0.5) + 0.1) * v_d.x;
  gl_FragColor = vec4(vec3(0.86, 0.85, 0.84) * a, a);
}`;

const GLOW_VS = `
attribute vec2 a_pos;
attribute vec2 a_uv;
attribute vec4 a_col;
uniform vec2 u_res;
varying vec2 v_uv;
varying vec4 v_col;
void main() {
  gl_Position = vec4(a_pos.x / u_res.x * 2.0 - 1.0, 1.0 - a_pos.y / u_res.y * 2.0, 0.0, 1.0);
  v_uv = a_uv; v_col = a_col;
}`;
const GLOW_FS = HEAD + `
varying vec2 v_uv;
varying vec4 v_col;
void main() {
  float r2 = dot(v_uv, v_uv);
  float a = exp(-r2 * 4.5) * (1.0 - smoothstep(0.7, 1.0, r2));
  gl_FragColor = vec4(v_col.rgb * a * v_col.a, 0.0);
}`;

// ---------- данные ----------

interface Obj {
  slot: SlotConfig;
  phase: number;
  tspeed: number;
  aspect: number;
  // физика (смещение от «дома» в пикселях экрана)
  ox: number; oy: number; vx: number; vy: number; ang: number; w: number;
  // вычислено в кадре
  cx: number; cy: number; rot: number; sw: number; sh: number; yaw: number; visible: boolean;
  lastHomeY: number;
  emX: number; emY: number; emVX: number; emVY: number; hasEm: boolean; emPrimed: boolean;
  ribbons: Ribbon[];
  emitAcc: number;
  sparkAcc: number;
}

interface Ribbon {
  x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; age: Float32Array; brk: Uint8Array;
  start: number; count: number; cap: number; seed: number; side: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; layer: LayerName }

interface Pointer { x: number; y: number; vx: number; vy: number; t: number; active: boolean }

const LAYERS: LayerName[] = ['far', 'mid', 'near'];

function makeRibbon(cap: number, side: number): Ribbon {
  return {
    x: new Float32Array(cap), y: new Float32Array(cap), vx: new Float32Array(cap), vy: new Float32Array(cap),
    age: new Float32Array(cap), brk: new Uint8Array(cap), start: 0, count: 0, cap, seed: rnd(), side,
  };
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
}

const pot = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

export class ParallaxEngine {
  private canvas: HTMLCanvasElement;
  private cfg: ParallaxConfig;
  private scroll: ScrollSource;
  private opts: EngineOptions;
  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private progs: { obj?: WebGLProgram; smoke?: WebGLProgram; glow?: WebGLProgram } = {};
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private attr: Record<string, number> = {};
  private quad: WebGLBuffer | null = null;
  private smokeBuf: WebGLBuffer | null = null;
  private glowBuf: WebGLBuffer | null = null;
  private smokeData = new Float32Array(5 * 12000);
  private maxPoint = 64;
  private noiseTex: WebGLTexture | null = null;

  // мягкий тайлящийся шум для фактуры дыма (считаем один раз)
  private makeNoiseTexture(gl: WebGLRenderingContext) {
    const N = 128;
    const px = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0, amp = 0.55, fq = 4;
      for (let o = 0; o < 4; o++) {
        // периодический шум: координаты по модулю частоты — текстура без швов
        const fx = (x / N) * fq, fy = (y / N) * fq;
        const xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi;
        const hh = (a: number, b: number) => hash3(((a % fq) + fq) % fq, ((b % fq) + fq) % fq, o * 17);
        const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
        const val = (hh(xi, yi) * (1 - ux) + hh(xi + 1, yi) * ux) * (1 - uy) + (hh(xi, yi + 1) * (1 - ux) + hh(xi + 1, yi + 1) * ux) * uy;
        v += val * amp; amp *= 0.5; fq *= 2;
      }
      const b = Math.max(0, Math.min(255, Math.round(v * 255 / 1.03)));
      const i = (y * N + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = b; px[i + 3] = 255;
    }
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return t;
  }
  private glowData = new Float32Array(8 * 6 * 64);
  private textures = new Map<AssetKind, WebGLTexture>();
  private images = new Map<AssetKind, HTMLImageElement>();
  private objs: Obj[] = [];
  private sparks: Spark[] = [];
  private pointers = new Map<string, Pointer>();
  private raf = 0;
  private running = false;
  private destroyed = false;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private time = 0;
  private last = 0;
  private lastY = 0;
  private lastEpoch = -1;
  private vel = 0;
  private wind = 0;
  private windV = 0;
  private drift = 0;
  private driftV = 0;
  private lastHit = 0;
  private frameEma = 1 / 60;
  private slowFrames = 0;
  private degraded = false;
  private tmp = new Float32Array(2);
  private onLost = (e: Event) => { e.preventDefault(); this.stop(); };
  private onRestored = () => { this.initGL(); for (const k of this.images.keys()) this.upload(k); this.start(); };

  constructor(canvas: HTMLCanvasElement, cfg: ParallaxConfig, scroll: ScrollSource, opts: EngineOptions) {
    this.canvas = canvas;
    this.cfg = cfg;
    this.scroll = scroll;
    this.opts = opts;
    const S = cfg.smoke;
    const ribbons = opts.lowPower ? 1 : S.ribbons;
    const rate = opts.lowPower ? S.rate * 0.7 : S.rate;
    const cap = Math.ceil(rate * S.life) + 8;
    const slots = opts.lowPower ? cfg.slots.filter((s) => s.layer !== 'far') : cfg.slots;
    this.objs = slots.map((slot, i) => {
      const smokes = !!cfg.assets[slot.kind].emitter && !opts.reducedMotion;
      return {
        slot, phase: (i * 2.399) % (Math.PI * 2), tspeed: 0.8 + ((i * 0.37) % 0.45), aspect: 1,
        ox: 0, oy: 0, vx: 0, vy: 0, ang: 0, w: 0,
        cx: 0, cy: 0, rot: 0, sw: 0, sh: 0, yaw: 0, visible: false, lastHomeY: NaN,
        emX: 0, emY: 0, emVX: 0, emVY: 0, hasEm: smokes, emPrimed: false,
        ribbons: smokes ? Array.from({ length: slot.layer === 'near' ? ribbons : 1 }, (_, r) => makeRibbon(cap, r === 0 ? -1 : 1)) : [],
        emitAcc: 0, sparkAcc: rnd(),
      };
    });
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.initGL();
  }

  // ---------- GL ----------

  private initGL() {
    const gl = this.canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power',
    }) as WebGLRenderingContext | null;
    if (!gl) { this.ctx2d = this.canvas.getContext('2d'); return; }
    this.gl = gl;
    const compile = (vs: string, fs: string) => {
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
        return s;
      };
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
      return p;
    };
    this.progs.obj = compile(OBJ_VS, OBJ_FS);
    this.progs.smoke = compile(SMOKE_VS, SMOKE_FS);
    this.progs.glow = compile(GLOW_VS, GLOW_FS);
    const U = (p: WebGLProgram, pre: string, names: string[]) => names.forEach((n) => { this.loc[pre + n] = gl.getUniformLocation(p, n); });
    U(this.progs.obj, 'o.', ['u_res', 'u_center', 'u_size', 'u_rot', 'u_flip', 'u_yaw', 'u_tex', 'u_opacity', 'u_tint', 'u_bias']);
    U(this.progs.smoke, 's.', ['u_res', 'u_dpr', 'u_maxPt', 'u_noise']);
    this.noiseTex = this.makeNoiseTexture(gl);
    this.maxPoint = Math.max(16, (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1] || 64);
    U(this.progs.glow, 'g.', ['u_res']);
    this.attr['o.uv'] = gl.getAttribLocation(this.progs.obj, 'a_uv');
    this.attr['s.pos'] = gl.getAttribLocation(this.progs.smoke, 'a_pos');
    this.attr['s.data'] = gl.getAttribLocation(this.progs.smoke, 'a_d');
    this.attr['g.pos'] = gl.getAttribLocation(this.progs.glow, 'a_pos');
    this.attr['g.uv'] = gl.getAttribLocation(this.progs.glow, 'a_uv');
    this.attr['g.col'] = gl.getAttribLocation(this.progs.glow, 'a_col');
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.smokeBuf = gl.createBuffer();
    this.glowBuf = gl.createBuffer();
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
  }

  async load() {
    await Promise.all((Object.keys(this.cfg.assets) as AssetKind[]).map(async (k) => {
      try {
        const img = await loadImg(this.cfg.assets[k].src);
        if (this.destroyed) return;
        this.images.set(k, img);
        for (const o of this.objs) if (o.slot.kind === k) o.aspect = img.naturalWidth / img.naturalHeight;
        this.upload(k);
      } catch { /* без этой картинки */ }
    }));
  }

  private upload(kind: AssetKind) {
    const gl = this.gl;
    const img = this.images.get(kind);
    if (!gl || !img) return;
    const cap = this.opts.lowPower ? 512 : 1024;
    const pw = Math.min(cap, pot(img.naturalWidth)), ph = Math.min(cap, pot(img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    const cx = c.getContext('2d')!;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(img, 0, 0, pw, ph);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const old = this.textures.get(kind);
    if (old) gl.deleteTexture(old);
    this.textures.set(kind, tex);
  }

  resize(cssW: number, cssH: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.lowPower ? this.cfg.lowPowerDpr : this.cfg.maxDpr);
    this.w = cssW; this.h = cssH; this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  // ---------- касания ----------

  pointer(id: string, x: number, y: number, phase: 'down' | 'move' | 'up') {
    const now = performance.now();
    let p = this.pointers.get(id);
    if (phase === 'up') { if (p) p.active = false; return; }
    if (!p || phase === 'down') {
      p = { x, y, vx: 0, vy: 0, t: now, active: true };
      this.pointers.set(id, p);
      return;
    }
    const dt = Math.max(8, now - p.t) / 1000;
    const k = 0.55;
    p.vx = p.vx * (1 - k) + ((x - p.x) / dt) * k;
    p.vy = p.vy * (1 - k) + ((y - p.y) / dt) * k;
    p.x = x; p.y = y; p.t = now; p.active = true;
  }

  // ---------- цикл ----------

  start() {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000));
      this.last = t;
      this.govern(dt);
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  private govern(dt: number) {
    if (this.degraded) return;
    this.frameEma += (dt - this.frameEma) * 0.08;
    // ~1.5 с подряд хуже 45 кадров/с → облегчённый режим (один раз и навсегда для сессии)
    this.slowFrames = this.frameEma > 1 / 45 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 90) {
      this.degraded = true;
      this.opts = { ...this.opts, lowPower: true };
      for (const o of this.objs) {
        if (o.slot.layer === 'far') { o.hasEm = false; o.ribbons = []; }
        else if (o.ribbons.length > 1) o.ribbons = o.ribbons.slice(0, 1);
      }
      this.resize(this.w, this.h);
    }
  }
  setVisible(v: boolean) { if (v) this.start(); else this.stop(); }

  private step(dt: number) {
    const { wind: W, drift: D } = this.cfg;
    const y = this.scroll.y;
    if (this.scroll.epoch !== this.lastEpoch) { this.lastEpoch = this.scroll.epoch; this.lastY = y; for (const o of this.objs) o.lastHomeY = NaN; }
    const dy = y - this.lastY;
    const raw = dy / dt;
    this.lastY = y;
    this.vel += (Math.max(-5000, Math.min(5000, raw)) - this.vel) * (1 - Math.exp(-dt / 0.07));
    const reduced = this.opts.reducedMotion;
    if (!reduced) this.time += dt;
    const wT = Math.max(-W.max, Math.min(W.max, this.vel * W.gain));
    this.windV += ((wT - this.wind) * W.stiffness - this.windV * W.damping) * dt;
    this.wind += this.windV * dt;
    const dT = Math.max(-D.max, Math.min(D.max, -this.vel * D.gain));
    this.driftV += ((dT - this.drift) * D.stiffness - this.driftV * D.damping) * dt;
    this.drift += this.driftV * dt;

    // указатели: затухание скорости, удаление отпущенных
    const now = performance.now();
    for (const [id, p] of this.pointers) {
      if (now - p.t > 60) { p.vx *= Math.exp(-dt * 10); p.vy *= Math.exp(-dt * 10); }
      if (!p.active && now - p.t > 120) this.pointers.delete(id);
    }

    for (const o of this.objs) this.updateObject(o, dt, dy);
    this.updateSparks(dt);
    if (this.gl) this.drawGL(); else if (this.ctx2d) this.draw2D();
  }

  private updateObject(o: Obj, dt: number, scrollDy: number) {
    const L = this.cfg.layers[o.slot.layer];
    const T = this.cfg.touch;
    const A = this.cfg.assets[o.slot.kind];
    const U = Math.min(this.w, 520);
    const t = this.time * o.tspeed;
    const long = o.slot.size * U;
    o.sw = o.aspect >= 1 ? long : long * o.aspect;
    o.sh = o.aspect >= 1 ? long / o.aspect : long;

    // «дом» — параллакс + автономное парение
    const P = Math.max(L.period * this.h, this.h + long * 1.1 + 60);
    const base = o.slot.y * P - this.scroll.y * L.speed + this.drift * L.reaction;
    const m = ((base % P) + P) % P;
    let hy = m + this.h / 2 - P / 2;
    let hx = o.slot.x * this.w;
    const a = L.amplitude;
    hy += U * 0.02 * a * Math.sin(t * 0.21 + o.phase);
    hx += U * 0.018 * a * Math.sin(t * 0.16 + o.phase * 1.9);
    const wrapped = !Number.isNaN(o.lastHomeY) && Math.abs(hy - o.lastHomeY) > this.h * 0.5;
    const layerShift = Number.isNaN(o.lastHomeY) || wrapped ? 0 : -scrollDy * L.speed;
    o.lastHomeY = hy;

    // физика пальца
    const ca = Math.cos(o.rot), sa = Math.sin(o.rot);
    if (this.pointers.size) {
      const isPin = o.slot.kind === 'pin';
      const axAng = isPin ? -Math.PI / 4 * (o.slot.flip ? -1 : 1) : 0;
      const dirX = Math.cos(o.rot + axAng), dirY = Math.sin(o.rot + axAng);
      const half = isPin ? o.sw * 0.56 : o.sw * 0.5;
      const rad = isPin ? o.sw * 0.12 : o.sh * 0.5;
      for (const p of this.pointers.values()) {
        if (!p.active) continue;
        const px = p.x - o.cx, py = p.y - o.cy;
        const tProj = Math.max(-half, Math.min(half, px * dirX + py * dirY));
        const qx = dirX * tProj, qy = dirY * tProj; // точка контакта относительно центра
        let nx = px - qx, ny = py - qy;
        const dist = Math.hypot(nx, ny);
        const R = T.radius;
        const gap = dist - rad;
        if (gap > R) continue;
        const f0 = 1 - Math.max(0, gap) / R;
        const f = f0 * f0;
        nx /= dist || 1; ny /= dist || 1;
        // скорость предмета в точке контакта
        const cvx = o.vx - o.w * qy, cvy = o.vy + o.w * qx;
        const rvx = p.vx - cvx, rvy = p.vy - cvy;
        // увлечение движением пальца + мягкое отталкивание
        let ax = rvx * T.push * f * 7 / A.mass - nx * T.repel * f / A.mass;
        let ay = rvy * T.push * f * 7 / A.mass - ny * T.repel * f / A.mass;
        const amag = Math.hypot(ax, ay);
        if (amag > 9000) { ax *= 9000 / amag; ay *= 9000 / amag; }
        o.vx += ax * dt; o.vy += ay * dt;
        // момент: удар по концу — закручивает
        const torque = qx * ay - qy * ax;
        o.w += torque * T.spin * dt / (half * half * 0.45 + 900);
        if (f > 0.35 && Math.hypot(rvx, rvy) > 700 && performance.now() - this.lastHit > 260) {
          this.lastHit = performance.now();
          this.opts.onHit?.();
        }
      }
    }
    // пружина к «дому», сопротивление среды
    const k = T.homeSpring * T.homeSpring;
    o.vx += (-o.ox * k - o.vx * T.drag) * dt;
    o.vy += (-o.oy * k - o.vy * T.drag) * dt;
    const vmax = 2600;
    const vm = Math.hypot(o.vx, o.vy);
    if (vm > vmax) { o.vx *= vmax / vm; o.vy *= vmax / vm; }
    o.w = Math.max(-9, Math.min(9, o.w)) * Math.exp(-T.angularDrag * dt);
    o.ox += o.vx * dt; o.oy += o.vy * dt;
    o.ang += o.w * dt;

    const wind = this.wind * L.reaction;
    o.cx = hx + o.ox;
    o.cy = hy + o.oy;
    o.rot = (o.slot.rot * Math.PI) / 180 + o.ang + 0.05 * a * Math.sin(t * 0.17 + o.phase) + wind * 0.06;
    o.yaw = (o.slot.kind === 'pin' ? 0.5 : 0.22) * a * Math.sin(t * 0.19 + o.phase * 1.3) + wind * 0.2;
    const reach = Math.max(o.sw, o.sh) * 0.6 + 140;
    o.visible = o.cx > -reach && o.cx < this.w + reach && o.cy > -reach && o.cy < this.h + reach;

    // дым
    if (!o.hasEm || !A.emitter) return;
    const fl = o.slot.flip ? -1 : 1;
    const lx = (A.emitter[0] - 0.5) * o.sw * fl * Math.cos(o.yaw), ly = (A.emitter[1] - 0.5) * o.sh;
    const ex = o.cx + lx * ca - ly * sa, ey = o.cy + lx * sa + ly * ca;
    const jump = !o.emPrimed || wrapped || Math.hypot(ex - o.emX, ey - o.emY) > 90;
    o.emVX = jump ? 0 : (ex - o.emX) / dt;
    o.emVY = jump ? 0 : (ey - o.emY - layerShift) / dt;
    o.emX = ex; o.emY = ey; o.emPrimed = true;
    this.updateSmoke(o, dt, layerShift, jump, L.smoke);
  }

  private updateSmoke(o: Obj, dt: number, layerShift: number, jump: boolean, density: number) {
    const S = this.cfg.smoke;
    const rate = (this.opts.lowPower ? S.rate * 0.7 : S.rate);
    const tt = this.time * 0.17;
    const sc = 0.0058;
    const c = this.tmp;
    o.emitAcc += dt * rate;
    const emitN = Math.min(4, Math.floor(o.emitAcc));
    o.emitAcc -= emitN;
    for (const r of o.ribbons) {
      // старение и удаление
      while (r.count && r.age[r.start] + dt > S.life) { r.start = (r.start + 1) % r.cap; r.count--; }
      for (let j = 0; j < r.count; j++) {
        const i = (r.start + j) % r.cap;
        const age = (r.age[i] += dt);
        curl(r.x[i] * sc + r.seed * 9, r.y[i] * sc, tt + r.seed * 3, c);
        // ламинарная струйка у огонька → завихрения дальше
        const turb = S.turbulence * smooth(0.35, 1.6, age) * (0.6 + 0.4 * density);
        r.vx[i] += c[0] * turb * dt + r.side * 0.8 * dt;
        r.vy[i] += c[1] * turb * dt - S.buoyancy * dt * (1 - 0.55 * age / S.life);
        // палец: дым тянется за движением и закручивается
        for (const p of this.pointers.values()) {
          const dx = r.x[i] - p.x, dy = r.y[i] - p.y;
          const d2 = dx * dx + dy * dy;
          const R = 95;
          if (d2 > R * R) continue;
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / R) * (1 - d / R);
          const pv = Math.hypot(p.vx, p.vy);
          r.vx[i] += ((p.vx * 0.85 - r.vx[i]) * 5.5 * f + (-dy / d) * pv * 0.9 * f) * dt;
          r.vy[i] += ((p.vy * 0.85 - r.vy[i]) * 5.5 * f + (dx / d) * pv * 0.9 * f) * dt;
          if (p.active && pv < 30) { r.vx[i] += (dx / d) * 160 * f * dt; r.vy[i] += (dy / d) * 160 * f * dt; }
        }
        const damp = Math.exp(-1.05 * dt);
        r.vx[i] *= damp; r.vy[i] *= damp;
        // дым живёт в слое предмета, но легче него — немного отстаёт при прокрутке
        const lag = 0.32 * smooth(0, 0.5, age);
        r.x[i] += r.vx[i] * dt;
        r.y[i] += r.vy[i] * dt + layerShift * (1 - lag);
      }
      // новые точки у огонька
      for (let e = 0; e < emitN; e++) {
        if (r.count >= r.cap) { r.start = (r.start + 1) % r.cap; r.count--; }
        const i = (r.start + r.count) % r.cap;
        const k = (e + 1) / emitN;
        r.x[i] = o.emX - o.emVX * dt * (1 - k) + (rnd() - 0.5) * 0.3;
        r.y[i] = o.emY - o.emVY * dt * (1 - k);
        // столбик дыма слегка «гуляет» от конвекции
        r.vx[i] = o.emVX * 0.3 + Math.sin(this.time * 1.3 + r.seed * 20) * 5 + Math.sin(this.time * 3.1 + r.seed * 7) * 2 + (rnd() - 0.5) * 1.5;
        r.vy[i] = o.emVY * 0.3 - 20 - rnd() * 3;
        r.age[i] = 0;
        r.brk[i] = jump && e === 0 ? 1 : 0;
        r.count++;
      }
    }
    // искры — редко
    if (!this.opts.lowPower) {
      o.sparkAcc += dt * 0.45 * density;
      if (o.sparkAcc >= 1 && this.sparks.length < 40) {
        o.sparkAcc = -rnd() * 1.5;
        this.sparks.push({
          x: o.emX, y: o.emY, vx: (rnd() - 0.5) * 40 + o.emVX * 0.3, vy: -30 - rnd() * 50 + o.emVY * 0.3,
          age: 0, life: 0.7 + rnd() * 0.9, size: 1.6 + rnd() * 1.8, layer: o.slot.layer,
        });
      }
    }
  }

  private updateSparks(dt: number) {
    const c = this.tmp;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age > s.life) { this.sparks.splice(i, 1); continue; }
      curl(s.x * 0.01, s.y * 0.01, this.time * 0.3, c);
      s.vx += c[0] * 60 * dt; s.vy += c[1] * 60 * dt - 20 * dt;
      for (const p of this.pointers.values()) {
        const dx = s.x - p.x, dy = s.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 < 90 * 90) { const f = 1 - Math.sqrt(d2) / 90; s.vx += (p.vx - s.vx) * 4 * f * dt; s.vy += (p.vy - s.vy) * 4 * f * dt; }
      }
      s.vx *= Math.exp(-1.2 * dt); s.vy *= Math.exp(-1.2 * dt);
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
  }

  // ---------- отрисовка ----------

  private drawGL() {
    const gl = this.gl!;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const layer of LAYERS) {
      this.drawObjects(layer);
      this.drawSmoke(layer);
      this.drawGlow(layer);
    }
  }

  private drawObjects(layer: LayerName) {
    const gl = this.gl!;
    const p = this.progs.obj;
    if (!p) return;
    const L = this.cfg.layers[layer];
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(this.loc['o.u_res'], this.w, this.h);
    gl.uniform1i(this.loc['o.u_tex'], 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const au = this.attr['o.uv'];
    gl.enableVertexAttribArray(au);
    gl.vertexAttribPointer(au, 2, gl.FLOAT, false, 0, 0);
    for (const o of this.objs) {
      if (o.slot.layer !== layer || !o.visible) continue;
      const tex = this.textures.get(o.slot.kind);
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(this.loc['o.u_center'], o.cx, o.cy);
      gl.uniform2f(this.loc['o.u_size'], o.sw, o.sh);
      gl.uniform1f(this.loc['o.u_rot'], o.rot);
      gl.uniform1f(this.loc['o.u_flip'], o.slot.flip ? -1 : 1);
      gl.uniform1f(this.loc['o.u_yaw'], o.yaw);
      gl.uniform1f(this.loc['o.u_opacity'], o.slot.opacity);
      gl.uniform1f(this.loc['o.u_tint'], L.tint);
      gl.uniform1f(this.loc['o.u_bias'], L.blur);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disableVertexAttribArray(au);
  }

  private drawSmoke(layer: LayerName) {
    const gl = this.gl!;
    const p = this.progs.smoke;
    if (!p) return;
    const S = this.cfg.smoke;
    const L = this.cfg.layers[layer];
    const d = this.smokeData;
    const STRIDE = 5;
    const maxV = Math.floor(d.length / STRIDE) - 1;
    let n = 0;
    const blob = (x: number, y: number, r: number, a: number, seed: number) => {
      if (n >= maxV || a < 0.004) return;
      const o = n * STRIDE;
      d[o] = x; d[o + 1] = y; d[o + 2] = r; d[o + 3] = a; d[o + 4] = seed;
      n++;
    };
    const scaleW = 0.55 + 0.45 * L.tint;
    for (const o of this.objs) {
      if (o.slot.layer !== layer || !o.ribbons.length) continue;
      const base = S.alpha * L.smoke * (o.slot.opacity / 0.85);
      const sScale = Math.max(0.45, Math.min(1.2, o.sh / 22));
      for (const r of o.ribbons) {
        let px = 0, py = 0, has = false;
        for (let j = 0; j < r.count; j++) {
          const i = (r.start + j) % r.cap;
          const age = r.age[i];
          const life = age / S.life;
          const rad = (S.widthStart + age * S.widthGrow) * scaleW * sScale * 0.6 + 0.9;
          // «масса» дыма на отрезке распределяется по площади клуба
          const fade = Math.min(1, life / 0.03) * (1 - smooth(0.45, 1, life)) / (1 + life * 1.2);
          const x = r.x[i], y = r.y[i];
          if (has && !r.brk[i]) {
            const seg = Math.hypot(x - px, y - py);
            // если клубы разошлись — досыпаем промежуточные, чтобы струя не была пунктиром
            const steps = Math.min(8, Math.floor(seg / (rad * 0.65)));
            const a = Math.min(0.4, base * Math.max(0.6, seg / (steps + 1)) / rad) * fade;
            for (let k = 1; k <= steps; k++) {
              const t = k / (steps + 1);
              blob(px + (x - px) * t, py + (y - py) * t, rad, a, (r.seed + j * 0.013 + k * 0.003) % 1);
            }
            blob(x, y, rad, a, (r.seed + j * 0.013) % 1);
          } else {
            blob(x, y, rad, Math.min(0.3, base * 0.6 / rad) * fade, r.seed);
          }
          px = x; py = y; has = true;
        }
      }
    }
    if (!n) return;
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(this.loc['s.u_res'], this.w, this.h);
    gl.uniform1f(this.loc['s.u_dpr'], this.dpr);
    gl.uniform1f(this.loc['s.u_maxPt'], this.maxPoint);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    gl.uniform1i(this.loc['s.u_noise'], 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.smokeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * STRIDE), gl.DYNAMIC_DRAW);
    const ap = this.attr['s.pos'], ad = this.attr['s.data'];
    gl.enableVertexAttribArray(ap);
    gl.enableVertexAttribArray(ad);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, STRIDE * 4, 0);
    gl.vertexAttribPointer(ad, 3, gl.FLOAT, false, STRIDE * 4, 8);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disableVertexAttribArray(ap);
    gl.disableVertexAttribArray(ad);
  }

  private drawGlow(layer: LayerName) {
    const gl = this.gl!;
    const p = this.progs.glow;
    if (!p) return;
    const d = this.glowData;
    let q = 0;
    const maxQ = d.length / 48;
    const quad = (x: number, y: number, r: number, cr: number, cg: number, cb: number, ca: number) => {
      if (q >= maxQ) return;
      const corners = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]];
      let o = q * 48;
      for (const [u, v] of corners) {
        d[o++] = x + u * r; d[o++] = y + v * r; d[o++] = u; d[o++] = v;
        d[o++] = cr; d[o++] = cg; d[o++] = cb; d[o++] = ca;
      }
      q++;
    };
    const L = this.cfg.layers[layer];
    for (const o of this.objs) {
      if (o.slot.layer !== layer || !o.visible) continue;
      const A = this.cfg.assets[o.slot.kind];
      if (!A.ember) continue;
      const fl = o.slot.flip ? -1 : 1;
      const lx = (A.ember[0] - 0.5) * o.sw * fl * Math.cos(o.yaw), ly = (A.ember[1] - 0.5) * o.sh;
      const ca = Math.cos(o.rot), sa = Math.sin(o.rot);
      const ex = o.cx + lx * ca - ly * sa, ey = o.cy + lx * sa + ly * ca;
      const flick = 0.72 + 0.28 * (noise3(this.time * 4.2, o.phase * 10, 0.5) * 0.5 + 0.5);
      const k = o.slot.opacity * L.tint * flick;
      quad(ex, ey, o.sh * 2.4, 1.0, 0.42, 0.12, 0.55 * k);
      quad(ex, ey, o.sh * 0.9, 1.0, 0.62, 0.25, 0.7 * k);
    }
    for (const s of this.sparks) {
      if (s.layer !== layer) continue;
      const life = s.age / s.life;
      const a = (1 - life) * (life < 0.1 ? life / 0.1 : 1);
      quad(s.x, s.y, s.size * 2.2, 1.0, 0.6 - life * 0.25, 0.22, a * 0.9 * L.tint);
    }
    if (!q) return;
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE); // свечение — сложением
    gl.uniform2f(this.loc['g.u_res'], this.w, this.h);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, q * 48), gl.DYNAMIC_DRAW);
    const ap = this.attr['g.pos'], au = this.attr['g.uv'], ac = this.attr['g.col'];
    gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(au); gl.enableVertexAttribArray(ac);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(au, 2, gl.FLOAT, false, 32, 8);
    gl.vertexAttribPointer(ac, 4, gl.FLOAT, false, 32, 16);
    gl.drawArrays(gl.TRIANGLES, 0, q * 6);
    gl.disableVertexAttribArray(ap); gl.disableVertexAttribArray(au); gl.disableVertexAttribArray(ac);
  }

  // Без WebGL: только предметы и свечение
  private draw2D() {
    const c = this.ctx2d!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (const layer of LAYERS) {
      for (const o of this.objs) {
        if (o.slot.layer !== layer || !o.visible) continue;
        const img = this.images.get(o.slot.kind);
        if (!img) continue;
        c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        c.translate(o.cx, o.cy);
        c.rotate(o.rot);
        c.scale((o.slot.flip ? -1 : 1) * Math.cos(o.yaw), 1);
        c.globalAlpha = o.slot.opacity * this.cfg.layers[layer].tint;
        c.drawImage(img, -o.sw / 2, -o.sh / 2, o.sw, o.sh);
      }
    }
    c.globalAlpha = 1;
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    const gl = this.gl;
    if (gl) {
      for (const t of this.textures.values()) gl.deleteTexture(t);
      [this.quad, this.smokeBuf, this.glowBuf].forEach((b) => b && gl.deleteBuffer(b));
      if (this.noiseTex) gl.deleteTexture(this.noiseTex);
      Object.values(this.progs).forEach((p) => p && gl.deleteProgram(p));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.textures.clear();
    this.images.clear();
    this.pointers.clear();
  }
}
