import { homedir } from "node:os"
import { join } from "node:path"

export const config = {
	// Default time range for pipeline runs
	defaultTimeRange: "24h" as const,

	// Max pipeline runs to display
	maxRuns: 200,

	// Refresh interval in ms
	refreshInterval: 30_000,

	// Config directory
	configDir: process.env.ADFUI_CONFIG_DIR ?? join(homedir(), ".config", "adfui"),
}
