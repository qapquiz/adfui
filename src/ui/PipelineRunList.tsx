import { TextAttributes } from "@opentui/core"
import type { PipelineRun, RunState } from "../domain.js"
import { formatDuration, formatTime, statusIcon } from "../domain.js"
import { colors, statusFg } from "./colors.js"
import { fitCell, TextLine } from "./primitives.js"

const GROUP_ICON = "◆"

const groupDurationWidth = (runs: readonly PipelineRun[]) => {
	if (runs.length === 0) return 8
	const maxLen = Math.max(...runs.map((r) => formatDuration(r.durationMs).length))
	return Math.max(8, maxLen + 1)
}

export type PipelineRunListRow =
	| { readonly _tag: "header" }
	| { readonly _tag: "message"; readonly text: string; readonly color: string }
	| { readonly _tag: "pipeline-group"; readonly pipelineName: string; readonly runs: readonly PipelineRun[] }
	| { readonly _tag: "run"; readonly run: PipelineRun; readonly durationWidth: number }

export const buildPipelineRunRows = (
	runs: readonly PipelineRun[],
	status: "loading" | "ready" | "error",
	error: string | null,
	filterText: string,
): readonly PipelineRunListRow[] => {
	const rows: PipelineRunListRow[] = [{ _tag: "header" }]
	if (status === "loading" && runs.length === 0) rows.push({ _tag: "message", text: "Loading pipeline runs...", color: colors.muted })
	if (status === "error") rows.push({ _tag: "message", text: error ?? "Failed to load runs", color: colors.error })
	if (status === "ready" && runs.length === 0) {
		rows.push({ _tag: "message", text: filterText ? "No matching runs" : "No pipeline runs found", color: colors.muted })
	}

	// Group by pipeline name
	const groups = new Map<string, PipelineRun[]>()
	for (const run of runs) {
		const existing = groups.get(run.pipelineName) ?? []
		existing.push(run)
		groups.set(run.pipelineName, existing)
	}

	for (const [pipelineName, groupRuns] of groups) {
		rows.push({ _tag: "pipeline-group", pipelineName, runs: groupRuns })
		const durationWidth = groupDurationWidth(groupRuns)
		for (const run of groupRuns) {
			rows.push({ _tag: "run", run, durationWidth })
		}
	}

	return rows
}

export const findRunRowIndex = (rows: readonly PipelineRunListRow[], runId: string | null) => {
	if (!runId) return null
	const index = rows.findIndex((row) => row._tag === "run" && row.run.runId === runId)
	return index >= 0 ? index : null
}

const iconForStatus = (status: RunState): string => statusIcon(status)

const RunRow = ({
	run,
	selected,
	hovered,
	contentWidth,
	durationWidth,
}: {
	run: PipelineRun
	selected: boolean
	hovered: boolean
	contentWidth: number
	durationWidth: number
}) => {
	const bg = selected ? colors.selectedBg : hovered ? colors.selectedBg : undefined
	const statusIconChar = iconForStatus(run.status)
	const sfg = statusFg(run.status)
	const statusLabel = fitCell(run.status, 11)
	const timeLabel = fitCell(formatTime(run.runStart), 9)
	const durLabel = fitCell(formatDuration(run.durationMs), durationWidth)
	const invokedBy = fitCell(run.invokedBy.name, 16)
	// Layout: icon status  time  duration  invokedBy  runId-trailer
	const fixedWidth = 1 + 1 + 11 + 1 + 9 + 1 + durationWidth + 1 + 16 + 1
	const runIdWidth = Math.max(8, contentWidth - fixedWidth)
	const runIdLabel = fitCell(run.runId.slice(0, 12), runIdWidth)

	return (
		<TextLine fg={colors.text} bg={bg}>
			<span fg={sfg}>{statusIconChar}</span>
			<span> </span>
			<span fg={sfg}>{statusLabel}</span>
			<span> </span>
			<span fg={colors.muted}>{timeLabel}</span>
			<span> </span>
			<span fg={colors.text}>{durLabel}</span>
			<span> </span>
			<span fg={colors.count}>{invokedBy}</span>
			<span> </span>
			<span fg={colors.muted}>{runIdLabel}</span>
		</TextLine>
	)
}

export const PipelineRunList = ({
	rows,
	selectedIndex,
	scrollTop,
	contentWidth,
	onSelectRun,
	onHoverRun,
}: {
	rows: readonly PipelineRunListRow[]
	selectedIndex: number
	scrollTop: number
	contentWidth: number
	onSelectRun: (run: PipelineRun) => void
	onHoverRun: (run: PipelineRun | null) => void
}) => {
	// Count how many run-rows appear before the visible window so we can
	// map selectedIndex (an index into the flat filteredRuns list) to the
	// correct row inside the mixed row list (header / group / run).
	let runCount = -1 // will be incremented before first comparison
	for (let i = 0; i < scrollTop && i < rows.length; i++) {
		if (rows[i]!._tag === "run") runCount++
	}

	const visibleRows = rows.slice(scrollTop, scrollTop + 50) // render viewport

	return (
		<box flexDirection="column">
			{visibleRows.map((row, visualIndex) => {
				if (row._tag === "header") {
					return (
						<TextLine key="header">
							<span fg={colors.header} attributes={TextAttributes.BOLD}>
								{"Pipeline Runs"}
							</span>
						</TextLine>
					)
				}
				if (row._tag === "message") {
					return (
						<TextLine key={`msg-${visualIndex}`} fg={row.color}>
							{row.text}
						</TextLine>
					)
				}
				if (row._tag === "pipeline-group") {
					return (
						<TextLine key={`grp-${row.pipelineName}-${visualIndex}`}>
							<span fg={colors.accent}>{GROUP_ICON} </span>
							<span fg={colors.accent} attributes={TextAttributes.BOLD}>
								{fitCell(row.pipelineName, contentWidth - 2)}
							</span>
						</TextLine>
					)
				}
				// row._tag === "run"
				runCount++
				return (
					<RunRow
						key={row.run.runId}
						run={row.run}
						selected={runCount === selectedIndex}
						hovered={false}
						contentWidth={contentWidth}
						durationWidth={row.durationWidth}
					/>
				)
			})}
		</box>
	)
}
