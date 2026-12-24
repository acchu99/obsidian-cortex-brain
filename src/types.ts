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

/** The six anatomical 3D regions a note can live in (a layer separate from the user's lobe/folder groups). */
export type AnatomicalRegion = 'frontal' | 'parietal' | 'temporal' | 'occipital' | 'cerebellum' | 'hippocampus';
export const ANATOMICAL_REGIONS: AnatomicalRegion[] = ['frontal', 'parietal', 'temporal', 'occipital', 'cerebellum', 'hippocampus'];
export const REGION_LABELS: Record<AnatomicalRegion, string> = {
	frontal: 'Frontal Lobe',
	parietal: 'Parietal Lobe',
	temporal: 'Temporal Lobe',
	occipital: 'Occipital Lobe',
	cerebellum: 'Cerebellum',
	hippocampus: 'Hippocampus',
};

/** One markdown note, positioned on the brain. */
export interface BrainNote {
	id: number;
	path: string;
	title: string;
	/** Lobe display name. */
	lobe: string;
	/** Index into the lobe list (drives color). */
	lobeIndex: number;
	/** Anatomical region the note is placed in (derived from names, type, tags). */
	region: AnatomicalRegion;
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
