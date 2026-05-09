import { Context, Effect, Layer } from "effect"
import { CommandRunner, type CommandError, type JsonParseError, type CmdError } from "./CommandRunner.js"
import {
	type PipelineRun,
	type ActivityRun,
	type TriggerInfo,
	type FactoryInfo,
	type RunState,
	type TimeRange,
	parseIsoDate,
	parseDuration,
} from "../domain.js"

// ── Raw JSON shapes from az CLI ────────────────────────────────────────

interface RawPipelineRun {
	readonly runId?: string
	readonly pipelineName?: string
	readonly status?: string
	readonly runStart?: string
	readonly runEnd?: string
	readonly durationInMs?: number | string
	readonly invokedBy?: { readonly name?: string; readonly type?: string }
	readonly parameters?: Record<string, unknown>
}

interface RawActivityRun {
	readonly activityRunId?: string
	readonly pipelineName?: string
	readonly activityName?: string
	readonly activityType?: string
	readonly status?: string
	readonly activityRunStart?: string
	readonly activityRunEnd?: string
	readonly durationInMs?: string
	readonly input?: Record<string, unknown>
	readonly output?: Record<string, unknown> | string
	readonly error?: { readonly message?: string } | string
}

interface RawTrigger {
	readonly name?: string
	readonly type?: string
	readonly properties?: {
		readonly runtimeState?: string
		readonly pipelines?: readonly { readonly pipelineReference?: { readonly referenceName?: string } }[]
		readonly description?: string
	}
}

interface RawFactory {
	readonly name?: string
	readonly location?: string
	readonly id?: string
}

// ── Parsers ────────────────────────────────────────────────────────────

const asRunState = (raw: string | undefined): RunState => {
	switch (raw) {
		case "Queued":
		case "InProgress":
		case "Succeeded":
		case "Failed":
		case "Cancelled":
			return raw
		default:
			return "Queued"
	}
}

const parsePipelineRun = (raw: RawPipelineRun, factoryName: string, resourceGroup: string): PipelineRun => ({
	runId: raw.runId ?? "",
	pipelineName: raw.pipelineName ?? "(unknown)",
	status: asRunState(raw.status),
	runStart: parseIsoDate(raw.runStart),
	runEnd: parseIsoDate(raw.runEnd),
	durationMs: typeof raw.durationInMs === "number" ? raw.durationInMs : parseDuration(raw.runStart ?? null, raw.runEnd ?? null, null),
	invokedBy: {
		name: raw.invokedBy?.name ?? "unknown",
		type: raw.invokedBy?.type ?? "unknown",
	},
	parameters: raw.parameters ?? {},
	factoryName,
	resourceGroup,
})

const parseActivityRun = (raw: RawActivityRun): ActivityRun => {
	let output: Record<string, unknown> | null = null
	if (raw.output && typeof raw.output === "object") output = raw.output as Record<string, unknown>
	else if (typeof raw.output === "string") {
		try { output = JSON.parse(raw.output) } catch { /* ignore */ }
	}

	let error: string | null = null
	if (raw.error) {
		if (typeof raw.error === "string") error = raw.error
		else if (raw.error.message) error = raw.error.message
	}

	return {
		activityRunId: raw.activityRunId ?? "",
		pipelineName: raw.pipelineName ?? "",
		activityName: raw.activityName ?? "(unknown)",
		activityType: raw.activityType ?? "Unknown",
		status: asRunState(raw.status),
		runStart: parseIsoDate(raw.activityRunStart),
		runEnd: parseIsoDate(raw.activityRunEnd),
		durationMs: parseDuration(raw.activityRunStart ?? null, raw.activityRunEnd ?? null, raw.durationInMs ?? null),
		input: raw.input ?? {},
		output,
		error,
	}
}

const parseTrigger = (raw: RawTrigger): TriggerInfo => ({
	name: raw.name ?? "(unknown)",
	type: raw.type ?? "Unknown",
	status: (raw.properties?.runtimeState as TriggerInfo["status"]) ?? "Stopped",
	pipelineName: raw.properties?.pipelines?.[0]?.pipelineReference?.referenceName ?? null,
	description: raw.properties?.description ?? null,
})

const parseFactory = (raw: RawFactory, resourceGroup: string): FactoryInfo => {
	const parts = raw.id?.split("/") ?? []
	const subId = parts[1] === "subscriptions" ? parts[2] ?? "" : ""
	return {
		name: raw.name ?? "(unknown)",
		resourceGroup,
		location: raw.location ?? "",
		subscriptionId: subId,
	}
}

// ── Time range helpers ─────────────────────────────────────────────────

const timeRangeToWindow = (range: TimeRange): { after: string; before: string } => {
	const now = new Date()
	const afterMap: Record<TimeRange, number> = {
		"1h": 60 * 60 * 1000,
		"6h": 6 * 60 * 60 * 1000,
		"24h": 24 * 60 * 60 * 1000,
		"7d": 7 * 24 * 60 * 60 * 1000,
		"30d": 30 * 24 * 60 * 60 * 1000,
	}
	const after = new Date(now.getTime() - afterMap[range])
	return {
		after: after.toISOString(),
		before: now.toISOString(),
	}
}

// ── Service definition ─────────────────────────────────────────────────

export type AzureError = CmdError

export interface AzureDataFactoryServiceShape {
	readonly listPipelineRuns: (factoryName: string, resourceGroup: string, timeRange: TimeRange) => Effect.Effect<readonly PipelineRun[], AzureError>
	readonly getActivityRuns: (factoryName: string, resourceGroup: string, runId: string) => Effect.Effect<readonly ActivityRun[], AzureError>
	readonly cancelPipelineRun: (factoryName: string, resourceGroup: string, runId: string) => Effect.Effect<void, CommandError>
	readonly rerunPipeline: (factoryName: string, resourceGroup: string, pipelineName: string) => Effect.Effect<string, AzureError>
	readonly listTriggers: (factoryName: string, resourceGroup: string) => Effect.Effect<readonly TriggerInfo[], AzureError>
	readonly listFactories: (resourceGroup: string) => Effect.Effect<readonly FactoryInfo[], AzureError>
	readonly checkAuth: () => Effect.Effect<boolean, never>
}

export class AzureDataFactoryService extends Context.Tag("adfui/AzureDataFactoryService")<
	AzureDataFactoryService,
	AzureDataFactoryServiceShape
>() {}

export const AzureDataFactoryServiceLive = Layer.effect(
	AzureDataFactoryService,
	Effect.gen(function* () {
		const cmd = yield* CommandRunner

		const azJson = (args: readonly string[]) => cmd.runJson("az", args)

		const listPipelineRuns = (factoryName: string, resourceGroup: string, timeRange: TimeRange) =>
			Effect.gen(function* () {
				const window = timeRangeToWindow(timeRange)
				const raw = yield* azJson([
					"datafactory", "pipeline-run", "query-by-factory",
					"--factory-name", factoryName,
					"--resource-group", resourceGroup,
					"--last-updated-after", window.after,
					"--last-updated-before", window.before,
					"-o", "json",
				])
				const runs = (raw as { readonly value?: readonly RawPipelineRun[] }).value ?? []
				return runs.map((r) => parsePipelineRun(r, factoryName, resourceGroup))
			})

		const getActivityRuns = (factoryName: string, resourceGroup: string, runId: string) =>
			Effect.gen(function* () {
				const raw = yield* azJson([
					"datafactory", "activity-run", "query-by-pipeline-run",
					"--factory-name", factoryName,
					"--resource-group", resourceGroup,
					"--run-id", runId,
					"-o", "json",
				])
				const runs = (raw as { readonly value?: readonly RawActivityRun[] }).value ?? []
				return runs.map(parseActivityRun)
			})

		const cancelPipelineRun = (factoryName: string, resourceGroup: string, runId: string) =>
			cmd.run("az", [
				"datafactory", "pipeline-run", "cancel",
				"--factory-name", factoryName,
				"--resource-group", resourceGroup,
				"--run-id", runId,
			]).pipe(Effect.asVoid)

		const rerunPipeline = (factoryName: string, resourceGroup: string, pipelineName: string) =>
			Effect.gen(function* () {
				const raw = yield* azJson([
					"datafactory", "pipeline", "create-run",
					"--name", pipelineName,
					"--factory-name", factoryName,
					"--resource-group", resourceGroup,
					"-o", "json",
				])
				const runId = (raw as { readonly runId?: string }).runId ?? ""
				return runId
			})

		const listTriggers = (factoryName: string, resourceGroup: string) =>
			Effect.gen(function* () {
				const raw = yield* azJson([
					"datafactory", "trigger", "list",
					"--factory-name", factoryName,
					"--resource-group", resourceGroup,
					"-o", "json",
				])
				const items = Array.isArray(raw) ? raw : []
				return items.map(parseTrigger)
			})

		const listFactories = (resourceGroup: string) =>
			Effect.gen(function* () {
				const raw = yield* azJson([
					"datafactory", "list",
					"--resource-group", resourceGroup,
					"-o", "json",
				])
				const items = Array.isArray(raw) ? raw : []
				return items.map((f: RawFactory) => parseFactory(f, resourceGroup))
			})

		const checkAuth = () =>
			Effect.gen(function* () {
				const result = yield* Effect.tryPromise({
					async try() {
						const proc = Bun.spawn({ cmd: ["az", "account", "show"], stdout: "pipe", stderr: "pipe" })
						const exitCode = await proc.exited
						return exitCode === 0
					},
					catch: () => new Error("auth check failed"),
				}).pipe(Effect.catchAll(() => Effect.succeed(false)))
				return result
			})

		return {
			listPipelineRuns,
			getActivityRuns,
			cancelPipelineRun,
			rerunPipeline,
			listTriggers,
			listFactories,
			checkAuth,
		} satisfies AzureDataFactoryServiceShape
	}),
)
