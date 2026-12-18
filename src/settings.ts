import {
	App,
	Notice,
	PluginSettingTab,
	Setting,
	SettingDefinitionItem,
	setIcon,
} from "obsidian";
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

	/**
	 * Declarative settings for Obsidian 1.13+ (enables Settings search).
	 * `display()` below stays as fallback for older versions.
	 */
	getSettingDefinitions(): SettingDefinitionItem[] {
		const strings = t();
		const styleOptions: Record<string, string> = {};
		for (const style of ANNOTATION_STYLES) {
			styleOptions[style] = strings.settings.annotationStyles[style];
		}
		return [
			{
				type: "group",
				heading: strings.settings.generalHeading,
				items: [
					{
						name: strings.settings.showDesktopToolbarName,
						desc: strings.settings.showDesktopToolbarDesc,
						control: { type: "toggle", key: "showDesktopToolbar" },
					},
					{
						name: strings.settings.mobileTipTitle,
						desc: strings.settings.mobileTipDesc,
						render: (setting) => {
							setting.settingEl.addClass("tt-info-setting");
						},
					},
					{
						name: strings.settings.annotationStyleName,
						desc: strings.settings.annotationStyleDesc,
						control: {
							type: "dropdown",
							key: "annotationStyle",
							options: styleOptions,
						},
					},
					{
						name: strings.settings.defaultCalloutCollapsedName,
						desc: strings.settings.defaultCalloutCollapsedDesc,
						control: { type: "toggle", key: "defaultCalloutCollapsed" },
					},
				],
			},
			{
				type: "group",
				heading: strings.settings.itemsHeading,
				desc: strings.settings.itemsDesc,
				items: [
					{
						name: strings.settings.itemsHeading,
						render: (setting) => {
							setting.settingEl.empty();
							setting.settingEl.addClass("tt-custom-list-setting");
							this.renderItemsManager(setting.settingEl);
						},
					},
				],
			},
		];
	}

	private renderItemsManager(hostEl: HTMLElement): void {
		const strings = t();
		hostEl.empty();

		const actionRow = hostEl.createDiv({ cls: "tt-settings-actions" });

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
				void this.plugin.saveSettings().then(() => this.renderItemsManager(hostEl));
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
				this.renderItemsManager(hostEl);
			});
		});

		const listEl = hostEl.createDiv({ cls: "tt-items-list" });
		const items = this.plugin.settings.items;
		let dragId: string | null = null;

		const clearDropIndicators = () => {
			listEl.querySelectorAll(".tt-item-row").forEach((el) => {
				el.removeClass("is-drop-before");
				el.removeClass("is-drop-after");
			});
		};

		items.forEach((item, index) => {
			const row = listEl.createDiv({
				cls: `tt-item-row${item.enabled ? "" : " is-disabled"}`,
				attr: { draggable: "true", "data-item-id": item.id },
			});

			const grip = row.createSpan({ cls: "tt-drag-handle" });
			setIcon(grip, "grip-vertical");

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
					void this.plugin.saveSettings().then(() => this.renderItemsManager(hostEl));
				}).open();
			});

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

			const controls = row.createDiv({ cls: "tt-item-controls" });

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
					void this.plugin.saveSettings().then(() => this.renderItemsManager(hostEl));
				});
			}

			const toggle = controls.createEl("input", {
				cls: "tt-item-checkbox",
				attr: { type: "checkbox" },
			});
			toggle.checked = item.enabled;
			toggle.addEventListener("change", () => {
				item.enabled = toggle.checked;
				void this.plugin.saveSettings().then(() => this.renderItemsManager(hostEl));
			});

			row.addEventListener("dragstart", (evt) => {
				dragId = item.id;
				row.addClass("is-dragging");
				if (evt.dataTransfer) {
					evt.dataTransfer.effectAllowed = "move";
					evt.dataTransfer.setData("text/plain", item.id);
				}
			});

			row.addEventListener("dragend", () => {
				dragId = null;
				row.removeClass("is-dragging");
				clearDropIndicators();
			});

			row.addEventListener("dragover", (evt) => {
				if (!dragId || dragId === item.id) return;
				evt.preventDefault();
				if (evt.dataTransfer) evt.dataTransfer.dropEffect = "move";
				clearDropIndicators();
				const rect = row.getBoundingClientRect();
				const after = evt.clientY > rect.top + rect.height / 2;
				row.addClass(after ? "is-drop-after" : "is-drop-before");
			});

			row.addEventListener("dragleave", () => {
				row.removeClass("is-drop-before");
				row.removeClass("is-drop-after");
			});

			row.addEventListener("drop", (evt) => {
				evt.preventDefault();
				const fromId = dragId || evt.dataTransfer?.getData("text/plain");
				const dropAfter = row.hasClass("is-drop-after");
				clearDropIndicators();
				if (!fromId || fromId === item.id) return;

				const fromIdx = items.findIndex((i) => i.id === fromId);
				if (fromIdx < 0) return;
				const [moved] = items.splice(fromIdx, 1);
				const toIdx = items.findIndex((i) => i.id === item.id);
				if (toIdx < 0) return;
				items.splice(dropAfter ? toIdx + 1 : toIdx, 0, moved);

				void this.plugin.saveSettings().then(() => this.renderItemsManager(hostEl));
			});
		});
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === "showDesktopToolbar" && typeof value === "boolean") {
			this.plugin.settings.showDesktopToolbar = value;
		} else if (key === "annotationStyle" && typeof value === "string") {
			this.plugin.settings.annotationStyle = value as AnnotationStyle;
		} else if (key === "defaultCalloutCollapsed" && typeof value === "boolean") {
			this.plugin.settings.defaultCalloutCollapsed = value;
		}
		await this.plugin.saveSettings();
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

		const managerHost = containerEl.createDiv();
		this.renderItemsManager(managerHost);
	}
}
