import { TextAttributes } from "@opentui/core"
import type { ActivityRun, PipelineRun } from "../domain.js"
import { formatDuration, formatTime, statusIcon } from "../domain.js"
import { colors, statusFg } from "./colors.js"
import { fitCell, TextLine } from "./primitives.js"

export const ActivityView = ({
	activities,
	selectedIndex,
	contentWidth,
	loading,
	error,
}: {
	activities: readonly ActivityRun[]
	selectedIndex: number
	contentWidth: number
	loading: boolean
	error: string | null
}) => {
	if (loading) {
		return <TextLine fg={colors.muted}>  Loading activities...</TextLine>
	}
	if (error) {
		return <TextLine fg={colors.error}>  Error: {error}</TextLine>
	}
	if (activities.length === 0) {
		return <TextLine fg={colors.muted}>  No activity runs found</TextLine>
	}

	return (
		<box flexDirection="column">
			<TextLine>
				<span fg={colors.header} attributes={TextAttributes.BOLD}>
					Activities ({activities.length})
				</span>
			</TextLine>
			{activities.map((activity, index) => {
				const isSelected = index === selectedIndex
				const bg = isSelected ? colors.selectedBg : undefined
				const icon = statusIcon(activity.status)
				const sfg = statusFg(activity.status)
				const durLabel = fitCell(formatDuration(activity.durationMs), 9)
				const typeLabel = fitCell(activity.activityType, 20)
				const nameWidth = Math.max(8, contentWidth - 1 - 11 - 9 - 20 - 3)
				const nameLabel = fitCell(activity.activityName, nameWidth)

				return (
					<TextLine key={activity.activityRunId} fg={colors.text} bg={bg}>
						<span fg={sfg}>{icon} </span>
						<span fg={colors.text} {...(isSelected ? { attributes: TextAttributes.BOLD } : {})}>{nameLabel}</span>
						<span> </span>
						<span fg={colors.muted}>{typeLabel}</span>
						<span> </span>
						<span fg={sfg}>{fitCell(activity.status, 11)}</span>
						<span> </span>
						<span fg={colors.muted}>{durLabel}</span>
						{activity.error ? (
							<span fg={colors.error}> ✗</span>
						) : null}
					</TextLine>
				)
			})}
		</box>
	)
}

export const RunDetails = ({
	run,
	contentWidth,
}: {
	run: PipelineRun | null
	contentWidth: number
}) => {
	if (!run) {
		return <TextLine fg={colors.muted}>  Select a pipeline run to view details</TextLine>
	}

	const sfg = statusFg(run.status)
	const w = Math.max(1, contentWidth - 2)

	return (
		<box flexDirection="column">
			<TextLine>
				<span fg={colors.header} attributes={TextAttributes.BOLD}>
					{"Run Details"}
				</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Pipeline: "}</span>
				<span fg={colors.text} attributes={TextAttributes.BOLD}>{fitCell(run.pipelineName, w - 10)}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Status:   "}</span>
				<span fg={sfg}>{statusIcon(run.status)} {run.status}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Duration: "}</span>
				<span fg={colors.text}>{formatDuration(run.durationMs)}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Started:  "}</span>
				<span fg={colors.text}>{formatTime(run.runStart)}</span>
			</TextLine>
			{run.runEnd ? (
				<TextLine>
					<span fg={colors.muted}>{"Ended:    "}</span>
					<span fg={colors.text}>{formatTime(run.runEnd)}</span>
				</TextLine>
			) : null}
			<TextLine>
				<span fg={colors.muted}>{"Invoked:  "}</span>
				<span fg={colors.count}>{fitCell(`${run.invokedBy.name} (${run.invokedBy.type})`, w - 10)}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Run ID:   "}</span>
				<span fg={colors.muted}>{fitCell(run.runId, w - 10)}</span>
			</TextLine>
			{Object.keys(run.parameters).length > 0 ? (
				<>
					<TextLine>
						<span fg={colors.muted}>{"Parameters:"}</span>
					</TextLine>
					{Object.entries(run.parameters).slice(0, 5).map(([key, value]) => (
						<TextLine key={key}>
							<span>{"  "}</span>
							<span fg={colors.accent}>{fitCell(key, 20)}</span>
							<span fg={colors.muted}>{": "}</span>
							<span fg={colors.text}>{fitCell(JSON.stringify(value), w - 24)}</span>
						</TextLine>
					))}
					{Object.keys(run.parameters).length > 5 ? (
						<TextLine fg={colors.muted}>{`  ... +${Object.keys(run.parameters).length - 5} more`}</TextLine>
					) : null}
				</>
			) : null}
		</box>
	)
}

export const ActivityDetails = ({
	activity,
	contentWidth,
}: {
	activity: ActivityRun | null
	contentWidth: number
}) => {
	if (!activity) return null
	const w = Math.max(1, contentWidth - 2)

	return (
		<box flexDirection="column">
			<TextLine>
				<span fg={colors.header} attributes={TextAttributes.BOLD}>
					{"Activity: "}{activity.activityName}
				</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Type:     "}</span>
				<span fg={colors.text}>{activity.activityType}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Status:   "}</span>
				<span fg={statusFg(activity.status)}>{activity.status}</span>
			</TextLine>
			<TextLine>
				<span fg={colors.muted}>{"Duration: "}</span>
				<span fg={colors.text}>{formatDuration(activity.durationMs)}</span>
			</TextLine>
			{activity.error ? (
				<>
					<TextLine>
						<span fg={colors.muted}>{"Error:"}</span>
					</TextLine>
					<TextLine fg={colors.error}>
						{"  "}{fitCell(activity.error, w - 2)}
					</TextLine>
				</>
			) : null}
			{activity.output ? (
				<>
					<TextLine>
						<span fg={colors.muted}>{"Output:"}</span>
					</TextLine>
					{JSON.stringify(activity.output, null, 2)
						.split("\n")
						.slice(0, 10)
						.map((line, i) => (
							<TextLine key={i}>
								<span>{"  "}</span>
								<span fg={colors.muted}>{fitCell(line, w - 2)}</span>
							</TextLine>
						))}
				</>
			) : null}
		</box>
	)
}
