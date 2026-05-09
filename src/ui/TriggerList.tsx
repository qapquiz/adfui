import { TextAttributes } from "@opentui/core"
import type { TriggerInfo } from "../domain.js"
import { colors } from "./colors.js"
import { fitCell, TextLine } from "./primitives.js"

export const TriggerList = ({
	triggers,
	selectedIndex,
	contentWidth,
	loading,
	error,
}: {
	triggers: readonly TriggerInfo[]
	selectedIndex: number
	contentWidth: number
	loading: boolean
	error: string | null
}) => {
	if (loading) {
		return <TextLine fg={colors.muted}>  Loading triggers...</TextLine>
	}
	if (error) {
		return <TextLine fg={colors.error}>  Error: {error}</TextLine>
	}
	if (triggers.length === 0) {
		return <TextLine fg={colors.muted}>  No triggers found</TextLine>
	}

	return (
		<box flexDirection="column">
			<TextLine>
				<span fg={colors.header} attributes={TextAttributes.BOLD}>
					{`Triggers (${triggers.length})`}
				</span>
			</TextLine>
			{triggers.map((trigger, index) => {
				const isSelected = index === selectedIndex
				const bg = isSelected ? colors.selectedBg : undefined
				const statusFg = trigger.status === "Started" ? colors.status.succeeded : trigger.status === "Stopped" ? colors.status.cancelled : colors.muted
				const statusIcon = trigger.status === "Started" ? "▶" : trigger.status === "Stopped" ? "■" : "○"
				const nameWidth = Math.max(10, contentWidth - 1 - 10 - 20 - 3)
				return (
					<TextLine key={trigger.name} fg={colors.text} bg={bg}>
						<span fg={statusFg}>{statusIcon} </span>
						<span fg={colors.text} {...(isSelected ? { attributes: TextAttributes.BOLD } : {})}>{fitCell(trigger.name, nameWidth)}</span>
						<span> </span>
						<span fg={statusFg}>{fitCell(trigger.status, 10)}</span>
						<span> </span>
						<span fg={colors.muted}>{fitCell(trigger.pipelineName ?? "-", 20)}</span>
					</TextLine>
				)
			})}
		</box>
	)
}
