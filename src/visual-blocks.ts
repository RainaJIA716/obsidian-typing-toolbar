import {
	App,
	MarkdownPostProcessorContext,
	MarkdownRenderChild,
	MarkdownRenderer,
	MarkdownView,
	Notice,
	TFile,
	setIcon,
} from "obsidian";
import {
	BlockSegment,
	CALLOUT_FENCE,
	CALLOUT_KINDS,
	COLUMNS_FENCE,
	CalloutData,
	CalloutKind,
	ColumnsData,
	parseCalloutBlock,
	parseColumnsBlock,
	parseContentSegments,
	parseImageEmbedLine,
	parseImageSizeFromAlt,
	replaceFencedBlockInText,
	serializeCalloutBlock,
	serializeColumnsBlock,
	serializeContentSegments,
} from "./blocks";
import { t } from "./i18n";
import {
	WikiLinkSuggestController,
	attachWikiLinkSuggest,
} from "./wikilink-suggest";

const CALLOUT_ICONS: Record<CalloutKind, string> = {
	note: "info",
	tip: "lightbulb",
	warning: "alert-triangle",
	danger: "flame",
	quote: "quote",
};

function resolveHostFile(
	app: App,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext
): TFile | null {
	let found: TFile | null = null;
	app.workspace.iterateAllLeaves((leaf) => {
		if (found || !(leaf.view instanceof MarkdownView) || !leaf.view.file) return;
		if (!leaf.view.containerEl.contains(el)) return;
		const embed = el.closest(".markdown-embed, .internal-embed");
		if (embed && leaf.view.containerEl.contains(embed)) return;
		found = leaf.view.file;
	});
	if (found) return found;
	const fallback = app.vault.getAbstractFileByPath(ctx.sourcePath);
	return fallback instanceof TFile ? fallback : null;
}

async function updateFencedBlock(
	app: App,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
	fence: string,
	newBody: string
): Promise<boolean> {
	const info = ctx.getSectionInfo(el);
	const file = resolveHostFile(app, el, ctx);
	if (!info || !file) {
		new Notice(t().blocks.saveFailed);
		return false;
	}

	let updated = false;
	try {
		await app.vault.process(file, (content) => {
			const next = replaceFencedBlockInText(
				content,
				info.lineStart,
				info.lineEnd,
				fence,
				newBody
			);
			if (next === null) return content;
			updated = true;
			return next;
		});
	} catch (err) {
		console.error("Typing Toolbar: failed to update visual block", err);
		new Notice(t().blocks.saveFailed);
		return false;
	}

	return updated;
}

function wireInternalLinks(
	app: App,
	container: HTMLElement,
	sourcePath: string
): void {
	container
		.querySelectorAll<HTMLAnchorElement>("a.internal-link")
		.forEach((linkEl) => {
			linkEl.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				const href =
					linkEl.getAttribute("data-href") ?? linkEl.getAttribute("href") ?? "";
				if (!href) return;
				void app.workspace.openLinkText(
					href,
					sourcePath,
					evt.metaKey || evt.ctrlKey
				);
			});
		});
}

function autoResizeTextarea(ta: HTMLTextAreaElement, minHeight = 28): void {
	ta.setCssStyles({ height: "auto" });
	ta.setCssStyles({ height: `${Math.max(ta.scrollHeight, minHeight)}px` });
}

function isolateWidgetPointerEvents(root: HTMLElement): void {
	root.addEventListener("mousedown", (evt) => evt.stopPropagation());
	root.addEventListener("click", (evt) => evt.stopPropagation());
}

function guessImageExt(mime: string, fallbackName: string): string {
	const nameMatch = fallbackName.match(/\.([a-zA-Z0-9]+)$/);
	if (nameMatch) return nameMatch[1].toLowerCase();
	if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
	if (mime.includes("webp")) return "webp";
	if (mime.includes("gif")) return "gif";
	if (mime.includes("svg")) return "svg";
	return "png";
}

function formatImageEmbed(app: App, file: TFile, sourcePath: string): string {
	const link = app.fileManager.generateMarkdownLink(file, sourcePath);
	return link.startsWith("!") ? link : `!${link}`;
}

function resolveImageSrc(app: App, target: string, sourcePath: string): string | null {
	if (/^(https?:|data:|app:)/i.test(target)) return target;
	let decoded = target;
	try {
		decoded = decodeURI(target);
	} catch {
		// keep raw
	}
	const file = app.metadataCache.getFirstLinkpathDest(
		decoded.split("#")[0],
		sourcePath
	);
	if (file) {
		return app.vault.getResourcePath(file);
	}
	return null;
}

async function saveImageFileToVault(
	app: App,
	blob: Blob,
	rawName: string,
	sourcePath: string
): Promise<string | null> {
	try {
		const ext = guessImageExt(blob.type, rawName);
		const safeBase = rawName
			? rawName
					.replace(/\.[^.]+$/, "")
					.replace(/[\\/:*?"<>|#^[\]]+/g, "-")
					.trim()
			: "";
		const stamp = new Date()
			.toISOString()
			.replace(/[-:T]/g, "")
			.slice(0, 14);
		const fileName = `${safeBase || `image-${stamp}`}.${ext}`;
		const targetPath = await app.fileManager.getAvailablePathForAttachment(
			fileName,
			sourcePath
		);
		const buf = await blob.arrayBuffer();
		const created = await app.vault.createBinary(targetPath, buf);
		return formatImageEmbed(app, created, sourcePath);
	} catch (err) {
		console.error("Typing Toolbar: failed to save image attachment", err);
		new Notice(t().blocks.imageSaveFailed);
		return null;
	}
}

/**
 * Ensure alternating [text, image, text, ..., text] slots so users can seamlessly
 * type above, between, or below any visual image while editing.
 */
function normalizeEditableSegments(raw: BlockSegment[]): BlockSegment[] {
	const out: BlockSegment[] = [];
	for (const seg of raw) {
		if (seg.kind === "image") {
			if (out.length === 0 || out[out.length - 1].kind !== "text") {
				out.push({ kind: "text", text: "" });
			}
			out.push(seg);
		} else {
			if (out.length > 0 && out[out.length - 1].kind === "text") {
				const prev = out[out.length - 1];
				if (prev.kind === "text") {
					prev.text = prev.text ? `${prev.text}\n${seg.text}` : seg.text;
				}
			} else {
				out.push({ kind: "text", text: seg.text });
			}
		}
	}
	if (out.length === 0 || out[out.length - 1].kind !== "text") {
		out.push({ kind: "text", text: "" });
	}
	return out;
}

/**
 * Mount a segmented WYSIWYG editor inside `host`:
 * - Images render as real visual <img> elements (never raw `![[...]]` code!) with a hover remove button.
 * - Text blocks are seamless auto-resizing textareas with `[[` / `【【` wikilink autocomplete.
 * - Pasting an image immediately inserts a visual <img> right at the cursor!
 */
function mountVisualEditor(opts: {
	app: App;
	host: HTMLElement;
	initialMarkdown: string;
	placeholder: string;
	sourcePath: string;
	onCommit: (nextMarkdown: string) => void;
	onCancel: () => void;
}): void {
	const { app, host, initialMarkdown, placeholder, sourcePath, onCommit, onCancel } = opts;
	let segments = normalizeEditableSegments(parseContentSegments(initialMarkdown));
	const suggests: WikiLinkSuggestController[] = [];
	let closed = false;
	let blurTimer: number | null = null;

	const cleanup = () => {
		if (blurTimer !== null) {
			window.clearTimeout(blurTimer);
			blurTimer = null;
		}
		for (const s of suggests) s.destroy();
		suggests.length = 0;
	};

	const finish = (save: boolean) => {
		if (closed) return;
		closed = true;
		cleanup();
		if (save) {
			onCommit(serializeContentSegments(segments));
		} else {
			onCancel();
		}
	};

	const renderEditor = (focusSegIdx?: number, cursorPos?: number) => {
		cleanup();
		host.empty();
		const wrap = host.createDiv({ cls: "tt-veditor" });
		const textareas = new Map<number, HTMLTextAreaElement>();

		segments.forEach((seg, idx) => {
			if (seg.kind === "image") {
				const fig = wrap.createDiv({ cls: "tt-veditor-img-wrap" });
				const src = resolveImageSrc(app, seg.target, sourcePath);
				if (src) {
					const imgEl = fig.createEl("img", {
						cls: "tt-veditor-img",
						attr: { src, alt: seg.alt || seg.target },
					});
					if (seg.width) {
						imgEl.width = seg.width;
					}
					if (seg.height) {
						imgEl.height = seg.height;
					}
					const { caption } = parseImageSizeFromAlt(seg.alt);
					if (caption && caption !== "Image" && caption !== seg.target) {
						fig.createDiv({ cls: "icr-image-caption", text: caption });
					}
				} else {
					fig.createDiv({
						cls: "tt-veditor-img-missing",
						text: seg.target,
					});
				}
				const rmBtn = fig.createEl("button", {
					cls: "clickable-icon tt-veditor-img-remove",
					attr: { type: "button", "aria-label": "Remove image" },
				});
				setIcon(rmBtn, "x");
				rmBtn.addEventListener("mousedown", (evt) => {
					evt.preventDefault();
					evt.stopPropagation();
				});
				rmBtn.addEventListener("click", (evt) => {
					evt.preventDefault();
					evt.stopPropagation();
					segments.splice(idx, 1);
					segments = normalizeEditableSegments(segments);
					renderEditor(Math.max(0, idx - 1));
				});
				return;
			}

			const slot = wrap.createDiv({ cls: "tt-veditor-text-slot" });
			const isOnlySlot = segments.length === 1;
			const ta = slot.createEl("textarea", {
				cls: "tt-vblock-textarea",
				attr: {
					placeholder: isOnlySlot || idx === segments.length - 1 ? placeholder : "",
				},
			});
			ta.value = seg.text;
			autoResizeTextarea(ta, isOnlySlot ? 56 : 26);
			textareas.set(idx, ta);

			const wikiSuggest = attachWikiLinkSuggest(app, ta, slot);
			suggests.push(wikiSuggest);

			ta.addEventListener("input", () => {
				seg.text = ta.value;
				// If a standalone image embed line (e.g. pasted `![[...png]]`) appears, promote it to a visual <img> live!
				const reparsed = parseContentSegments(ta.value);
				if (reparsed.some((s) => s.kind === "image")) {
					const nextSegments: BlockSegment[] = [
						...segments.slice(0, idx),
						...reparsed,
						...segments.slice(idx + 1),
					];
					segments = normalizeEditableSegments(nextSegments);
					const targetFocusIdx = Math.min(idx + reparsed.length, segments.length - 1);
					renderEditor(targetFocusIdx, 0);
					return;
				}
				autoResizeTextarea(ta, isOnlySlot ? 56 : 26);
			});

			// Paste image → save to vault and render immediately as a real visual <img>!
			ta.addEventListener("paste", (evt) => {
				const items = evt.clipboardData?.items;
				if (!items) return;
				for (const item of Array.from(items)) {
					if (!item.type.startsWith("image/")) continue;
					const blob = item.getAsFile();
					if (!blob) continue;
					evt.preventDefault();
					evt.stopPropagation();
					const start = ta.selectionStart ?? ta.value.length;
					const end = ta.selectionEnd ?? start;
					const beforeText = ta.value.slice(0, start).trimEnd();
					const afterText = ta.value.slice(end).trimStart();

					void saveImageFileToVault(
						app,
						blob,
						blob.name || "",
						sourcePath
					).then((embedRaw) => {
						if (!embedRaw || closed) return;
						const parsed = parseImageEmbedLine(embedRaw);
						if (!parsed) return;
						const nextSegments: BlockSegment[] = [
							...segments.slice(0, idx),
							{ kind: "text", text: beforeText },
							{ kind: "image", ...parsed },
							{ kind: "text", text: afterText },
							...segments.slice(idx + 1),
						];
						segments = normalizeEditableSegments(nextSegments);
						// Focus the text slot immediately after the inserted image
						const targetFocusIdx = Math.min(idx + 2, segments.length - 1);
						renderEditor(targetFocusIdx, 0);
					});
					break;
				}
			});

			ta.addEventListener("keydown", (evt) => {
				evt.stopPropagation();
				if (wikiSuggest.isOpen()) return;
				if ((evt.metaKey || evt.ctrlKey) && evt.key === "Enter") {
					evt.preventDefault();
					finish(true);
				} else if (evt.key === "Escape") {
					evt.preventDefault();
					finish(false);
				} else if (
					evt.key === "Backspace" &&
					ta.selectionStart === 0 &&
					ta.selectionEnd === 0 &&
					idx >= 2 &&
					segments[idx - 1]?.kind === "image"
				) {
					evt.preventDefault();
					segments.splice(idx - 1, 1);
					segments = normalizeEditableSegments(segments);
					renderEditor(Math.max(0, idx - 2));
				}
			});

			ta.addEventListener("focus", () => {
				if (blurTimer !== null) {
					window.clearTimeout(blurTimer);
					blurTimer = null;
				}
			});

			ta.addEventListener("blur", () => {
				if (blurTimer !== null) window.clearTimeout(blurTimer);
				blurTimer = window.setTimeout(() => {
					const active = host.ownerDocument.activeElement;
					if (active && host.contains(active)) return;
					finish(true);
				}, 120);
			});
		});

		const targetIdx =
			focusSegIdx !== undefined && textareas.has(focusSegIdx)
				? focusSegIdx
				: segments.length - 1;
		const focusTa = textareas.get(targetIdx);
		if (focusTa) {
			focusTa.focus();
			const pos = cursorPos ?? focusTa.value.length;
			focusTa.setSelectionRange(pos, pos);
		}
	};

	renderEditor(segments.length - 1);
}

/**
 * Render an interactive, no-code Two-Column visual block (```columns).
 */
export function renderColumnsBlock(
	app: App,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext
): void {
	const strings = t().blocks;
	const state: ColumnsData = parseColumnsBlock(source);
	const sourcePath = resolveHostFile(app, el, ctx)?.path ?? ctx.sourcePath;

	const root = el.createDiv({ cls: "tt-vblock tt-columns-block" });
	isolateWidgetPointerEvents(root);

	const grid = root.createDiv({ cls: "tt-columns-grid" });

	const buildColumn = (side: "left" | "right", placeholder: string) => {
		const card = grid.createDiv({
			cls: `tt-column-card tt-column-${side}`,
		});
		let editing = false;

		// Top-right Copy button (no separate image button — paste/drop images directly!)
		const colActions = card.createDiv({ cls: "tt-col-actions" });
		const copyBtn = colActions.createEl("button", {
			cls: "clickable-icon tt-col-action-btn",
			attr: {
				type: "button",
				"aria-label": strings.copyColumn,
				"data-tooltip-position": "top",
			},
		});
		setIcon(copyBtn, "copy");
		copyBtn.addEventListener("mousedown", (evt) => evt.preventDefault());
		copyBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const content = state[side].trim();
			if (!content) {
				new Notice(strings.copyEmpty);
				return;
			}
			void navigator.clipboard
				.writeText(content)
				.then(() => new Notice(strings.copiedColumn))
				.catch(() => new Notice(strings.copyFailed));
		});

		const contentHost = card.createDiv({ cls: "tt-col-content" });

		const saveColumn = async (nextVal: string) => {
			const clean = nextVal.trimEnd();
			if (clean !== state[side]) {
				state[side] = clean;
				renderPreview();
				await updateFencedBlock(
					app,
					el,
					ctx,
					COLUMNS_FENCE,
					serializeColumnsBlock(state)
				);
			} else {
				renderPreview();
			}
		};

		const renderPreview = () => {
			contentHost.empty();
			card.removeClass("is-editing");
			const text = state[side];
			if (!text.trim()) {
				contentHost.createDiv({
					cls: "tt-vblock-placeholder",
					text: placeholder,
				});
				return;
			}
			const preview = contentHost.createDiv({
				cls: "tt-vblock-md markdown-rendered",
			});
			const comp = new MarkdownRenderChild(preview);
			ctx.addChild(comp);
			void MarkdownRenderer.render(app, text, preview, sourcePath, comp).then(
				() => wireInternalLinks(app, preview, sourcePath)
			);
		};

		const enterEdit = () => {
			if (editing) return;
			editing = true;
			card.addClass("is-editing");
			mountVisualEditor({
				app,
				host: contentHost,
				initialMarkdown: state[side],
				placeholder,
				sourcePath,
				onCommit: (nextMd) => {
					editing = false;
					void saveColumn(nextMd);
				},
				onCancel: () => {
					editing = false;
					renderPreview();
				},
			});
		};

		// Drag & drop an image file directly onto a column card
		card.addEventListener("dragover", (evt) => {
			if (evt.dataTransfer?.types.includes("Files")) {
				evt.preventDefault();
				card.addClass("is-dragover");
			}
		});
		card.addEventListener("dragleave", () => {
			card.removeClass("is-dragover");
		});
		card.addEventListener("drop", (evt) => {
			card.removeClass("is-dragover");
			const dropped = Array.from(evt.dataTransfer?.files ?? []).find((f) =>
				f.type.startsWith("image/")
			);
			if (!dropped) return;
			evt.preventDefault();
			evt.stopPropagation();
			void saveImageFileToVault(app, dropped, dropped.name, sourcePath).then(
				(embed) => {
					if (!embed) return;
					const existing = state[side].trimEnd();
					const nextMd = existing ? `${existing}\n\n${embed}` : embed;
					void saveColumn(nextMd);
				}
			);
		});

		card.addEventListener("click", (evt) => {
			if (
				evt.target instanceof Element &&
				evt.target.closest("a, button, .tt-col-actions, .embed-actions, .icr-image-caption")
			) {
				return;
			}
			enterEdit();
		});

		renderPreview();
	};

	buildColumn("left", strings.leftPlaceholder);
	buildColumn("right", strings.rightPlaceholder);
}

/**
 * Render an interactive, no-code Callout visual block (```callout).
 */
export function renderCalloutBlock(
	app: App,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext
): void {
	const strings = t().blocks;
	const state: CalloutData = parseCalloutBlock(source);
	const sourcePath = resolveHostFile(app, el, ctx)?.path ?? ctx.sourcePath;

	const root = el.createDiv({
		cls: `tt-vblock tt-callout-block tt-callout-${state.type}${state.collapsed ? " is-collapsed" : ""}`,
	});
	isolateWidgetPointerEvents(root);

	const saveState = () =>
		updateFencedBlock(
			app,
			el,
			ctx,
			CALLOUT_FENCE,
			serializeCalloutBlock(state)
		);

	const header = root.createDiv({ cls: "tt-callout-header" });

	const foldBtn = header.createEl("button", {
		cls: "tt-callout-fold-btn clickable-icon",
		attr: {
			type: "button",
			"aria-label": state.collapsed
				? strings.expandCallout
				: strings.collapseCallout,
			"aria-expanded": String(!state.collapsed),
			"data-tooltip-position": "top",
		},
	});
	const syncFoldUi = () => {
		root.toggleClass("is-collapsed", state.collapsed);
		setIcon(foldBtn, state.collapsed ? "chevron-right" : "chevron-down");
		foldBtn.setAttribute(
			"aria-label",
			state.collapsed ? strings.expandCallout : strings.collapseCallout
		);
		foldBtn.setAttribute("aria-expanded", String(!state.collapsed));
	};
	syncFoldUi();
	foldBtn.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		state.collapsed = !state.collapsed;
		syncFoldUi();
		void saveState();
	});

	const typeBtn = header.createEl("button", {
		cls: "tt-callout-type-btn",
		attr: {
			type: "button",
			"aria-label": strings.switchType,
			"data-tooltip-position": "top",
		},
	});
	const typeIcon = typeBtn.createSpan({ cls: "tt-callout-type-icon" });
	setIcon(typeIcon, CALLOUT_ICONS[state.type]);
	const typeLabel = typeBtn.createSpan({
		text: strings.calloutTypes[state.type],
	});

	const picker = root.createDiv({ cls: "tt-callout-type-picker" });
	for (const kind of CALLOUT_KINDS) {
		const opt = picker.createEl("button", {
			cls: `tt-callout-type-opt${kind === state.type ? " is-active" : ""}`,
			attr: { type: "button" },
		});
		const optIcon = opt.createSpan({ cls: "tt-callout-type-icon" });
		setIcon(optIcon, CALLOUT_ICONS[kind]);
		opt.createSpan({ text: strings.calloutTypes[kind] });
		opt.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			picker.removeClass("is-open");
			if (kind === state.type) return;
			root.removeClass(`tt-callout-${state.type}`);
			state.type = kind;
			root.addClass(`tt-callout-${state.type}`);
			setIcon(typeIcon, CALLOUT_ICONS[kind]);
			typeLabel.setText(strings.calloutTypes[kind]);
			void saveState();
		});
	}

	typeBtn.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		picker.toggleClass("is-open", !picker.hasClass("is-open"));
	});

	const titleWrap = header.createDiv({ cls: "tt-callout-title-wrap" });
	let editingTitle = false;

	const renderTitle = () => {
		titleWrap.empty();
		if (state.title.trim()) {
			titleWrap.createSpan({
				cls: "tt-callout-title-text",
				text: state.title,
			});
		} else {
			titleWrap.createSpan({
				cls: "tt-callout-title-placeholder",
				text: strings.calloutTitlePlaceholder,
			});
		}
	};

	const enterTitleEdit = () => {
		if (editingTitle) return;
		editingTitle = true;
		titleWrap.empty();
		const input = titleWrap.createEl("input", {
			cls: "tt-callout-title-input",
			attr: {
				type: "text",
				placeholder: strings.calloutTitlePlaceholder,
			},
		});
		input.value = state.title;

		let committed = false;
		const commit = async (save: boolean) => {
			if (committed) return;
			committed = true;
			editingTitle = false;
			const nextVal = input.value.trim();
			if (save && nextVal !== state.title) {
				state.title = nextVal;
				renderTitle();
				await saveState();
			} else {
				renderTitle();
			}
		};

		input.addEventListener("keydown", (evt) => {
			evt.stopPropagation();
			if (evt.key === "Enter") {
				evt.preventDefault();
				void commit(true);
			} else if (evt.key === "Escape") {
				evt.preventDefault();
				void commit(false);
			}
		});
		input.addEventListener("blur", () => {
			void commit(true);
		});
		input.focus();
	};

	titleWrap.addEventListener("click", () => enterTitleEdit());
	renderTitle();

	// Callout header right-side action (Copy only — paste/drop images directly!)
	const headerActions = header.createDiv({ cls: "tt-callout-actions" });

	const copyBtn = headerActions.createEl("button", {
		cls: "clickable-icon tt-callout-action-btn",
		attr: {
			type: "button",
			"aria-label": strings.copyCallout,
			"data-tooltip-position": "top",
		},
	});
	setIcon(copyBtn, "copy");
	copyBtn.addEventListener("mousedown", (evt) => evt.preventDefault());
	copyBtn.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		const parts = [state.title.trim(), state.body.trim()].filter(Boolean);
		if (parts.length === 0) {
			new Notice(strings.copyCalloutEmpty);
			return;
		}
		void navigator.clipboard
			.writeText(parts.join("\n\n"))
			.then(() => new Notice(strings.copiedCallout))
			.catch(() => new Notice(strings.copyFailed));
	});

	const appendCalloutImage = async (embedText: string) => {
		const existing = state.body.trimEnd();
		state.body = existing ? `${existing}\n\n${embedText}` : embedText;
		if (state.collapsed) {
			state.collapsed = false;
			syncFoldUi();
		}
		renderBody();
		await saveState();
	};

	const bodyWrap = root.createDiv({ cls: "tt-callout-body-wrap" });
	let editingBody = false;

	const renderBody = () => {
		bodyWrap.empty();
		bodyWrap.removeClass("is-editing");
		if (!state.body.trim()) {
			bodyWrap.createDiv({
				cls: "tt-vblock-placeholder",
				text: strings.calloutBodyPlaceholder,
			});
			return;
		}
		const preview = bodyWrap.createDiv({
			cls: "tt-vblock-md markdown-rendered",
		});
		const comp = new MarkdownRenderChild(preview);
		ctx.addChild(comp);
		void MarkdownRenderer.render(app, state.body, preview, sourcePath, comp).then(
			() => wireInternalLinks(app, preview, sourcePath)
		);
	};

	const enterBodyEdit = () => {
		if (editingBody) return;
		editingBody = true;
		bodyWrap.addClass("is-editing");
		mountVisualEditor({
			app,
			host: bodyWrap,
			initialMarkdown: state.body,
			placeholder: strings.calloutBodyPlaceholder,
			sourcePath,
			onCommit: (nextMd) => {
				editingBody = false;
				const clean = nextMd.trimEnd();
				if (clean !== state.body) {
					state.body = clean;
					renderBody();
					void saveState();
				} else {
					renderBody();
				}
			},
			onCancel: () => {
				editingBody = false;
				renderBody();
			},
		});
	};

	bodyWrap.addEventListener("click", (evt) => {
		if (
			evt.target instanceof Element &&
			evt.target.closest("a, button, .embed-actions, .icr-image-caption")
		) {
			return;
		}
		enterBodyEdit();
	});

	root.addEventListener("dragover", (evt) => {
		if (evt.dataTransfer?.types.includes("Files")) {
			evt.preventDefault();
			root.addClass("is-dragover");
		}
	});
	root.addEventListener("dragleave", () => {
		root.removeClass("is-dragover");
	});
	root.addEventListener("drop", (evt) => {
		root.removeClass("is-dragover");
		const dropped = Array.from(evt.dataTransfer?.files ?? []).find((f) =>
			f.type.startsWith("image/")
		);
		if (!dropped) return;
		evt.preventDefault();
		evt.stopPropagation();
		void saveImageFileToVault(app, dropped, dropped.name, sourcePath).then(
			(embed) => {
				if (embed) void appendCalloutImage(embed);
			}
		);
	});

	renderBody();
}
