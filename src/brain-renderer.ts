import { ANATOMICAL_REGIONS, AnatomicalRegion, BrainNote, BrainSynapse, LobeInfo, REGION_LABELS, ThemeId } from './types';
import { Palette, RGB, THEMES, lobeRgb, mixPalette, quad, rgba, trip } from './themes';
import { CB, CEN, OUT, POC, SYLF, TAU, clamp, cortexRegionAt, distPoly, inPoly, lerp, noteDepth, regionPool, rng, sulc, surfH } from './brain-geometry';

const MONO = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace';
const STOP_POS = [0, .18, .36, .54, .76, 1];
const NPAL = 97;
const MAXP = 4900;
const NREG = ANATOMICAL_REGIONS.length;
/** Region tag for particles that belong to no lobe (brainstem). */
const NO_REGION = NREG;
const HIPPO_IDX = ANATOMICAL_REGIONS.indexOf('hippocampus');
const HIPPO_PARTICLES = 260;
const REGION_EASE_S = .22;
const CAMD = 3.4;
const OFFY = -.14;
export const RAIL_WIDTH = 272;
const TOP_BAR = 44;

export interface RendererCallbacks {
	onFocus: (note: BrainNote | null) => void;
	onOpen: (note: BrainNote) => void;
}

interface Edge { a: BrainNote; b: BrainNote; ia: number; ib: number; born: number; off: number; pa: number[]; pb: number[]; m: number[]; key: string }
interface ScreenNode { i: number; n: BrainNote; sx: number; sy: number; z: number; k: number; a: number; isF: boolean; isH: boolean }
interface Proj { sx: number; sy: number; z: number; k: number }
interface SyncState { t0: number; applied: boolean; apply: () => string; done: (msg: string) => void; msg: string }

/** Canvas port of the frozen particle-brain renderer. Owns its canvas, listeners and animation frame. */
export class BrainRenderer {
	private cv: HTMLCanvasElement;
	private ctx: CanvasRenderingContext2D;
	private root: HTMLElement;
	private ro: ResizeObserver;
	private raf = 0;
	private disposers: Array<() => void> = [];
	private destroyed = false;

	/* palette */
	private P: Palette = THEMES.midgard.palette;
	private themeId: ThemeId = 'midgard';
	private TR: { from: Palette; to: Palette; t0: number } | null = null;
	private sprites: HTMLCanvasElement[] = [];
	private nodeSprites: HTMLCanvasElement[] = [];
	private nodeSpriteVer = -1;
	private palVer = 0;

	/* particles */
	private PX = new Float32Array(MAXP); private PY = new Float32Array(MAXP); private PZ = new Float32Array(MAXP);
	private PP = new Uint8Array(MAXP); private PS = new Float32Array(MAXP); private PPH = new Float32Array(MAXP); private PB = new Float32Array(MAXP); private PR = new Uint8Array(MAXP);
	private NP = 0;
	private stars: Array<{ x: number; y: number; r: number; a: number; ph: number; sp: number; plus: boolean }> = [];

	/* data */
	private notes: BrainNote[] = [];
	private edges: Edge[] = [];
	private scr: ScreenNode[] = [];
	private adj: number[][] = [];
	private lobes: LobeInfo[] = [];
	private indexByPath = new Map<string, number>();
	private seenEdges = new Set<string>();
	private hadData = false;
	private nodeDepth: number[] = [];
	private nodeReg: number[] = [];
	private regTgt = new Uint8Array(NREG);

	/* anatomical hover illumination */
	private hoverLobe: string | null = null;
	private lobeRegionCache = new Map<string, Set<number>>();
	private mouse: { x: number; y: number } | null = null;
	private hitRegion = -1;
	/** Eased 0..1 progress per region (and for the global dim of the others); smoothstepped when applied. */
	private regP = new Float32Array(NREG); private dimP = 0;
	private regE = new Float32Array(NREG + 1); private dimE = 0;
	private capText = ''; private capP = 0;
	private regMult = new Float32Array(NREG + 1);

	/* view state */
	private focus: BrainNote | null = null;
	private hover: BrainNote | null = null;
	private lobeFilter: string | null = null;
	private query = '';
	private S = { zoom: 1, zoomT: 1, yaw: 0, yawV: 0, yawT: null as number | null, pitch: .06, pitchV: 0, lastInput: -99, dragging: false, sway: 0, ring: 0, focusT: 0, railOn: true };
	private sync: SyncState | null = null;

	/* layout */
	private W = 0; private Hh = 0; private dpr = 1;
	private CX = 0; private CY = 0; private CXT = 0; private RR = 300; private RX = 300; private RRo = 308; private RXo = 308; private UNIT = 260;
	private firstLayout = true;
	private M = { cy: 1, sy: 0, cp: 1, sp: 0 };
	private T = 0; private lastT = 0;
	private tmp: Proj = { sx: 0, sy: 0, z: 0, k: 1 }; private tmp2: Proj = { sx: 0, sy: 0, z: 0, k: 1 };
	private bp = [0, 0, 0];

	constructor(container: HTMLElement, private cb: RendererCallbacks) {
		this.root = container;
		this.cv = container.createEl('canvas', { cls: 'cb-canvas' });
		const ctx = this.cv.getContext('2d');
		if (!ctx) throw new Error('Cortex Brain: 2D canvas is not available');
		this.ctx = ctx;
		for (let i = 0; i < NPAL; i++) { const c = createEl('canvas'); c.width = c.height = 32; this.sprites.push(c); }
		this.buildParticles();
		this.setTheme(this.themeId, true);
		this.bindInput();
		this.ro = new ResizeObserver(() => this.resize());
		this.ro.observe(container);
		this.resize();
		this.S.lastInput = performance.now();
		this.lastT = performance.now();
		this.raf = window.requestAnimationFrame(t => this.frame(t));
	}

	/* ---------------- public API ---------------- */

	get syncing(): boolean { return this.sync !== null; }
	get focused(): BrainNote | null { return this.focus; }
	get palette(): Palette { return this.P; }
	get noteCount(): number { return this.notes.length; }
	get synapseCount(): number { return this.edges.length; }

	/** CSS color for a lobe; retints live during theme transitions. */
	lobeColor(i: number): string { return `var(--cb-lb-${i})`; }

	setData(notes: BrainNote[], synapses: BrainSynapse[], lobes: LobeInfo[]): void {
		const now = performance.now();
		const prevPaths = this.indexByPath;
		const prevFocusPath = this.focus?.path;
		const oldEdges = this.seenEdges;
		this.notes = notes; this.lobes = lobes;
		this.indexByPath = new Map(notes.map((n, i) => [n.path, i]));
		this.edges = []; this.seenEdges = new Set();
		this.adj = notes.map(() => []);
		for (const s of synapses) {
			const ia = this.indexByPath.get(s.source), ib = this.indexByPath.get(s.target);
			if (ia === undefined || ib === undefined || ia === ib) continue;
			const A = notes[ia], B = notes[ib];
			const key = A.path < B.path ? A.path + '\u0000' + B.path : B.path + '\u0000' + A.path;
			const len = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
			this.edges.push({
				a: A, b: B, ia, ib, key,
				born: this.hadData && !oldEdges.has(key) ? now : -99,
				off: ((ia * 2654435761 + ib * 40503) >>> 0) % 1000 / 1000,
				pa: [A.x, A.y, A.z], pb: [B.x, B.y, B.z],
				m: [(A.x + B.x) / 2, (A.y + B.y) / 2 + .06 + len * .10, Math.max(A.z, B.z) + .10 + len * .10],
			});
			this.seenEdges.add(key);
			this.adj[ia].push(ib); this.adj[ib].push(ia);
		}
		this.bornAt = notes.map(n => (this.hadData && !prevPaths.has(n.path) ? now : -99));
		this.scr = notes.map((n, i) => ({ i, n, sx: 0, sy: 0, z: 0, k: 1, a: 0, isF: false, isH: false }));
		this.hadData = true;
		this.hover = null;
		this.lobeRegionCache.clear();
		this.nodeDepth = notes.map(n => noteDepth(n.region, n.x, n.y, n.z));
		this.nodeReg = notes.map(n => ANATOMICAL_REGIONS.indexOf(n.region));
		this.nodeSpriteVer = -1;
		this.setLobeColorsVars();
		// keep focus when possible, otherwise start at the best-connected note
		let f: BrainNote | null = null;
		if (prevFocusPath !== undefined) { const i = this.indexByPath.get(prevFocusPath); if (i !== undefined) f = notes[i]; }
		if (!f && notes.length) {
			let bi = 0;
			for (let i = 1; i < notes.length; i++) if (this.adj[i].length > this.adj[bi].length) bi = i;
			f = notes[bi];
		}
		this.focus = f;
		if (f && f.path !== prevFocusPath) this.S.focusT = performance.now();
		this.cb.onFocus(f);
	}
	private bornAt: number[] = [];

	neighbors(n: BrainNote): BrainNote[] {
		const i = this.indexByPath.get(n.path);
		return i === undefined ? [] : this.adj[i].map(j => this.notes[j]);
	}

	/** Focus a note. Rotates the brain toward it if it faces away. */
	focusNote(n: BrainNote | null, noTurn = false): void {
		if (!n) return;
		this.focus = n; this.S.focusT = performance.now();
		if (!noTurn) {
			const p = this.rotPoint(n.x, n.y, n.z, this.S.yaw + this.S.sway, this.S.pitch);
			if (p.z < .12) {
				const goal = Math.atan2(-n.x, n.z) * .5;
				this.S.yawT = goal + TAU * Math.round((this.S.yaw - goal) / TAU); this.S.yawV = 0;
			}
		}
		this.cb.onFocus(n);
	}

	setFilter(lobe: string | null, query: string): void {
		this.lobeFilter = lobe; this.query = query.trim().toLowerCase();
	}

	/** Highlight the anatomical regions where a lobe's notes live (rail pill hover); null restores the full-brain glow. */
	setHoverLobe(lobe: string | null): void { this.hoverLobe = lobe; }

	setRailOpen(open: boolean): void { this.S.railOn = open; this.resize(); }

	/** Play the scan sweep; `apply` runs at the midpoint (re-index) and returns a status message. */
	startSync(apply: () => string, done: (msg: string) => void): boolean {
		if (this.sync) return false;
		this.sync = { t0: performance.now(), applied: false, apply, done, msg: '' };
		return true;
	}

	setTheme(id: ThemeId, instant = false): void {
		if (!THEMES[id]) return;
		this.themeId = id;
		this.root.setAttribute('data-theme', id);
		if (instant) { this.P = THEMES[id].palette; this.TR = null; this.applyP(); return; }
		this.TR = { from: this.P, to: THEMES[id].palette, t0: performance.now() };
	}

	destroy(): void {
		this.destroyed = true;
		window.cancelAnimationFrame(this.raf);
		this.ro.disconnect();
		this.disposers.forEach(d => d());
		this.disposers = [];
		this.sync = null;
		this.cv.remove();
	}

	/* ---------------- theme ---------------- */

	private applyP(): void {
		const P = this.P, st = this.root.style, set = (k: string, v: string) => st.setProperty(k, v);
		set('--cy', `rgb(${trip(P.acc)})`); set('--cy2', `rgb(${trip(P.acc2)})`); set('--cy3', `rgb(${trip(P.acc3)})`);
		set('--cyt', trip(P.acc)); set('--cy2t', trip(P.acc2)); set('--cy3t', trip(P.acc3));
		set('--core', `rgb(${trip(P.core)})`); set('--ink', `rgb(${trip(P.ink)})`); set('--mute', `rgb(${trip(P.mute)})`); set('--dim', `rgb(${trip(P.dim)})`);
		set('--body', `rgb(${trip(P.body)})`); set('--amber', `rgb(${trip(P.hot)})`);
		set('--deep', trip(P.deep)); set('--panel', trip(P.panel)); set('--panel2', trip(P.panel2));
		set('--b0', trip(P.b0)); set('--b1', trip(P.b1)); set('--b2', trip(P.b2));
		set('--aura', quad(P.aura)); set('--low', quad(P.low)); set('--grid', quad(P.grid));
		this.setLobeColorsVars();
		this.drawSprites();
		this.palVer++;
	}

	private setLobeColorsVars(): void {
		const st = this.root.style;
		for (const l of this.lobes) st.setProperty(`--cb-lb-${l.index}`, `rgb(${trip(lobeRgb(this.P, l.index))})`);
	}

	private stepTheme(now: number): void {
		if (!this.TR) return;
		const u = clamp((now - this.TR.t0) / 450, 0, 1), e = u * u * (3 - 2 * u);
		this.P = u >= 1 ? this.TR.to : mixPalette(this.TR.from, this.TR.to, e);
		if (u >= 1) this.TR = null;
		this.applyP();
	}

	private grad(t: number): RGB {
		const S_ = this.P.stops;
		t = clamp(t, 0, 1);
		for (let i = 1; i < S_.length; i++) if (t <= STOP_POS[i]) {
			const u = (t - STOP_POS[i - 1]) / (STOP_POS[i] - STOP_POS[i - 1]);
			return [lerp(S_[i - 1][0], S_[i][0], u), lerp(S_[i - 1][1], S_[i][1], u), lerp(S_[i - 1][2], S_[i][2], u)];
		}
		return S_[S_.length - 1];
	}

	private drawSprites(): void {
		const P = this.P, pal: RGB[] = [];
		const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
		for (let i = 0; i < 64; i++) pal.push(this.grad(i / 63));
		for (let i = 0; i < 24; i++) pal.push(mix(P.cb0, P.cb1, i / 23));
		for (let i = 0; i < 8; i++) pal.push(mix(P.stem0, P.stem1, i / 7));
		pal.push(P.spark);
		pal.forEach((c, i) => {
			const g = this.sprites[i].getContext('2d')!; g.clearRect(0, 0, 32, 32);
			const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
			const w = [c[0] + (255 - c[0]) * .55, c[1] + (255 - c[1]) * .55, c[2] + (255 - c[2]) * .55];
			gr.addColorStop(0, rgba(w, 1)); gr.addColorStop(.22, rgba(c, .9)); gr.addColorStop(.55, rgba(c, .22)); gr.addColorStop(1, rgba(c, 0));
			g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
		});
	}

	/** One cached glow sprite per lobe (same gradient the PoC drew per node, rendered once per palette). */
	private ensureNodeSprites(): void {
		if (this.nodeSpriteVer === this.palVer && this.nodeSprites.length === this.lobes.length) return;
		this.nodeSprites = this.lobes.map((l, i) => {
			const c = this.nodeSprites[i] ?? createEl('canvas');
			c.width = c.height = 64;
			const g = c.getContext('2d')!, col = lobeRgb(this.P, l.index);
			g.clearRect(0, 0, 64, 64);
			const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
			gr.addColorStop(0, rgba(this.P.core, .95)); gr.addColorStop(.18, rgba(col, .95)); gr.addColorStop(.5, rgba(col, .3)); gr.addColorStop(1, rgba(col, 0));
			g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
			return c;
		});
		this.nodeSpriteVer = this.palVer;
	}

	/* ---------------- particles ---------------- */

	private addP(rand: () => number, x: number, y: number, z: number, pal: number, size: number, br: number, reg: number): void {
		if (this.NP >= MAXP) return;
		const n = this.NP;
		if (pal < 64 && (Math.imul(n, 2654435761) >>> 0) % 29 === 0) pal = 96;
		this.PX[n] = x; this.PY[n] = y; this.PZ[n] = z; this.PP[n] = pal; this.PS[n] = size; this.PB[n] = br; this.PR[n] = reg; this.PPH[n] = rand() * TAU;
		this.NP++;
	}

	private buildParticles(): void {
		const rand = rng(1337);
		const palCx = (x: number, y: number) => clamp(Math.round(clamp(.68 * (x + .96) / 1.94 + .32 * (1 - (y + .5) / 1.25) + (rand() - .5) * .07, 0, 1) * 63), 0, 63);
		// cerebrum (3250)
		let c = 0;
		while (c < 3250) {
			const x = rand() * 2 - 1, y = rand() * 1.25 - .5;
			if (!inPoly(x, y, OUT)) continue;
			const d = distPoly(x, y, OUT, true);
			const side = rand() < .5 ? 1 : -1, mode = rand(), h = surfH(d);
			let za: number, br = .5 + rand() * .4, surface = false;
			if (mode < .60) { za = .03 + h; surface = true; br += .1; }
			else if (mode < .68) { if (d < .03) continue; za = .03 + rand() * .015; br *= .6; }
			else { za = Math.max(.03, .03 + h - rand() * .16); br *= .8; surface = h > .1; }
			let z = side * za;
			if (surface || mode >= .68) {
				if (za > .12 && (distPoly(x, y, SYLF, false) < .02 || distPoly(x, y, CEN, false) < .013 || distPoly(x, y, POC, false) < .012)) continue;
			}
			if (mode < .60) {
				const g = sulc(x, y, z), ag = Math.abs(g);
				if (ag < .09 && rand() < .9) continue;
				z += side * .016 * g;
				br += ag < .25 ? .15 : 0;
			}
			if (d < .035) br = Math.min(1, br + .25);
			this.addP(rand, x, y, z, palCx(x, y), 1.5 + rand() * 1.7 + (rand() < .03 ? 2 : 0), Math.min(1, br), ANATOMICAL_REGIONS.indexOf(cortexRegionAt(x, y, z)));
			c++;
		}
		// silhouette rim (420)
		for (let i = 0; i < 420; i++) {
			const k = Math.floor(rand() * OUT.length), p = OUT[k];
			const side = rand() < .5 ? 1 : -1;
			{ const z = side * (.03 + rand() * .07); this.addP(rand, p[0], p[1], z, palCx(p[0], p[1]), 1.4 + rand() * 1.4, .85 + rand() * .15, ANATOMICAL_REGIONS.indexOf(cortexRegionAt(p[0], p[1], z))); }
		}
		// cerebellum (620)
		c = 0;
		while (c < 620) {
			let u = rand() * 2 - 1, v = rand() * 2 - 1, w = rand() * 2 - 1;
			const r = Math.hypot(u, v, w); if (r > 1 || r < .01) continue;
			const shell = rand() < .75, k = shell ? (.86 + rand() * .14) / r : 1;
			if (shell) { u *= k; v *= k; w *= k; }
			const wx = CB.cx + u * CB.a, wy = CB.cy + v * CB.b, wz = w * CB.c;
			if (shell && Math.sin(60 * wy + 1.6 * Math.sin(7 * wx + 3 * wz)) < -.2) continue;
			if (shell && wy > -.36 && inPoly(wx, wy, OUT)) { if (rand() < .7) continue; }
			const t = clamp((wx - (CB.cx - CB.a)) / (2 * CB.a), 0, 1);
			this.addP(rand, wx, wy, wz, 64 + Math.round(clamp(t + (rand() - .5) * .15, 0, 1) * 23), 1.3 + rand() * 1.4, shell ? .6 + rand() * .4 : .4, ANATOMICAL_REGIONS.indexOf('cerebellum'));
			c++;
		}
		// brainstem (190)
		for (let i = 0; i < 190; i++) {
			const t = rand(), a = rand() * TAU, r = .085 * (1 - .3 * t);
			const ax = -.10 - .17 * t - .02 * Math.sin(Math.PI * t), ay = -.38 - .62 * t;
			this.addP(rand, ax + Math.cos(a) * r * .9, ay, Math.sin(a) * r, 88 + Math.min(7, Math.floor(t * 8)), 1.3 + rand() * 1.2, .45 + rand() * .4, NO_REGION);
		}
		// hippocampus: a faint deep core in both hemispheres, so the innermost region can light up too
		{
			const hp = regionPool('hippocampus'), hn = hp.pts.length / 3, hi = ANATOMICAL_REGIONS.indexOf('hippocampus');
			for (let i = 0; i < HIPPO_PARTICLES && hn > 0; i++) {
				const k = Math.floor(rand() * hn) * 3, x = hp.pts[k], y = hp.pts[k + 1], z = hp.pts[k + 2];
				this.addP(rand, x, y, z, palCx(x, y), 1.3 + rand() * 1.3, .4 + rand() * .3, hi);
			}
		}
		for (let i = 0; i < 110; i++) this.stars.push({ x: rand(), y: rand(), r: .5 + rand() * 1.1, a: .15 + rand() * .4, ph: rand() * TAU, sp: .4 + rand() * 1.2, plus: rand() < .06 });
	}

	/* ---------------- layout & projection ---------------- */

	private resize(): void {
		const w = this.root.clientWidth, h = this.root.clientHeight;
		if (w < 2 || h < 2) return;
		this.dpr = Math.min(window.devicePixelRatio || 1, 3); this.W = w; this.Hh = h;
		this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
		const top = TOP_BAR, bot = h - 26;
		const rightEdge = this.S.railOn ? w - RAIL_WIDTH - 16 - 14 : w;
		const cw = Math.max(240, rightEdge);
		const MG = 14, OUTR = 8;
		const rTop = top + MG, ch2 = Math.max(240, bot - rTop);
		this.CXT = rightEdge / 2; this.CY = (rTop + bot) / 2;
		this.RR = ch2 / 2 - OUTR;
		this.UNIT = Math.min(ch2 * .80 / 1.39, cw * .84 / 1.98);
		const maxRX = (this.CXT - MG - 2) / (1 + (OUTR - 1) / this.RR);
		this.RX = Math.min(maxRX, Math.max(this.RR, this.UNIT * 1.12));
		this.RRo = this.RR + OUTR; this.RXo = this.RX * (1 + (OUTR - 1) / this.RR) + 2;
		if (this.firstLayout) { this.CX = this.CXT; this.firstLayout = false; }
	}

	private rotPoint(x: number, y: number, z: number, yaw: number, pitch: number): { x: number; y: number; z: number } {
		const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
		const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
		return { x: x1, y: y * cp - z1 * sp, z: y * sp + z1 * cp };
	}

	private setM(yaw: number, pitch: number): void { this.M = { cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch) }; }

	private proj(x: number, y: number, z: number, out: Proj): Proj {
		const M = this.M;
		const x1 = x * M.cy + z * M.sy, z1 = -x * M.sy + z * M.cy;
		const y2 = y * M.cp - z1 * M.sp, z2 = y * M.sp + z1 * M.cp;
		const k = CAMD / (CAMD - z2) * this.UNIT * this.S.zoom;
		out.sx = this.CX + x1 * k; out.sy = this.CY - (y2 - OFFY) * k; out.z = z2; out.k = k;
		return out;
	}

	/* ---------------- input ---------------- */

	private listen<K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions): void {
		el.addEventListener(type, fn, opts);
		this.disposers.push(() => el.removeEventListener(type, fn, opts));
	}

	private visible(n: BrainNote): boolean {
		return (this.lobeFilter === null || n.lobe === this.lobeFilter) && (!this.query || n.title.toLowerCase().includes(this.query));
	}

	private pick(mx: number, my: number): BrainNote | null {
		let best: BrainNote | null = null, bd = 16;
		for (const s of this.scr) {
			if (!this.visible(s.n)) continue;
			const d = Math.hypot(s.sx - mx, s.sy - my) - s.z * 3;
			if (d < bd) { bd = d; best = s.n; }
		}
		return best;
	}

	private bindInput(): void {
		const cv = this.cv, S = this.S;
		let ptr: { x: number; y: number; moved: number } | null = null;
		this.listen(cv, 'pointerdown', e => {
			cv.setPointerCapture(e.pointerId);
			ptr = { x: e.clientX, y: e.clientY, moved: 0 };
			S.dragging = true; S.yawT = null; S.yawV = 0; S.pitchV = 0; S.lastInput = performance.now(); cv.addClass('cb-drag');
		});
		this.listen(cv, 'pointermove', e => {
			const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
			if (ptr && S.dragging) {
				const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
				ptr.moved += Math.abs(dx) + Math.abs(dy); ptr.x = e.clientX; ptr.y = e.clientY;
				S.yaw += dx * .0075; S.pitch = clamp(S.pitch + dy * .005, -.9, .9);
				S.yawV = dx * .0075; S.pitchV = dy * .005; S.lastInput = performance.now();
			}
			this.mouse = { x: mx, y: my };
			this.hover = this.pick(mx, my);
			cv.toggleClass('cb-hover', !!this.hover && !S.dragging);
		});
		this.listen(cv, 'pointerup', e => {
			if (!ptr) return;
			const click = ptr.moved < 5, r = cv.getBoundingClientRect();
			if (click) { const n = this.pick(e.clientX - r.left, e.clientY - r.top); if (n) this.focusNote(n); }
			ptr = null; S.dragging = false; S.lastInput = performance.now(); cv.removeClass('cb-drag');
		});
		this.listen(cv, 'pointercancel', () => { ptr = null; S.dragging = false; cv.removeClass('cb-drag'); });
		this.listen(cv, 'pointerleave', () => { this.hover = null; this.mouse = null; this.hitRegion = -1; });
		this.listen(cv, 'dblclick', e => {
			const r = cv.getBoundingClientRect(), n = this.pick(e.clientX - r.left, e.clientY - r.top);
			if (n) { this.focusNote(n, true); this.cb.onOpen(n); }
		});
		this.listen(cv, 'wheel', e => { e.preventDefault(); S.zoomT = clamp(S.zoomT * Math.exp(-e.deltaY * .0012), .6, 2.6); S.lastInput = performance.now(); }, { passive: false });
	}

	/* ---------------- anatomical illumination ---------------- */

	private lobeRegions(lobe: string): Set<number> {
		let set = this.lobeRegionCache.get(lobe);
		if (!set) {
			set = new Set<number>();
			for (const n of this.notes) if (n.lobe === lobe) set.add(ANATOMICAL_REGIONS.indexOf(n.region));
			this.lobeRegionCache.set(lobe, set);
		}
		return set;
	}

	/** Ease per-region intensity (~220 ms, smoothstepped) toward the hovered region(s); the rest dims gently. */
	private updateRegions(dt: number): void {
		const tg = this.regTgt; tg.fill(0);
		let any = false;
		if (this.hoverLobe !== null) this.lobeRegions(this.hoverLobe).forEach(r => { if (r >= 0) { tg[r] = 1; any = true; } });
		else if (this.hover) { const r = ANATOMICAL_REGIONS.indexOf(this.hover.region); if (r >= 0) { tg[r] = 1; any = true; } }
		else if (this.hitRegion >= 0 && this.hitRegion < NREG) { tg[this.hitRegion] = 1; any = true; }
		const step = dt / REGION_EASE_S, ease = (v: number) => v * v * (3 - 2 * v);
		const move = (v: number, t: number) => v + clamp(t - v, -step, step);
		let names = '';
		for (let r = 0; r < NREG; r++) {
			this.regP[r] = move(this.regP[r], tg[r]);
			this.regE[r] = ease(this.regP[r]);
			if (tg[r]) names += (names ? ' \u00B7 ' : '') + REGION_LABELS[ANATOMICAL_REGIONS[r]].toUpperCase();
		}
		this.dimP = move(this.dimP, any ? 1 : 0); this.dimE = ease(this.dimP);
		if (any) this.capText = names;
		this.capP = move(this.capP, any ? 1 : 0);
	}

	/** Subtle micro-caption naming the illuminated region(s); drawn on the canvas so the layout never changes. */
	private drawCaption(): void {
		if (this.capP < .01 || !this.capText) return;
		const ctx = this.ctx, P = this.P, a = this.capP * this.capP * (3 - 2 * this.capP);
		const txt = this.capText.split('').join('\u200A');
		ctx.save();
		ctx.font = `9.5px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
		const w = ctx.measureText(txt).width, x = this.CX, y = this.Hh - 31;
		ctx.globalAlpha = a;
		ctx.fillStyle = rgba(P.deep, .72); ctx.fillRect(x - w / 2 - 10, y - 9, w + 20, 18);
		ctx.strokeStyle = rgba(P.acc2, .32); ctx.lineWidth = 1; ctx.strokeRect(x - w / 2 - 9.5, y - 8.5, w + 19, 17);
		ctx.fillStyle = rgba(P.acc2, .95); ctx.fillText(txt, x, y);
		ctx.restore();
	}

	/* ---------------- render ---------------- */

	private bez(a: number[], m: number[], b: number[], t: number, o: number[]): void {
		const u = 1 - t;
		o[0] = u * u * a[0] + 2 * u * t * m[0] + t * t * b[0]; o[1] = u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]; o[2] = u * u * a[2] + 2 * u * t * m[2] + t * t * b[2];
	}

	private updateSync(now: number): number {
		const s = this.sync; if (!s) return 0;
		const p = (now - s.t0) / 2200;
		if (p > .5 && !s.applied) { s.applied = true; try { s.msg = s.apply(); } catch (e) { console.error('Cortex Brain sync failed', e); s.msg = 'sync failed'; } }
		if (p >= 1) { this.sync = null; s.done(s.msg); return 0; }
		return p;
	}

	private drawStars(): void {
		const ctx = this.ctx, P = this.P;
		for (const s of this.stars) {
			const a = s.a * (.6 + .4 * Math.sin(this.T * s.sp + s.ph)), x = s.x * this.W, y = s.y * this.Hh;
			ctx.fillStyle = rgba(P.star, a.toFixed(3));
			ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
			if (s.plus) { ctx.strokeStyle = rgba(P.acc3, (a * .8).toFixed(3)); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke(); }
		}
	}

	private frame(now: number): void {
		if (this.destroyed) return;
		this.raf = window.requestAnimationFrame(t => this.frame(t));
		if (this.W < 2 || !this.root.isConnected || this.root.clientWidth < 2) return;
		const S = this.S, ctx = this.ctx;
		const dt = Math.min(.05, (now - this.lastT) / 1000); this.lastT = now; this.T += dt;
		this.stepTheme(now);
		const P = this.P;
		this.CX += (this.CXT - this.CX) * .12;
		const idle = now - S.lastInput > 2600 && !S.dragging;
		if (!S.dragging) {
			if (S.yawT !== null) { S.yaw += (S.yawT - S.yaw) * .07; if (Math.abs(S.yawT - S.yaw) < .002) S.yawT = null; }
			else { S.yaw += S.yawV; S.yawV *= .94; }
			S.pitch = clamp(S.pitch + S.pitchV, -.9, .9); S.pitchV *= .92;
			if (idle) S.pitch += (.06 - S.pitch) * .01;
		}
		S.sway += ((idle ? 1 : 0) - S.sway) * .02;
		S.zoom += (S.zoomT - S.zoom) * .12;
		this.setM(S.yaw + Math.sin(this.T * .14) * .34 * S.sway, S.pitch);
		this.updateRegions(dt);
		S.ring += dt * .05;

		const { W, Hh, dpr, CX, CY, RXo, RRo, T } = this;
		const tmp = this.tmp, tmp2 = this.tmp2, bp = this.bp;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, Hh);
		this.drawStars();
		const syncP = this.updateSync(now);
		const scanX = CX - RXo + syncP * RXo * 2;

		// arc-reactor aura
		ctx.save(); ctx.translate(CX, CY); ctx.scale(RXo / RRo, 1);
		const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, RRo);
		gl.addColorStop(0, rgba(P.halo, .16)); gl.addColorStop(.55, rgba(P.halo, .07)); gl.addColorStop(1, rgba(P.halo, 0));
		ctx.fillStyle = gl; ctx.fillRect(-RRo, -RRo, RRo * 2, RRo * 2); ctx.restore();
		this.drawRing();

		// particles
		ctx.globalCompositeOperation = 'lighter';
		const zk = S.zoom, UNIT = this.UNIT;
		const regE = this.regE, dimE = this.dimE;
		const mult = this.regMult;
		for (let r = 0; r <= NREG; r++) mult[r] = 1 + .8 * regE[r] - .42 * dimE * (1 - regE[r]);
		// hover hit test: with no node and no rail pill under the cursor, the front-most particle near the pointer names the lobe
		const hitOn = !!this.mouse && !this.hover && this.hoverLobe === null && !S.dragging;
		const mx = this.mouse?.x ?? 0, my = this.mouse?.y ?? 0, hr = 24 * Math.sqrt(zk), hr2 = hr * hr, hh2 = (hr * .5) * (hr * .5);
		let hs = 1e9, hReg = -1, hipD = 1e9;
		for (let i = 0; i < this.NP; i++) {
			this.proj(this.PX[i], this.PY[i], this.PZ[i], tmp);
			const reg = this.PR[i];
			if (hitOn && reg !== NO_REGION) {
				const dx = tmp.sx - mx, dy = tmp.sy - my, d2 = dx * dx + dy * dy;
				if (d2 < hr2) {
					const sc = Math.sqrt(d2) - tmp.z * 28;
					if (sc < hs) { hs = sc; hReg = reg; }
					if (reg === HIPPO_IDX && d2 < hh2 && d2 < hipD) hipD = d2;
				}
			}
			const depth = clamp((tmp.z + .55) / 1.1, 0, 1);
			let a = (.18 + .62 * depth) * this.PB[i] * (.78 + .22 * Math.sin(T * 1.6 + this.PPH[i])) * mult[reg];
			let sz = this.PS[i] * 2.5 * (tmp.k / UNIT) * Math.sqrt(zk) * (.7 + .5 * depth) * (1 + .2 * regE[reg]);
			if (syncP > 0) { const b = Math.exp(-Math.pow((tmp.sx - scanX) / 38, 2)); a += b * .7; sz *= 1 + b * .9; }
			if (a < .02) continue;
			ctx.globalAlpha = a > 1 ? 1 : a;
			ctx.drawImage(this.sprites[this.PP[i]], tmp.sx - sz / 2, tmp.sy - sz / 2, sz, sz);
		}
		this.hitRegion = !hitOn ? -1 : hipD < 1e9 ? HIPPO_IDX : hReg;
		ctx.globalAlpha = 1;

		// nodes projected
		const scr = this.scr;
		for (const s of scr) { const o = this.proj(s.n.x, s.n.y, s.n.z, tmp2); s.sx = o.sx; s.sy = o.sy; s.z = o.z; s.k = o.k; }
		const F = this.focus, fi = F ? this.indexByPath.get(F.path) ?? -1 : -1;
		const nearIdx = new Set<number>(fi >= 0 ? this.adj[fi] : []);

		// synapses (reduced curve detail on very large graphs)
		ctx.globalCompositeOperation = 'source-over';
		const SEG = this.edges.length > 700 ? 5 : this.edges.length > 250 ? 9 : 18;
		for (const e of this.edges) {
			const sa = scr[e.ia], sb = scr[e.ib];
			const grow = clamp((now - e.born) / 1400, 0, 1);
			const connected = e.ia === fi || e.ib === fi;
			const vis = this.visible(e.a) && this.visible(e.b);
			let alpha = connected ? .9 : .2;
			if (!vis) alpha *= .2;
			alpha *= grow;
			const avgZ = (sa.z + sb.z) / 2, dep = clamp((avgZ + .5) / 1.1, .25, 1);
			ctx.beginPath();
			let first = true;
			for (let i = 0; i <= SEG * grow; i++) {
				this.bez(e.pa, e.m, e.pb, Math.min(1, i / SEG), bp); this.proj(bp[0], bp[1], bp[2], tmp);
				if (first) { ctx.moveTo(tmp.sx, tmp.sy); first = false; } else ctx.lineTo(tmp.sx, tmp.sy);
			}
			ctx.strokeStyle = rgba(connected ? P.flare : P.line, (alpha * dep).toFixed(3)); ctx.lineWidth = connected ? 1.4 : 1; ctx.stroke();
			if ((connected || grow < 1) && vis) {
				const cnt = connected ? 2 : 1;
				const col = lobeRgb(P, e.a.lobeIndex);
				for (let p = 0; p < cnt; p++) {
					const t = ((T * .45 + e.off + p * .5)) % 1;
					const tt = grow < 1 ? grow : t;
					for (let q = 0; q < 5; q++) {
						const t2 = tt - q * .012; if (t2 < 0) continue;
						this.bez(e.pa, e.m, e.pb, t2, bp); this.proj(bp[0], bp[1], bp[2], tmp);
						const r = (q === 0 ? 5.5 : 3.4 - q * .5) * 1.2;
						ctx.globalCompositeOperation = 'lighter';
						const g = ctx.createRadialGradient(tmp.sx, tmp.sy, 0, tmp.sx, tmp.sy, r * 2.4);
						g.addColorStop(0, rgba(P.flare, q === 0 ? 1 : .5 - q * .08)); g.addColorStop(.3, rgba(col, .6)); g.addColorStop(1, rgba(col, 0));
						ctx.fillStyle = g; ctx.fillRect(tmp.sx - r * 2.4, tmp.sy - r * 2.4, r * 4.8, r * 4.8);
					}
					ctx.globalCompositeOperation = 'source-over';
				}
			}
		}

		// nodes (clean glowing points, cached sprites)
		this.ensureNodeSprites();
		const order = scr.slice().sort((a, b) => a.z - b.z);
		ctx.globalCompositeOperation = 'lighter';
		for (let oi = 0; oi < order.length; oi++) {
			const s = order[oi], n = s.n, vis = this.visible(n);
			const face = clamp((s.z + .45) / .9, 0, 1);
			let a = (.35 + .65 * face) * (vis ? 1 : .16);
			// interior notes read slightly dimmer and smaller than surface ones, but stay clearly visible
			const dp = this.nodeDepth[s.i] ?? 1;
			a *= .8 + .2 * dp;
			const born = this.bornAt[s.i] ?? -99;
			const pop = clamp((now - born) / 900, 0, 1); if (pop < 1) a *= pop;
			const isF = n === F, isH = n === this.hover;
			if (!isF && !isH) { const e = this.regE[this.nodeReg[s.i]] ?? 0; a *= 1 + .5 * e - .3 * this.dimE * (1 - e); }
			const rad = (isF ? 24 : 15) * Math.sqrt(S.zoom) * (.8 + .3 * face) * (.9 + .1 * dp) * (pop < 1 ? 1 + (1 - pop) * 1.5 : 1);
			ctx.globalAlpha = a > 1 ? 1 : a;
			ctx.drawImage(this.nodeSprites[n.lobeIndex], s.sx - rad, s.sy - rad, rad * 2, rad * 2);
			s.a = a; s.isF = isF; s.isH = isH;
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		for (const s of order) { // rings for focus / hover
			if (!s.isF && !s.isH) continue;
			const col = lobeRgb(P, s.n.lobeIndex), r = (s.isF ? 11 : 9) * Math.sqrt(S.zoom);
			ctx.strokeStyle = s.isF ? rgba(P.core, 1) : rgba(col, .9); ctx.lineWidth = 1.4;
			ctx.beginPath(); ctx.arc(s.sx, s.sy, r, 0, TAU); ctx.stroke();
			if (s.isF) {
				const ph = (now - S.focusT) / 1000, rr = r + 5 + Math.sin(T * 2.4) * 1.5;
				ctx.strokeStyle = rgba(P.hot, .9); ctx.lineWidth = 1;
				for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.arc(s.sx, s.sy, rr, T * .8 + q * TAU / 4, T * .8 + q * TAU / 4 + .9); ctx.stroke(); }
				if (ph < 1) { ctx.strokeStyle = rgba(P.flare, .7 * (1 - ph)); ctx.beginPath(); ctx.arc(s.sx, s.sy, r + ph * 34, 0, TAU); ctx.stroke(); }
			}
		}

		// labels: only the focused node, its direct neighbors and the hovered node
		ctx.font = `10px ${MONO}`; ctx.textBaseline = 'middle';
		const rects: number[][] = [];
		const cand: ScreenNode[] = [];
		if (F && fi >= 0) cand.push(scr[fi]);
		if (this.hover) { const hi = this.indexByPath.get(this.hover.path); if (hi !== undefined && hi !== fi) cand.push(scr[hi]); }
		nearIdx.forEach(i => { if (i !== fi && scr[i].n !== this.hover) cand.push(scr[i]); });
		const rank = (s: ScreenNode) => (s.isF ? 1e3 : 0) + (s.isH ? 900 : 0) + s.z;
		const labels = cand.filter(s => this.visible(s.n)).sort((a, b) => rank(b) - rank(a));
		for (const s of labels) {
			const n = s.n;
			const txt = (n.title.length > 40 ? n.title.slice(0, 39) + '\u2026' : n.title).toUpperCase(), w = ctx.measureText(txt).width;
			const cs: Array<[number, number, string]> = [[s.sx + 14, s.sy - 1, 'l'], [s.sx - 14 - w, s.sy - 1, 'r'], [s.sx + 12, s.sy - 18, 'l'], [s.sx - 12 - w, s.sy + 17, 'r'], [s.sx + 12, s.sy + 18, 'l'], [s.sx - 12 - w, s.sy - 18, 'r']];
			for (const c of cs) {
				const R = [c[0] - 4, c[1] - 8, c[0] + w + 4, c[1] + 8];
				if (R[0] < 4 || R[2] > W - 4 || R[1] < 40 || R[3] > Hh - 4) continue;
				if (rects.some(q => R[0] < q[2] && R[2] > q[0] && R[1] < q[3] && R[3] > q[1])) continue;
				rects.push(R);
				const emph = s.isF || s.isH;
				const al = emph ? 1 : .62 + .2 * clamp((s.z + .4) / .8, 0, 1);
				ctx.fillStyle = rgba(P.deep, emph ? .78 : .55); ctx.fillRect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
				if (emph) { ctx.strokeStyle = rgba(P.acc2, .45); ctx.lineWidth = 1; ctx.strokeRect(R[0] + .5, R[1] + .5, R[2] - R[0] - 1, R[3] - R[1] - 1); }
				ctx.fillStyle = emph ? `rgba(255,255,255,${al})` : rgba(P.body, al);
				ctx.textAlign = 'left'; ctx.fillText(txt, c[0], c[1]);
				ctx.strokeStyle = rgba(P.acc3, .3 * al); ctx.lineWidth = 1;
				ctx.beginPath(); ctx.moveTo(s.sx + (c[2] === 'l' ? 6 : -6), s.sy); ctx.lineTo(c[2] === 'l' ? c[0] - 3 : c[0] + w + 3, c[1]); ctx.stroke();
				break;
			}
		}

		this.drawCaption();

		// sync scan line
		if (syncP > 0) {
			ctx.save(); ctx.beginPath(); ctx.rect(CX - RXo, CY - RRo, RXo * 2, RRo * 2); ctx.clip();
			const g = ctx.createLinearGradient(scanX - 70, 0, scanX + 4, 0);
			g.addColorStop(0, rgba(P.acc, 0)); g.addColorStop(1, rgba(P.acc2, .30));
			ctx.fillStyle = g; ctx.fillRect(scanX - 70, CY - RRo, 74, RRo * 2);
			ctx.fillStyle = rgba(P.core, .9); ctx.fillRect(scanX, CY - RRo, 1.2, RRo * 2);
			ctx.restore();
		}
	}

	private drawRing(): void {
		const ctx = this.ctx, P = this.P, RR = this.RR, ring = this.S.ring;
		ctx.save(); ctx.translate(this.CX, this.CY); ctx.scale(this.RX / RR, 1);
		ctx.shadowColor = rgba(P.acc, .8); ctx.shadowBlur = 14;
		ctx.strokeStyle = rgba(P.acc2, .38); ctx.lineWidth = 1;
		ctx.beginPath(); ctx.arc(0, 0, RR, 0, TAU); ctx.stroke();
		ctx.shadowBlur = 0;
		ctx.strokeStyle = rgba(P.acc2, .14);
		ctx.beginPath(); ctx.arc(0, 0, RR * .80, 0, TAU); ctx.stroke();
		ctx.setLineDash([2, 7]); ctx.strokeStyle = rgba(P.acc3, .18);
		ctx.beginPath(); ctx.arc(0, 0, RR * .90, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
		const SEGS = 36, rO = RR + 7;
		ctx.strokeStyle = rgba(P.acc, .55); ctx.lineWidth = 1.6;
		for (let i = 0; i < SEGS; i++) {
			if (i % 3 === 2) continue;
			const a0 = ring * .7 + i / SEGS * TAU, a1 = a0 + TAU / SEGS * .72;
			ctx.beginPath(); ctx.arc(0, 0, rO, a0, a1); ctx.stroke();
		}
		ctx.strokeStyle = rgba(P.hot, .9); ctx.lineWidth = 1.8;
		ctx.beginPath(); ctx.arc(0, 0, RR, Math.PI * .78 + ring, Math.PI * 1.12 + ring); ctx.stroke();
		ctx.strokeStyle = rgba(P.hot2, .9);
		ctx.beginPath(); ctx.arc(0, 0, RR, Math.PI * 1.86 - ring * .6, Math.PI * 2.04 - ring * .6); ctx.stroke();
		ctx.lineWidth = 1; ctx.strokeStyle = rgba(P.acc2, .5);
		ctx.rotate(-ring * .3);
		for (let i = 0; i < 180; i++) {
			const a = i / 180 * TAU, long = i % 15 === 0, r1 = RR - 4, r2 = RR - (long ? 12 : 7);
			ctx.globalAlpha = long ? .8 : .32;
			ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.stroke();
		}
		ctx.globalAlpha = 1; ctx.restore();
	}
}
