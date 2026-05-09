# adfui

Terminal UI for Azure Data Factory pipeline runs.

A keyboard-driven TUI for monitoring, inspecting, and managing Azure Data Factory pipeline runs — inspired by [ghui](https://github.com/kitlangton/ghui).

## Install

```bash
cd ~/forge/adfui
bun install
bun link
```

Requirements:
- [Bun](https://bun.sh/) runtime
- Azure CLI installed and authenticated: `az login`

## Usage

Set your factory and resource group via environment variables or press `c` inside the app:

```bash
export ADFUI_FACTORY=my-datafactory
export ADFUI_RESOURCE_GROUP=my-resource-group
adfui
```

Or run directly:

```bash
bun run src/index.tsx
```

## Keybindings

| Key | Action |
|---|---|
| `j` / `↓` | Move selection down |
| `k` / `↑` | Move selection up |
| `g` | Jump to first item |
| `G` | Jump to last item |
| `ctrl+d` | Page down |
| `ctrl+u` | Page up |
| `r` | Refresh pipeline runs |
| `t` | Cycle time range (1h → 6h → 24h → 7d → 30d) |
| `/` | Filter runs |
| `1` | Switch to Pipeline Runs view |
| `2` | Switch to Triggers view |
| `a` | Show activity runs for selected pipeline |
| `i` | Show run info/details |
| `x` | Cancel selected run (queued/in-progress) |
| `R` (shift+r) | Rerun selected pipeline |
| `c` | Configure factory/resource group |
| `esc` | Close filter / back to details |
| `q` | Quit |

## Features

- **Pipeline Run List** — Browse runs grouped by pipeline name with status icons, duration, and timestamps
- **Run Details** — View parameters, invocation info, timing
- **Activity Runs** — Drill into individual activity runs within a pipeline run (Copy, Databricks, ForEach, etc.)
- **Activity Error Inspection** — See error messages and output for failed activities
- **Trigger Management** — View all triggers with their status (Started/Stopped)
- **Actions** — Cancel running pipelines, rerun pipelines
- **Time Range** — Quickly cycle through 1h, 6h, 24h, 7d, 30d windows
- **Filter** — `/` to filter runs by pipeline name, status, or invoked-by
- **Split Layout** — Wide terminals show run list + details side-by-side
- **Auto-refresh** — Runs refresh every 30 seconds

## Architecture

```
src/
├── index.tsx              # Entry point, creates TUI renderer
├── App.tsx                # Main app component, state management, keyboard
├── domain.ts              # ADF data types (PipelineRun, ActivityRun, etc.)
├── config.ts              # App configuration
├── services/
│   ├── CommandRunner.ts   # Subprocess runner (spawns `az` CLI)
│   └── AzureDataFactoryService.ts  # ADF API via `az datafactory` CLI
└── ui/
    ├── colors.ts          # Tokyo Night color palette
    ├── primitives.tsx     # Base UI components (TextLine, Divider, etc.)
    ├── PipelineRunList.tsx # Pipeline run list rendering
    ├── RunDetails.tsx     # Run details + activity views
    └── TriggerList.tsx    # Trigger list rendering
```

## Azure CLI Commands Used

```bash
az datafactory pipeline-run query-by-factory   # List pipeline runs
az datafactory activity-run query-by-pipeline-run  # List activity runs
az datafactory pipeline-run cancel              # Cancel a run
az datafactory pipeline create-run              # Rerun a pipeline
az datafactory trigger list                     # List triggers
az datafactory list                             # List factories
az account show                                 # Auth check
```
