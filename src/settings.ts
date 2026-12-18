import { App, Notice, PluginSettingTab, Setting, setIcon } from "obsidian";
import { getToolbarItemLabel } from "./actions";
import { t } from "./i18n";
import { CommandPickerModal, IconPickerModal } from "./modals";
import type TypingToolbarPlugin from "./main";
import {
	AnnotationStyle,
	DEFAULT_TOOLBAR_ITEMS,
	ToolbarItem,
} from "./types";

const ANNOTATION_STYLES: AnnotationStyle[] = [
	"amber",
	"sage",
	"sky",
	"rose",
	"lavender",
];

export class TypingToolbarSettingTab extends PluginSettingTab {
	private readonly plugin: TypingToolbarPlugin;

	constructor(app: App, plugin: TypingToolbarPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const strings = t();
		const { containerEl } = this;
		containerEl.empty();
		containerEl.addClass("tt-settings");

		// ─── General ─────────────────────────────────────────────────
		new Setting(containerEl)
			.setName(strings.settings.generalHeading)
			.setHeading();

		new Setting(containerEl)
			.setName(strings.settings.showDesktopToolbarName)
			.setDesc(strings.settings.showDesktopToolbarDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showDesktopToolbar)
					.onChange(async (value) => {
						this.plugin.settings.showDesktopToolbar = value;
						await this.plugin.saveSettings();
					})
			);

		// Mobile guidance card (clean soft surface, no left border)
		const mobileCard = containerEl.createDiv({ cls: "tt-info-card" });
		const mobileTitle = mobileCard.createDiv({ cls: "tt-info-card-title" });
		mobileTitle.createSpan({ cls: "tt-info-dot" });
		mobileTitle.createSpan({ text: strings.settings.mobileTipTitle });
		mobileCard.createDiv({
			text: strings.settings.mobileTipDesc,
			cls: "tt-info-card-desc",
		});

		// Annotation highlight tint
		const styleSetting = new Setting(containerEl)
			.setName(strings.settings.annotationStyleName)
			.setDesc(strings.settings.annotationStyleDesc)
			.addDropdown((dropdown) => {
				for (const style of ANNOTATION_STYLES) {
					dropdown.addOption(style, strings.settings.annotationStyles[style]);
				}
				dropdown
					.setValue(this.plugin.settings.annotationStyle)
					.onChange(async (value) => {
						this.plugin.settings.annotationStyle = value as AnnotationStyle;
						await this.plugin.saveSettings();
						this.display();
					});
			});

		const previewWrap = styleSetting.descEl.createDiv({
			cls: "tt-style-preview-row",
		});
		previewWrap.createSpan({
			text: strings.settings.annotationStylePreview,
			cls: "tt-annotated-text tt-style-preview-chip",
		});

		new Setting(containerEl)
			.setName(strings.settings.defaultCalloutCollapsedName)
			.setDesc(strings.settings.defaultCalloutCollapsedDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.defaultCalloutCollapsed)
					.onChange(async (value) => {
						this.plugin.settings.defaultCalloutCollapsed = value;
						await this.plugin.saveSettings();
					})
			);

		// ─── Toolbar Items & Custom Commands ─────────────────────────
		new Setting(containerEl)
			.setName(strings.settings.itemsHeading)
			.setDesc(strings.settings.itemsDesc)
			.setHeading();

		const actionRow = containerEl.createDiv({ cls: "tt-settings-actions" });

		const addBtn = actionRow.createEl("button", {
			text: strings.settings.addCommandBtn,
			cls: "mod-cta",
		});
		addBtn.addEventListener("click", () => {
			new CommandPickerModal(this.app, (cmd) => {
				const newItem: ToolbarItem = {
					id: `cmd:${cmd.id}:${Date.now()}`,
					kind: "command",
					commandId: cmd.id,
					icon: cmd.icon || "command",
					label: cmd.name,
					enabled: true,
				};
				this.plugin.settings.items.push(newItem);
				void this.plugin.saveSettings().then(() => this.display());
			}).open();
		});

		const resetBtn = actionRow.createEl("button", {
			text: strings.settings.resetDefaultsBtn,
		});
		resetBtn.addEventListener("click", () => {
			this.plugin.settings.items = DEFAULT_TOOLBAR_ITEMS.map((item) => ({
				...item,
			}));
			void this.plugin.saveSettings().then(() => {
				new Notice(strings.notices.resetDone);
				this.display();
			});
		});

		const listEl = containerEl.createDiv({ cls: "tt-items-list" });
		const items = this.plugin.settings.items;

		items.forEach((item, index) => {
			const row = listEl.createDiv({
				cls: `tt-item-row${item.enabled ? "" : " is-disabled"}`,
			});

			// Icon button (click to change icon)
			const iconBtn = row.createEl("button", {
				cls: "tt-item-icon-btn clickable-icon",
				attr: {
					type: "button",
					"aria-label": strings.settings.changeIconTooltip,
				},
			});
			setIcon(iconBtn, item.icon || "command");
			iconBtn.addEventListener("click", () => {
				new IconPickerModal(this.app, (iconName) => {
					item.icon = iconName;
					void this.plugin.saveSettings().then(() => this.display());
				}).open();
			});

			// Label + badge
			const meta = row.createDiv({ cls: "tt-item-meta" });
			meta.createDiv({
				text: getToolbarItemLabel(this.app, item),
				cls: "tt-item-title",
			});
			const subRow = meta.createDiv({ cls: "tt-item-sub" });
			subRow.createSpan({
				text:
					item.kind === "builtin"
						? strings.settings.builtinBadge
						: strings.settings.customBadge,
				cls: `tt-item-pill${item.kind === "command" ? " is-custom" : ""}`,
			});
			if (item.kind === "command" && item.commandId) {
				subRow.createSpan({
					text: item.commandId,
					cls: "tt-item-cmd-id",
				});
			}

			// Controls
			const controls = row.createDiv({ cls: "tt-item-controls" });

			const upBtn = controls.createEl("button", {
				cls: "clickable-icon",
				attr: {
					type: "button",
					"aria-label": strings.settings.moveUpTooltip,
				},
			});
			setIcon(upBtn, "arrow-up");
			if (index === 0) upBtn.disabled = true;
			upBtn.addEventListener("click", () => {
				if (index <= 0) return;
				const [moved] = items.splice(index, 1);
				items.splice(index - 1, 0, moved);
				void this.plugin.saveSettings().then(() => this.display());
			});

			const downBtn = controls.createEl("button", {
				cls: "clickable-icon",
				attr: {
					type: "button",
					"aria-label": strings.settings.moveDownTooltip,
				},
			});
			setIcon(downBtn, "arrow-down");
			if (index === items.length - 1) downBtn.disabled = true;
			downBtn.addEventListener("click", () => {
				if (index >= items.length - 1) return;
				const [moved] = items.splice(index, 1);
				items.splice(index + 1, 0, moved);
				void this.plugin.saveSettings().then(() => this.display());
			});

			if (item.kind === "command") {
				const delBtn = controls.createEl("button", {
					cls: "clickable-icon tt-item-delete",
					attr: {
						type: "button",
						"aria-label": strings.settings.deleteTooltip,
					},
				});
				setIcon(delBtn, "trash-2");
				delBtn.addEventListener("click", () => {
					items.splice(index, 1);
					void this.plugin.saveSettings().then(() => this.display());
				});
			}

			const toggle = controls.createEl("input", {
				cls: "tt-item-checkbox",
				attr: { type: "checkbox" },
			});
			toggle.checked = item.enabled;
			toggle.addEventListener("change", () => {
				item.enabled = toggle.checked;
				void this.plugin.saveSettings().then(() => this.display());
			});
		});
	}
}
