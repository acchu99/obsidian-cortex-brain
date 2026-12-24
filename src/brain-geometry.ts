/** Brain silhouette and surface helpers shared by the renderer (particles) and the indexer (note placement). */

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function rng(seed: number): () => number {
	return () => {
		seed |= 0; seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}

export function hashString(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
	return h >>> 0;
}

export type Pt = [number, number];

const OUT_CTRL: Pt[] = [[-.96, .02], [-.93, .24], [-.80, .46], [-.58, .60], [-.30, .69], [0, .72], [.30, .70], [.58, .60], [.80, .44], [.93, .24], [.98, .04], [.94, -.10], [.84, -.18], [.66, -.20], [.52, -.27], [.44, -.38], [.28, -.46], [.02, -.48], [-.26, -.44], [-.50, -.36], [-.70, -.26], [-.86, -.16]];

function catmull(pts: Pt[], seg: number): Pt[] {
	const out: Pt[] = [], n = pts.length;
	for (let i = 0; i < n; i++) {
		const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
		for (let s = 0; s < seg; s++) {
			const t = s / seg, t2 = t * t, t3 = t2 * t, q: Pt = [0, 0];
			for (let k = 0; k < 2; k++) q[k] = .5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
			out.push(q);
		}
	}
	return out;
}

/** Cerebrum outline with cortex-edge scalloping. */
export const OUT: Pt[] = (() => {
	const base = catmull(OUT_CTRL, 12), n = base.length, res: Pt[] = [];
	for (let i = 0; i < n; i++) {
		const a = base[(i + n - 1) % n], b = base[(i + 1) % n];
		let nx = b[1] - a[1], ny = -(b[0] - a[0]);
		const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
		const o = .014 * Math.sin(i * .95) + .008 * Math.sin(i * 2.3 + 1);
		res.push([base[i][0] + nx * o, base[i][1] + ny * o]);
	}
	return res;
})();

export function inPoly(x: number, y: number, poly: Pt[]): boolean {
	let c = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const a = poly[i], b = poly[j];
		if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
	}
	return c;
}

export function distPoly(x: number, y: number, poly: Pt[], closed: boolean): number {
	let best = 1e9; const n = poly.length;
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const a = poly[i], b = poly[(i + 1) % n];
		const dx = b[0] - a[0], dy = b[1] - a[1];
		const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
		const d = Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t));
		if (d < best) best = d;
	}
	return best;
}

/** Sylvian fissure, central sulcus and post-central sulcus (kept free of particles). */
export const SYLF: Pt[] = (() => {
	const p: Pt[] = [[.66, -.19], [.40, -.08], [.10, 0], [-.22, .08], [-.48, .20], [-.56, .26]], o: Pt[] = [];
	for (let i = 0; i < p.length - 1; i++) for (let s = 0; s < 6; s++) { const t = s / 6; o.push([lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t)]); }
	o.push(p[p.length - 1]);
	return o;
})();
export const CEN: Pt[] = [[.12, .72], [.20, .52], [.13, .34], [.16, .18], [.10, .04]];
export const POC: Pt[] = [[-.50, .64], [-.58, .42], [-.52, .24]];
export const CB = { cx: -.52, cy: -.50, a: .31, b: .17, c: .30 };

export const sulc = (x: number, y: number, z: number): number => Math.sin(10 * x + 2.4 * Math.sin(7 * y + 4 * z)) * Math.sin(9 * y + 2.2 * Math.sin(6 * x - 4 * z));
export const surfH = (d: number): number => .40 * Math.pow(Math.min(d / .30, 1), .55);

export function cerebrumZ(x: number, y: number): number { return .03 + surfH(distPoly(x, y, OUT, true)) + .012; }
export function cerebellumZ(x: number, y: number): number {
	const u = (x - CB.cx) / CB.a, v = (y - CB.cy) / CB.b;
	return CB.c * Math.sqrt(Math.max(0, 1 - u * u - v * v)) + .01;
}

/** Anatomical regions a lobe can occupy (cx, cy, rx, ry). Lobe i uses REGIONS[i % REGIONS.length]. */
export interface Region { name: string; cx: number; cy: number; rx: number; ry: number; cerebellum?: boolean }
export const REGIONS: Region[] = [
	{ name: 'frontal', cx: .58, cy: .30, rx: .30, ry: .24 },
	{ name: 'temporal', cx: .10, cy: -.28, rx: .34, ry: .09 },
	{ name: 'parietal', cx: -.14, cy: .50, rx: .30, ry: .15 },
	{ name: 'occipital', cx: -.68, cy: .14, rx: .15, ry: .32 },
	{ name: 'cerebellum', cx: CB.cx, cy: CB.cy, rx: CB.a * .85, ry: CB.b * .8, cerebellum: true },
	{ name: 'motor', cx: .18, cy: .38, rx: .08, ry: .26 },
	{ name: 'prefrontal', cx: .84, cy: .14, rx: .10, ry: .16 },
	{ name: 'insular', cx: -.10, cy: .12, rx: .22, ry: .10 },
];
