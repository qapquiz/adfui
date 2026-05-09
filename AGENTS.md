# AGENTS.md — adfui

## Overview

**adfui** is a terminal UI for monitoring, inspecting, and managing Azure Data Factory pipeline runs. It is a keyboard-driven TUI built with React (via `@opentui/react`) and Effect-TS for service-layer composition. All Azure interactions go through the `az` CLI.

This project was originally based on [ghui](https://github.com/kitlangton/ghui).

## Tech Stack

- **Runtime**: [Bun](https://bun.sh/) (TypeScript, `bun --watch` for dev)
- **UI Framework**: `@opentui/react` — React-based terminal rendering with `<box>`, `<TextLine>`, `useKeyboard`, `useRenderer`, `useTerminalDimensions`
- **Effect System**: `effect` — `Effect`, `Layer`, `Context.Tag` for dependency injection and error handling in the service layer
- **Azure Integration**: `az datafactory` CLI commands spawned as subprocesses via `Bun.spawn`

## Project Structure

```
src/
├── index.tsx                          # Entry point — creates the TUI renderer
├── App.tsx                            # Main app component, state, keyboard handling, layout
├── domain.ts                          # ADF domain types + helpers (PipelineRun, ActivityRun, TriggerInfo, etc.)
├── config.ts                          # App configuration (refresh interval, default time range)
├── services/
│   ├── CommandRunner.ts               # Subprocess runner (spawns `az` CLI), Effect Tag + Live layer
│   └── AzureDataFactoryService.ts     # ADF API wrapper, Effect Tag + Live layer, JSON parsing
└── ui/
    ├── colors.ts                      # Tokyo Night color palette + status color mapping
    ├── primitives.tsx                 # Base UI components (TextLine, Divider, HintRow, PaddedRow, etc.)
    ├── PipelineRunList.tsx            # Pipeline run list rendering
    ├── RunDetails.tsx                 # Run details + activity views
    └── TriggerList.tsx                # Trigger list rendering
```

## Commands

```bash
bun install            # Install dependencies
bun run dev            # Dev with watch mode
bun run start          # Run the app
bun run typecheck      # TypeScript type checking (tsc --noEmit)
```

## Key Patterns

### Effect-TS Service Layer

All side effects (CLI calls, auth checks) are encoded as `Effect` values and provided through `Context.Tag` services:

- **`CommandRunner`** — spawns subprocesses, returns structured results or typed errors (`CommandError | JsonParseError`)
- **`AzureDataFactoryService`** — depends on `CommandRunner`, exposes typed methods like `listPipelineRuns`, `getActivityRuns`, `cancelPipelineRun`, `rerunPipeline`, `listTriggers`, `listFactories`, `checkAuth`

Layers are composed with `Layer.provideMerge` and run via `Effect.runPromise(Effect.provide(effect, layer))`.

### UI Architecture

- Single `App` component manages all state (runs, activities, triggers, selection, filters, config modal, view mode)
- Keyboard handling via `useKeyboard` hook — different behavior per mode (normal, filter, config)
- Layout adapts to terminal width: split (≥100 cols) vs stacked
- All domain types are immutable (`readonly`) and defined in `domain.ts`
- Colors centralized in `ui/colors.ts` (Tokyo Night palette)

### Domain Types

Core types live in `domain.ts`:

- `PipelineRun` — status, timing, duration, invoked-by, parameters
- `ActivityRun` — per-activity status, input/output, errors
- `TriggerInfo` — trigger name, type, runtime state, linked pipeline
- `RunState` — `"Queued" | "InProgress" | "Succeeded" | "Failed" | "Cancelled"`
- `TimeRange` — `"1h" | "6h" | "24h" | "7d" | "30d"`

### Azure CLI Commands Used

| Command | Purpose |
|---|---|
| `az datafactory pipeline-run query-by-factory` | List pipeline runs |
| `az datafactory activity-run query-by-pipeline-run` | List activity runs for a pipeline run |
| `az datafactory pipeline-run cancel` | Cancel a queued/in-progress run |
| `az datafactory pipeline create-run` | Rerun a pipeline |
| `az datafactory trigger list` | List triggers |
| `az datafactory list` | List factories |
| `az account show` | Auth check |

## Conventions

- **TypeScript strict mode** — no implicit any, null checks required
- **Immutability** — all domain interfaces use `readonly` properties
- **No external state management** — plain React `useState`/`useRef`
- **Error handling** — Effect-TS typed errors, not exceptions; services return `Effect.Effect<A, E, R>`
- **No tests yet** — but adding them would target the service layer parsers and Effect compositions
- **Module system** — ESM (`"type": "module"`), `.js` extension in imports

## Environment Variables

| Variable | Description |
|---|---|
| `ADFUI_FACTORY` | Azure Data Factory name (can also be set via `c` key in-app) |
| `ADFUI_RESOURCE_GROUP` | Azure resource group (can also be set via `c` key in-app) |

## When Adding Features

1. **New ADF operations** — add methods to `AzureDataFactoryServiceShape`, implement in `AzureDataFactoryServiceLive`, use the `CommandRunner` for subprocess calls
2. **New UI views** — add components under `src/ui/`, follow existing patterns for layout props (`contentWidth`, `selectedIndex`, `loading`, `error`)
3. **New domain types** — add to `domain.ts` with readonly interfaces, add parsers in the service layer
4. **New keybindings** — add to the `useKeyboard` handler in `App.tsx`, update the hints row
5. **New colors** — add to `ui/colors.ts`, reference by name not hex values
