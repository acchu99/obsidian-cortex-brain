import { ItemView, TFile, WorkspaceLeaf } from 'obsidian';
import type CortexBrainPlugin from './main';
import { BrainNote, LobeInfo, REGION_LABELS, ThemeId, VaultIndex } from './types';
import { BrainRenderer } from './brain-renderer';
import { THEMES, THEME_ORDER } from './themes';
import { VaultIndexer } from './vault-indexer';

export const VIEW_TYPE_CORTEX_BRAIN = 'cortex-brain-view';
const SYNC_DEBOUNCE_MS = 350;

function timeAgo(ms: number): string {
	const s = Math.max(0, (Date.now() - ms) / 1000);
	if (s < 60) return 'just now';
	if (s < 3600) return Math.floor(s / 60) + 'm ago';
	if (s < 86400) return Math.floor(s / 3600) + 'h ago';
	return Math.floor(s / 86400) + 'd ago';
}

export class CortexBrainView extends ItemView {
	private indexer: VaultIndexer;
	private renderer: BrainRenderer | null = null;
	private index: VaultIndex = { notes: [], synapses: [], lobes: [] };
	private root!: HTMLElement;
	private lobeFilter: string | null = null;
	private query = '';
	private railOn = true;
	private lastSync = Date.now();
	private debounce: number | null = null;
	private statusTimer: number | null = null;
	private dirty = false;
	private indexing = false;

	/* elements */
	private elNotes!: HTMLElement; private elLinks!: HTMLElement; private elSynced!: HTMLElement; private elStatus!: HTMLElement;
	private elThemes!: HTMLElement; private syncBtn!: HTMLButtonElement; private railBtn!: HTMLButtonElement; private rail!: HTMLElement;
	private elPills!: HTMLElement; private elFocus!: HTMLElement; private elBadge!: HTMLElement; private elTitle!: HTMLElement;
	private elSum!: HTMLElement; private elMeta!: HTMLElement; private elLinkHead!: HTMLElement; private elLinked!: HTMLElement;
	private openBtn!: HTMLButtonElement; private elEmpty!: HTMLElement;

	constructor(leaf: WorkspaceLeaf, private plugin: CortexBrainPlugin) {
		super(leaf);
		this.indexer = new VaultIndexer(this.app);
	}

	getViewType(): string { return VIEW_TYPE_CORTEX_BRAIN; }
	getDisplayText(): string { return 'Cortex Brain'; }
	getIcon(): string { return 'brain'; }

	async onOpen(): Promise<void> {
		const host = this.contentEl;
		host.empty();
		host.style.padding = '0';
		host.style.overflow = 'hidden';
		this.root = host.createDiv({ cls: 'cortex-brain-root' });
		this.root.tabIndex = 0;
		this.buildChrome();

		this.renderer = new BrainRenderer(this.root, {
			onFocus: n => this.renderFocus(n),
			onOpen: n => { void this.openNote(n); },
		});
		this.renderer.setTheme(this.plugin.settings.theme, true);
		this.syncThemeDots();

		this.registerDomEvent(this.root, 'keydown', e => this.onKey(e));
		this.registerDomEvent(this.root, 'pointerdown', () => { if (document.activeElement?.tagName !== 'INPUT') this.root.focus({ preventScroll: true }); });

		// live auto-sync: any vault or metadata change re-indexes after a short debounce
		const queue = () => this.scheduleSync();
		this.registerEvent(this.app.vault.on('create', queue));
		this.registerEvent(this.app.vault.on('modify', queue));
		this.registerEvent(this.app.vault.on('delete', queue));
		this.registerEvent(this.app.vault.on('rename', queue));
		this.registerEvent(this.app.metadataCache.on('resolved', queue));
		this.registerInterval(window.setInterval(() => { this.renderSyncTime(); this.renderMeta(); }, 15000));

		this.app.workspace.onLayoutReady(() => { void this.reindex(false); });
		this.root.focus({ preventScroll: true });
	}

	async onClose(): Promise<void> {
		if (this.debounce !== null) window.clearTimeout(this.debounce);
		if (this.statusTimer !== null) window.clearTimeout(this.statusTimer);
		this.debounce = this.statusTimer = null;
		this.renderer?.destroy();
		this.renderer = null;
		this.contentEl.empty();
	}

	onSettingsChanged(kind: 'theme' | 'index'): void {
		if (kind === 'theme') { this.renderer?.setTheme(this.plugin.settings.theme); this.syncThemeDots(); }
		else { this.lobeFilter = null; this.scheduleSync(); }
	}

	/* ---------------- chrome ---------------- */

	private buildChrome(): void {
		const root = this.root;
		const top = root.createEl('header', { cls: 'cb-top' });
		const brand = top.createDiv({ cls: 'cb-brand' });
		brand.createSpan({ cls: 'cb-dot' });
		const bt = brand.createSpan({ text: 'CORTEX ' });
		bt.createEl('i', { text: '//' });
		bt.appendText(' SECOND BRAIN');

		const stats = top.createDiv({ cls: 'cb-stats' });
		this.elNotes = stats.createSpan({ text: '0' });
		stats.appendText('\u00A0notes\u00A0\u00B7\u00A0');
		this.elLinks = stats.createSpan({ text: '0' });
		stats.appendText('\u00A0links\u00A0\u00B7\u00A0synced\u00A0');
		this.elSynced = stats.createSpan({ text: '--' });
		this.elStatus = stats.createSpan({ cls: 'cb-status' });

		const right = top.createDiv({ cls: 'cb-right-top' });
		this.elThemes = right.createDiv({ cls: 'cb-themes', attr: { role: 'group', 'aria-label': 'Color theme' } });
		for (const id of THEME_ORDER) {
			const b = this.elThemes.createEl('button', { cls: 'cb-sw', attr: { type: 'button', title: THEMES[id].name, 'aria-label': `${THEMES[id].name} theme`, 'data-k': id } });
			b.style.setProperty('--c', THEMES[id].sw);
			b.addEventListener('click', () => this.setTheme(id));
		}
		this.syncBtn = right.createEl('button', { cls: 'cb-sync-btn', attr: { type: 'button' } });
		this.syncBtn.appendText('SYNC VAULT ');
		this.syncBtn.createEl('kbd', { text: 'S' });
		this.syncBtn.addEventListener('click', () => this.manualSync());
		this.railBtn = right.createEl('button', { cls: 'cb-rail-btn', text: 'Hide', attr: { type: 'button', 'aria-pressed': 'false' } });
		this.railBtn.addEventListener('click', () => this.toggleRail());

		this.rail = root.createEl('aside', { cls: 'cb-rail' });
		const filters = this.rail.createDiv({ cls: 'cb-filters' });
		this.elPills = filters.createDiv({ cls: 'cb-pills' });
		const search = filters.createEl('input', { cls: 'cb-search', attr: { type: 'text', placeholder: 'Filter notes\u2026', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Quick filter notes' } });
		search.addEventListener('input', () => { this.query = search.value; this.applyFilter(); });
		search.addEventListener('keydown', e => { if (e.key === 'Escape') search.blur(); e.stopPropagation(); });

		this.elEmpty = this.rail.createDiv({ cls: 'cb-empty', text: 'No notes yet. Create a note and it appears here.' });
		this.elFocus = this.rail.createDiv({ cls: 'cb-focus' });
		this.elBadge = this.elFocus.createSpan({ cls: 'cb-badge' });
		this.elBadge.createEl('i'); this.elBadge.createSpan();
		this.elTitle = this.elFocus.createEl('h2', { cls: 'cb-title' });
		this.elSum = this.elFocus.createEl('p', { cls: 'cb-sum' });
		this.elMeta = this.elFocus.createDiv({ cls: 'cb-meta' });
		this.elLinkHead = this.elFocus.createDiv({ cls: 'cb-lbl', text: 'LINKED' });
		this.elLinked = this.elFocus.createEl('ul', { cls: 'cb-linked' });
		this.openBtn = this.elFocus.createEl('button', { cls: 'cb-open-btn', text: 'OPEN NOTE', attr: { type: 'button' } });
		this.openBtn.addEventListener('click', () => { const n = this.renderer?.focused; if (n) void this.openNote(n); });

		root.createDiv({ cls: 'cb-hint', text: 'Drag to rotate \u00B7 Scroll to zoom \u00B7 Click a node \u00B7 Double-click to open \u00B7 T themes \u00B7 S sync' });
	}

	private onKey(e: KeyboardEvent): void {
		const t = e.target as HTMLElement | null;
		if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === 's' || e.key === 'S') { e.preventDefault(); this.manualSync(); }
		else if (e.key === 't' || e.key === 'T') {
			e.preventDefault();
			this.setTheme(THEME_ORDER[(THEME_ORDER.indexOf(this.plugin.settings.theme) + 1) % THEME_ORDER.length]);
		}
	}

	private setTheme(id: ThemeId): void {
		this.plugin.settings.theme = id;
		void this.plugin.saveSettings();
		this.renderer?.setTheme(id);
		this.syncThemeDots();
	}

	private syncThemeDots(): void {
		const cur = this.plugin.settings.theme;
		this.elThemes.querySelectorAll<HTMLElement>('.cb-sw').forEach(b => {
			const on = b.dataset.k === cur;
			b.toggleClass('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
		});
	}

	private toggleRail(): void {
		this.railOn = !this.railOn;
		this.root.toggleClass('rail-off', !this.railOn);
		this.railBtn.setText(this.railOn ? 'Hide' : 'Panel');
		this.railBtn.setAttribute('aria-pressed', this.railOn ? 'false' : 'true');
		this.renderer?.setRailOpen(this.railOn);
	}

	/* ---------------- sync ---------------- */

	private scheduleSync(): void {
		if (this.debounce !== null) window.clearTimeout(this.debounce);
		this.debounce = window.setTimeout(() => { this.debounce = null; void this.reindex(true); }, SYNC_DEBOUNCE_MS);
	}

	private manualSync(): void {
		if (this.debounce !== null) { window.clearTimeout(this.debounce); this.debounce = null; }
		void this.reindex(true);
	}

	/** Re-read the vault. With `animate`, the scan sweep plays and the data swaps at its midpoint. */
	private async reindex(animate: boolean): Promise<void> {
		const r = this.renderer;
		if (!r) return;
		if (this.indexing || r.syncing) { this.dirty = true; return; }
		this.indexing = true;
		let next: VaultIndex;
		try { next = await this.indexer.index(this.plugin.settings); }
		catch (e) { console.error('Cortex Brain: indexing failed', e); this.indexing = false; return; }
		this.indexing = false;
		if (!this.renderer) return; // closed while indexing

		const prev = new Set(this.index.notes.map(n => n.path));
		const apply = (): string => {
			const added = next.notes.filter(n => !prev.has(n.path)).length;
			const gone = prev.size - (next.notes.length - added);
			this.index = next;
			if (this.lobeFilter !== null && !next.lobes.some(l => l.name === this.lobeFilter)) this.lobeFilter = null;
			this.renderer?.setData(next.notes, next.synapses, next.lobes);
			this.applyFilter();
			this.lastSync = Date.now();
			this.renderLobes(); this.renderCounters(); this.renderSyncTime();
			if (added || gone > 0) return `\u25CF ${added ? '+' + added : ''}${added && gone > 0 ? ' ' : ''}${gone > 0 ? '\u2212' + gone : ''} notes`;
			return '\u25CF up to date';
		};
		if (!animate || !this.loaded) { apply(); this.loaded = true; this.elStatus.setText(''); return this.afterSync(); }
		this.elStatus.setText('\u25CF syncing\u2026'); this.elStatus.addClass('sync'); this.syncBtn.disabled = true;
		if (!r.startSync(apply, msg => {
			this.elStatus.removeClass('sync'); this.elStatus.setText(msg); this.syncBtn.disabled = false;
			if (this.statusTimer !== null) window.clearTimeout(this.statusTimer);
			this.statusTimer = window.setTimeout(() => { if (!this.renderer?.syncing) this.elStatus.setText(''); }, 3500);
			this.afterSync();
		})) { this.syncBtn.disabled = false; this.dirty = true; }
	}
	private loaded = false;

	private afterSync(): void {
		if (this.dirty) { this.dirty = false; this.scheduleSync(); }
	}

	/* ---------------- rail rendering ---------------- */

	private applyFilter(): void { this.renderer?.setFilter(this.lobeFilter, this.query); }

	private renderLobes(): void {
		const r = this.renderer; if (!r) return;
		r.setHoverLobe(null); // the hovered pill is about to be replaced
		this.elPills.empty();
		const mk = (key: string | null, label: string, color: string, count?: number) => {
			const b = this.elPills.createEl('button', { cls: 'cb-pill' + (this.lobeFilter === key ? ' on' : ''), attr: { type: 'button' } });
			const dot = b.createEl('i'); dot.style.background = color; dot.style.color = color;
			b.appendText(label);
			if (count !== undefined) b.setAttribute('title', `${label}: ${count} notes`);
			b.addEventListener('pointerenter', () => r.setHoverLobe(key));
			b.addEventListener('pointerleave', () => r.setHoverLobe(null));
			b.addEventListener('click', () => { this.lobeFilter = key; this.applyFilter(); this.renderLobes(); });
		};
		mk(null, 'All', 'var(--cy2)');
		this.index.lobes.forEach((l: LobeInfo) => mk(l.name, l.name, r.lobeColor(l.index), l.count));
	}

	private renderCounters(): void {
		this.elNotes.setText(String(this.index.notes.length));
		this.elLinks.setText(String(this.index.synapses.length));
		for (const el of [this.elNotes, this.elLinks]) { el.addClass('flash'); window.setTimeout(() => el.removeClass('flash'), 900); }
	}
	private renderSyncTime(): void { this.elSynced.setText(timeAgo(this.lastSync)); }

	private renderMeta(): void {
		const n = this.renderer?.focused; if (!n || !this.renderer) return;
		const k = this.renderer.neighbors(n).length;
		this.elMeta.setText(`${k} ${k === 1 ? 'link' : 'links'} \u00B7 updated ${timeAgo(n.updated)}`);
	}

	private renderFocus(n: BrainNote | null): void {
		const r = this.renderer;
		this.rail.toggleClass('empty', !n);
		if (!n || !r) return;
		const nb = r.neighbors(n);
		const col = r.lobeColor(n.lobeIndex);
		this.elBadge.style.color = col;
		this.elBadge.querySelector('span')?.setText(`${n.lobe.length > 22 ? n.lobe.slice(0, 21) + '\u2026' : n.lobe} \u00B7 ${REGION_LABELS[n.region]}`);
		this.elTitle.setText(n.title);
		this.elSum.setText(n.summary || 'No summary yet.');
		this.elSum.setAttribute('title', n.summary);
		this.renderMeta();
		this.elLinkHead.setText('LINKED \u00B7 ' + nb.length);
		this.elLinked.empty();
		for (const m of nb) {
			const li = this.elLinked.createEl('li');
			const dot = li.createEl('i'); dot.style.background = r.lobeColor(m.lobeIndex); dot.style.color = r.lobeColor(m.lobeIndex);
			li.createSpan({ text: m.title });
			li.addEventListener('click', () => r.focusNote(m));
		}
	}

	/* ---------------- open note ---------------- */

	private async openNote(n: BrainNote): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(n.path);
		if (!(file instanceof TFile)) return;
		const mode = this.plugin.settings.openBehavior;
		const leaf = mode === 'split' ? this.app.workspace.getLeaf('split', 'vertical')
			: mode === 'current' ? this.app.workspace.getLeaf(false)
			: this.app.workspace.getLeaf('tab');
		await leaf.openFile(file);
	}
}
