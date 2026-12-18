import {
	App,
	Command,
	FuzzyMatch,
	FuzzySuggestModal,
	Modal,
	Notice,
	Platform,
	TFile,
	setIcon,
} from "obsidian";
import { t } from "./i18n";
import { CURATED_ICONS } from "./types";
import {
	WikiLinkSuggestController,
	attachWikiLinkSuggest,
} from "./wikilink-suggest";

interface ObsidianAppWithCommands extends App {
	commands: {
		listCommands(): Command[];
		executeCommandById(id: string): boolean;
		findCommand(id: string): Command | undefined;
	};
}

export function getAppCommands(app: App): ObsidianAppWithCommands["commands"] {
	return (app as ObsidianAppWithCommands).commands;
}

/**
 * Searchable picker for inserting a [[wikilink]] to any Markdown or Canvas file.
 */
class NoteLinkPickerModal extends FuzzySuggestModal<TFile> {
	private readonly onPick: (file: TFile) => void;

	constructor(app: App, onPick: (file: TFile) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder(t().annotationModal.linkPickerPlaceholder);
	}

	getItems(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter((f) => f.extension === "md" || f.extension === "canvas")
			.sort((a, b) => b.stat.mtime - a.stat.mtime);
	}

	getItemText(file: TFile): string {
		return `${file.basename} ${file.path}`;
	}

	renderSuggestion(match: FuzzyMatch<TFile>, el: HTMLElement): void {
		el.addClass("tt-suggest-item");
		const iconEl = el.createSpan({ cls: "tt-suggest-icon" });
		setIcon(
			iconEl,
			match.item.extension === "canvas" ? "layout-dashboard" : "file-text"
		);
		const textWrap = el.createDiv({ cls: "tt-suggest-text" });
		textWrap.createDiv({
			text: match.item.extension === "md" ? match.item.basename : match.item.name,
			cls: "tt-suggest-title",
		});
		if (match.item.parent && match.item.parent.path) {
			textWrap.createDiv({
				text: `${match.item.parent.path}/`,
				cls: "tt-suggest-sub",
			});
		}
	}

	onChooseItem(file: TFile): void {
		this.onPick(file);
	}
}

/**
 * Modal for entering footnote annotation text for selected text.
 * Supports `[[` and Chinese `【【` auto-conversion + live wikilink dropdown.
 */
export class AnnotationInputModal extends Modal {
	private readonly selectedText: string;
	private readonly onSubmit: (content: string) => void;
	private textareaEl: HTMLTextAreaElement | null = null;
	private wikiSuggest: WikiLinkSuggestController | null = null;

	constructor(app: App, selectedText: string, onSubmit: (content: string) => void) {
		super(app);
		this.selectedText = selectedText;
		this.onSubmit = onSubmit;
	}

	onOpen(): void {
		const strings = t();
		const { contentEl } = this;
		contentEl.empty();
		this.modalEl.addClass("tt-annotation-modal");

		contentEl.createEl("h3", {
			text: strings.annotationModal.title,
			cls: "tt-modal-title",
		});

		const previewCard = contentEl.createDiv({ cls: "tt-selected-preview" });
		previewCard.createDiv({
			text: strings.annotationModal.selectedPreview,
			cls: "tt-selected-preview-label",
		});
		const previewText =
			this.selectedText.length > 140
				? `${this.selectedText.slice(0, 140)}…`
				: this.selectedText;
		previewCard.createDiv({
			text: previewText,
			cls: "tt-selected-preview-text",
		});

		const editorWrap = contentEl.createDiv({ cls: "tt-annotation-editor-wrap" });
		const textarea = editorWrap.createEl("textarea", {
			cls: "tt-annotation-textarea",
			attr: {
				placeholder: strings.annotationModal.placeholder,
				rows: "4",
			},
		});
		this.textareaEl = textarea;
		this.wikiSuggest = attachWikiLinkSuggest(this.app, textarea, editorWrap);

		textarea.addEventListener("keydown", (evt) => {
			if (this.wikiSuggest?.isOpen()) return;
			if ((evt.metaKey || evt.ctrlKey) && evt.key === "Enter") {
				evt.preventDefault();
				this.handleSubmit();
			}
		});

		const footer = contentEl.createDiv({ cls: "tt-modal-footer" });
		const leftGroup = footer.createDiv({ cls: "tt-modal-footer-left" });

		const linkBtn = leftGroup.createEl("button", {
			cls: "tt-btn-link-insert",
			attr: { type: "button" },
		});
		const linkIcon = linkBtn.createSpan({ cls: "tt-btn-link-icon" });
		setIcon(linkIcon, "link");
		linkBtn.createSpan({ text: strings.annotationModal.insertLinkBtn });
		linkBtn.addEventListener("click", () => {
			this.wikiSuggest?.hide();
			new NoteLinkPickerModal(this.app, (file) => {
				this.insertWikiLinkAtCursor(file);
			}).open();
		});

		const modKey = Platform.isMacOS ? "⌘" : "Ctrl";
		leftGroup.createSpan({
			text: strings.annotationModal.hint(modKey),
			cls: "tt-modal-hint",
		});

		const actions = footer.createDiv({ cls: "tt-modal-actions" });
		const cancelBtn = actions.createEl("button", {
			text: strings.annotationModal.cancel,
			cls: "tt-btn-secondary",
			attr: { type: "button" },
		});
		cancelBtn.addEventListener("click", () => this.close());

		const confirmBtn = actions.createEl("button", {
			text: strings.annotationModal.confirm,
			cls: "mod-cta",
			attr: { type: "button" },
		});
		confirmBtn.addEventListener("click", () => this.handleSubmit());

		window.setTimeout(() => textarea.focus(), 20);
	}

	private insertWikiLinkAtCursor(file: TFile): void {
		const textarea = this.textareaEl;
		if (!textarea) return;
		const start = textarea.selectionStart ?? textarea.value.length;
		const end = textarea.selectionEnd ?? start;
		const activeFile = this.app.workspace.getActiveFile();
		const linkText = this.app.fileManager.generateMarkdownLink(
			file,
			activeFile?.path ?? ""
		);
		textarea.value =
			textarea.value.slice(0, start) + linkText + textarea.value.slice(end);
		const newPos = start + linkText.length;
		textarea.setSelectionRange(newPos, newPos);
		textarea.focus();
	}

	private handleSubmit(): void {
		const value = this.textareaEl?.value.trim() ?? "";
		if (!value) {
			new Notice(t().notices.annotationEmpty);
			this.textareaEl?.focus();
			return;
		}
		this.close();
		this.onSubmit(value);
	}

	onClose(): void {
		this.wikiSuggest?.destroy();
		this.wikiSuggest = null;
		this.contentEl.empty();
	}
}

/**
 * Searchable picker for any registered Obsidian command.
 */
export class CommandPickerModal extends FuzzySuggestModal<Command> {
	private readonly onPick: (command: Command) => void;

	constructor(app: App, onPick: (command: Command) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder(t().settings.commandPickerPlaceholder);
	}

	getItems(): Command[] {
		return getAppCommands(this.app)
			.listCommands()
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name));
	}

	getItemText(item: Command): string {
		return `${item.name} (${item.id})`;
	}

	renderSuggestion(match: FuzzyMatch<Command>, el: HTMLElement): void {
		el.addClass("tt-suggest-item");
		const iconEl = el.createSpan({ cls: "tt-suggest-icon" });
		setIcon(iconEl, match.item.icon || "command");
		const textWrap = el.createDiv({ cls: "tt-suggest-text" });
		textWrap.createDiv({ text: match.item.name, cls: "tt-suggest-title" });
		textWrap.createDiv({ text: match.item.id, cls: "tt-suggest-sub" });
	}

	onChooseItem(item: Command): void {
		this.onPick(item);
	}
}

/**
 * Searchable Lucide icon picker with live SVG previews.
 */
export class IconPickerModal extends FuzzySuggestModal<string> {
	private readonly onPick: (iconName: string) => void;

	constructor(app: App, onPick: (iconName: string) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder(t().settings.iconPickerPlaceholder);
	}

	getItems(): string[] {
		return CURATED_ICONS;
	}

	getItemText(iconName: string): string {
		return iconName;
	}

	renderSuggestion(match: FuzzyMatch<string>, el: HTMLElement): void {
		el.addClass("tt-suggest-item");
		const iconEl = el.createSpan({ cls: "tt-suggest-icon" });
		setIcon(iconEl, match.item);
		el.createSpan({ text: match.item, cls: "tt-suggest-title" });
	}

	onChooseItem(iconName: string): void {
		this.onPick(iconName);
	}
}

const IMAGE_EXTENSIONS = new Set([
	"png",
	"jpg",
	"jpeg",
	"webp",
	"gif",
	"svg",
	"avif",
	"bmp",
]);

/**
 * Searchable picker for choosing an existing image file from the vault.
 */
export class VaultImagePickerModal extends FuzzySuggestModal<TFile> {
	private readonly onPick: (file: TFile) => void;

	constructor(app: App, onPick: (file: TFile) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder(t().blocks.imagePickerPlaceholder);
	}

	getItems(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter((f) => IMAGE_EXTENSIONS.has(f.extension.toLowerCase()))
			.sort((a, b) => b.stat.mtime - a.stat.mtime);
	}

	getItemText(file: TFile): string {
		return `${file.name} ${file.path}`;
	}

	renderSuggestion(match: FuzzyMatch<TFile>, el: HTMLElement): void {
		el.addClass("tt-suggest-item");
		const iconEl = el.createSpan({ cls: "tt-suggest-icon" });
		setIcon(iconEl, "image");
		const textWrap = el.createDiv({ cls: "tt-suggest-text" });
		textWrap.createDiv({ text: match.item.name, cls: "tt-suggest-title" });
		if (match.item.parent && match.item.parent.path) {
			textWrap.createDiv({
				text: `${match.item.parent.path}/`,
				cls: "tt-suggest-sub",
			});
		}
	}

	onChooseItem(file: TFile): void {
		this.onPick(file);
	}
}
