export type GroupingMode = 'folder' | 'frontmatter-type' | 'tag';
export type ThemeId = 'midgard' | 'dusk' | 'wisteria' | 'crimson' | 'nixie';
export type OpenBehavior = 'tab' | 'split' | 'current';

export interface CortexSettings {
	theme: ThemeId;
	groupingMode: GroupingMode;
	excludedFolders: string[];
	openBehavior: OpenBehavior;
}

export const DEFAULT_SETTINGS: CortexSettings = {
	theme: 'midgard',
	groupingMode: 'folder',
	excludedFolders: [],
	openBehavior: 'tab',
};

/** One markdown note, positioned on the brain. */
export interface BrainNote {
	id: number;
	path: string;
	title: string;
	/** Lobe display name. */
	lobe: string;
	/** Index into the lobe list (drives color and region). */
	lobeIndex: number;
	x: number;
	y: number;
	z: number;
	/** Last modified time (ms since epoch). */
	updated: number;
	tags: string[];
	type: string | null;
	summary: string;
}

/** A resolved wikilink between two notes, referenced by path. */
export interface BrainSynapse {
	source: string;
	target: string;
}

export interface LobeInfo {
	index: number;
	name: string;
	count: number;
}

export interface VaultIndex {
	notes: BrainNote[];
	synapses: BrainSynapse[];
	lobes: LobeInfo[];
}
