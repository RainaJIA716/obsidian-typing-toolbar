# Changelog

## 0.1.2

- Adopted Obsidian 1.13+ declarative `getSettingDefinitions()` API so settings appear in Settings search (with `display()` fallback for older versions).
- Listed `@codemirror/view` and `@codemirror/state` explicitly in `package.json` dependencies (still externalized at bundle time).
- Removed unnecessary regex bracket escapes to clear all Community Plugins automated review warnings (0 Errors, 0 Warnings).

## 0.1.1

- Replaced up/down arrows in Settings with drag-and-drop reordering (`grip-vertical` handle + live drop indicator) that immediately updates the floating desktop toolbar on drop.

## 0.1.0

Initial release of Typing Toolbar:

- **Floating Desktop Toolbar & Mobile Commands**: Centered pill toolbar at the bottom of Markdown editing views on desktop; all 13 built-in actions registered with Lucide icons for Obsidian's native mobile toolbar.
- **Text Cleanup**: Undo, Redo, Clear formatting (strips Markdown/inline HTML while preserving image embeds), Clean extra spaces & blank lines, and Merge broken lines (smart CJK/English/hyphen handling).
- **Quick Insert**: 3x2 Markdown table (with automatic blank lines above/below), blockquote, code block, inline code, and insert template (Templater or core Templates).
- **Interactive Footnote Annotations**: Pure Markdown `==text==[^1]` + bottom `[^1]: ...` with distinct highlight tint, Markdown/wikilink hover & tap popovers, Chinese `【【` auto-conversion to `[[` wikilink autocomplete, and Live Preview `↩` back-jump buttons.
- **No-Code Visual Two-Column & Foldable Callout Blocks**: Render directly as interactive cards without exposing raw code; edit inline with real visual images (preserving resized widths & captions), paste/drop images directly, one-click copy, and optional default-collapsed callouts.
- **Customizable Commands**: Add any Obsidian command to the toolbar, pick custom Lucide icons, toggle visibility, and reorder buttons.
