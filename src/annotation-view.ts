import {
	Decoration,
	DecorationSet,
	EditorView,
	ViewPlugin,
	ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import {
	App,
	Component,
	MarkdownPostProcessorContext,
	MarkdownRenderer,
	MarkdownView,
	Platform,
	Plugin,
	setIcon,
} from "obsidian";
import { t } from "./i18n";
import {
	findAnnotatedRanges,
	findFootnoteLine,
	findFootnoteRefOffset,
	parseFootnotes,
} from "./text-ops";

class FootnoteBacklinkWidget extends WidgetType {
	constructor(private readonly footnoteId: string) {
		super();
	}

	eq(other: FootnoteBacklinkWidget): boolean {
		return other.footnoteId === this.footnoteId;
	}

	toDOM(view: EditorView): HTMLElement {
		const btn = createEl("button", {
			cls: "tt-fn-backlink clickable-icon",
			attr: {
				type: "button",
				"aria-label": t().popover.jumpBackToText,
				"data-tooltip-position": "top",
			},
		});
		setIcon(btn, "corner-up-left");

		btn.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
		});
		btn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const docText = view.state.doc.toString();
			const refOffset = findFootnoteRefOffset(docText, this.footnoteId);
			if (refOffset < 0) return;
			view.dispatch({
				selection: { anchor: refOffset },
				effects: EditorView.scrollIntoView(refOffset, { y: "center" }),
			});
			view.focus();
		});
		return btn;
	}

	ignoreEvent(): boolean {
		return true;
	}
}

/**
 * CodeMirror 6 ViewPlugin that decorates `==annotated text==[^id]` spans in Live Preview
 * when a matching footnote definition exists in the document.
 */
export function createAnnotationEditorExtension() {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private footnotes: Map<string, string>;

			constructor(view: EditorView) {
				this.footnotes = parseFootnotes(view.state.doc.toString());
				this.decorations = this.buildDecorations(view);
			}

			update(update: ViewUpdate): void {
				if (update.docChanged) {
					this.footnotes = parseFootnotes(update.state.doc.toString());
				}
				if (update.docChanged || update.viewportChanged) {
					this.decorations = this.buildDecorations(update.view);
				}
			}

			private buildDecorations(view: EditorView): DecorationSet {
				const builder = new RangeSetBuilder<Decoration>();
				if (this.footnotes.size === 0) return builder.finish();

				for (const { from, to } of view.visibleRanges) {
					let pos = from;
					while (pos <= to) {
						const line = view.state.doc.lineAt(pos);
						const ranges = findAnnotatedRanges(line.text, line.from);
						for (const range of ranges) {
							if (!this.footnotes.has(range.id)) continue;
							builder.add(
								range.from,
								range.highlightTo,
								Decoration.mark({
									class: "tt-annotated-text",
									attributes: {
										"data-tt-footnote-id": range.id,
									},
								})
							);
						}

						// On footnote definition lines `[^id]: ...`, append a jump-back button
						const defMatch = line.text.match(/^\[\^([^\]\s]+)\]:/);
						if (defMatch) {
							builder.add(
								line.to,
								line.to,
								Decoration.widget({
									widget: new FootnoteBacklinkWidget(defMatch[1]),
									side: 1,
								})
							);
						}

						if (line.to >= to) break;
						pos = line.to + 1;
					}
				}

				return builder.finish();
			}
		},
		{
			decorations: (v) => v.decorations,
		}
	);
}

/**
 * Reading View post-processor that marks `<mark>text</mark><sup class="footnote-ref">`
 * with the same `.tt-annotated-text` class and `data-tt-footnote-id` attribute.
 */
export function processAnnotatedMarks(
	el: HTMLElement,
	_ctx: MarkdownPostProcessorContext
): void {
	const marks = el.querySelectorAll("mark");
	marks.forEach((mark) => {
		const next = mark.nextElementSibling;
		if (!next || !next.matches("sup.footnote-ref")) return;
		const link = next.querySelector("a.footnote-link");
		const footnoteId =
			link?.getAttribute("data-footref") ??
			next.textContent?.replace(/[\[\]]/g, "").trim() ??
			"";
		if (!footnoteId) return;

		mark.addClass("tt-annotated-text");
		mark.setAttribute("data-tt-footnote-id", footnoteId);
		next.setAttribute("data-tt-footnote-id", footnoteId);
	});
}

/**
 * Hover (desktop) and tap (mobile) popover displaying footnote annotation contents.
 * Supports popout windows by tracking each document separately.
 */
export class AnnotationPopoverManager {
	private readonly app: App;
	private readonly plugin: Plugin;
	private readonly attachedDocs = new WeakSet<Document>();
	private activePopover: HTMLElement | null = null;
	private activeComponent: Component | null = null;
	private activeTarget: HTMLElement | null = null;
	private hideTimer: number | null = null;

	constructor(app: App, plugin: Plugin) {
		this.app = app;
		this.plugin = plugin;
	}

	attachToDocument(doc: Document): void {
		if (this.attachedDocs.has(doc)) return;
		this.attachedDocs.add(doc);

		if (Platform.isMobile) {
			this.plugin.registerDomEvent(doc, "click", (evt: MouseEvent) => {
				const target = this.findAnnotatedTarget(evt.target);
				if (target) {
					void this.showForElement(target, doc);
					return;
				}
				if (
					this.activePopover &&
					evt.target instanceof Node &&
					!this.activePopover.contains(evt.target)
				) {
					this.hideNow();
				}
			});
		} else {
			this.plugin.registerDomEvent(doc, "mouseover", (evt: MouseEvent) => {
				const target = this.findAnnotatedTarget(evt.target);
				if (!target) return;
				this.clearHideTimer();
				if (this.activeTarget === target && this.activePopover) return;
				void this.showForElement(target, doc);
			});

			this.plugin.registerDomEvent(doc, "mouseout", (evt: MouseEvent) => {
				const target = this.findAnnotatedTarget(evt.target);
				if (!target) return;
				const related = evt.relatedTarget;
				if (
					related instanceof Node &&
					(target.contains(related) || this.activePopover?.contains(related))
				) {
					return;
				}
				this.scheduleHide();
			});

			this.plugin.registerDomEvent(
				doc,
				"scroll",
				() => {
					if (this.activePopover) this.hideNow();
				},
				true
			);
		}
	}

	private findAnnotatedTarget(node: EventTarget | null): HTMLElement | null {
		if (!(node instanceof Element)) return null;
		return node.closest<HTMLElement>("[data-tt-footnote-id]");
	}

	private async resolveFootnoteContent(
		target: HTMLElement,
		footnoteId: string
	): Promise<{ content: string; view: MarkdownView | null } | null> {
		const view = this.findMarkdownViewForElement(target);
		let docText = "";
		if (view) {
			if (view.getMode() === "source") {
				docText = view.editor.getValue();
			} else if (view.file) {
				docText = await this.app.vault.cachedRead(view.file);
			}
		}
		if (!docText) return null;

		const map = parseFootnotes(docText);
		const content = map.get(footnoteId);
		if (!content) return null;
		return { content, view };
	}

	private findMarkdownViewForElement(el: HTMLElement): MarkdownView | null {
		let found: MarkdownView | null = null;
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (found) return;
			if (
				leaf.view instanceof MarkdownView &&
				leaf.view.containerEl.contains(el)
			) {
				found = leaf.view;
			}
		});
		return found ?? this.app.workspace.getActiveViewOfType(MarkdownView);
	}

	private async showForElement(target: HTMLElement, doc: Document): Promise<void> {
		const footnoteId = target.getAttribute("data-tt-footnote-id");
		if (!footnoteId) return;

		const resolved = await this.resolveFootnoteContent(target, footnoteId);
		if (!resolved) return;

		this.hideNow();
		this.activeTarget = target;

		const strings = t();
		const popover = doc.body.createDiv({ cls: "tt-annotation-popover" });

		const header = popover.createDiv({ cls: "tt-popover-header" });
		const badge = header.createSpan({ cls: "tt-popover-badge" });
		badge.createSpan({ cls: "tt-popover-dot" });
		badge.createSpan({ text: strings.popover.badge(footnoteId) });

		if (resolved.view) {
			const jumpBtn = header.createEl("button", {
				cls: "tt-popover-jump clickable-icon",
				attr: {
					"aria-label": strings.popover.jumpToFootnote,
					type: "button",
				},
			});
			setIcon(jumpBtn, "arrow-down-right");
			jumpBtn.addEventListener("mousedown", (evt) => evt.preventDefault());
			jumpBtn.addEventListener("click", (evt) => {
				evt.stopPropagation();
				this.jumpToFootnote(resolved.view!, footnoteId);
				this.hideNow();
			});
		}

		const body = popover.createDiv({
			cls: "tt-popover-body markdown-rendered",
		});
		const sourcePath = resolved.view?.file?.path ?? "";
		const component = new Component();
		component.load();
		this.activeComponent = component;

		await MarkdownRenderer.render(
			this.app,
			resolved.content,
			body,
			sourcePath,
			component
		);

		// Make rendered [[wikilinks]] clickable (and support Cmd/Ctrl+click for new tab)
		body.querySelectorAll<HTMLAnchorElement>("a.internal-link").forEach((linkEl) => {
			linkEl.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				const targetHref =
					linkEl.getAttribute("data-href") ?? linkEl.getAttribute("href") ?? "";
				if (!targetHref) return;
				const newLeaf = evt.metaKey || evt.ctrlKey;
				void this.app.workspace.openLinkText(targetHref, sourcePath, newLeaf);
				this.hideNow();
			});
		});

		if (!Platform.isMobile) {
			popover.addEventListener("mouseenter", () => this.clearHideTimer());
			popover.addEventListener("mouseleave", () => this.scheduleHide());
		}

		this.activePopover = popover;
		this.positionPopover(popover, target, doc);
	}

	private positionPopover(
		popover: HTMLElement,
		target: HTMLElement,
		doc: Document
	): void {
		const win = doc.defaultView ?? window;
		const targetRect = target.getBoundingClientRect();
		const popRect = popover.getBoundingClientRect();
		const margin = 10;

		let left = targetRect.left + targetRect.width / 2 - popRect.width / 2;
		left = Math.max(margin, Math.min(left, win.innerWidth - popRect.width - margin));

		let top = targetRect.top - popRect.height - 8;
		if (top < margin) {
			top = targetRect.bottom + 8;
		}
		if (top + popRect.height > win.innerHeight - margin) {
			top = Math.max(margin, win.innerHeight - popRect.height - margin);
		}

		popover.setCssStyles({
			left: `${Math.round(left)}px`,
			top: `${Math.round(top)}px`,
		});
		popover.addClass("is-visible");
	}

	private jumpToFootnote(view: MarkdownView, footnoteId: string): void {
		if (view.getMode() === "source") {
			const line = findFootnoteLine(view.editor.getValue(), footnoteId);
			if (line >= 0) {
				view.editor.setCursor({ line, ch: 0 });
				view.editor.scrollIntoView(
					{ from: { line, ch: 0 }, to: { line, ch: 0 } },
					true
				);
				view.editor.focus();
			}
			return;
		}

		// Reading view: scroll to the rendered footnote item
		const fnEl = view.containerEl.querySelector<HTMLElement>(
			`li[data-footnote-id*="fn-${CSS.escape(footnoteId)}-"], section.footnotes li`
		);
		fnEl?.scrollIntoView({ behavior: "smooth", block: "center" });
	}

	private scheduleHide(): void {
		this.clearHideTimer();
		this.hideTimer = window.setTimeout(() => this.hideNow(), 180);
	}

	private clearHideTimer(): void {
		if (this.hideTimer !== null) {
			window.clearTimeout(this.hideTimer);
			this.hideTimer = null;
		}
	}

	hideNow(): void {
		this.clearHideTimer();
		if (this.activeComponent) {
			this.activeComponent.unload();
			this.activeComponent = null;
		}
		if (this.activePopover) {
			this.activePopover.remove();
			this.activePopover = null;
		}
		this.activeTarget = null;
	}

	destroy(): void {
		this.hideNow();
	}
}
