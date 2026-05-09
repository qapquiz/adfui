// Azure Data Factory domain types for adfui

export const runStates = ["Queued", "InProgress", "Succeeded", "Failed", "Cancelled"] as const
export type RunState = (typeof runStates)[number]

export const activityTypes = [
	"Copy",
	"DatabricksNotebook",
	"DatabricksSparkJar",
	"DatabricksSparkPython",
	"ForEach",
	"IfCondition",
	"GetMetadata",
	"Delete",
	"Wait",
	"WebActivity",
	"StoredProcedure",
	"SynapseNotebook",
	"Pipeline",
	"SetVariable",
	"AppendVariable",
	"Filter",
	"Until",
	"Switch",
	"SqlServerStoredProcedure",
	"CustomActivity",
] as const
export type ActivityType = (typeof activityTypes)[number]

export type InvokedBy = {
	readonly name: string
	readonly type: string // "Manual", "ScheduleTrigger", "BlobTrigger", "Pipeline", etc.
}

export interface PipelineRun {
	readonly runId: string
	readonly pipelineName: string
	readonly status: RunState
	readonly runStart: Date | null
	readonly runEnd: Date | null
	readonly durationMs: number | null
	readonly invokedBy: InvokedBy
	readonly parameters: Record<string, unknown>
	readonly factoryName: string
	readonly resourceGroup: string
}

export interface ActivityRun {
	readonly activityRunId: string
	readonly pipelineName: string
	readonly activityName: string
	readonly activityType: string
	readonly status: RunState
	readonly runStart: Date | null
	readonly runEnd: Date | null
	readonly durationMs: number | null
	readonly input: Record<string, unknown>
	readonly output: Record<string, unknown> | null
	readonly error: string | null
}

export interface TriggerInfo {
	readonly name: string
	readonly type: string
	readonly status: "Started" | "Stopped" | "Disabled"
	readonly pipelineName: string | null
	readonly description: string | null
}

export interface FactoryInfo {
	readonly name: string
	readonly resourceGroup: string
	readonly location: string
	readonly subscriptionId: string
}

export type ViewMode = "runs" | "activities" | "triggers"

export interface AppSettings {
	readonly factoryName: string
	readonly resourceGroup: string
	readonly timeRange: TimeRange
}

export type TimeRange = "1h" | "6h" | "24h" | "7d" | "30d"

export const timeRangeMs: Record<TimeRange, number> = {
	"1h": 60 * 60 * 1000,
	"6h": 6 * 60 * 60 * 1000,
	"24h": 24 * 60 * 60 * 1000,
	"7d": 7 * 24 * 60 * 60 * 1000,
	"30d": 30 * 24 * 60 * 60 * 1000,
}

export const timeRangeLabel: Record<TimeRange, string> = {
	"1h": "Last hour",
	"6h": "Last 6 hours",
	"24h": "Last 24 hours",
	"7d": "Last 7 days",
	"30d": "Last 30 days",
}

export const statusIcon = (status: RunState): string => {
	switch (status) {
		case "Queued":
			return "◎"
		case "InProgress":
			return "●"
		case "Succeeded":
			return "✓"
		case "Failed":
			return "✗"
		case "Cancelled":
			return "⊘"
	}
}

export const statusColor = (status: RunState): string => {
	switch (status) {
		case "Queued":
			return "muted"
		case "InProgress":
			return "pending"
		case "Succeeded":
			return "passing"
		case "Failed":
			return "failing"
		case "Cancelled":
			return "draft"
	}
}

export const formatDuration = (ms: number | null): string => {
	if (ms === null) return "-"
	if (ms < 1000) return `${ms}ms`
	const seconds = Math.floor(ms / 1000)
	if (seconds < 60) return `${seconds}s`
	const minutes = Math.floor(seconds / 60)
	const remainSeconds = seconds % 60
	if (minutes < 60) return `${minutes}m ${remainSeconds}s`
	const hours = Math.floor(minutes / 60)
	const remainMinutes = minutes % 60
	return `${hours}h ${remainMinutes}m`
}

export const formatTime = (date: Date | null): string => {
	if (!date) return "-"
	return date.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export const formatDateTime = (date: Date | null): string => {
	if (!date) return "-"
	return date.toLocaleString("en-US", { hour12: false, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
}

export const parseIsoDate = (value: string | null | undefined): Date | null => {
	if (!value) return null
	const d = new Date(value)
	return Number.isNaN(d.getTime()) ? null : d
}

export const parseDuration = (runStart: string | null, runEnd: string | null, duration: string | null): number | null => {
	if (duration) {
		// ADF sometimes returns duration in format "00:05:32.1234567"
		const match = /^(\d+):(\d+):(\d+)/.exec(duration)
		if (match) {
			const [, h, m, s] = match
			return (Number(h!) * 3600 + Number(m!) * 60 + Number(s!)) * 1000
		}
	}
	const start = parseIsoDate(runStart)
	const end = parseIsoDate(runEnd)
	if (start && end) return end.getTime() - start.getTime()
	return null
}
