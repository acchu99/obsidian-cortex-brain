import { Plugin, WorkspaceLeaf } from 'obsidian';
import { CortexSettings, DEFAULT_SETTINGS } from './types';
import { CortexBrainView, VIEW_TYPE_CORTEX_BRAIN } from './view';
import { CortexSettingTab } from './settings';
import { isThemeId } from './themes';

export default class CortexBrainPlugin extends Plugin {
	settings: CortexSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();
		this.registerView(VIEW_TYPE_CORTEX_BRAIN, leaf => new CortexBrainView(leaf, this));
		this.addRibbonIcon('brain', 'Open Cortex Brain', () => { void this.activateView(); });
		this.addCommand({ id: 'open-cortex-brain', name: 'Open Cortex Brain', callback: () => { void this.activateView(); } });
		this.addSettingTab(new CortexSettingTab(this.app, this));
	}

	onunload(): void {
		this.app.workspace.detachLeavesOfType(VIEW_TYPE_CORTEX_BRAIN);
	}

	async activateView(): Promise<void> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_CORTEX_BRAIN)[0];
		let leaf: WorkspaceLeaf | null = existing ?? null;
		if (!leaf) {
			leaf = workspace.getLeaf('tab');
			await leaf.setViewState({ type: VIEW_TYPE_CORTEX_BRAIN, active: true });
		}
		await workspace.revealLeaf(leaf);
	}

	/** Push settings changes into any open views. */
	refreshViews(kind: 'theme' | 'index'): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CORTEX_BRAIN)) {
			const v = leaf.view;
			if (v instanceof CortexBrainView) v.onSettingsChanged(kind);
		}
	}

	async loadSettings(): Promise<void> {
		const data = (await this.loadData()) as Partial<CortexSettings> | null;
		const s = { ...DEFAULT_SETTINGS, ...(data ?? {}) };
		if (!isThemeId(s.theme)) s.theme = DEFAULT_SETTINGS.theme;
		if (!Array.isArray(s.excludedFolders)) s.excludedFolders = [];
		this.settings = s;
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
