export const COLUMNS_FENCE = "columns";
export const CALLOUT_FENCE = "callout";

export const CALLOUT_KINDS = [
	"note",
	"tip",
	"warning",
	"danger",
	"quote",
] as const;

export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export interface ColumnsData {
	left: string;
	right: string;
}

export interface CalloutData {
	type: CalloutKind;
	title: string;
	collapsed: boolean;
	body: string;
}

const COLUMNS_SEP = /^\s*={3,}\s*$/;

/**
 * Parse a ```columns block separated by a line of `===`.
 */
export function parseColumnsBlock(source: string): ColumnsData {
	const lines = source.replace(/\r\n/g, "\n").split("\n");
	const sepIdx = lines.findIndex((line) => COLUMNS_SEP.test(line));
	if (sepIdx === -1) {
		return { left: source.trim(), right: "" };
	}
	const left = lines.slice(0, sepIdx).join("\n").trim();
	const right = lines.slice(sepIdx + 1).join("\n").trim();
	return { left, right };
}

export function serializeColumnsBlock(data: ColumnsData): string {
	const left = data.left.replace(/\r\n/g, "\n").trimEnd();
	const right = data.right.replace(/\r\n/g, "\n").trimEnd();
	return `${left}\n===\n${right}`;
}

function isCalloutKind(value: string): value is CalloutKind {
	return (CALLOUT_KINDS as readonly string[]).includes(value);
}

/**
 * Parse a ```callout block:
 *   type: note
 *   title: Optional title
 *   ---
 *   Markdown body...
 */
export function parseCalloutBlock(source: string): CalloutData {
	const lines = source.replace(/\r\n/g, "\n").split("\n");
	const sepIdx = lines.findIndex((line) => /^\s*---\s*$/.test(line));

	let type: CalloutKind = "note";
	let title = "";
	let collapsed = false;
	let bodyLines: string[];

	if (sepIdx !== -1) {
		const headerLines = lines.slice(0, sepIdx);
		for (const line of headerLines) {
			const m = line.match(/^\s*([a-zA-Z]+)\s*:\s*(.*)$/);
			if (!m) continue;
			const key = m[1].toLowerCase();
			const val = m[2].trim();
			if (key === "type" && isCalloutKind(val.toLowerCase())) {
				type = val.toLowerCase() as CalloutKind;
			} else if (key === "title") {
				title = val;
			} else if (key === "collapsed") {
				collapsed = val.toLowerCase() === "true" || val === "1";
			}
		}
		bodyLines = lines.slice(sepIdx + 1);
	} else {
		bodyLines = lines;
	}

	return {
		type,
		title,
		collapsed,
		body: bodyLines.join("\n").trim(),
	};
}

export function serializeCalloutBlock(data: CalloutData): string {
	const cleanTitle = data.title.replace(/\r?\n/g, " ").trim();
	const cleanBody = data.body.replace(/\r\n/g, "\n").trimEnd();
	const header = [`type: ${data.type}`, `title: ${cleanTitle}`];
	if (data.collapsed) {
		header.push("collapsed: true");
	}
	header.push("---");
	return cleanBody ? `${header.join("\n")}\n${cleanBody}` : header.join("\n");
}

/**
 * Safely replace the body of a fenced code block between lineStart and lineEnd (inclusive).
 * Verifies the opening and closing fence lines before mutating so edits never corrupt the note.
 */
export function replaceFencedBlockInText(
	docText: string,
	lineStart: number,
	lineEnd: number,
	fence: string,
	newBody: string
): string | null {
	const lines = docText.replace(/\r\n/g, "\n").split("\n");
	if (lineStart < 0 || lineEnd >= lines.length || lineStart >= lineEnd) {
		return null;
	}
	const openRe = new RegExp(`^\\s*(\`{3,}|~{3,})\\s*${fence}\\s*$`);
	const openMatch = lines[lineStart].match(openRe);
	if (!openMatch) return null;

	const fenceChar = openMatch[1][0];
	const closeRe = new RegExp(`^\\s*${fenceChar}{3,}\\s*$`);
	if (!closeRe.test(lines[lineEnd])) return null;

	const bodyLines = newBody.length > 0 ? newBody.split("\n") : [];
	const nextLines = [
		...lines.slice(0, lineStart + 1),
		...bodyLines,
		...lines.slice(lineEnd),
	];
	return nextLines.join("\n");
}

export type BlockSegment =
	| { kind: "text"; text: string }
	| { kind: "image"; raw: string; target: string; alt: string; width?: number; height?: number };

const WIKI_IMG_LINE = /^!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]$/;
const MD_IMG_LINE = /^!\[([^\]]*)\]\(\s*<?([^)>]+?)>?\s*\)$/;
const IMG_EXT_RE = /\.(png|jpe?g|webp|gif|svg|avif|bmp)(?:[?#].*)?$/i;
const IMG_SIZE_RE = /^\s*(\d+)\s*(?:x\s*(\d+)\s*)?$/;

export function parseImageSizeFromAlt(alt: string): {
	width?: number;
	height?: number;
	caption: string;
} {
	const trimmed = (alt || "").trim();
	if (!trimmed) return { caption: "" };
	const fullMatch = trimmed.match(IMG_SIZE_RE);
	if (fullMatch) {
		return {
			width: Number.parseInt(fullMatch[1], 10),
			height: fullMatch[2] ? Number.parseInt(fullMatch[2], 10) : undefined,
			caption: "",
		};
	}
	const bar = trimmed.lastIndexOf("|");
	if (bar !== -1) {
		const tail = trimmed.slice(bar + 1);
		const tailMatch = tail.match(IMG_SIZE_RE);
		if (tailMatch) {
			return {
				width: Number.parseInt(tailMatch[1], 10),
				height: tailMatch[2] ? Number.parseInt(tailMatch[2], 10) : undefined,
				caption: trimmed.slice(0, bar).trim(),
			};
		}
	}
	return { caption: trimmed };
}

export function parseImageEmbedLine(
	line: string
): { raw: string; target: string; alt: string; width?: number; height?: number } | null {
	const trimmed = line.trim();
	const wiki = trimmed.match(WIKI_IMG_LINE);
	if (wiki) {
		const target = wiki[1].trim();
		if (IMG_EXT_RE.test(target)) {
			const alt = wiki[2]?.trim() ?? "";
			const { width, height } = parseImageSizeFromAlt(alt);
			return { raw: trimmed, target, alt, width, height };
		}
		return null;
	}
	const md = trimmed.match(MD_IMG_LINE);
	if (md) {
		const target = md[2].trim();
		const alt = md[1].trim();
		const { width, height } = parseImageSizeFromAlt(alt);
		return { raw: trimmed, target, alt, width, height };
	}
	return null;
}

/**
 * Split Markdown content into alternating text and standalone image segments
 * so inline editors can render real visual images instead of raw `![[...]]` syntax.
 */
export function parseContentSegments(markdown: string): BlockSegment[] {
	const lines = markdown.replace(/\r\n/g, "\n").split("\n");
	const segments: BlockSegment[] = [];
	let textBuf: string[] = [];

	const flushText = () => {
		const joined = textBuf.join("\n").replace(/^\n+|\n+$/g, "");
		if (joined.length > 0) {
			segments.push({ kind: "text", text: joined });
		}
		textBuf = [];
	};

	for (const line of lines) {
		const img = parseImageEmbedLine(line);
		if (img) {
			flushText();
			segments.push({ kind: "image", ...img });
		} else {
			textBuf.push(line);
		}
	}
	flushText();

	return segments;
}

export function serializeContentSegments(segments: BlockSegment[]): string {
	const parts: string[] = [];
	for (const seg of segments) {
		if (seg.kind === "image") {
			parts.push(seg.raw);
		} else {
			const trimmed = seg.text.replace(/^\n+|\n+$/g, "");
			if (trimmed.length > 0) {
				parts.push(trimmed);
			}
		}
	}
	return parts.join("\n\n");
}
