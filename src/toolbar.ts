import { App, MarkdownView, Platform, setIcon } from "obsidian";
import { getToolbarItemLabel, runToolbarItem } from "./actions";
import { TypingToolbarSettings } from "./types";

const TOOLBAR_WRAPPER_CLASS = "tt-toolbar-host";

/**
 * Manages per-leaf floating bottom toolbars on desktop Markdown editing views.
 * Never mounts on mobile (mobile uses Obsidian's native toolbar with registered commands).
 */
export class ToolbarManager {
	private readonly app: App;
	private readonly getSettings: () => TypingToolbarSettings;

	constructor(app: App, getSettings: () => TypingToolbarSettings) {
		this.app = app;
		this.getSettings = getSettings;
	}

	syncAll(): void {
		if (Platform.isMobile) {
			this.destroyAll();
			return;
		}

		const settings = this.getSettings();
		if (!settings.showDesktopToolbar) {
			this.destroyAll();
			return;
		}

		const enabledItems = settings.items.filter((item) => item.enabled);
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (!(leaf.view instanceof MarkdownView)) return;
			this.syncView(leaf.view, enabledItems);
		});
	}

	private syncView(
		view: MarkdownView,
		enabledItems: TypingToolbarSettings["items"]
	): void {
		const container = view.contentEl;
		const existing = container.querySelector<HTMLElement>(
			`:scope > .${TOOLBAR_WRAPPER_CLASS}`
		);

		const isEditing = view.getMode() === "source";
		if (!isEditing || enabledItems.length === 0) {
			existing?.remove();
			return;
		}

		const host =
			existing ??
			container.createDiv({
				cls: TOOLBAR_WRAPPER_CLASS,
			});

		host.empty();
		const bar = host.createDiv({
			cls: "tt-toolbar",
			attr: { role: "toolbar", "aria-label": "Typing Toolbar" },
		});

		for (const item of enabledItems) {
			const label = getToolbarItemLabel(this.app, item);
			const btn = bar.createEl("button", {
				cls: "tt-toolbar-btn clickable-icon",
				attr: {
					type: "button",
					"aria-label": label,
					"data-tooltip-position": "top",
					"data-tt-item-id": item.id,
				},
			});
			setIcon(btn, item.icon || "command");

			// Prevent editor blur and selection collapse on click
			btn.addEventListener("mousedown", (evt) => {
				evt.preventDefault();
			});

			btn.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				if (view.getMode() !== "source") return;
				runToolbarItem(this.app, view.editor, item, this.getSettings());
			});
		}
	}

	destroyAll(): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			leaf.view.containerEl
				.querySelectorAll(`.${TOOLBAR_WRAPPER_CLASS}`)
				.forEach((el) => el.remove());
		});
	}
}
