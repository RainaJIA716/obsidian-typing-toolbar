import { Editor, Plugin, WorkspaceWindow } from "obsidian";
import { runBuiltinAction } from "./actions";
import {
	AnnotationPopoverManager,
	createAnnotationEditorExtension,
	processAnnotatedMarks,
} from "./annotation-view";
import { CALLOUT_FENCE, COLUMNS_FENCE } from "./blocks";
import { t } from "./i18n";
import { TypingToolbarSettingTab } from "./settings";
import { ToolbarManager } from "./toolbar";
import { renderCalloutBlock, renderColumnsBlock } from "./visual-blocks";
import {
	AnnotationStyle,
	BuiltinActionId,
	DEFAULT_SETTINGS,
	DEFAULT_TOOLBAR_ITEMS,
	ToolbarItem,
	TypingToolbarSettings,
} from "./types";

const BUILTIN_COMMANDS: Array<{ id: BuiltinActionId; icon: string }> = [
	{ id: "undo", icon: "undo-2" },
	{ id: "redo", icon: "redo-2" },
	{ id: "clear-format", icon: "eraser" },
	{ id: "clean-whitespace", icon: "pilcrow" },
	{ id: "merge-lines", icon: "wrap-text" },
	{ id: "insert-table", icon: "table" },
	{ id: "insert-quote", icon: "quote" },
	{ id: "insert-code-block", icon: "file-code" },
	{ id: "insert-inline-code", icon: "code" },
	{ id: "insert-annotation", icon: "message-square-plus" },
	{ id: "insert-callout", icon: "sticky-note" },
	{ id: "insert-two-columns", icon: "columns" },
	{ id: "insert-template", icon: "layout-template" },
];

const ANNOTATION_STYLE_CLASSES: Record<AnnotationStyle, string> = {
	amber: "tt-annot-amber",
	sage: "tt-annot-sage",
	sky: "tt-annot-sky",
	rose: "tt-annot-rose",
	lavender: "tt-annot-lavender",
};

export default class TypingToolbarPlugin extends Plugin {
	settings: TypingToolbarSettings = { ...DEFAULT_SETTINGS };
	private toolbarManager: ToolbarManager | null = null;
	private popoverManager: AnnotationPopoverManager | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();

		// 1. Register all built-in commands with icons (desktop + mobile native toolbar)
		const strings = t();
		for (const cmd of BUILTIN_COMMANDS) {
			this.addCommand({
				id: cmd.id,
				name: strings.actions[cmd.id],
				icon: cmd.icon,
				editorCallback: (editor: Editor) => {
					runBuiltinAction(this.app, editor, cmd.id, this.settings);
				},
			});
		}

		// 2. Register annotation decorations (Live Preview) & Reading View post-processor
		this.registerEditorExtension(createAnnotationEditorExtension());
		this.registerMarkdownPostProcessor(processAnnotatedMarks);

		// 2b. Register visual no-code Two-Column & Callout blocks
		this.registerMarkdownCodeBlockProcessor(COLUMNS_FENCE, (source, el, ctx) => {
			renderColumnsBlock(this.app, source, el, ctx);
		});
		this.registerMarkdownCodeBlockProcessor(CALLOUT_FENCE, (source, el, ctx) => {
			renderCalloutBlock(this.app, source, el, ctx);
		});

		// 3. Annotation hover (desktop) / tap (mobile) popover
		this.popoverManager = new AnnotationPopoverManager(this.app, this);
		this.popoverManager.attachToDocument(document);
		this.registerEvent(
			this.app.workspace.on("window-open", (win: WorkspaceWindow) => {
				this.popoverManager?.attachToDocument(win.doc);
				this.applyAnnotationStyleClass(win.doc);
			})
		);

		// 4. Desktop floating bottom toolbar
		this.toolbarManager = new ToolbarManager(this.app, () => this.settings);
		this.registerEvent(
			this.app.workspace.on("layout-change", () => {
				this.toolbarManager?.syncAll();
			})
		);
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => {
				this.popoverManager?.hideNow();
				this.toolbarManager?.syncAll();
			})
		);
		this.registerEvent(
			this.app.workspace.on("file-open", () => {
				this.popoverManager?.hideNow();
				this.toolbarManager?.syncAll();
			})
		);

		this.applyAnnotationStyleClass(document);
		this.addSettingTab(new TypingToolbarSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			this.toolbarManager?.syncAll();
		});
	}

	onunload(): void {
		this.toolbarManager?.destroyAll();
		this.popoverManager?.destroy();
		this.clearAnnotationStyleClass(document);
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<TypingToolbarSettings> | null;
		const mergedItems = this.mergeToolbarItems(saved?.items);
		this.settings = {
			showDesktopToolbar:
				saved?.showDesktopToolbar ?? DEFAULT_SETTINGS.showDesktopToolbar,
			annotationStyle:
				saved?.annotationStyle ?? DEFAULT_SETTINGS.annotationStyle,
			defaultCalloutCollapsed:
				saved?.defaultCalloutCollapsed ??
				DEFAULT_SETTINGS.defaultCalloutCollapsed,
			items: mergedItems,
		};
	}

	private mergeToolbarItems(savedItems?: ToolbarItem[]): ToolbarItem[] {
		if (!Array.isArray(savedItems) || savedItems.length === 0) {
			return DEFAULT_TOOLBAR_ITEMS.map((item) => ({ ...item }));
		}
		// Keep user order and custom commands; append any newly added builtins if missing
		const result = savedItems.map((item) => ({ ...item }));
		const existingBuiltins = new Set(
			result
				.filter((i) => i.kind === "builtin" && i.actionId)
				.map((i) => i.actionId)
		);
		const prependIds = new Set<BuiltinActionId>(["undo", "redo"]);
		const toPrepend: ToolbarItem[] = [];
		for (const def of DEFAULT_TOOLBAR_ITEMS) {
			if (def.actionId && !existingBuiltins.has(def.actionId)) {
				if (prependIds.has(def.actionId)) {
					toPrepend.push({ ...def });
				} else if (def.actionId === "merge-lines") {
					const wsIdx = result.findIndex(
						(i) => i.kind === "builtin" && i.actionId === "clean-whitespace"
					);
					if (wsIdx >= 0) {
						result.splice(wsIdx + 1, 0, { ...def });
					} else {
						result.push({ ...def });
					}
				} else {
					result.push({ ...def });
				}
			}
		}
		return [...toPrepend, ...result];
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.applyAnnotationStyleClass(document);
		this.toolbarManager?.syncAll();
	}

	private applyAnnotationStyleClass(doc: Document): void {
		this.clearAnnotationStyleClass(doc);
		const cls = ANNOTATION_STYLE_CLASSES[this.settings.annotationStyle] ?? "tt-annot-amber";
		doc.body.addClass(cls);
	}

	private clearAnnotationStyleClass(doc: Document): void {
		for (const cls of Object.values(ANNOTATION_STYLE_CLASSES)) {
			doc.body.removeClass(cls);
		}
	}
}
