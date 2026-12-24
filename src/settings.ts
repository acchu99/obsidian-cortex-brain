import { App, PluginSettingTab, Setting } from 'obsidian';
import type CortexBrainPlugin from './main';
import { GroupingMode, OpenBehavior, ThemeId } from './types';
import { THEMES, THEME_ORDER } from './themes';

export class CortexSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: CortexBrainPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.settings;

		new Setting(containerEl)
			.setName('Default theme')
			.setDesc('Color theme of the brain. You can also switch with the dots in the view or the T key.')
			.addDropdown(d => {
				for (const id of THEME_ORDER) d.addOption(id, THEMES[id].name);
				d.setValue(s.theme).onChange(async v => { s.theme = v as ThemeId; await this.plugin.saveSettings(); this.plugin.refreshViews('theme'); });
			});

		new Setting(containerEl)
			.setName('Lobe grouping')
			.setDesc('How notes are grouped into brain lobes.')
			.addDropdown(d => d
				.addOption('folder', 'Top-level folder')
				.addOption('frontmatter-type', 'Frontmatter type')
				.addOption('tag', 'Primary tag')
				.setValue(s.groupingMode)
				.onChange(async v => { s.groupingMode = v as GroupingMode; await this.plugin.saveSettings(); this.plugin.refreshViews('index'); }));

		new Setting(containerEl)
			.setName('Excluded folders')
			.setDesc('Notes in these folders are left out. One folder path per line. Hidden folders are always skipped.')
			.addTextArea(t => {
				t.setPlaceholder('Templates\nArchive/Old').setValue(s.excludedFolders.join('\n'))
					.onChange(async v => {
						s.excludedFolders = v.split('\n').map(x => x.trim()).filter(Boolean);
						await this.plugin.saveSettings(); this.plugin.refreshViews('index');
					});
				t.inputEl.rows = 4;
			});

		new Setting(containerEl)
			.setName('Open note in')
			.setDesc('Where the open note button and double-click open a note. "Current leaf" replaces the Cortex Brain view.')
			.addDropdown(d => d
				.addOption('tab', 'New tab')
				.addOption('split', 'Split right')
				.addOption('current', 'Current leaf')
				.setValue(s.openBehavior)
				.onChange(async v => { s.openBehavior = v as OpenBehavior; await this.plugin.saveSettings(); }));
	}
}
