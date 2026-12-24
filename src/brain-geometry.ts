/** Brain silhouette and surface helpers shared by the renderer (particles) and the indexer (note placement). */

import type { AnatomicalRegion } from './types';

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

/* ---------------- 3D volume ---------------- */

/** Allowed radial depth (0 = core, 1 = surface) per region. Notes spread from deep interior to just under the surface. */
export const DEPTH_MIN = .25;
export const DEPTH_MAX = .92;
const HIPPO_DEPTH_MIN = .2;
const HIPPO_DEPTH_MAX = .44;
/** Minimum |z| for cerebrum placements: keeps a clear gap between the two hemispheres. */
const HEMI_GAP = .07;

/**
 * Normalised radial depth of a point inside the brain volume: 0 at the core, 1 on the surface.
 * Cerebrum: the outline is the lateral/rim boundary and +-cerebrumZ the dorsal/ventral surfaces (both hemispheres).
 * Cerebellum: an ellipsoid. Returns Infinity when the point is outside the cerebrum silhouette.
 */
export function volumeDepth(x: number, y: number, z: number, cerebellum: boolean): number {
	if (cerebellum) return Math.hypot((x - CB.cx) / CB.a, (y - CB.cy) / CB.b, z / CB.c);
	if (!inPoly(x, y, OUT)) return Infinity;
	const e = clamp(distPoly(x, y, OUT, true) / .30, 0, 1);
	return Math.hypot(1 - e, Math.abs(z) / cerebrumZ(x, y));
}

/* ---------------- anatomical regions ---------------- */

/** Cortical lobes are the Voronoi cells of these seeds in the sagittal plane (mirrored across both hemispheres). */
const CORTEX_SEEDS: Array<[AnatomicalRegion, number, number]> = [
	['frontal', .60, .22], ['parietal', -.12, .52], ['temporal', .12, -.28], ['occipital', -.74, .10],
];
/** Deep central core (both hemispheres). */
const HIPPO = { cx: .08, cy: -.04, rx: .27, ry: .19, depth: .46 };

/** Region of a point inside the cerebrum: deep central core is the hippocampus, otherwise the nearest cortical lobe. */
export function cortexRegionAt(x: number, y: number, z: number): AnatomicalRegion {
	const u = (x - HIPPO.cx) / HIPPO.rx, v = (y - HIPPO.cy) / HIPPO.ry;
	if (u * u + v * v < 1 && volumeDepth(x, y, z, false) < HIPPO.depth) return 'hippocampus';
	let best = CORTEX_SEEDS[0][0], bd = 1e9;
	for (const [r, sx, sy] of CORTEX_SEEDS) { const d = (x - sx) * (x - sx) + (y - sy) * (y - sy); if (d < bd) { bd = d; best = r; } }
	return best;
}

/** Region of any point of the brain volume. Placement bounds and particle tags both use this, so they always agree. */
export function regionAt(x: number, y: number, z: number): AnatomicalRegion {
	if (y < -.30 && volumeDepth(x, y, z, true) <= 1.1 && !(inPoly(x, y, OUT) && distPoly(x, y, OUT, true) > .05)) return 'cerebellum';
	return cortexRegionAt(x, y, z);
}

const depthRange = (r: AnatomicalRegion): [number, number] => r === 'hippocampus' ? [HIPPO_DEPTH_MIN, HIPPO_DEPTH_MAX] : [DEPTH_MIN, DEPTH_MAX];

/** True when (x,y,z) lies inside `region`'s bounds and inside the brain volume at an allowed depth. */
export function validPlacement(region: AnatomicalRegion, x: number, y: number, z: number): boolean {
	const cb = region === 'cerebellum';
	if (!cb && Math.abs(z) < HEMI_GAP) return false;
	const d = volumeDepth(x, y, z, cb), [lo, hi] = depthRange(region);
	return d >= lo && d <= hi && regionAt(x, y, z) === region;
}

/** Radial depth of a placed note (for renderer dimming). */
export const noteDepth = (region: AnatomicalRegion, x: number, y: number, z: number): number => {
	const d = volumeDepth(x, y, z, region === 'cerebellum');
	return Number.isFinite(d) ? clamp(d, 0, 1) : 1;
};

interface RegionPool { pts: Float32Array; volume: number }
let POOLS: Record<AnatomicalRegion, RegionPool> | null = null;

/** Deterministic cloud of valid points per region (built once). Gives placement its candidates and each region a volume estimate. */
export function regionPool(region: AnatomicalRegion): RegionPool {
	if (!POOLS) {
		const r = rng(90210), N = 36000, X0 = -1, X1 = 1, Y0 = -.72, Y1 = .76, Z0 = -.46, Z1 = .46;
		const boxVol = (X1 - X0) * (Y1 - Y0) * (Z1 - Z0);
		const lists: Record<AnatomicalRegion, number[]> = { frontal: [], parietal: [], temporal: [], occipital: [], cerebellum: [], hippocampus: [] };
		for (let i = 0; i < N; i++) {
			const x = lerp(X0, X1, r()), y = lerp(Y0, Y1, r()), z = lerp(Z0, Z1, r());
			const reg = regionAt(x, y, z);
			if (validPlacement(reg, x, y, z)) lists[reg].push(x, y, z);
		}
		POOLS = {} as Record<AnatomicalRegion, RegionPool>;
		for (const k of Object.keys(lists) as AnatomicalRegion[]) POOLS[k] = { pts: new Float32Array(lists[k]), volume: lists[k].length / 3 / N * boxVol };
	}
	return POOLS[region];
}

/** Absolute z that puts (x,y) at radial depth t, or null when (x,y) is already shallower than t. */
function zForDepth(region: AnatomicalRegion, x: number, y: number, t: number): number | null {
	if (region === 'cerebellum') {
		const u = (x - CB.cx) / CB.a, v = (y - CB.cy) / CB.b, w2 = t * t - u * u - v * v;
		return w2 > 0 ? CB.c * Math.sqrt(w2) : null;
	}
	if (!inPoly(x, y, OUT)) return null;
	const q = 1 - clamp(distPoly(x, y, OUT, true) / .30, 0, 1), w2 = t * t - q * q;
	return w2 > 0 ? cerebrumZ(x, y) * Math.sqrt(w2) : null;
}

/**
 * Volumetric, fully deterministic placement of the notes of one region.
 * Each note starts at a path-seeded point of the region volume (organic mix of deep, mid and near-surface depths, hemisphere
 * chosen by the path hash) and a fixed number of 3D repulsion iterations spread the set evenly. Positions are a pure function
 * of the path set, and every move is clamped to the region bounds and the brain volume.
 */
export function placeRegionNotes(region: AnatomicalRegion, paths: string[]): Array<[number, number, number]> {
	const n = paths.length, pool = regionPool(region), pn = pool.pts.length / 3;
	const out: Array<[number, number, number]> = [];
	if (n === 0 || pn === 0) return paths.map(() => [0, .2, .2] as [number, number, number]);
	const P = new Float64Array(n * 3), tgt = new Float64Array(n), side = new Float64Array(n);
	const hippo = region === 'hippocampus';
	for (let i = 0; i < n; i++) {
		const r = rng(hashString(paths[i])), u = r();
		const t = hippo ? .24 + r() * .18
			: u < .22 ? .28 + r() * .18 : u < .62 ? .48 + r() * .22 : .72 + r() * .20; // deep / mid-cortex / near-surface
		side[i] = (hashString(paths[i] + '|hemisphere') & 1) ? 1 : -1;
		let bk = 0, bd = 1e9;
		for (let c = 0; c < 8; c++) {
			const k = Math.floor(r() * pn) * 3;
			const d = Math.abs(volumeDepth(pool.pts[k], pool.pts[k + 1], pool.pts[k + 2], region === 'cerebellum') - t);
			if (d < bd) { bd = d; bk = k; }
		}
		tgt[i] = t;
		P[i * 3] = pool.pts[bk]; P[i * 3 + 1] = pool.pts[bk + 1]; P[i * 3 + 2] = side[i] * Math.abs(pool.pts[bk + 2]);
	}
	if (n > 1) {
		const dmin = clamp(.85 * Math.cbrt(pool.volume / n), .012, .2), pm = dmin * .7, pm2 = pm * pm, dm2 = dmin * dmin;
		const iters = clamp(Math.floor(3e7 / (n * n / 2 + 1)), 8, 36);
		const D = new Float64Array(n * 3);
		for (let it = 0; it < iters; it++) {
			D.fill(0);
			for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
				const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2];
				let fx = 0, fy = 0, fz = 0;
				const d2 = dx * dx + dy * dy + dz * dz;
				if (d2 < dm2) { const d = Math.sqrt(d2) || 1e-6, f = (dmin - d) / d * .5; fx += dx * f; fy += dy * f; fz += dz * f; }
				// light projected terms so notes also spread when seen from the side (x,y) or from above (x,z)
				const sxy = dx * dx + dy * dy;
				if (sxy < pm2) { const d = Math.sqrt(sxy) || 1e-6, f = (pm - d) / d * .18; fx += dx * f; fy += dy * f; }
				const sxz = dx * dx + dz * dz;
				if (sxz < pm2) { const d = Math.sqrt(sxz) || 1e-6, f = (pm - d) / d * .18; fx += dx * f; fz += dz * f; }
				if (fx === 0 && fy === 0 && fz === 0) continue;
				D[i * 3] += fx; D[i * 3 + 1] += fy; D[i * 3 + 2] += fz;
				D[j * 3] -= fx; D[j * 3 + 1] -= fy; D[j * 3 + 2] -= fz;
			}
			const cool = 1 - .5 * it / iters, cap = dmin * .5;
			for (let i = 0; i < n; i++) {
				let mx = D[i * 3] * cool, my = D[i * 3 + 1] * cool, mz = D[i * 3 + 2] * cool;
				const m = Math.hypot(mx, my, mz);
				if (m < 1e-9) continue;
				if (m > cap) { const k = cap / m; mx *= k; my *= k; mz *= k; }
				const ox = P[i * 3], oy = P[i * 3 + 1], oz = P[i * 3 + 2];
				for (let a = 0, s = 1; a < 4; a++, s *= .5) {
					const x = ox + mx * s, y = oy + my * s;
					let z = oz + mz * s;
					// soft anchor to the note's organic target depth so the shell does not absorb everyone
					const za = zForDepth(region, x, y, tgt[i]);
					if (za !== null) z = lerp(z, side[i] * za, .3);
					else z = side[i] * Math.abs(z);
					if (validPlacement(region, x, y, z)) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; break; }
				}
			}
		}
	}
	for (let i = 0; i < n; i++) out.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
	return out;
}

/* ---------------- semantic classification ---------------- */

const KEYWORDS: Record<AnatomicalRegion, string[]> = {
	frontal: ['project', 'projects', 'plan', 'plans', 'goal', 'goals', 'task', 'tasks', 'work', 'roadmap', 'strategy', 'idea', 'ideas', 'decision', 'decisions', 'product', 'startup', 'launch', 'build'],
	parietal: ['system', 'systems', 'standard', 'standards', 'spec', 'specs', 'arch', 'architecture', 'infra', 'infrastructure', 'ops', 'devops', 'code', 'engineering', 'doc', 'docs', 'guide', 'guides', 'config', 'homelab', 'server', 'network', 'hardware'],
	temporal: ['knowledge', 'note', 'notes', 'people', 'person', 'contact', 'book', 'books', 'read', 'reading', 'research', 'reference', 'wiki', 'concept', 'concepts', 'learn', 'learning', 'study', 'course', 'meeting', 'meetings', 'article', 'paper'],
	occipital: ['design', 'visual', 'media', 'art', 'ui', 'ux', 'asset', 'assets', 'image', 'images', 'video', 'photo', 'canvas', 'diagram', 'brand', 'theme', 'creative', 'sketch'],
	cerebellum: ['template', 'templates', 'skill', 'skills', 'routine', 'routines', 'habit', 'habits', 'workflow', 'workflows', 'script', 'scripts', 'automation', 'tool', 'tools', 'daily', 'journal', 'log', 'logs', 'checklist', 'playbook'],
	hippocampus: ['inbox', 'capture', 'captures', 'fleeting', 'scratch', 'quick', 'home', 'root', 'moc', 'index', '_index', 'hub', 'overview', 'dashboard', 'map', 'unsorted', 'triage'],
};
const KEYWORD_REGION = new Map<string, AnatomicalRegion>();
for (const r of Object.keys(KEYWORDS) as AnatomicalRegion[]) for (const k of KEYWORDS[r]) if (!KEYWORD_REGION.has(k)) KEYWORD_REGION.set(k, r);
const CORTICAL: AnatomicalRegion[] = ['frontal', 'parietal', 'temporal', 'occipital'];

/** Split on camelCase, separators and path slashes into lowercase whole tokens ("ProjectPlans/web_ui" -> project, plans, web, ui). */
export function tokenize(s: string): string[] {
	return s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 0);
}

function matchTokens(tokens: string[]): AnatomicalRegion | null {
	const tally = new Map<AnatomicalRegion, { n: number; first: number }>();
	tokens.forEach((t, i) => {
		const r = KEYWORD_REGION.get(t) ?? (t.length > 3 && t.endsWith('s') ? KEYWORD_REGION.get(t.slice(0, -1)) : undefined);
		if (!r) return;
		const e = tally.get(r);
		if (e) e.n++; else tally.set(r, { n: 1, first: i });
	});
	let best: AnatomicalRegion | null = null, bn = 0, bf = 0;
	tally.forEach((e, r) => { if (e.n > bn || (e.n === bn && e.first < bf)) { best = r; bn = e.n; bf = e.first; } });
	return best;
}

/**
 * Map a note to an anatomical region. Priority: lobe/folder name, then frontmatter type, then tags, then the note title.
 * Whole-token matching only ("ui" never matches inside "build"). Unrecognised names fall back to a deterministic hash over the
 * four cortical lobes so unknown folders spread across the brain instead of clumping.
 */
export function classifyAnatomicalRegion(lobeName: string, fileName: string, tags: string[], frontmatterType: string | null): AnatomicalRegion {
	return matchTokens(tokenize(lobeName))
		?? (frontmatterType ? matchTokens(tokenize(frontmatterType)) : null)
		?? matchTokens(([] as string[]).concat(...tags.map(tokenize)))
		?? matchTokens(tokenize(fileName))
		?? CORTICAL[hashString(lobeName + '/' + fileName) % CORTICAL.length];
}
