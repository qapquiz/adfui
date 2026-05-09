// Color palette for adfui — single dark theme for now

export interface ColorPalette {
	readonly background: string
	readonly text: string
	readonly muted: string
	readonly separator: string
	readonly accent: string
	readonly error: string
	readonly selectedBg: string
	readonly count: string
	readonly status: {
		readonly queued: string
		readonly inProgress: string
		readonly succeeded: string
		readonly failed: string
		readonly cancelled: string
	}
	readonly header: string
}

export const colors: ColorPalette = {
	background: "transparent",
	text: "#c0caf5",
	muted: "#565f89",
	separator: "#3b4261",
	accent: "#7aa2f7",
	error: "#f7768e",
	selectedBg: "#283457",
	count: "#9ece6a",
	status: {
		queued: "#565f89",
		inProgress: "#e0af68",
		succeeded: "#9ece6a",
		failed: "#f7768e",
		cancelled: "#bb9af7",
	},
	header: "#7dcfff",
}

export const statusFg = (status: string): string => {
	const map: Record<string, string> = {
		Queued: colors.status.queued,
		InProgress: colors.status.inProgress,
		Succeeded: colors.status.succeeded,
		Failed: colors.status.failed,
		Cancelled: colors.status.cancelled,
	}
	return map[status] ?? colors.muted
}
