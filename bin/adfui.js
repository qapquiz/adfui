#!/usr/bin/env bun
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
const __dirname = dirname(fileURLToPath(import.meta.url))
await import(join(__dirname, "..", "src", "index.tsx"))
