import { App, TFile, prepareFuzzySearch, setIcon } from "obsidian";

/**
 * Convert Chinese double brackets (【【, 【[, [【, 】】) right before the cursor
 * into standard Markdown wikilink brackets ([[ / ]]), matching Obsidian's native editor.
 */
export function convertChineseWikilinkBrackets(
	value: string,
	cursor: number
): { value: string; cursor: number; changed: boolean } {
	if (cursor < 2) return { value, cursor, changed: false };
	const pair = value.slice(cursor - 2, cursor);
	let replacement: string | null = null;
	if (pair === "【【" || pair === "【[" || pair === "[【") {
		replacement = "[[";
	} else if (pair === "】】" || pair === "】]" || pair === "]】") {
		replacement = "]]";
	}
	if (!replacement) return { value, cursor, changed: false };

	const nextValue = value.slice(0, cursor - 2) + replacement + value.slice(cursor);
	return { value: nextValue, cursor, changed: true };
}

export interface WikiLinkSuggestController {
	isOpen(): boolean;
	hide(): void;
	destroy(): void;
}

/**
 * Attach Obsidian-like `[[` (and `【【` auto-convert) wikilink autocomplete
 * to any <textarea>, using Obsidian's native fuzzy search over vault files.
 */
export function attachWikiLinkSuggest(
	app: App,
	textarea: HTMLTextAreaElement,
	hostEl: HTMLElement
): WikiLinkSuggestController {
	const suggestEl = hostEl.createDiv({ cls: "tt-wikilink-suggest" });

	let files: TFile[] = [];
	let selectedIndex = 0;
	let triggerStart = -1;
	let composing = false;

	const hide = () => {
		files = [];
		selectedIndex = 0;
		triggerStart = -1;
		suggestEl.empty();
		suggestEl.removeClass("is-open");
	};

	const formatLink = (file: TFile): string => {
		try {
			const activeFile = app.workspace.getActiveFile();
			const sourcePath = activeFile?.path ?? "";
			const generated = app.fileManager.generateMarkdownLink(file, sourcePath);
			if (generated) return generated;
		} catch (err) {
			console.error("Typing Toolbar: generateMarkdownLink failed", err);
		}
		return `[[${file.extension === "md" ? file.basename : file.name}]]`;
	};

	const applyFile = (file: TFile) => {
		if (triggerStart < 0) return;
		const startIdx = triggerStart;
		const cursor = textarea.selectionStart ?? textarea.value.length;
		const linkText = formatLink(file);
		const afterStart =
			textarea.value.slice(cursor, cursor + 2) === "]]" ? cursor + 2 : cursor;
		const before = textarea.value.slice(0, startIdx);
		const after = textarea.value.slice(afterStart);

		textarea.value = before + linkText + after;
		const nextPos = before.length + linkText.length;
		hide();
		textarea.focus();
		textarea.setSelectionRange(nextPos, nextPos);
		textarea.dispatchEvent(new Event("input", { bubbles: true }));
	};

	const syncSelectionClass = () => {
		const options = suggestEl.querySelectorAll<HTMLElement>(".tt-wikilink-option");
		options.forEach((opt, idx) => {
			opt.toggleClass("is-selected", idx === selectedIndex);
		});
		const activeEl = options[selectedIndex];
		activeEl?.scrollIntoView({ block: "nearest" });
	};

	const renderList = () => {
		suggestEl.empty();
		suggestEl.addClass("is-open");

		files.forEach((file, idx) => {
			const option = suggestEl.createDiv({
				cls: `tt-wikilink-option${idx === selectedIndex ? " is-selected" : ""}`,
			});
			const iconEl = option.createSpan({ cls: "tt-suggest-icon" });
			setIcon(iconEl, file.extension === "canvas" ? "layout-dashboard" : "file-text");

			const textWrap = option.createDiv({ cls: "tt-suggest-text" });
			const displayName =
				file.extension === "md" ? file.basename : file.name;
			textWrap.createDiv({ text: displayName, cls: "tt-suggest-title" });
			if (file.parent && file.parent.path && file.parent.path !== "/") {
				textWrap.createDiv({
					text: `${file.parent.path}/`,
					cls: "tt-suggest-sub",
				});
			}

			// Prevent blur on pointer down, then apply cleanly on click (works for mouse & touch)
			option.addEventListener("mousedown", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
			});
			option.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				applyFile(file);
			});
			option.addEventListener("mouseenter", () => {
				selectedIndex = idx;
				syncSelectionClass();
			});
		});

		syncSelectionClass();
	};

	const update = () => {
		if (composing) return;

		let cursor = textarea.selectionStart ?? 0;
		const converted = convertChineseWikilinkBrackets(textarea.value, cursor);
		if (converted.changed) {
			textarea.value = converted.value;
			cursor = converted.cursor;
			textarea.setSelectionRange(cursor, cursor);
		}

		const before = textarea.value.slice(0, cursor);
		const match = before.match(/\[\[([^\]\n]*)$/);
		if (!match) {
			hide();
			return;
		}

		const query = match[1].trim();
		triggerStart = cursor - match[0].length;

		const allFiles = app.vault
			.getFiles()
			.filter((f) => f.extension === "md" || f.extension === "canvas" || f.extension === "pdf");

		let matched: TFile[];
		if (!query) {
			matched = allFiles
				.slice()
				.sort((a, b) => b.stat.mtime - a.stat.mtime)
				.slice(0, 10);
		} else {
			const fuzzy = prepareFuzzySearch(query);
			const scored: Array<{ file: TFile; score: number }> = [];
			for (const file of allFiles) {
				const target = file.extension === "md" ? file.basename : file.name;
				const nameMatch = fuzzy(target);
				const pathMatch = nameMatch ? null : fuzzy(file.path);
				const score = nameMatch
					? nameMatch.score + 10
					: pathMatch
						? pathMatch.score
						: null;
				if (score !== null) {
					scored.push({ file, score });
				}
			}
			scored.sort((a, b) => b.score - a.score || b.file.stat.mtime - a.file.stat.mtime);
			matched = scored.slice(0, 10).map((s) => s.file);
		}

		if (matched.length === 0) {
			hide();
			return;
		}

		files = matched;
		selectedIndex = 0;
		renderList();
	};

	const onCompStart = () => {
		composing = true;
	};
	const onCompEnd = () => {
		composing = false;
		update();
	};
	const onInput = () => update();
	const onClick = () => update();
	const onKeyDown = (evt: KeyboardEvent) => {
		if (files.length === 0) return;

		if (evt.key === "ArrowDown") {
			evt.preventDefault();
			evt.stopPropagation();
			selectedIndex = (selectedIndex + 1) % files.length;
			syncSelectionClass();
		} else if (evt.key === "ArrowUp") {
			evt.preventDefault();
			evt.stopPropagation();
			selectedIndex = (selectedIndex - 1 + files.length) % files.length;
			syncSelectionClass();
		} else if (evt.key === "Enter" || evt.key === "Tab") {
			evt.preventDefault();
			evt.stopPropagation();
			applyFile(files[selectedIndex]);
		} else if (evt.key === "Escape") {
			evt.preventDefault();
			evt.stopPropagation();
			hide();
		}
	};

	textarea.addEventListener("compositionstart", onCompStart);
	textarea.addEventListener("compositionend", onCompEnd);
	textarea.addEventListener("input", onInput);
	textarea.addEventListener("click", onClick);
	// Capture phase so wikilink Enter/Escape takes precedence over modal/block keydown handlers
	textarea.addEventListener("keydown", onKeyDown, true);

	return {
		isOpen: () => files.length > 0,
		hide,
		destroy: () => {
			hide();
			textarea.removeEventListener("compositionstart", onCompStart);
			textarea.removeEventListener("compositionend", onCompEnd);
			textarea.removeEventListener("input", onInput);
			textarea.removeEventListener("click", onClick);
			textarea.removeEventListener("keydown", onKeyDown, true);
			suggestEl.remove();
		},
	};
}
