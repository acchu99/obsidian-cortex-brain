import { App, CachedMetadata, TFile, getAllTags } from 'obsidian';
import { ANATOMICAL_REGIONS, AnatomicalRegion, BrainNote, BrainSynapse, CortexSettings, LobeInfo, VaultIndex } from './types';
import { classifyAnatomicalRegion, placeRegionNotes } from './brain-geometry';

const MAX_LOBES = 24;
const SUMMARY_LEN = 160;

interface SummaryEntry { mtime: number; text: string }

/** Generic live vault reader. Holds a small summary cache keyed by file mtime. */
export class VaultIndexer {
	private summaries = new Map<string, SummaryEntry>();
	/** Per-region placement cache: relaxation only re-runs when a region's set of note paths changes. */
	private placements = new Map<AnatomicalRegion, { key: string; pos: Array<[number, number, number]> }>();

	constructor(private app: App) {}

	async index(settings: CortexSettings): Promise<VaultIndex> {
		const { vault, metadataCache } = this.app;
		const excluded = settings.excludedFolders.map(normalizeFolder).filter(f => f.length > 0);
		const files = vault.getMarkdownFiles()
			.filter(f => isIndexable(f.path, excluded))
			.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

		const raw: RawNote[] = [];
		const BATCH = 40;
		for (let i = 0; i < files.length; i += BATCH) {
			const part = await Promise.all(files.slice(i, i + BATCH).map(f => this.readNote(f)));
			raw.push(...part);
		}
		// drop cache entries for files that no longer exist
		const live = new Set(files.map(f => f.path));
		for (const k of this.summaries.keys()) if (!live.has(k)) this.summaries.delete(k);

		const { lobes, assign } = groupLobes(raw, settings);
		const notes = placeNotes(raw, assign, lobes, this.placements);

		const index = new Map(notes.map(n => [n.path, n]));
		const seen = new Set<string>();
		const synapses: BrainSynapse[] = [];
		const resolved = metadataCache.resolvedLinks;
		for (const n of notes) {
			const targets = resolved[n.path];
			if (!targets) continue;
			for (const t of Object.keys(targets)) {
				if (t === n.path || !index.has(t)) continue;
				const key = n.path < t ? n.path + '\u0000' + t : t + '\u0000' + n.path;
				if (seen.has(key)) continue;
				seen.add(key);
				synapses.push({ source: n.path, target: t });
			}
		}
		return { notes, synapses, lobes };
	}

	private async readNote(file: TFile): Promise<RawNote> {
		const cache = this.app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter as Record<string, unknown> | undefined;
		const fmTitle = asString(fm?.title);
		const fmSummary = asString(fm?.summary) ?? asString(fm?.description);
		let summary = fmSummary ? truncate(cleanInline(fmSummary), SUMMARY_LEN) : '';
		if (!summary) {
			const cached = this.summaries.get(file.path);
			if (cached && cached.mtime === file.stat.mtime) summary = cached.text;
			else {
				try {
					const content = await this.app.vault.cachedRead(file);
					summary = extractSummary(content, cache);
				} catch { summary = ''; }
				this.summaries.set(file.path, { mtime: file.stat.mtime, text: summary });
			}
		}
		const tags = cache ? (getAllTags(cache) ?? []) : [];
		return {
			file,
			title: fmTitle ?? file.basename,
			summary,
			updated: file.stat.mtime,
			tags: Array.from(new Set(tags)),
			type: asString(fm?.type) ?? null,
		};
	}
}

interface RawNote { file: TFile; title: string; summary: string; updated: number; tags: string[]; type: string | null }

const asString = (v: unknown): string | undefined => {
	if (typeof v === 'string' && v.trim()) return v.trim();
	if (typeof v === 'number') return String(v);
	if (Array.isArray(v) && typeof v[0] === 'string' && v[0].trim()) return v[0].trim();
	return undefined;
};

const normalizeFolder = (f: string): string => f.trim().replace(/^\/+|\/+$/g, '');

function isIndexable(path: string, excluded: string[]): boolean {
	const parts = path.split('/');
	for (let i = 0; i < parts.length - 1; i++) if (parts[i].startsWith('.')) return false;
	if (parts[parts.length - 1].startsWith('.')) return false;
	for (const ex of excluded) if (path === ex || path.startsWith(ex + '/')) return false;
	return true;
}

function truncate(s: string, n: number): string {
	return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+$/, '') + '\u2026';
}

function cleanInline(s: string): string {
	return s
		.replace(/!\[\[[^\]]*\]\]/g, '')
		.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
		.replace(/\[\[([^\]]*)\]\]/g, '$1')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, '')
		.replace(/(\*\*|__|~~|==)/g, '')
		.replace(/[*_`]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** First non-frontmatter, non-heading paragraph, trimmed to ~160 chars. */
export function extractSummary(content: string, cache: CachedMetadata | null): string {
	let body = content;
	const end = cache?.frontmatterPosition?.end.offset;
	if (typeof end === 'number') body = content.slice(end);
	else if (/^---\s*\n/.test(content)) {
		const m = content.slice(3).search(/\n---\s*(\n|$)/);
		if (m >= 0) body = content.slice(3 + m + 4);
	}
	const lines = body.split(/\r?\n/);
	const para: string[] = [];
	let fence = false;
	for (const raw of lines) {
		const line = raw.trim();
		if (/^(```|~~~)/.test(line)) { fence = !fence; if (para.length) break; continue; }
		if (fence) continue;
		if (!line) { if (para.length) break; continue; }
		if (/^#{1,6}\s/.test(line)) { if (para.length) break; continue; }
		if (/^(---|\*\*\*|___)$/.test(line) || /^\^[\w-]+$/.test(line) || /^%%/.test(line)) { if (para.length) break; continue; }
		para.push(line.replace(/^(>\s*)+/, '').replace(/^([-*+]|\d+\.)\s+(\[.\]\s+)?/, ''));
		if (para.join(' ').length > SUMMARY_LEN * 2) break;
	}
	return truncate(cleanInline(para.join(' ')), SUMMARY_LEN);
}

/* ---------------- lobes ---------------- */

function lobeKey(n: RawNote, settings: CortexSettings): string {
	switch (settings.groupingMode) {
		case 'frontmatter-type': return n.type ?? 'General';
		case 'tag': return n.tags.length ? n.tags[0].replace(/^#/, '') : 'Untagged';
		default: {
			const p = n.file.path, i = p.indexOf('/');
			return i > 0 ? p.slice(0, i) : 'Root';
		}
	}
}

function groupLobes(raw: RawNote[], settings: CortexSettings): { lobes: LobeInfo[]; assign: number[] } {
	const keys = raw.map(n => lobeKey(n, settings));
	const counts = new Map<string, number>();
	for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
	let ordered = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
	let merged = new Set<string>();
	if (ordered.length > MAX_LOBES) {
		const keep = ordered.slice(0, MAX_LOBES - 1);
		merged = new Set(ordered.slice(MAX_LOBES - 1).map(e => e[0]));
		const otherCount = ordered.slice(MAX_LOBES - 1).reduce((s, e) => s + e[1], 0);
		ordered = [...keep, ['Other', otherCount]];
	}
	const lobes: LobeInfo[] = ordered.map(([name, count], index) => ({ index, name, count }));
	const idx = new Map(lobes.map(l => [l.name, l.index]));
	const assign = keys.map(k => idx.get(merged.has(k) ? 'Other' : k) ?? 0);
	return { lobes, assign };
}

/* ---------------- placement ---------------- */

/**
 * Classify every note into an anatomical region, then place each region's notes volumetrically (both hemispheres, deep to surface).
 * Placement is deterministic and seeded by file path; it does not depend on how notes are grouped into lobes.
 */
function placeNotes(raw: RawNote[], assign: number[], lobes: LobeInfo[], cache: Map<AnatomicalRegion, { key: string; pos: Array<[number, number, number]> }>): BrainNote[] {
	const out: BrainNote[] = new Array(raw.length);
	const regionOf = raw.map((n, i) => classifyAnatomicalRegion(lobes[assign[i]].name, n.file.basename, n.tags, n.type));
	for (const region of ANATOMICAL_REGIONS) {
		const idx: number[] = [];
		regionOf.forEach((r, i) => { if (r === region) idx.push(i); });
		const paths = idx.map(i => raw[i].file.path), key = paths.join('\n');
		let hit = cache.get(region);
		if (!hit || hit.key !== key) { hit = { key, pos: placeRegionNotes(region, paths) }; cache.set(region, hit); }
		const pos = hit.pos;
		idx.forEach((i, k) => {
			const n = raw[i], lobe = lobes[assign[i]];
			out[i] = {
				id: i,
				path: n.file.path,
				title: n.title,
				lobe: lobe.name,
				lobeIndex: lobe.index,
				region,
				x: pos[k][0], y: pos[k][1], z: pos[k][2],
				updated: n.updated,
				tags: n.tags,
				type: n.type,
				summary: n.summary,
			};
		});
	}
	return out;
}
