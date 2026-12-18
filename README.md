# Typing Toolbar

A lightweight Obsidian plugin that improves everyday writing on both desktop and mobile: a centered floating pill toolbar at the bottom of desktop Markdown editors, plus icon-ready commands for Obsidian's native mobile toolbar.

![Typing Toolbar overview](docs/hero.svg)

## Features

- **Undo & Redo**: Quick one-click undo and redo buttons right at the start of the toolbar.
- **Clear Text Formatting**: Strips Markdown and inline HTML formatting (bold, italic, strikethrough, highlight, inline code, links/wikilinks, headings, quotes, lists) while preserving image embeds and identifier underscores.
- **Clean Extra Spaces & Blank Lines**: Removes redundant spaces, full-width spaces, and empty lines while keeping paragraph line breaks.
- **Merge Broken Lines**: Joins PDF/OCR hard line breaks intelligently (joins CJK directly, preserves spaces between English words, heals hyphenated English line breaks).
- **Quick Inserts**:
  - **Table**: Inserts a 3x2 Markdown table with automatic blank lines above and below, placing the cursor in the first cell.
  - **Blockquote**, **Code Block**, **Inline Code** (wraps selection or toggles off).
  - **Template**: Triggers Templater (if enabled) or Obsidian's core Templates picker.
- **Interactive Footnote Annotations**:
  - Stored in pure Markdown (`==annotated text==[^1]` + `[^1]: note` at the bottom) as a single undoable transaction.
  - Distinct highlight tint (5 color presets) with hover popovers on desktop and tap popovers on mobile.
  - Renders full Markdown and clickable `[[wikilinks]]` inside popovers; supports `[[` and Chinese `【【` auto-conversion wikilink autocomplete while writing annotations.
  - Live Preview `↩` back-jump buttons at the end of bottom footnotes to return to the annotated text.
- **No-Code Visual Two-Column & Foldable Callout Blocks**:
  - Render directly as interactive cards without exposing raw fenced code syntax.
  - Click any column or callout to edit inline with real visual image previews (preserving resized image widths and captions), direct image paste/drag-drop, one-click copy, and per-callout fold/expand with an optional "Collapse new callouts by default" setting.
- **Custom Commands**: Add any Obsidian command from the command palette, customize its Lucide icon, reorder, or toggle visibility.

## Mobile Support

On mobile (`isDesktopOnly: false`), Typing Toolbar does not draw an extra floating bar. Instead, all 13 built-in actions are registered as native Obsidian commands with Lucide icons — open **Settings → Mobile → Manage toolbar options** to add the ones you use directly to Obsidian's native mobile toolbar.

---

## 中文简介

面向桌面端与移动端的 Obsidian 打字效率插件：桌面端在 Markdown 编辑器底部居中悬浮胶囊工具栏，手机端将全部 13 项内置功能注册为带图标的原生命令，可直接加入 Obsidian 原生移动端工具栏。

- **文本清理**：撤销、重做、清除选中文本格式、清除空格和空行、合并断行（中英文混排智能处理）。
- **快捷插入**：前后自动空行的 3×2 表格、引用块、代码块、行内代码、调用模板（兼容 Templater 与核心模板插件）。
- **交互式双链注释**：纯 Markdown 脚注存储（`==文本==[^1]` + 文末 `[^1]: ...`），独立底色区分、悬停/点击悬浮卡片渲染可点击双链、写注释支持 `[[` 与中文 `【【` 自动转双链联想、文末注释自带 `↩` 一键跳回原文。
- **无代码可视化双栏 & 可折叠 Callout**：插入即渲染为可视化卡片，点进去就地编辑、直接粘贴/拖入图片且编辑态保持真实图片与缩放尺寸、一键复制、Callout 支持展开/折叠与默认折叠设置。
- **自定义命令**：支持在设置页添加任意 Obsidian 命令、更换 Lucide 图标、调整顺序和开关显示。
