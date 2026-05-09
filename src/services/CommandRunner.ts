import { Context, Effect, Layer } from "effect"

export interface CommandResult {
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number
}

export class CommandError {
	readonly _tag = "CommandError" as const
	constructor(
		readonly command: string,
		readonly args: readonly string[],
		readonly detail: string,
	) {}
}

export class JsonParseError {
	readonly _tag = "JsonParseError" as const
	constructor(
		readonly command: string,
		readonly args: readonly string[],
		readonly stdout: string,
	) {}
}

export type CmdError = CommandError | JsonParseError

export interface CommandRunnerShape {
	readonly run: (command: string, args: readonly string[]) => Effect.Effect<CommandResult, CommandError>
	readonly runJson: (command: string, args: readonly string[]) => Effect.Effect<unknown, CmdError>
}

export class CommandRunner extends Context.Tag("adfui/CommandRunner")<CommandRunner, CommandRunnerShape>() {}

const readStream = async (stream: ReadableStream | null | undefined) => {
	if (!stream) return ""
	return Bun.readableStreamToText(stream)
}

export const CommandRunnerLive = Layer.sync(
	CommandRunner,
	() => {
		const run = (command: string, args: readonly string[]): Effect.Effect<CommandResult, CommandError> =>
			Effect.tryPromise({
				async try() {
					const proc = Bun.spawn({
						cmd: [command, ...args],
						stdout: "pipe",
						stderr: "pipe",
					})
					const [exitCode, stdout, stderr] = await Promise.all([proc.exited, readStream(proc.stdout), readStream(proc.stderr)])
					if (exitCode !== 0) {
						throw new CommandError(command, [...args], stderr.trim() || stdout.trim() || `exit code ${exitCode}`)
					}
					return { stdout, stderr, exitCode }
				},
				catch: (cause) => {
					if (cause instanceof CommandError) return cause
					return new CommandError(command, [...args], String(cause))
				},
			})

		const runJson = (command: string, args: readonly string[]): Effect.Effect<unknown, CmdError> =>
			Effect.gen(function* () {
				const result = yield* run(command, args)
				try {
					return JSON.parse(result.stdout)
				} catch {
					throw new JsonParseError(command, [...args], result.stdout)
				}
			})

		return { run, runJson }
	},
)
