import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { Effect, Layer } from "effect"
import { type PipelineRun, type ActivityRun, type TriggerInfo, type TimeRange, timeRangeLabel, formatDuration, statusIcon, statusColor } from "./domain.js"
import { config } from "./config.js"
import { AzureDataFactoryService, AzureDataFactoryServiceLive } from "./services/AzureDataFactoryService.js"
import { CommandRunner, CommandRunnerLive } from "./services/CommandRunner.js"
import { colors, statusFg } from "./ui/colors.js"
import { PipelineRunList, buildPipelineRunRows, findRunRowIndex } from "./ui/PipelineRunList.js"
import { RunDetails, ActivityView, ActivityDetails } from "./ui/RunDetails.js"
import { TriggerList } from "./ui/TriggerList.js"
import { Divider, HintRow, PaddedRow, TextLine, PlainLine, fitCell, Filler } from "./ui/primitives.js"

type ViewMode = "runs" | "activities" | "triggers"

const TIME_RANGES: readonly TimeRange[] = ["1h", "6h", "24h", "7d", "30d"]

// Create the service runtime
export const App = () => {
	const renderer = useRenderer()
	const { width, height } = useTerminalDimensions()

	// ── Settings state ────────────────────────────────────────────────
	const [factoryName, setFactoryName] = useState(process.env.ADFUI_FACTORY ?? "")
	const [resourceGroup, setResourceGroup] = useState(process.env.ADFUI_RESOURCE_GROUP ?? "")
	const [timeRange, setTimeRange] = useState<TimeRange>(config.defaultTimeRange)
	const [viewMode, setViewMode] = useState<ViewMode>("runs")

	// ── Data state ────────────────────────────────────────────────────
	const [pipelineRuns, setPipelineRuns] = useState<readonly PipelineRun[]>([])
	const [activities, setActivities] = useState<readonly ActivityRun[]>([])
	const [triggers, setTriggers] = useState<readonly TriggerInfo[]>([])
	const [selectedRunIndex, setSelectedRunIndex] = useState(0)
	const [selectedActivityIndex, setSelectedActivityIndex] = useState(0)
	const [selectedTriggerIndex, setSelectedTriggerIndex] = useState(0)
	const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "error">("loading")
	const [activityLoading, setActivityLoading] = useState(false)
	const [triggerLoading, setTriggerLoading] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [activityError, setActivityError] = useState<string | null>(null)
	const [triggerError, setTriggerError] = useState<string | null>(null)
	const [notice, setNotice] = useState<string | null>(null)
	const [filterText, setFilterText] = useState("")
	const [filterMode, setFilterMode] = useState(false)
	const [filterDraft, setFilterDraft] = useState("")

	// ── Config modal ──────────────────────────────────────────────────
	const [showConfig, setShowConfig] = useState(false)
	const [configFactoryDraft, setConfigFactoryDraft] = useState(factoryName)
	const [configResourceGroupDraft, setConfigResourceGroupDraft] = useState(resourceGroup)
	const [configFocus, setConfigFocus] = useState<"resourceGroup" | "factory">("resourceGroup")
	const [configFactories, setConfigFactories] = useState<readonly string[]>([])
	const [configFactoryIndex, setConfigFactoryIndex] = useState(0)
	const [configFactoryLoading, setConfigFactoryLoading] = useState(false)
	const [configFactoryError, setConfigFactoryError] = useState<string | null>(null)

	// ── Details pane sub-view ─────────────────────────────────────────
	const [detailSubView, setDetailSubView] = useState<"details" | "activities">("details")

	// ── Refs ──────────────────────────────────────────────────────────
	const noticeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
	const refreshTimer = useRef<ReturnType<typeof setInterval> | null>(null)

	// ── Layout ────────────────────────────────────────────────────────
	const terminalWidth = width ?? 100
	const terminalHeight = height ?? 24
	const isWide = terminalWidth >= 100
	const contentWidth = terminalWidth
	const splitGap = 1
	const leftPaneWidth = isWide ? Math.max(44, Math.floor((contentWidth - splitGap) * 0.55)) : contentWidth
	const rightPaneWidth = isWide ? Math.max(28, contentWidth - leftPaneWidth - splitGap) : contentWidth
	const leftContentWidth = isWide ? leftPaneWidth - 2 : contentWidth - 2
	const rightContentWidth = isWide ? rightPaneWidth - 2 : contentWidth - 2

	// ── Helpers ───────────────────────────────────────────────────────
	const flashNotice = useCallback((message: string) => {
		if (noticeTimeout.current) clearTimeout(noticeTimeout.current)
		setNotice(message)
		noticeTimeout.current = setTimeout(() => setNotice(null), 2500)
	}, [])

	const runService = useCallback(async <A, E>(effect: Effect.Effect<A, E, AzureDataFactoryService | CommandRunner>) => {
		const layer = Layer.provideMerge(AzureDataFactoryServiceLive, CommandRunnerLive)
		return Effect.runPromise(Effect.provide(effect, layer))
	}, [])

	// ── Data loading ──────────────────────────────────────────────────
	const selectedRun = useMemo(() => {
		const filtered = filterText
			? pipelineRuns.filter(
					(r) =>
						r.pipelineName.toLowerCase().includes(filterText) ||
						r.runId.toLowerCase().includes(filterText) ||
						r.status.toLowerCase().includes(filterText) ||
						r.invokedBy.name.toLowerCase().includes(filterText),
				)
			: pipelineRuns
		return filtered[selectedRunIndex] ?? null
	}, [pipelineRuns, selectedRunIndex, filterText])

	const filteredRuns = useMemo(() => {
		if (!filterText) return pipelineRuns
		return pipelineRuns.filter(
			(r) =>
				r.pipelineName.toLowerCase().includes(filterText) ||
				r.runId.toLowerCase().includes(filterText) ||
				r.status.toLowerCase().includes(filterText) ||
				r.invokedBy.name.toLowerCase().includes(filterText),
		)
	}, [pipelineRuns, filterText])

	const loadPipelineRuns = useCallback(async () => {
		if (!factoryName || !resourceGroup) {
			setLoadStatus("ready")
			setError("Configure factory name and resource group. Press c to configure.")
			return
		}
		setLoadStatus("loading")
		try {
			const svc = await runService(Effect.gen(function* () {
				const adf = yield* AzureDataFactoryService
				return yield* adf.listPipelineRuns(factoryName, resourceGroup, timeRange)
			})) as PipelineRun[]
			setPipelineRuns(svc)
			setLoadStatus("ready")
			setError(null)
		} catch (e: any) {
			setLoadStatus("error")
			setError(e?.message ?? String(e))
		}
	}, [factoryName, resourceGroup, timeRange, runService])

	const loadActivities = useCallback(async () => {
		if (!selectedRun || !factoryName || !resourceGroup) return
		setActivityLoading(true)
		setActivityError(null)
		try {
			const svc = await runService(Effect.gen(function* () {
				const adf = yield* AzureDataFactoryService
				return yield* adf.getActivityRuns(factoryName, resourceGroup, selectedRun.runId)
			})) as ActivityRun[]
			setActivities(svc)
			setActivityLoading(false)
		} catch (e: any) {
			setActivityError(e?.message ?? String(e))
			setActivityLoading(false)
		}
	}, [selectedRun, factoryName, resourceGroup, runService])

	const loadTriggers = useCallback(async () => {
		if (!factoryName || !resourceGroup) return
		setTriggerLoading(true)
		setTriggerError(null)
		try {
			const svc = await runService(Effect.gen(function* () {
				const adf = yield* AzureDataFactoryService
				return yield* adf.listTriggers(factoryName, resourceGroup)
			})) as TriggerInfo[]
			setTriggers(svc)
			setTriggerLoading(false)
		} catch (e: any) {
			setTriggerError(e?.message ?? String(e))
			setTriggerLoading(false)
		}
	}, [factoryName, resourceGroup, runService])

	const loadConfigFactories = useCallback(async (rg: string) => {
		if (!rg) {
			setConfigFactories([])
			setConfigFactoryError(null)
			return
		}
		setConfigFactoryLoading(true)
		setConfigFactoryError(null)
		try {
			const factories = await runService(Effect.gen(function* () {
				const adf = yield* AzureDataFactoryService
				return yield* adf.listFactories(rg)
			})) as import("./domain.js").FactoryInfo[]
			const names = factories.map((f) => f.name)
			setConfigFactories(names)
			setConfigFactoryLoading(false)
			// Pre-select current factory or first
			const currentIdx = names.indexOf(configFactoryDraft)
			setConfigFactoryIndex(currentIdx >= 0 ? currentIdx : 0)
			if (currentIdx < 0 && names.length > 0) {
				setConfigFactoryDraft(names[0]!)
			}
		} catch (e: any) {
			setConfigFactoryError(e?.message ?? String(e))
			setConfigFactories([])
			setConfigFactoryLoading(false)
		}
	}, [runService, configFactoryDraft])

	// ── Auto-refresh ──────────────────────────────────────────────────
	useEffect(() => {
		if (refreshTimer.current) clearInterval(refreshTimer.current)
		if (!factoryName || !resourceGroup) return
		refreshTimer.current = setInterval(() => {
			loadPipelineRuns().catch(() => {})
		}, config.refreshInterval)
		return () => {
			if (refreshTimer.current) clearInterval(refreshTimer.current)
		}
	}, [factoryName, resourceGroup, timeRange, loadPipelineRuns])

	// ── Initial load ──────────────────────────────────────────────────
	useEffect(() => {
		loadPipelineRuns()
	}, [loadPipelineRuns])

	// ── Load activities when selected run changes ─────────────────────
	useEffect(() => {
		if (viewMode === "runs" && selectedRun) {
			loadActivities()
		}
	}, [selectedRun?.runId, viewMode])

	// ── Load triggers when switching to trigger view ──────────────────
	useEffect(() => {
		if (viewMode === "triggers") {
			loadTriggers()
		}
	}, [viewMode])

	// ── Background ────────────────────────────────────────────────────
	useEffect(() => {
		renderer.setBackgroundColor(colors.background)
	}, [renderer])

	// ── Keyboard ──────────────────────────────────────────────────────
	useKeyboard((key) => {
		// Config modal input mode
		if (showConfig) {
			if (key.name === "escape") {
				setShowConfig(false)
				return
			}
			if (key.name === "return") {
				if (configFocus === "resourceGroup") {
					// Move to factory selection
					setConfigFocus("factory")
					loadConfigFactories(configResourceGroupDraft)
					return
				}
				// factory focus — save and close
				setFactoryName(configFactoryDraft)
				setResourceGroup(configResourceGroupDraft)
				setShowConfig(false)
				return
			}
			if (key.name === "tab") {
				const next = configFocus === "resourceGroup" ? "factory" : "resourceGroup"
				setConfigFocus(next)
				if (next === "factory") loadConfigFactories(configResourceGroupDraft)
				return
			}

			// Resource group field — free text
			if (configFocus === "resourceGroup") {
				if (key.name === "backspace") {
					setConfigResourceGroupDraft((prev) => prev.slice(0, -1))
					return
				}
				if (key.sequence && key.sequence.length === 1 && !key.ctrl && !key.meta) {
					setConfigResourceGroupDraft((prev) => prev + key.sequence)
					return
				}
			}

			// Factory field — selection from list
			if (configFocus === "factory") {
				if (key.name === "down" || key.name === "j") {
					setConfigFactoryIndex((prev) => {
						const next = Math.min(prev + 1, configFactories.length - 1)
						if (configFactories[next]) setConfigFactoryDraft(configFactories[next])
						return next
					})
					return
				}
				if (key.name === "up" || key.name === "k") {
					setConfigFactoryIndex((prev) => {
						const next = Math.max(prev - 1, 0)
						if (configFactories[next]) setConfigFactoryDraft(configFactories[next])
						return next
					})
					return
				}
			}
			return
		}

		// Filter mode
		if (filterMode) {
			if (key.name === "escape") {
				setFilterMode(false)
				setFilterText(filterDraft)
				return
			}
			if (key.name === "return") {
				setFilterMode(false)
				setFilterText(filterDraft)
				return
			}
			if (key.name === "backspace") {
				setFilterDraft((prev) => prev.slice(0, -1))
				return
			}
			if (key.sequence && key.sequence.length === 1 && !key.ctrl && !key.meta) {
				setFilterDraft((prev) => prev + key.sequence)
				return
			}
			return
		}

		// Normal mode
		if (key.name === "q" || (key.ctrl && key.name === "c")) {
			renderer.destroy()
		}

		if (key.name === "r" && !key.ctrl) {
			loadPipelineRuns()
			flashNotice("Refreshing...")
		}

		if (key.name === "slash" || key.sequence === "/") {
			setFilterMode(true)
			setFilterDraft(filterText)
		}

		if (key.name === "1" && !key.ctrl) setViewMode("runs")
		if (key.name === "2" && !key.ctrl) setViewMode("triggers")

		// Navigation
		if (viewMode === "runs") {
			if (key.name === "down" || key.name === "j") {
				setSelectedRunIndex((prev) => Math.min(prev + 1, filteredRuns.length - 1))
			}
			if (key.name === "up" || key.name === "k") {
				setSelectedRunIndex((prev) => Math.max(prev - 1, 0))
			}
			if (key.name === "g") {
				setSelectedRunIndex(0)
			}
			if (key.name === "G" && key.shift) {
				setSelectedRunIndex(filteredRuns.length - 1)
			}
			if (key.ctrl && key.name === "d") {
				setSelectedRunIndex((prev) => Math.min(prev + 10, filteredRuns.length - 1))
			}
			if (key.ctrl && key.name === "u") {
				setSelectedRunIndex((prev) => Math.max(prev - 10, 0))
			}
			if (key.name === "a" && !key.ctrl) {
				setDetailSubView("activities")
			}
			if (key.name === "i" && !key.ctrl) {
				setDetailSubView("details")
			}
			// Cancel run
			if (key.name === "x" && !key.ctrl && selectedRun && (selectedRun.status === "Queued" || selectedRun.status === "InProgress")) {
				runService(
					Effect.gen(function* () {
						const adf = yield* AzureDataFactoryService
						yield* adf.cancelPipelineRun(factoryName, resourceGroup, selectedRun.runId)
					}),
				)
					.then(() => {
						flashNotice("Pipeline run cancelled")
						loadPipelineRuns()
					})
					.catch((e) => flashNotice(`Cancel failed: ${e.message}`))
			}
			// Rerun pipeline
			if (key.name === "R" && key.shift && selectedRun) {
				runService(
					Effect.gen(function* () {
						const adf = yield* AzureDataFactoryService
						return yield* adf.rerunPipeline(factoryName, resourceGroup, selectedRun.pipelineName)
					}),
				)
					.then((runId) => {
						flashNotice(`Rerun started: ${runId.slice(0, 12)}`)
						loadPipelineRuns()
					})
					.catch((e) => flashNotice(`Rerun failed: ${e.message}`))
			}
		}

		if (viewMode === "triggers") {
			if (key.name === "down" || key.name === "j") {
				setSelectedTriggerIndex((prev) => Math.min(prev + 1, triggers.length - 1))
			}
			if (key.name === "up" || key.name === "k") {
				setSelectedTriggerIndex((prev) => Math.max(prev - 1, 0))
			}
		}

		// Activity navigation in detail pane
		if (detailSubView === "activities" && activities.length > 0) {
			if (key.name === "down" || key.name === "j") {
				setSelectedActivityIndex((prev) => Math.min(prev + 1, activities.length - 1))
			}
			if (key.name === "up" || key.name === "k") {
				setSelectedActivityIndex((prev) => Math.max(prev - 1, 0))
			}
		}

		// Time range cycling
		if (key.name === "t" && !key.ctrl) {
			const currentIdx = TIME_RANGES.indexOf(timeRange)
			const nextIdx = (currentIdx + 1) % TIME_RANGES.length
			setTimeRange(TIME_RANGES[nextIdx]!)
			flashNotice(`Time range: ${timeRangeLabel[TIME_RANGES[nextIdx]!]}`)
		}

		// Config
		if (key.name === "c" && !key.ctrl) {
			setConfigFactoryDraft(factoryName)
			setConfigResourceGroupDraft(resourceGroup)
			setConfigFocus("resourceGroup")
			setConfigFactories([])
			setConfigFactoryError(null)
			setShowConfig(true)
		}

		// Escape
		if (key.name === "escape") {
			if (detailSubView === "activities") {
				setDetailSubView("details")
			}
		}
	})

	// ── Build run list rows ───────────────────────────────────────────
	const runListRows = useMemo(
		() => buildPipelineRunRows(filteredRuns, loadStatus, error, filterText),
		[filteredRuns, loadStatus, error, filterText],
	)

	// Map selectedRunIndex (index into filteredRuns) to actual row index in runListRows
	const selectedRowIndex = useMemo(() => {
		let runCount = -1
		for (let i = 0; i < runListRows.length; i++) {
			if (runListRows[i]!._tag === "run") {
				runCount++
				if (runCount === selectedRunIndex) return i
			}
		}
		return 0
	}, [runListRows, selectedRunIndex])

	const runListScrollTop = useMemo(() => Math.max(0, selectedRowIndex - 5), [selectedRowIndex])

	// ── Header ────────────────────────────────────────────────────────
	const headerRow = (
		<PaddedRow>
			<TextLine>
				<span fg={colors.accent}>{"adfui"}</span>
				<span fg={colors.separator}>{" │ "}</span>
				<span fg={colors.text}>{fitCell(factoryName || "(not configured)", 30)}</span>
				<span fg={colors.separator}>{" │ "}</span>
				<span fg={colors.muted}>{fitCell(resourceGroup, 20)}</span>
				<span fg={colors.separator}>{" │ "}</span>
				<span fg={colors.header}>{timeRangeLabel[timeRange]}</span>
				{notice ? (
					<>
						<span fg={colors.separator}>{" │ "}</span>
						<span fg={colors.accent}>{notice}</span>
					</>
				) : null}
			</TextLine>
		</PaddedRow>
	)

	// ── Footer hints ──────────────────────────────────────────────────
	const hintsRow = (
		<PaddedRow>
			<HintRow
				items={[
					{ key: "j/k", label: "Navigate" },
					{ key: "r", label: "Refresh" },
					{ key: "t", label: "Time range" },
					{ key: "/", label: "Filter" },
					{ key: "1", label: "Runs", when: viewMode !== "runs" },
					{ key: "2", label: "Triggers", when: viewMode !== "triggers" },
					{ key: "a", label: "Activities", when: viewMode === "runs" && selectedRun !== null },
					{ key: "i", label: "Info", when: viewMode === "runs" && detailSubView === "activities" },
					{ key: "x", label: "Cancel", when: viewMode === "runs" && selectedRun !== null && (selectedRun.status === "Queued" || selectedRun.status === "InProgress") },
					{ key: "R", label: "Rerun", when: viewMode === "runs" && selectedRun !== null },
					{ key: "c", label: "Config" },
					{ key: "q", label: "Quit" },
				]}
			/>
		</PaddedRow>
	)

	// ── Filter bar ────────────────────────────────────────────────────
	const filterBar = filterMode || filterText ? (
		<PaddedRow>
			<TextLine>
				<span fg={colors.accent}>{"/"}</span>
				<span fg={colors.text}>{filterMode ? filterDraft : filterText}</span>
				{filterMode ? <span bg={colors.muted}>{" "}</span> : null}
				{!filterMode && filterText ? (
					<span fg={colors.muted}>{"  [esc to clear]"}</span>
				) : null}
			</TextLine>
		</PaddedRow>
	) : null

	// ── Main content ──────────────────────────────────────────────────
	if (showConfig) {
		return (
			<box width={terminalWidth} height={terminalHeight} flexDirection="column" backgroundColor={colors.background}>
				{headerRow}
				<Divider width={contentWidth} />
				<PaddedRow>
					<TextLine>
						<span fg={colors.header}>{"Configure Azure Data Factory"}</span>
					</TextLine>
				</PaddedRow>
				<PaddedRow>
					<TextLine>
						<span fg={configFocus === "resourceGroup" ? colors.text : colors.muted}>{"Resource group:  "}</span>
						<span fg={colors.text}>{configResourceGroupDraft}</span>
						{configFocus === "resourceGroup" ? <span bg={colors.muted}>{" "}</span> : null}
					</TextLine>
				</PaddedRow>
				<PaddedRow>
					<TextLine>
						<span fg={configFocus === "factory" ? colors.text : colors.muted}>{"Factory:         "}</span>
						<span fg={colors.text}>{configFactoryDraft}</span>
					</TextLine>
				</PaddedRow>
				{configFocus === "factory" ? (
					<box flexDirection="column" paddingLeft={2}>
						{configFactoryLoading ? (
							<TextLine fg={colors.muted}>{"  Loading factories..."}</TextLine>
						) : configFactoryError ? (
							<TextLine fg={colors.error}>{`  Error: ${configFactoryError}`}</TextLine>
						) : configFactories.length === 0 ? (
							<TextLine fg={colors.muted}>{"  No factories found"}</TextLine>
						) : (
							configFactories.map((name, i) => (
								<TextLine key={name} bg={i === configFactoryIndex ? colors.selectedBg : undefined}>
									<span>{i === configFactoryIndex ? "  › " : "    "}</span>
									<span fg={i === configFactoryIndex ? colors.accent : colors.text}>{name}</span>
								</TextLine>
							))
						)}
					</box>
				) : null}
				<Divider width={contentWidth} />
				<PaddedRow>
					<HintRow items={[
						{ key: "Enter", label: configFocus === "resourceGroup" ? "Next" : "Save" },
						{ key: "Tab", label: "Switch field" },
						{ key: "j/k", label: "Select factory", when: configFocus === "factory" },
						{ key: "Esc", label: "Cancel" },
					]} />
				</PaddedRow>
			</box>
		)
	}

	// ── Runs view (main) ──────────────────────────────────────────────
	if (viewMode === "runs") {
		if (isWide) {
			// Split layout
			return (
				<box width={terminalWidth} height={terminalHeight} flexDirection="column" backgroundColor={colors.background}>
					{headerRow}
					<Divider width={contentWidth} />
					{filterBar}
					<box height={terminalHeight - 4 - (filterBar ? 1 : 0)} flexDirection="row">
						{/* Left pane: run list */}
						<box width={leftPaneWidth} flexDirection="column" paddingLeft={1} paddingRight={1}>
							<PipelineRunList
								rows={runListRows}
								selectedIndex={selectedRunIndex}
								scrollTop={runListScrollTop}
								contentWidth={leftContentWidth}
								onSelectRun={() => {}}
								onHoverRun={() => {}}
							/>
						</box>
						{/* Separator column */}
						<box width={1}>
							<PlainLine text="│" fg={colors.separator} />
						</box>
						{/* Right pane: details / activities */}
						<box width={rightPaneWidth} flexDirection="column" paddingLeft={1} paddingRight={1}>
							{detailSubView === "details" ? (
								<>
									<RunDetails run={selectedRun} contentWidth={rightContentWidth} />
									{selectedRun && activities.length > 0 ? (
										<>
											<box height={1} />
											<TextLine fg={colors.muted}>
												{`Press 'a' for ${activities.length} activities`}
											</TextLine>
										</>
									) : null}
								</>
							) : (
								<>
									<RunDetails run={selectedRun} contentWidth={rightContentWidth} />
									<box height={1} />
									<ActivityView
										activities={activities}
										selectedIndex={selectedActivityIndex}
										contentWidth={rightContentWidth}
										loading={activityLoading}
										error={activityError}
									/>
									{selectedActivityIndex < activities.length && activities[selectedActivityIndex] ? (
										<>
											<box height={1} />
											<ActivityDetails activity={activities[selectedActivityIndex]!} contentWidth={rightContentWidth} />
										</>
									) : null}
								</>
							)}
						</box>
					</box>
					<Divider width={contentWidth} />
					{hintsRow}
				</box>
			)
		}

		// Narrow layout — stacked
		return (
			<box width={terminalWidth} height={terminalHeight} flexDirection="column" backgroundColor={colors.background}>
				{headerRow}
				<Divider width={contentWidth} />
				{filterBar}
				<box height={terminalHeight - 4 - (filterBar ? 1 : 0)} flexDirection="column" paddingLeft={1} paddingRight={1}>
					<PipelineRunList
						rows={runListRows}
						selectedIndex={selectedRunIndex}
						scrollTop={runListScrollTop}
						contentWidth={leftContentWidth}
						onSelectRun={() => {}}
						onHoverRun={() => {}}
					/>
				</box>
				<Divider width={contentWidth} />
				{hintsRow}
			</box>
		)
	}

	// ── Triggers view ─────────────────────────────────────────────────
	return (
		<box width={terminalWidth} height={terminalHeight} flexDirection="column" backgroundColor={colors.background}>
			{headerRow}
			<Divider width={contentWidth} />
			<box height={terminalHeight - 4} flexDirection="column" paddingLeft={1} paddingRight={1}>
				<TriggerList
					triggers={triggers}
					selectedIndex={selectedTriggerIndex}
					contentWidth={contentWidth - 2}
					loading={triggerLoading}
					error={triggerError}
				/>
			</box>
			<Divider width={contentWidth} />
			{hintsRow}
		</box>
	)
}
