const CJK_CLASS =
	"[\\u4E00-\\u9FFF\\u3400-\\u4DBF\\uF900-\\uFAFF\\u3000-\\u303F\\uFF00-\\uFFEF]";
const CJK_SPACE_AFTER = new RegExp(`(${CJK_CLASS}) +`, "g");
const CJK_SPACE_BEFORE = new RegExp(` +(${CJK_CLASS})`, "g");

/**
 * Strip Markdown and inline HTML formatting from selected text.
 */
export function clearTextFormatting(text: string): string {
	const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

	// 1. Strip line-level block syntax
	const cleanedLines = normalized.split("\n").map((line) => {
		let result = line;
		// Callout header: > [!note]+ Title
		result = result.replace(/^(\s*)>\s*\[![^\]]+\][+-]?\s*/, "$1");
		// Blockquotes: > > text
		result = result.replace(/^(\s*)(?:>\s?)+/, "$1");
		// Headings: ### Title
		result = result.replace(/^(\s*)#{1,6}\s+/, "$1");
		// Task list: - [x] item
		result = result.replace(/^(\s*)[-*+]\s+\[[ xX]\]\s+/, "$1");
		// Unordered list: - item
		result = result.replace(/^(\s*)[-*+]\s+/, "$1");
		// Ordered list: 1. item
		result = result.replace(/^(\s*)\d+[.)]\s+/, "$1");
		return result;
	});

	let output = cleanedLines.join("\n");

	// 2. Strip inline syntax iteratively to unwrap nested markers like ***==text==***
	for (let pass = 0; pass < 5; pass++) {
		const prev = output;

		// HTML line breaks & inline tags
		output = output.replace(/<br\s*\/?>/gi, "\n");
		output = output.replace(
			/<\/?(?:span|mark|b|i|u|em|strong|del|s|ins|sup|sub|font|small|big|code|a)\b[^>]*>/gi,
			""
		);

		// WikiLinks (skip embeds ![[...]])
		output = output.replace(
			/(^|[^!])\[\[([^\]|\n]+)\|([^\]\n]+)\]\]/g,
			"$1$3"
		);
		output = output.replace(/(^|[^!])\[\[([^\]\n]+)\]\]/g, "$1$2");

		// Markdown links (skip images ![alt](url))
		output = output.replace(/(^|[^!])\[([^\]\n]+)\]\([^)\n]+\)/g, "$1$2");

		// Inline code
		output = output.replace(/`([^`\n]+)`/g, "$1");

		// Bold + italic
		output = output.replace(/\*\*\*([^*\n]+)\*\*\*/g, "$1");
		output = output.replace(/(^|[^\w])___([^_\n]+)___(?=$|[^\w])/g, "$1$2");

		// Bold
		output = output.replace(/\*\*([^*\n]+)\*\*/g, "$1");
		output = output.replace(/(^|[^\w])__([^_\n]+)__(?=$|[^\w])/g, "$1$2");

		// Italic
		output = output.replace(/\*([^*\n]+)\*/g, "$1");
		output = output.replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, "$1$2");

		// Strikethrough
		output = output.replace(/~~([^~\n]+)~~/g, "$1");

		// Highlight
		output = output.replace(/==([^=\n]+)==/g, "$1");

		if (output === prev) break;
	}

	return output;
}

/**
 * Remove redundant spaces and blank lines while preserving non-empty line breaks.
 */
export function cleanSpacesAndBlankLines(text: string): string {
	const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const rawLines = normalized.split("\n");

	const cleanedLines: string[] = [];
	for (const raw of rawLines) {
		let line = raw.replace(/[\u00A0\u3000\t]+/g, " ").trim();
		if (!line) continue;

		// Collapse consecutive ASCII spaces
		line = line.replace(/ {2,}/g, " ");
		// Strip spaces adjacent to CJK characters or CJK punctuation
		line = line.replace(CJK_SPACE_AFTER, "$1");
		line = line.replace(CJK_SPACE_BEFORE, "$1");
		// Strip space before ASCII closing punctuation and after opening brackets
		line = line.replace(/ +([,.;:!?)\]}])/g, "$1");
		line = line.replace(/([(\[{]) +/g, "$1");

		if (line) {
			cleanedLines.push(line);
		}
	}

	return cleanedLines.join("\n");
}

/**
 * Merge broken lines into continuous text (smart CJK / English / hyphen joining).
 */
export function mergeBrokenLines(text: string): string {
	const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const lines = normalized
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);

	if (lines.length === 0) return "";

	let merged = lines[0];
	for (let i = 1; i < lines.length; i++) {
		const next = lines[i];
		if (/[A-Za-z]-$/.test(merged) && /^[A-Za-z]/.test(next)) {
			// English hyphenated line break
			merged = merged.slice(0, -1) + next;
		} else if (
			/[A-Za-z0-9,.;:!?)%$]$/.test(merged) &&
			/^[A-Za-z0-9($]/.test(next)
		) {
			merged = merged + " " + next;
		} else {
			merged = merged + next;
		}
	}

	return merged;
}

export interface SnippetResult {
	text: string;
	cursorLineOffset: number;
	cursorCh: number;
}

export interface TableContext {
	textBeforeCursor: string;
	textAfterCursor: string;
	prevLine: string | null;
	nextLine: string | null;
}

/**
 * Build a 3x2 Markdown table snippet with blank lines before and after,
 * placing the cursor inside the first header cell.
 */
export function buildTableSnippet(ctx: TableContext): SnippetResult {
	let leadingNewlines = 0;
	if (ctx.textBeforeCursor.trim().length > 0) {
		leadingNewlines = 2;
	} else if (ctx.prevLine !== null && ctx.prevLine.trim().length > 0) {
		leadingNewlines = 1;
	}

	let trailingNewlines = 2;
	if (ctx.textAfterCursor.trim().length > 0) {
		trailingNewlines = 2;
	} else if (ctx.nextLine !== null && ctx.nextLine.trim().length === 0) {
		trailingNewlines = 1;
	}

	const prefix = "\n".repeat(leadingNewlines);
	const suffix = "\n".repeat(trailingNewlines);
	const table = "|  |  |  |\n| --- | --- | --- |\n|  |  |  |";
	return {
		text: prefix + table + suffix,
		cursorLineOffset: leadingNewlines,
		cursorCh: 2,
	};
}

/**
 * Build blockquote text from current selection (or empty cursor).
 */
export function buildBlockquoteSnippet(selection: string): {
	text: string;
	cursorLineOffset: number;
	cursorCh: number;
} {
	if (!selection) {
		return { text: "> ", cursorLineOffset: 0, cursorCh: 2 };
	}
	const lines = selection.replace(/\r\n/g, "\n").split("\n");
	const quoted = lines.map((line) => (line.startsWith("> ") ? line : `> ${line}`));
	const lastLine = quoted[quoted.length - 1];
	return {
		text: quoted.join("\n"),
		cursorLineOffset: quoted.length - 1,
		cursorCh: lastLine.length,
	};
}

/**
 * Build fenced code block from selection or empty cursor.
 */
export function buildCodeBlockSnippet(
	selection: string,
	needLeadingNewline: boolean
): SnippetResult {
	const prefix = needLeadingNewline ? "\n" : "";
	if (!selection) {
		return {
			text: `${prefix}\`\`\`\n\n\`\`\``,
			cursorLineOffset: needLeadingNewline ? 2 : 1,
			cursorCh: 0,
		};
	}
	const normalized = selection.replace(/\r\n/g, "\n");
	return {
		text: `${prefix}\`\`\`\n${normalized}\n\`\`\``,
		cursorLineOffset: needLeadingNewline ? 1 : 0,
		cursorCh: 3,
	};
}

/**
 * Wrap selection in inline code (or toggle off if already wrapped), or insert empty backticks.
 */
export function buildInlineCodeSnippet(selection: string): {
	text: string;
	cursorOffset: number;
} {
	if (!selection) {
		return { text: "``", cursorOffset: 1 };
	}
	if (
		selection.length >= 2 &&
		selection.startsWith("`") &&
		selection.endsWith("`") &&
		!selection.slice(1, -1).includes("`")
	) {
		const unwrapped = selection.slice(1, -1);
		return { text: unwrapped, cursorOffset: unwrapped.length };
	}
	const wrapped = `\`${selection}\``;
	return { text: wrapped, cursorOffset: wrapped.length };
}

/**
 * Build a visual no-code Callout fenced block (```callout) with trailing blank line,
 * placing the cursor outside the fence so Live Preview renders the visual card immediately.
 */
export function buildCalloutSnippet(
	selection: string,
	needLeadingNewline: boolean,
	defaultCollapsed = false
): SnippetResult {
	const prefix = needLeadingNewline ? "\n\n" : "";
	const offsetBase = needLeadingNewline ? 2 : 0;
	const body = selection.replace(/\r\n/g, "\n").trim();
	const lines = [
		"```callout",
		"type: note",
		"title: ",
		...(defaultCollapsed ? ["collapsed: true"] : []),
		"---",
		...(body ? body.split("\n") : []),
		"```",
		"",
	];
	return {
		text: prefix + lines.join("\n") + "\n",
		cursorLineOffset: offsetBase + lines.length,
		cursorCh: 0,
	};
}

/**
 * Build a visual no-code Two-Column fenced block (```columns) with trailing blank line,
 * placing the cursor outside the fence so Live Preview renders the visual columns immediately.
 */
export function buildTwoColumnsSnippet(
	selection: string,
	needLeadingNewline: boolean
): SnippetResult {
	const prefix = needLeadingNewline ? "\n\n" : "";
	const offsetBase = needLeadingNewline ? 2 : 0;
	const left = selection.replace(/\r\n/g, "\n").trim();
	const lines = [
		"```columns",
		...(left ? left.split("\n") : []),
		"===",
		"```",
		"",
	];
	return {
		text: prefix + lines.join("\n") + "\n",
		cursorLineOffset: offsetBase + lines.length,
		cursorCh: 0,
	};
}

// ─── Footnote / Annotation helpers ──────────────────────────────────

export interface AnnotatedRange {
	/** Offset of the start of ==text== */
	from: number;
	/** Offset right after ==text== (before [^id]) */
	highlightTo: number;
	/** Offset right after ==text==[^id] */
	fullTo: number;
	/** Footnote id (e.g. "1") */
	id: string;
	/** Inner text without == */
	text: string;
}

/**
 * Parse all footnote definitions `[^id]: content` (including indented continuations),
 * skipping fenced code blocks.
 */
export function parseFootnotes(docText: string): Map<string, string> {
	const map = new Map<string, string>();
	const lines = docText.replace(/\r\n/g, "\n").split("\n");
	let inFence = false;
	let fenceChar = "";
	let currentId: string | null = null;
	let currentLines: string[] = [];

	const flush = () => {
		if (currentId !== null) {
			map.set(currentId, currentLines.join("\n").trim());
			currentId = null;
			currentLines = [];
		}
	};

	for (const line of lines) {
		const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
		if (fenceMatch) {
			const marker = fenceMatch[1][0];
			if (!inFence) {
				flush();
				inFence = true;
				fenceChar = marker;
			} else if (marker === fenceChar) {
				inFence = false;
				fenceChar = "";
			}
			continue;
		}
		if (inFence) continue;

		const defMatch = line.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/);
		if (defMatch) {
			flush();
			currentId = defMatch[1];
			currentLines = [defMatch[2]];
			continue;
		}

		if (currentId !== null) {
			const contMatch = line.match(/^(?: {2,}|\t)(.*)$/);
			if (contMatch) {
				currentLines.push(contMatch[1]);
				continue;
			}
			if (line.trim() === "") {
				flush();
				continue;
			}
			flush();
		}
	}

	flush();
	return map;
}

/**
 * Find the next unused numeric footnote id ("1", "2", ...).
 */
export function getNextFootnoteId(docText: string): string {
	let max = 0;
	const regex = /\[\^(\d+)\]/g;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(docText)) !== null) {
		const num = Number.parseInt(match[1], 10);
		if (num > max) max = num;
	}
	return String(max + 1);
}

/**
 * Find `==annotated text==[^id]` spans on a single line.
 */
export function findAnnotatedRanges(
	lineText: string,
	lineStartOffset: number
): AnnotatedRange[] {
	const ranges: AnnotatedRange[] = [];
	const regex = /==([^=\n]+)==\[\^([^\]\s]+)\]/g;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(lineText)) !== null) {
		const from = lineStartOffset + match.index;
		const highlightLen = match[1].length + 4; // == + text + ==
		ranges.push({
			from,
			highlightTo: from + highlightLen,
			fullTo: from + match[0].length,
			id: match[2],
			text: match[1],
		});
	}
	return ranges;
}

/**
 * Format an annotation replacement and bottom-of-note footnote append payload.
 */
export function buildAnnotationParts(
	docText: string,
	selectedText: string,
	noteContent: string
): {
	id: string;
	inlineReplacement: string;
	appendText: string;
} {
	const id = getNextFootnoteId(docText);
	const cleanNote = noteContent
		.replace(/\r\n/g, "\n")
		.trim()
		.split("\n")
		.map((line, idx) => (idx === 0 ? line : `    ${line}`))
		.join("\n");

	// Avoid double-wrapping if the selected text is already ==...==
	const alreadyHighlighted =
		selectedText.length > 4 &&
		selectedText.startsWith("==") &&
		selectedText.endsWith("==");
	const inlineReplacement = alreadyHighlighted
		? `${selectedText}[^${id}]`
		: `==${selectedText}==[^${id}]`;

	const trimmedEnd = docText.trimEnd();
	const lastLine = trimmedEnd.split("\n").pop() ?? "";
	const endsWithFootnote = /^\[\^[^\]\s]+\]:/.test(lastLine);

	let separator: string;
	if (docText.trim().length === 0) {
		separator = "\n\n";
	} else if (endsWithFootnote) {
		separator = docText.endsWith("\n") ? "" : "\n";
	} else if (docText.endsWith("\n\n")) {
		separator = "";
	} else if (docText.endsWith("\n")) {
		separator = "\n";
	} else {
		separator = "\n\n";
	}

	const appendText = `${separator}[^${id}]: ${cleanNote}\n`;
	return { id, inlineReplacement, appendText };
}

/**
 * Find the 0-based line number of a footnote definition `[^id]:` in a document.
 */
export function findFootnoteLine(docText: string, footnoteId: string): number {
	const lines = docText.replace(/\r\n/g, "\n").split("\n");
	const escaped = footnoteId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const regex = new RegExp(`^\\[\\^${escaped}\\]:`);
	for (let i = 0; i < lines.length; i++) {
		if (regex.test(lines[i])) return i;
	}
	return -1;
}

/**
 * Find the character offset of the first footnote reference `[^id]` (not definition `[^id]:`)
 * in the note body, skipping fenced code blocks.
 */
export function findFootnoteRefOffset(
	docText: string,
	footnoteId: string
): number {
	const normalized = docText.replace(/\r\n/g, "\n");
	const lines = normalized.split("\n");
	const escaped = footnoteId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const refRe = new RegExp(`\\[\\^${escaped}\\](?!:)`);

	let inFence = false;
	let fenceChar = "";
	let offset = 0;

	for (const line of lines) {
		const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
		if (fenceMatch) {
			const marker = fenceMatch[1][0];
			if (!inFence) {
				inFence = true;
				fenceChar = marker;
			} else if (marker === fenceChar) {
				inFence = false;
				fenceChar = "";
			}
		} else if (!inFence) {
			const m = refRe.exec(line);
			if (m) {
				return offset + m.index;
			}
		}
		offset += line.length + 1;
	}
	return -1;
}
