import test from "node:test";
import assert from "node:assert/strict";
import esbuild from "esbuild";

const built = await esbuild.build({
	entryPoints: ["src/blocks.ts"],
	bundle: true,
	format: "esm",
	write: false,
	target: "es2020",
});

const mod = await import(
	`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`
);

const {
	parseColumnsBlock,
	serializeColumnsBlock,
	parseCalloutBlock,
	serializeCalloutBlock,
	replaceFencedBlockInText,
	parseContentSegments,
	serializeContentSegments,
} = mod;

test("columns block round-trips left and right content cleanly", () => {
	const raw = "左边第一行\n左边第二行\n===\n右边内容 **加粗**";
	const parsed = parseColumnsBlock(raw);
	assert.equal(parsed.left, "左边第一行\n左边第二行");
	assert.equal(parsed.right, "右边内容 **加粗**");

	const serialized = serializeColumnsBlock(parsed);
	assert.deepEqual(parseColumnsBlock(serialized), parsed);

	const empty = parseColumnsBlock("===");
	assert.equal(empty.left, "");
	assert.equal(empty.right, "");
});

test("callout block parses type, title, and body and round-trips", () => {
	const raw = "type: tip\ntitle: 核心结论\n---\n第一行\n第二行 [[doubao]]";
	const parsed = parseCalloutBlock(raw);
	assert.equal(parsed.type, "tip");
	assert.equal(parsed.title, "核心结论");
	assert.equal(parsed.body, "第一行\n第二行 [[doubao]]");

	const serialized = serializeCalloutBlock(parsed);
	assert.deepEqual(parseCalloutBlock(serialized), parsed);

	// Unknown type falls back to note
	const fallback = parseCalloutBlock("type: unknown\n---\nhello");
	assert.equal(fallback.type, "note");
	assert.equal(fallback.collapsed, false);
	assert.equal(fallback.body, "hello");

	// Collapsed state round-trips
	const collapsedRaw = "type: warning\ntitle: 折叠标题\ncollapsed: true\n---\n隐藏正文";
	const collapsedParsed = parseCalloutBlock(collapsedRaw);
	assert.equal(collapsedParsed.type, "warning");
	assert.equal(collapsedParsed.title, "折叠标题");
	assert.equal(collapsedParsed.collapsed, true);
	assert.equal(collapsedParsed.body, "隐藏正文");
	assert.deepEqual(
		parseCalloutBlock(serializeCalloutBlock(collapsedParsed)),
		collapsedParsed
	);
});

test("replaceFencedBlockInText verifies fences before modifying note text", () => {
	const doc = [
		"前文",
		"```columns",
		"旧左栏",
		"===",
		"旧右栏",
		"```",
		"后文",
	].join("\n");

	const updated = replaceFencedBlockInText(doc, 1, 5, "columns", "新左栏\n===\n新右栏");
	assert.equal(
		updated,
		["前文", "```columns", "新左栏", "===", "新右栏", "```", "后文"].join("\n")
	);

	// Wrong fence name refuses to edit
	assert.equal(replaceFencedBlockInText(doc, 1, 5, "callout", "x"), null);
	// Out of range refuses to edit
	assert.equal(replaceFencedBlockInText(doc, 0, 5, "columns", "x"), null);
});

test("convertChineseWikilinkBrackets converts 【【 and 】】 right before cursor", async () => {
	const builtSuggest = await esbuild.build({
		entryPoints: ["src/wikilink-suggest.ts"],
		bundle: true,
		external: ["obsidian"],
		format: "esm",
		write: false,
		target: "es2020",
	});
	// Strip the obsidian import since we only test the pure helper
	const pureCode = builtSuggest.outputFiles[0].text.replace(
		/^import\s+\{[^}]*\}\s+from\s+"obsidian";\s*/m,
		""
	);
	const suggestMod = await import(
		`data:text/javascript;base64,${Buffer.from(pureCode).toString("base64")}`
	);
	const { convertChineseWikilinkBrackets } = suggestMod;

	assert.deepEqual(convertChineseWikilinkBrackets("参考【【", 4), {
		value: "参考[[",
		cursor: 4,
		changed: true,
	});
	assert.deepEqual(convertChineseWikilinkBrackets("【[", 2), {
		value: "[[",
		cursor: 2,
		changed: true,
	});
	assert.deepEqual(convertChineseWikilinkBrackets("[[doubao】】", 10), {
		value: "[[doubao]]",
		cursor: 10,
		changed: true,
	});
	assert.deepEqual(convertChineseWikilinkBrackets("普通文本", 4), {
		value: "普通文本",
		cursor: 4,
		changed: false,
	});
});

test("parseContentSegments separates text and standalone images and round-trips", () => {
	const md = "### 122\n\n![[CleanShot 2026-12-18 at 15.19.31@2x.png]]\n\n底部文字";
	const segs = parseContentSegments(md);
	assert.equal(segs.length, 3);
	assert.equal(segs[0].kind, "text");
	assert.equal(segs[0].text, "### 122");
	assert.equal(segs[1].kind, "image");
	assert.equal(segs[1].target, "CleanShot 2026-12-18 at 15.19.31@2x.png");
	assert.equal(segs[2].kind, "text");
	assert.equal(segs[2].text, "底部文字");

	assert.equal(serializeContentSegments(segs), md);
});
