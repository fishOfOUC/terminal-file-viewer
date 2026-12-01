import { stat } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import type { ImageRenderProtocol } from "@opentui/core"

const HELP = `Usage: view [--protocol auto|kitty|sixel|blocks] <file>

Preview images, PDFs, ebooks, Office documents, Markdown, code and data files
in the terminal. Office and SVG previews use LibreOffice.

  -h, --help        Show this help
  --protocol MODE   Choose an image protocol (default: auto)

Use -- before a filename that starts with a dash.`

function imageProtocol(value: string | undefined): ImageRenderProtocol {
  switch (value) {
    case undefined:
    case "auto":
      return "auto"
    case "kitty":
    case "sixel":
    case "blocks":
      return value
    default:
      throw new Error(`Unknown image protocol: ${value}. Use auto, kitty, sixel or blocks.`)
  }
}

try {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      protocol: { type: "string" },
    },
  })

  if (values.help || (positionals.length === 0 && values.protocol === undefined)) {
    console.log(HELP)
  } else {
    if (positionals.length !== 1) throw new Error("Pass one file path. See view --help.")
    const protocol = imageProtocol(values.protocol)
    const file = path.resolve(positionals[0]!)
    const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") throw new Error(`File not found: ${file}`)
      throw error
    })
    if (!info.isFile()) throw new Error(`Expected a file: ${file}`)
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("An interactive terminal is required.")

    const { runViewer } = await import("./standalone-viewer")
    process.exitCode = await runViewer(file, protocol)
  }
} catch (error) {
  console.error(`view: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
