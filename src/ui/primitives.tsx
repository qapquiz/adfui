import { TextAttributes, type MouseEvent } from "@opentui/core"
import type React from "react"
import { colors } from "./colors.js"

export const fitCell = (text: string, width: number, align: "left" | "right" = "left") => {
	const trimmed = text.length > width ? `${text.slice(0, Math.max(0, width - 1))}…` : text
	return align === "right" ? trimmed.padStart(width, " ") : trimmed.padEnd(width, " ")
}

export const PlainLine = ({ text, fg = colors.text, bold = false }: { text: string; fg?: string; bold?: boolean }) => (
	<box height={1}>
		{bold ? (
			<text wrapMode="none" truncate fg={fg} attributes={TextAttributes.BOLD}>
				{text}
			</text>
		) : (
			<text wrapMode="none" truncate fg={fg}>
				{text}
			</text>
		)}
	</box>
)

export const TextLine = ({
	children,
	fg = colors.text,
	bg,
	width,
	onMouseDown,
	onMouseOver,
	onMouseOut,
}: {
	children: React.ReactNode
	fg?: string
	bg?: string
	width?: number
	onMouseDown?: (event: MouseEvent) => void
	onMouseOver?: (event: MouseEvent) => void
	onMouseOut?: (event: MouseEvent) => void
}) => {
	const mouseProps = {
		...(onMouseDown ? { onMouseDown } : {}),
		...(onMouseOver ? { onMouseOver } : {}),
		...(onMouseOut ? { onMouseOut } : {}),
	}
	return (
		<box height={1} {...(width === undefined ? {} : { width })} {...mouseProps}>
			{bg ? (
				<text wrapMode="none" truncate fg={fg} bg={bg}>
					{children}
				</text>
			) : (
				<text wrapMode="none" truncate fg={fg}>
					{children}
				</text>
			)}
		</box>
	)
}

export const Divider = ({ width, junctionAt, junctionChar }: { width: number; junctionAt?: number; junctionChar?: string }) => {
	if (junctionAt === undefined || junctionChar === undefined || junctionAt < 0 || junctionAt >= width) {
		return <PlainLine text={"─".repeat(Math.max(1, width))} fg={colors.separator} />
	}
	return <PlainLine text={`${"─".repeat(junctionAt)}${junctionChar}${"─".repeat(Math.max(0, width - junctionAt - 1))}`} fg={colors.separator} />
}

export const PaddedRow = ({ children, backgroundColor }: { children: React.ReactNode; backgroundColor?: string }) => (
	<box height={1} paddingLeft={1} paddingRight={1} {...(backgroundColor ? { backgroundColor } : {})}>
		{children}
	</box>
)

export const Filler = ({ rows, prefix }: { rows: number; prefix: string }) => (
	<>
		{Array.from({ length: rows }, (_, index) => (
			<box key={`${prefix}-${index}`} height={1} />
		))}
	</>
)

export type HintItem = {
	readonly key: string
	readonly label: string
	readonly when?: boolean
	readonly disabled?: boolean
	readonly keyFg?: string
}

export const HintRow = ({ items }: { items: readonly HintItem[] }) => {
	const visible = items.filter((item) => item.when !== false)
	return (
		<TextLine>
			{visible.flatMap((item, index) => {
				const keyFg = item.disabled ? colors.separator : (item.keyFg ?? colors.count)
				const labelFg = item.disabled ? colors.separator : colors.muted
				return [
					<span key={`k${index}`} fg={keyFg}>{item.key}</span>,
					<span key={`l${index}`} fg={labelFg}>{` ${item.label}${index < visible.length - 1 ? "  " : ""}`}</span>,
				]
			})}
		</TextLine>
	)
}
