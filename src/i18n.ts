import { getLanguage } from "obsidian";
import { AnnotationStyle, BuiltinActionId } from "./types";

interface LocaleStrings {
	actions: Record<BuiltinActionId, string>;
	notices: {
		selectTextFirst: string;
		commandNotFound: (id: string) => string;
		templatePluginMissing: string;
		annotationAdded: (id: string) => string;
		annotationEmpty: string;
		resetDone: string;
	};
	annotationModal: {
		title: string;
		selectedPreview: string;
		placeholder: string;
		insertLinkBtn: string;
		linkPickerPlaceholder: string;
		hint: (modKey: string) => string;
		confirm: string;
		cancel: string;
	};
	popover: {
		badge: (id: string) => string;
		jumpToFootnote: string;
		jumpBackToText: string;
	};
	blocks: {
		leftPlaceholder: string;
		rightPlaceholder: string;
		swapColumns: string;
		calloutTitlePlaceholder: string;
		calloutBodyPlaceholder: string;
		switchType: string;
		toggleCollapse: string;
		expandCallout: string;
		collapseCallout: string;
		copyColumn: string;
		copiedColumn: string;
		copyEmpty: string;
		copyCallout: string;
		copiedCallout: string;
		copyCalloutEmpty: string;
		copyFailed: string;
		insertImage: string;
		uploadImage: string;
		pickVaultImage: string;
		imagePickerPlaceholder: string;
		imageSaveFailed: string;
		saveFailed: string;
		calloutTypes: Record<"note" | "tip" | "warning" | "danger" | "quote", string>;
	};
	settings: {
		generalHeading: string;
		showDesktopToolbarName: string;
		showDesktopToolbarDesc: string;
		mobileTipTitle: string;
		mobileTipDesc: string;
		annotationStyleName: string;
		annotationStyleDesc: string;
		annotationStylePreview: string;
		annotationStyles: Record<AnnotationStyle, string>;
		defaultCalloutCollapsedName: string;
		defaultCalloutCollapsedDesc: string;
		itemsHeading: string;
		itemsDesc: string;
		addCommandBtn: string;
		resetDefaultsBtn: string;
		changeIconTooltip: string;
		moveUpTooltip: string;
		moveDownTooltip: string;
		deleteTooltip: string;
		builtinBadge: string;
		customBadge: string;
		commandPickerPlaceholder: string;
		iconPickerPlaceholder: string;
	};
}

const STRINGS: Record<"en" | "zh", LocaleStrings> = {
	en: {
		actions: {
			undo: "Undo",
			redo: "Redo",
			"clear-format": "Clear text formatting",
			"clean-whitespace": "Remove extra spaces & blank lines",
			"merge-lines": "Merge broken lines",
			"insert-table": "Insert table",
			"insert-quote": "Insert blockquote",
			"insert-code-block": "Insert code block",
			"insert-inline-code": "Insert inline code",
			"insert-annotation": "Insert annotation",
			"insert-callout": "Insert callout",
			"insert-two-columns": "Insert two columns",
			"insert-template": "Insert template",
		},
		notices: {
			selectTextFirst: "Please select some text first.",
			commandNotFound: (id) => `Command not found: ${id}`,
			templatePluginMissing:
				"Please enable the core Templates plugin or Templater first.",
			annotationAdded: (id) => `Annotation [^${id}] added`,
			annotationEmpty: "Annotation content cannot be empty.",
			resetDone: "Toolbar reset to defaults.",
		},
		annotationModal: {
			title: "Add annotation",
			selectedPreview: "Annotated text",
			placeholder: "Write your annotation here... Type [[ to link a note",
			insertLinkBtn: "Link note",
			linkPickerPlaceholder: "Search a note to insert [[wikilink]]...",
			hint: (modKey) => `${modKey}+Enter to insert`,
			confirm: "Insert",
			cancel: "Cancel",
		},
		popover: {
			badge: (id) => `Note ${id}`,
			jumpToFootnote: "Jump to note",
			jumpBackToText: "Jump back to text",
		},
		blocks: {
			leftPlaceholder: "Click to write in left column...",
			rightPlaceholder: "Click to write in right column...",
			swapColumns: "Swap left and right columns",
			calloutTitlePlaceholder: "Add title (optional)...",
			calloutBodyPlaceholder: "Click to write callout content...",
			switchType: "Switch callout type",
			toggleCollapse: "Expand or collapse",
			expandCallout: "Expand callout",
			collapseCallout: "Collapse callout",
			copyColumn: "Copy column content",
			copiedColumn: "Copied column content",
			copyEmpty: "This column is empty",
			copyCallout: "Copy callout content",
			copiedCallout: "Copied callout content",
			copyCalloutEmpty: "This callout is empty",
			copyFailed: "Failed to copy",
			insertImage: "Insert image",
			uploadImage: "Upload from device",
			pickVaultImage: "Choose from vault",
			imagePickerPlaceholder: "Search image in vault...",
			imageSaveFailed: "Failed to save image",
			saveFailed: "Could not save block changes.",
			calloutTypes: {
				note: "Note",
				tip: "Tip",
				warning: "Warning",
				danger: "Danger",
				quote: "Quote",
			},
		},
		settings: {
			generalHeading: "General",
			showDesktopToolbarName: "Floating toolbar on desktop",
			showDesktopToolbarDesc:
				"Show a floating pill toolbar at the bottom of the Markdown editor on desktop.",
			mobileTipTitle: "Using on mobile",
			mobileTipDesc:
				"All built-in actions are registered as Obsidian commands with icons. On mobile, go to Settings → Mobile → Manage toolbar options to add them directly to the native mobile toolbar.",
			annotationStyleName: "Annotation highlight tint",
			annotationStyleDesc:
				"Background tint for annotated text (==text==[^1]) to distinguish it from regular highlights.",
			annotationStylePreview: "Annotated text sample",
			annotationStyles: {
				amber: "Warm Amber",
				sage: "Soft Sage",
				sky: "Clear Sky",
				rose: "Muted Rose",
				lavender: "Soft Lavender",
			},
			defaultCalloutCollapsedName: "Collapse new callouts by default",
			defaultCalloutCollapsedDesc:
				"Newly inserted visual callouts start collapsed; you can always toggle each one individually.",
			itemsHeading: "Toolbar buttons & custom commands",
			itemsDesc:
				"Toggle visibility, click an icon to customize it, reorder buttons, or add any Obsidian command.",
			addCommandBtn: "Add custom command",
			resetDefaultsBtn: "Reset defaults",
			changeIconTooltip: "Change icon",
			moveUpTooltip: "Move up",
			moveDownTooltip: "Move down",
			deleteTooltip: "Remove",
			builtinBadge: "Built-in",
			customBadge: "Command",
			commandPickerPlaceholder: "Search Obsidian commands to add...",
			iconPickerPlaceholder: "Search Lucide icon name...",
		},
	},
	zh: {
		actions: {
			undo: "撤销编辑",
			redo: "重做编辑",
			"clear-format": "清除选中文本格式",
			"clean-whitespace": "清除空格和空行",
			"merge-lines": "合并断行",
			"insert-table": "插入表格",
			"insert-quote": "插入引用块",
			"insert-code-block": "插入代码块",
			"insert-inline-code": "插入行内代码",
			"insert-annotation": "选中文本插入注释",
			"insert-callout": "插入 Callout",
			"insert-two-columns": "插入双栏",
			"insert-template": "插入模板",
		},
		notices: {
			selectTextFirst: "请先选中需要处理的文本。",
			commandNotFound: (id) => `未找到命令：${id}`,
			templatePluginMissing: "请先启用核心插件「模板」或社区插件「Templater」。",
			annotationAdded: (id) => `已插入注释 [^${id}]`,
			annotationEmpty: "注释内容不能为空。",
			resetDone: "已恢复默认工具栏配置。",
		},
		annotationModal: {
			title: "添加注释",
			selectedPreview: "被注释的文本",
			placeholder: "输入注释内容… 输入 [[ 或 【【 可联想插入双链",
			insertLinkBtn: "插入双链",
			linkPickerPlaceholder: "搜索笔记插入 [[双链]]...",
			hint: (modKey) => `${modKey}+Enter 确认插入`,
			confirm: "插入",
			cancel: "取消",
		},
		popover: {
			badge: (id) => `注释 ${id}`,
			jumpToFootnote: "定位到文末",
			jumpBackToText: "跳回原文位置",
		},
		blocks: {
			leftPlaceholder: "点击输入左栏内容…",
			rightPlaceholder: "点击输入右栏内容…",
			swapColumns: "交换左右栏",
			calloutTitlePlaceholder: "添加标题（可选）…",
			calloutBodyPlaceholder: "点击输入内容…",
			switchType: "切换类型",
			toggleCollapse: "展开或折叠",
			expandCallout: "展开内容",
			collapseCallout: "折叠内容",
			copyColumn: "复制本栏内容",
			copiedColumn: "已复制本栏内容",
			copyEmpty: "这一栏还没有内容",
			copyCallout: "复制 Callout 内容",
			copiedCallout: "已复制 Callout 内容",
			copyCalloutEmpty: "这个 Callout 还没有内容",
			copyFailed: "复制失败",
			insertImage: "插入图片",
			uploadImage: "上传本地图片",
			pickVaultImage: "从笔记库选择图片",
			imagePickerPlaceholder: "搜索笔记库中的图片...",
			imageSaveFailed: "保存图片失败",
			saveFailed: "保存内容失败。",
			calloutTypes: {
				note: "笔记",
				tip: "提示",
				warning: "注意",
				danger: "警告",
				quote: "摘录",
			},
		},
		settings: {
			generalHeading: "通用",
			showDesktopToolbarName: "电脑端显示底部悬浮工具栏",
			showDesktopToolbarDesc: "在桌面端 Markdown 编辑器底部居中显示悬浮胶囊工具栏。",
			mobileTipTitle: "手机端使用方式",
			mobileTipDesc:
				"所有内置功能均已注册为带图标的 Obsidian 命令。在手机上前往「设置 → 移动端 → 管理工具栏选项」，即可把需要的按钮直接加入原生移动端工具栏。",
			annotationStyleName: "注释文本底色",
			annotationStyleDesc: "给带注释的文本（==文本==[^1]）加上独立底色，与普通高亮区分。",
			annotationStylePreview: "这是一段带注释的示例文本",
			annotationStyles: {
				amber: "暖琥珀",
				sage: "青鼠尾草",
				sky: "晴空蓝",
				rose: "柔玫瑰",
				lavender: "淡薰衣草",
			},
			defaultCalloutCollapsedName: "新建 Callout 默认折叠",
			defaultCalloutCollapsedDesc:
				"开启后，通过工具栏或命令新插入的可视化 Callout 默认处于折叠状态（单个卡片仍可随时点击展开/折叠并记住状态）。",
			itemsHeading: "工具栏按钮与自定义命令",
			itemsDesc: "可开关内置按钮、点击图标更换样式、调整顺序，或添加任意 Obsidian 命令。",
			addCommandBtn: "添加自定义命令",
			resetDefaultsBtn: "恢复默认",
			changeIconTooltip: "更换图标",
			moveUpTooltip: "上移",
			moveDownTooltip: "下移",
			deleteTooltip: "移除",
			builtinBadge: "内置",
			customBadge: "命令",
			commandPickerPlaceholder: "搜索要添加到工具栏的 Obsidian 命令...",
			iconPickerPlaceholder: "搜索 Lucide 图标名...",
		},
	},
};

export function t(): LocaleStrings {
	const lang = getLanguage();
	return lang.startsWith("zh") ? STRINGS.zh : STRINGS.en;
}
