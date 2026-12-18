import { App, Editor, EditorPosition, Notice } from "obsidian";
import { t } from "./i18n";
import { AnnotationInputModal, getAppCommands } from "./modals";
import {
	buildAnnotationParts,
	buildBlockquoteSnippet,
	buildCalloutSnippet,
	buildCodeBlockSnippet,
	buildInlineCodeSnippet,
	buildTableSnippet,
	buildTwoColumnsSnippet,
	cleanSpacesAndBlankLines,
	clearTextFormatting,
	mergeBrokenLines,
} from "./text-ops";
import { BuiltinActionId, ToolbarItem, TypingToolbarSettings } from "./types";

function comparePos(a: EditorPosition, b: EditorPosition): number {
	if (a.line !== b.line) return a.line - b.line;
	return a.ch - b.ch;
}

function getOrderedSelection(editor: Editor): {
	from: EditorPosition;
	to: EditorPosition;
	text: string;
} {
	const anchor = editor.getCursor("anchor");
	const head = editor.getCursor("head");
	const [from, to] = comparePos(anchor, head) <= 0 ? [anchor, head] : [head, anchor];
	return { from, to, text: editor.getSelection() };
}

export function runBuiltinAction(
	app: App,
	editor: Editor,
	actionId: BuiltinActionId,
	settings?: TypingToolbarSettings
): void {
	const strings = t();

	switch (actionId) {
		case "undo": {
			editor.undo();
			break;
		}

		case "redo": {
			editor.redo();
			break;
		}

		case "clear-format": {
			const sel = editor.getSelection();
			if (!sel) {
				new Notice(strings.notices.selectTextFirst);
				return;
			}
			const cleaned = clearTextFormatting(sel);
			editor.replaceSelection(cleaned);
			break;
		}

		case "clean-whitespace": {
			const sel = editor.getSelection();
			if (!sel) {
				new Notice(strings.notices.selectTextFirst);
				return;
			}
			const cleaned = cleanSpacesAndBlankLines(sel);
			editor.replaceSelection(cleaned);
			break;
		}

		case "merge-lines": {
			const sel = editor.getSelection();
			if (!sel) {
				new Notice(strings.notices.selectTextFirst);
				return;
			}
			const merged = mergeBrokenLines(sel);
			editor.replaceSelection(merged);
			break;
		}

		case "insert-table": {
			const { from, to } = getOrderedSelection(editor);
			const fromLine = editor.getLine(from.line);
			const toLine = editor.getLine(to.line);
			const prevLine = from.line > 0 ? editor.getLine(from.line - 1) : null;
			const nextLine =
				to.line < editor.lastLine() ? editor.getLine(to.line + 1) : null;
			const snippet = buildTableSnippet({
				textBeforeCursor: fromLine.slice(0, from.ch),
				textAfterCursor: toLine.slice(to.ch),
				prevLine,
				nextLine,
			});
			editor.replaceSelection(snippet.text);
			editor.setCursor({
				line: from.line + snippet.cursorLineOffset,
				ch: snippet.cursorCh,
			});
			break;
		}

		case "insert-quote": {
			const { from, text } = getOrderedSelection(editor);
			if (!text) {
				const lineText = editor.getLine(from.line);
				if (lineText.trim().length > 0 && !lineText.startsWith("> ")) {
					editor.setLine(from.line, `> ${lineText}`);
					editor.setCursor({ line: from.line, ch: from.ch + 2 });
					return;
				}
			}
			const snippet = buildBlockquoteSnippet(text);
			editor.replaceSelection(snippet.text);
			editor.setCursor({
				line: from.line + snippet.cursorLineOffset,
				ch:
					snippet.cursorLineOffset === 0
						? from.ch + snippet.cursorCh
						: snippet.cursorCh,
			});
			break;
		}

		case "insert-code-block": {
			const { from, text } = getOrderedSelection(editor);
			const currentLine = editor.getLine(from.line);
			const needLeadingNewline = currentLine.slice(0, from.ch).trim().length > 0;
			const snippet = buildCodeBlockSnippet(text, needLeadingNewline);
			editor.replaceSelection(snippet.text);
			editor.setCursor({
				line: from.line + snippet.cursorLineOffset,
				ch: snippet.cursorCh,
			});
			break;
		}

		case "insert-inline-code": {
			const { from, text } = getOrderedSelection(editor);
			const snippet = buildInlineCodeSnippet(text);
			editor.replaceSelection(snippet.text);
			const baseOffset = editor.posToOffset(from);
			editor.setCursor(editor.offsetToPos(baseOffset + snippet.cursorOffset));
			break;
		}

		case "insert-annotation": {
			const { from, to, text } = getOrderedSelection(editor);
			if (!text.trim()) {
				new Notice(strings.notices.selectTextFirst);
				return;
			}
			// Capture offsets before modal opens so we apply cleanly even if focus shifts
			new AnnotationInputModal(app, text, (noteContent) => {
				const docText = editor.getValue();
				const { id, inlineReplacement, appendText } = buildAnnotationParts(
					docText,
					text,
					noteContent
				);
				const lastLineIdx = editor.lastLine();
				const endPos: EditorPosition = {
					line: lastLineIdx,
					ch: editor.getLine(lastLineIdx).length,
				};

				// Single atomic transaction so Cmd/Ctrl+Z undoes both highlight and footnote
				editor.transaction({
					changes: [
						{ from, to, text: inlineReplacement },
						{ from: endPos, to: endPos, text: appendText },
					],
				});

				// Keep cursor right after the inserted annotation
				const afterOffset = editor.posToOffset(from) + inlineReplacement.length;
				editor.setCursor(editor.offsetToPos(afterOffset));
				editor.focus();
				new Notice(strings.notices.annotationAdded(id));
			}).open();
			break;
		}

		case "insert-callout": {
			const { from, text } = getOrderedSelection(editor);
			const currentLine = editor.getLine(from.line);
			const needLeadingNewline = currentLine.slice(0, from.ch).trim().length > 0;
			const snippet = buildCalloutSnippet(
				text,
				needLeadingNewline,
				settings?.defaultCalloutCollapsed ?? false
			);
			editor.replaceSelection(snippet.text);
			editor.setCursor({
				line: from.line + snippet.cursorLineOffset,
				ch: snippet.cursorCh,
			});
			break;
		}

		case "insert-two-columns": {
			const { from, text } = getOrderedSelection(editor);
			const currentLine = editor.getLine(from.line);
			const needLeadingNewline = currentLine.slice(0, from.ch).trim().length > 0;
			const snippet = buildTwoColumnsSnippet(text, needLeadingNewline);
			editor.replaceSelection(snippet.text);
			editor.setCursor({
				line: from.line + snippet.cursorLineOffset,
				ch: snippet.cursorCh,
			});
			break;
		}

		case "insert-template": {
			const commands = getAppCommands(app);
			const candidates = [
				"templater-obsidian:insert-templater",
				"insert-template",
				"templates:insert-template",
			];
			const targetId = candidates.find((id) => Boolean(commands.findCommand(id)));
			if (targetId && commands.executeCommandById(targetId)) {
				return;
			}
			new Notice(strings.notices.templatePluginMissing);
			break;
		}
	}
}

export function runToolbarItem(
	app: App,
	editor: Editor,
	item: ToolbarItem,
	settings?: TypingToolbarSettings
): void {
	if (item.kind === "builtin" && item.actionId) {
		runBuiltinAction(app, editor, item.actionId, settings);
		return;
	}
	if (item.kind === "command" && item.commandId) {
		const ok = getAppCommands(app).executeCommandById(item.commandId);
		if (!ok) {
			new Notice(t().notices.commandNotFound(item.commandId));
		}
	}
}

export function getToolbarItemLabel(app: App, item: ToolbarItem): string {
	if (item.label.trim()) return item.label.trim();
	if (item.kind === "builtin" && item.actionId) {
		return t().actions[item.actionId];
	}
	if (item.kind === "command" && item.commandId) {
		const cmd = getAppCommands(app).findCommand(item.commandId);
		return cmd?.name ?? item.commandId;
	}
	return item.id;
}
