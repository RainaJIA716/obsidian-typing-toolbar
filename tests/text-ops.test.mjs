import test from "node:test";
import assert from "node:assert/strict";
import esbuild from "esbuild";

// Compile src/text-ops.ts to an ESM bundle in memory so we test the real TypeScript source
const built = await esbuild.build({
	entryPoints: ["src/text-ops.ts"],
	bundle: true,
	format: "esm",
	write: false,
	target: "es2020",
});

const code = built.outputFiles[0].text;
const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

const {
	clearTextFormatting,
	cleanSpacesAndBlankLines,
	mergeBrokenLines,
	buildTableSnippet,
	buildBlockquoteSnippet,
	buildCodeBlockSnippet,
	buildInlineCodeSnippet,
	buildCalloutSnippet,
	buildTwoColumnsSnippet,
	parseFootnotes,
	getNextFootnoteId,
	findAnnotatedRanges,
	buildAnnotationParts,
	findFootnoteLine,
	findFootnoteRefOffset,
} = mod;

test("clearTextFormatting strips inline, nested, link, HTML, and block markers", () => {
	assert.equal(clearTextFormatting("**加粗** 和 *斜体* 以及 ~~删除线~~ 和 ==高亮=="), "加粗 和 斜体 以及 删除线 和 高亮");
	assert.equal(clearTextFormatting("***==嵌套格式==*** 和 `行内代码`"), "嵌套格式 和 行内代码");
	assert.equal(clearTextFormatting("参考 [[页面A|别名]] 和 [[页面B]] 与 [官网](https://example.com)"), "参考 别名 和 页面B 与 官网");
	// Preserves image embeds
	assert.equal(clearTextFormatting("图片 ![[demo.png]] 不应被破坏"), "图片 ![[demo.png]] 不应被破坏");
	// Preserves underscores inside identifiers
	assert.equal(clearTextFormatting("变量 foo_bar_baz 保留，但 _斜体_ 清除"), "变量 foo_bar_baz 保留，但 斜体 清除");
	// Strips block-level prefixes
	assert.equal(
		clearTextFormatting("## 标题\n> 引用\n- [x] 任务\n1. 有序\n<mark>标记</mark>"),
		"标题\n引用\n任务\n有序\n标记"
	);
	assert.equal(clearTextFormatting("> [!note] 提示\n> 内容"), "提示\n内容");
});

test("cleanSpacesAndBlankLines removes spaces and blank lines while keeping line breaks", () => {
	const input = "这 是 第一 段\n\n  包含   全角　空格 。 \n\nHello   world !";
	assert.equal(
		cleanSpacesAndBlankLines(input),
		"这是第一段\n包含全角空格。\nHello world!"
	);
});

test("mergeBrokenLines joins broken CJK, mixed, and hyphenated English lines", () => {
	const cjk = "这是一段\n从PDF复制出来的\n\n断行文本。";
	assert.equal(mergeBrokenLines(cjk), "这是一段从PDF复制出来的断行文本。");

	const englishHyphen = "This is an impor-\ntant sentence\n\nacross lines.";
	assert.equal(mergeBrokenLines(englishHyphen), "This is an important sentence across lines.");
});

test("insert snippets produce valid Markdown and accurate cursor positions", () => {
	// Start of empty document: no leading blank line, blank line after
	const tableStart = buildTableSnippet({
		textBeforeCursor: "",
		textAfterCursor: "",
		prevLine: null,
		nextLine: null,
	});
	assert.equal(tableStart.text, "|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n\n");
	assert.equal(tableStart.cursorLineOffset, 0);
	assert.equal(tableStart.cursorCh, 2);

	// Between two non-empty lines: blank line before and after
	const tableBetween = buildTableSnippet({
		textBeforeCursor: "",
		textAfterCursor: "",
		prevLine: "上一段文字",
		nextLine: "下一段文字",
	});
	assert.equal(tableBetween.text, "\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n\n");
	assert.equal(tableBetween.cursorLineOffset, 1);

	// Inline cursor with text before it: 2 leading newlines (blank line before)
	const tableInline = buildTableSnippet({
		textBeforeCursor: "前面有字",
		textAfterCursor: "",
		prevLine: null,
		nextLine: "",
	});
	assert.equal(tableInline.text, "\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n");
	assert.equal(tableInline.cursorLineOffset, 2);

	const quoteEmpty = buildBlockquoteSnippet("");
	assert.equal(quoteEmpty.text, "> ");
	const quoteSel = buildBlockquoteSnippet("第一行\n第二行");
	assert.equal(quoteSel.text, "> 第一行\n> 第二行");

	const codeEmpty = buildCodeBlockSnippet("", false);
	assert.equal(codeEmpty.text, "```\n\n```");
	assert.equal(codeEmpty.cursorLineOffset, 1);

	const codeSel = buildCodeBlockSnippet("const x = 1;", false);
	assert.equal(codeSel.text, "```\nconst x = 1;\n```");
	assert.equal(codeSel.cursorLineOffset, 0);
	assert.equal(codeSel.cursorCh, 3);

	const inlineEmpty = buildInlineCodeSnippet("");
	assert.equal(inlineEmpty.text, "``");
	assert.equal(inlineEmpty.cursorOffset, 1);
	assert.equal(buildInlineCodeSnippet("abc").text, "`abc`");
	assert.equal(buildInlineCodeSnippet("`abc`").text, "abc");

	const calloutEmpty = buildCalloutSnippet("", false);
	assert.ok(calloutEmpty.text.startsWith("```callout\ntype: note\n"));
	assert.equal(calloutEmpty.cursorCh, 0);

	const twoColEmpty = buildTwoColumnsSnippet("", false);
	assert.ok(twoColEmpty.text.startsWith("```columns\n===\n```"));
	assert.equal(twoColEmpty.cursorCh, 0);

	const twoColSel = buildTwoColumnsSnippet("左栏第一行\n左栏第二行", false);
	assert.ok(twoColSel.text.includes("左栏第一行\n左栏第二行\n===\n"));
	assert.equal(twoColSel.cursorCh, 0);
});

test("footnote parsing, numbering, range detection, and annotation building", () => {
	const doc = [
		"正文里的 ==重要概念==[^1] 和 ==第二个==[^2]。",
		"```md",
		"[^99]: 代码块里的不算",
		"```",
		"",
		"[^1]: 这是第一条注释",
		"    第二行续写",
		"[^2]: 第二条注释",
	].join("\n");

	const map = parseFootnotes(doc);
	assert.equal(map.size, 2);
	assert.equal(map.get("1"), "这是第一条注释\n第二行续写");
	assert.equal(map.get("2"), "第二条注释");
	assert.equal(map.has("99"), false);

	assert.equal(getNextFootnoteId(doc), "100");
	assert.equal(getNextFootnoteId("没有脚注的文档"), "1");

	const ranges = findAnnotatedRanges("正文里的 ==重要概念==[^1] 和 ==第二个==[^2]。", 0);
	assert.equal(ranges.length, 2);
	assert.equal(ranges[0].id, "1");
	assert.equal(ranges[0].text, "重要概念");
	assert.equal(ranges[1].id, "2");
	assert.equal(ranges[1].text, "第二个");

	const parts = buildAnnotationParts("这是一段文字", "一段", "补充说明\n第二行");
	assert.equal(parts.id, "1");
	assert.equal(parts.inlineReplacement, "==一段==[^1]");
	assert.equal(parts.appendText, "\n\n[^1]: 补充说明\n    第二行\n");

	// Already highlighted text should not double-wrap
	const partsAlready = buildAnnotationParts("==一段==\n\n[^1]: 旧的\n", "==一段==", "新的");
	assert.equal(partsAlready.id, "2");
	assert.equal(partsAlready.inlineReplacement, "==一段==[^2]");
	assert.equal(partsAlready.appendText, "[^2]: 新的\n");

	assert.equal(findFootnoteLine(doc, "2"), 7);
	assert.equal(findFootnoteLine(doc, "404"), -1);

	const refOff = findFootnoteRefOffset(doc, "2");
	assert.equal(doc.slice(refOff, refOff + 4), "[^2]");
	assert.equal(findFootnoteRefOffset(doc, "99"), -1);
});
