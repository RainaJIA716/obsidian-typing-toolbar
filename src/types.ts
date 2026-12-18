export type BuiltinActionId =
	| "undo"
	| "redo"
	| "clear-format"
	| "clean-whitespace"
	| "merge-lines"
	| "insert-table"
	| "insert-quote"
	| "insert-code-block"
	| "insert-inline-code"
	| "insert-annotation"
	| "insert-callout"
	| "insert-two-columns"
	| "insert-template";

export type AnnotationStyle = "amber" | "sage" | "sky" | "rose" | "lavender";

export interface ToolbarItem {
	id: string;
	kind: "builtin" | "command";
	actionId?: BuiltinActionId;
	commandId?: string;
	icon: string;
	label: string;
	enabled: boolean;
}

export interface TypingToolbarSettings {
	showDesktopToolbar: boolean;
	annotationStyle: AnnotationStyle;
	defaultCalloutCollapsed: boolean;
	items: ToolbarItem[];
}

export const DEFAULT_TOOLBAR_ITEMS: ToolbarItem[] = [
	{
		id: "builtin:undo",
		kind: "builtin",
		actionId: "undo",
		icon: "undo-2",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:redo",
		kind: "builtin",
		actionId: "redo",
		icon: "redo-2",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:clear-format",
		kind: "builtin",
		actionId: "clear-format",
		icon: "eraser",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:clean-whitespace",
		kind: "builtin",
		actionId: "clean-whitespace",
		icon: "pilcrow",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:merge-lines",
		kind: "builtin",
		actionId: "merge-lines",
		icon: "wrap-text",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-table",
		kind: "builtin",
		actionId: "insert-table",
		icon: "table",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-quote",
		kind: "builtin",
		actionId: "insert-quote",
		icon: "quote",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-code-block",
		kind: "builtin",
		actionId: "insert-code-block",
		icon: "file-code",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-inline-code",
		kind: "builtin",
		actionId: "insert-inline-code",
		icon: "code",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-annotation",
		kind: "builtin",
		actionId: "insert-annotation",
		icon: "message-square-plus",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-callout",
		kind: "builtin",
		actionId: "insert-callout",
		icon: "sticky-note",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-two-columns",
		kind: "builtin",
		actionId: "insert-two-columns",
		icon: "columns",
		label: "",
		enabled: true,
	},
	{
		id: "builtin:insert-template",
		kind: "builtin",
		actionId: "insert-template",
		icon: "layout-template",
		label: "",
		enabled: true,
	},
];

export const DEFAULT_SETTINGS: TypingToolbarSettings = {
	showDesktopToolbar: true,
	annotationStyle: "amber",
	defaultCalloutCollapsed: false,
	items: DEFAULT_TOOLBAR_ITEMS.map((item) => ({ ...item })),
};

export const CURATED_ICONS: string[] = [
	"eraser",
	"wrap-text",
	"table",
	"quote",
	"file-code",
	"code",
	"message-square-plus",
	"sticky-note",
	"columns",
	"layout-template",
	"undo-2",
	"redo-2",
	"check-square",
	"list",
	"list-ordered",
	"heading-1",
	"heading-2",
	"heading-3",
	"bold",
	"italic",
	"strikethrough",
	"highlighter",
	"link",
	"unlink",
	"image",
	"paperclip",
	"scissors",
	"copy",
	"clipboard",
	"sparkles",
	"wand-2",
	"pilcrow",
	"align-left",
	"align-center",
	"indent",
	"outdent",
	"minus",
	"plus",
	"bookmark",
	"tag",
	"clock",
	"calendar",
	"search",
	"wrench",
	"sliders",
	"command",
	"terminal",
	"bot",
	"star",
	"heart",
	"flag",
	"info",
	"alert-triangle",
	"lightbulb",
];
