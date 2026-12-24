import { ThemeId } from './types';

export type RGB = number[];

/** Live palette. Every field is plain numbers so two palettes can be interpolated. */
export interface Palette {
	acc: RGB; acc2: RGB; acc3: RGB; core: RGB; hot: RGB; hot2: RGB; flare: RGB; halo: RGB; star: RGB; line: RGB;
	ink: RGB; mute: RGB; dim: RGB; body: RGB; deep: RGB; panel: RGB; panel2: RGB; b0: RGB; b1: RGB; b2: RGB;
	aura: RGB; low: RGB; grid: RGB;
	cb0: RGB; cb1: RGB; stem0: RGB; stem1: RGB; spark: RGB;
	/** Particle gradient stops, back/upper (t=0) to front/lower (t=1). */
	stops: RGB[];
	/** Base colors for lobes. Any number of lobes cycle through these (see lobeRgb). */
	lobes: RGB[];
}

export interface ThemeDef {
	id: ThemeId;
	name: string;
	/** Swatch color for the theme switcher dot. */
	sw: string;
	palette: Palette;
}

const hx = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

type Hex = Record<string, string>;
function build(colors: Hex, alphas: { aura: number[]; low: number[]; grid: number[] }, stops: string[], lobes: string[]): Palette {
	const o: Record<string, unknown> = {};
	for (const k in colors) o[k] = hx(colors[k]);
	o.aura = alphas.aura; o.low = alphas.low; o.grid = alphas.grid;
	o.stops = stops.map(hx);
	o.lobes = lobes.map(hx);
	return o as unknown as Palette;
}

export const THEME_ORDER: ThemeId[] = ['midgard', 'dusk', 'wisteria', 'crimson', 'nixie'];

export const THEMES: Record<ThemeId, ThemeDef> = {
	midgard: {
		id: 'midgard', name: 'Midgard Frost', sw: '#8fd3e8',
		palette: build({
			acc: '#8fd3e8', acc2: '#b4e4f2', acc3: '#d3eff8', core: '#e6f6fc', hot: '#ff8c42', hot2: '#ffb36b', flare: '#ffd0a6', halo: '#8fd3e8', star: '#c8e6f0', line: '#e6f6fc',
			ink: '#e8f6fc', mute: '#8fb9c8', dim: '#6896a8', body: '#bedce8', deep: '#08161e', panel: '#0c222e', panel2: '#0e2836', b0: '#0a1a24', b1: '#173a4c', b2: '#2b5c70',
			cb0: '#7aa2c4', cb1: '#5eead4', stem0: '#5a96af', stem1: '#3b8ea5', spark: '#d6f2fa',
		}, { aura: [143, 211, 232, .16], low: [90, 160, 180, .18], grid: [143, 211, 232, .035] },
		['#3b8ea5', '#5fb0c8', '#8fd3e8', '#b6e3f1', '#d4eff8', '#e6f6fc'],
		['#8fd3e8', '#5eead4', '#e2f1f8', '#7aa2c4', '#ff8c42', '#b6e3f1', '#3b8ea5', '#ffb36b', '#a5f3fc', '#5fb0c8', '#c8e6f0', '#ffd0a6']),
	},
	dusk: {
		id: 'dusk', name: 'Dusk Crossing', sw: '#ffb870',
		palette: build({
			acc: '#ffb870', acc2: '#ffd0a0', acc3: '#ffe4c4', core: '#fff1d6', hot: '#c4a1ff', hot2: '#ffb870', flare: '#dcc4ff', halo: '#ffb270', star: '#ffe1d2', line: '#ffebd7',
			ink: '#faeef8', mute: '#c8a5c8', dim: '#a07daa', body: '#e2d0e8', deep: '#120822', panel: '#200f38', panel2: '#26144a', b0: '#170d2b', b1: '#351c52', b2: '#6e3468',
			cb0: '#b794f4', cb1: '#d97398', stem0: '#c882aa', stem1: '#8b6ccf', spark: '#c4a1ff',
		}, { aura: [255, 178, 112, .16], low: [196, 161, 255, .20], grid: [255, 200, 170, .035] },
		['#8b6ccf', '#b06fb2', '#d97398', '#ff9e7d', '#ffbb8c', '#ffd699'],
		['#ffb870', '#f472b6', '#fff1d6', '#b794f4', '#fb7185', '#c4a1ff', '#ff9e7d', '#d97398', '#ffd699', '#8b6ccf', '#dcc4ff', '#ffbb8c']),
	},
	wisteria: {
		id: 'wisteria', name: 'Wisteria Moon', sw: '#c4b5fd',
		palette: build({
			acc: '#c4b5fd', acc2: '#d8cdff', acc3: '#e8e1ff', core: '#f5edff', hot: '#f6c177', hot2: '#e05a5a', flare: '#fad6a0', halo: '#dcd7ff', star: '#e1d7ff', line: '#ebe4ff',
			ink: '#f4eeff', mute: '#b0a6de', dim: '#887ebe', body: '#d2caf0', deep: '#0a061a', panel: '#160e34', panel2: '#1c1240', b0: '#0f0a24', b1: '#23184d', b2: '#3b2a7a',
			cb0: '#818cf8', cb1: '#93c5fd', stem0: '#818cf8', stem1: '#6366f1', spark: '#f6c177',
		}, { aura: [220, 215, 255, .14], low: [192, 132, 252, .18], grid: [196, 181, 253, .035] },
		['#6366f1', '#818cf8', '#a78bfa', '#c084fc', '#e0c8ff', '#f5edff'],
		['#c084fc', '#93c5fd', '#f5edff', '#818cf8', '#f6c177', '#a78bfa', '#e05a5a', '#6366f1', '#fad6a0', '#e0c8ff', '#7dd3fc', '#f0abfc']),
	},
	crimson: {
		id: 'crimson', name: 'Spider Lily', sw: '#f43f5e',
		palette: build({
			acc: '#f43f5e', acc2: '#e6e4dc', acc3: '#edece6', core: '#f5f4f0', hot: '#f43f5e', hot2: '#e6e4dc', flare: '#fda4af', halo: '#e2e0d8', star: '#e2e0d8', line: '#e6e4dc',
			ink: '#f0eee8', mute: '#a8a6a0', dim: '#807e7a', body: '#cdcbc4', deep: '#060609', panel: '#14131a', panel2: '#18161e', b0: '#09090c', b1: '#17161c', b2: '#2c2b32',
			cb0: '#c8284a', cb1: '#f43f5e', stem0: '#b8b6ae', stem1: '#8c8a84', spark: '#e6e4dc',
		}, { aura: [226, 224, 216, .12], low: [159, 18, 57, .20], grid: [226, 224, 216, .03] },
		['#edece6', '#b8b6ae', '#c86e7d', '#e11d48', '#f43f5e', '#ff7a8c'],
		['#f43f5e', '#e6e4dc', '#a1a1aa', '#fb7185', '#fda4af', '#c8284a', '#b8b6ae', '#e11d48', '#ff7a8c', '#edece6', '#c86e7d', '#8c8a84']),
	},
	nixie: {
		id: 'nixie', name: 'Nixie 1.048596', sw: '#ff8c24',
		palette: build({
			acc: '#ff8c24', acc2: '#ffbe6e', acc3: '#ffd699', core: '#ffe4b5', hot: '#4ade80', hot2: '#ffd699', flare: '#96f0b4', halo: '#ff8824', star: '#ffd6a0', line: '#ffe4b5',
			ink: '#fff0de', mute: '#c9a078', dim: '#a07a56', body: '#e8d0b4', deep: '#0e0703', panel: '#1c1109', panel2: '#22150b', b0: '#110a05', b1: '#241509', b2: '#40260f',
			cb0: '#4ade80', cb1: '#b07234', stem0: '#b07234', stem1: '#c88c46', spark: '#4ade80',
		}, { aura: [255, 136, 36, .16], low: [176, 114, 52, .18], grid: [255, 180, 100, .03] },
		['#b07234', '#c98535', '#ff6b1a', '#ff9f38', '#ffc47a', '#ffe4b5'],
		['#ff8c24', '#4ade80', '#ffd699', '#d98a4e', '#fb923c', '#96f0b4', '#ffbe6e', '#c98535', '#ff6b1a', '#ffc47a', '#b07234', '#86efac']),
	},
};

export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && v in THEMES;

/* ---- color helpers ---- */
const mixV = (a: unknown, b: unknown, t: number): unknown =>
	Array.isArray(a) ? a.map((v, i) => mixV(v, (b as unknown[])[i], t)) : (a as number) + ((b as number) - (a as number)) * t;

/** Interpolate every numeric field of two palettes. */
export function mixPalette(a: Palette, b: Palette, t: number): Palette {
	const o: Record<string, unknown> = {};
	for (const k of Object.keys(a)) o[k] = mixV((a as unknown as Record<string, unknown>)[k], (b as unknown as Record<string, unknown>)[k], t);
	return o as unknown as Palette;
}

export const rgba = (c: RGB, a: number | string): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const trip = (c: RGB): string => `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
export const quad = (c: RGB): string => `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${+c[3].toFixed(3)}`;

/**
 * Color for lobe `i`. The first palette.lobes.length lobes use the theme's own colors;
 * further lobes reuse them lightened, then darkened, so any number of lobes stay harmonious.
 */
export function lobeRgb(p: Palette, i: number): RGB {
	const n = p.lobes.length, base = p.lobes[i % n], cycle = Math.floor(i / n);
	if (cycle === 0) return base;
	const target = cycle % 2 === 1 ? [255, 255, 255] : p.deep;
	const amt = cycle % 2 === 1 ? .32 : .38;
	return base.map((v, k) => v + (target[k] - v) * amt);
}
