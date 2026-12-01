import path from "node:path"
import {
  BoxRenderable,
  CodeRenderable,
  createCliRenderer,
  ImageRenderable,
  MarkdownRenderable,
  ScrollBoxRenderable,
  SyntaxStyle,
  TextRenderable,
  type ImageRenderProtocol,
} from "@opentui/core"
import { pickHandler } from "./handlers/registry"
import type { ViewContent } from "./handlers/types"
import { registerGrammars } from "./lib/grammars"

export async function runViewer(file: string, protocol: ImageRenderProtocol): Promise<number> {
  const handler = pickHandler(file)
  const label = `${path.basename(file)}  ·  ${handler.id}`
  let content: ViewContent | undefined
  let image: ImageRenderable | undefined
  let scrollbox: ScrollBoxRenderable | undefined
  let frameTimer: ReturnType<typeof setTimeout> | undefined
  let page = 0
  let pageRequest = 0
  let exitCode = 0
  let failure: string | undefined

  const loading = new AbortController()
  const closed = Promise.withResolvers<void>()
  const renderer = await createCliRenderer({
    screenMode: "alternate-screen",
    consoleMode: "disabled",
    onDestroy: () => {
      clearTimeout(frameTimer)
      loading.abort()
      closed.resolve()
    },
  })

  const header = new TextRenderable(renderer, {
    content: label, height: 1, flexShrink: 0, truncate: true, fg: "#7dd3fc",
  })
  const body = new BoxRenderable(renderer, {
    flexGrow: 1, minHeight: 0, flexDirection: "column", overflow: "hidden",
  })
  const message = new TextRenderable(renderer, {
    content: handler.id === "office" ? "Converting with LibreOffice…" : "Loading…",
    width: "100%", wrapMode: "word", fg: "#d4d4d4",
  })
  const footer = new TextRenderable(renderer, {
    content: "q / Esc quit", height: 1, flexShrink: 0, truncate: true, fg: "#a3a3a3",
  })

  try {
    renderer.root.flexDirection = "column"
    renderer.root.add(header)
    renderer.root.add(body)
    renderer.root.add(footer)
    body.add(message)
    renderer.keyInput.on("keypress", ({ name }) => {
      if (name === "escape" || name === "q") {
        renderer.destroy()
        return
      }
      if (content?.kind === "pages") {
        switch (name) {
          case "left":
          case "up":
          case "h":
          case "k":
          case "pageup":
            void renderPage(content, page - 1)
            break
          case "right":
          case "down":
          case "l":
          case "j":
          case "pagedown":
            void renderPage(content, page + 1)
            break
          case "home":
            void renderPage(content, 0)
            break
          case "end":
            void renderPage(content, content.count - 1)
            break
        }
      } else if (scrollbox) {
        switch (name) {
          case "up":
          case "k":
            scrollbox.scrollBy(-3)
            break
          case "down":
          case "j":
            scrollbox.scrollBy(3)
            break
          case "pageup":
            scrollbox.scrollBy(-1, "viewport")
            break
          case "pagedown":
            scrollbox.scrollBy(1, "viewport")
            break
          case "home":
            scrollbox.scrollTo(0)
            break
          case "end":
            scrollbox.scrollTo(scrollbox.scrollHeight)
            break
        }
      }
    })

    void load().catch(showError)
    await closed.promise
    if (failure) console.error(`view: ${failure}`)
    return exitCode
  } finally {
    if (!renderer.isDestroyed) renderer.destroy()
  }

  async function load(): Promise<void> {
    const size = renderer.resolution
    const longEdge = size ? Math.min(Math.max(size.width, size.height), 1400) : undefined
    const loaded = await handler.load(file, { longEdge, signal: loading.signal })
    if (renderer.isDestroyed) return

    content = loaded
    message.visible = false
    if (loaded.kind === "markdown" || loaded.kind === "code") {
      showText(loaded)
      return
    }

    image = new ImageRenderable(renderer, { width: "100%", height: "100%", fit: "fit", protocol })
    body.add(image)
    switch (loaded.kind) {
      case "image":
        await showImage(image, loaded.path)
        break
      case "pages":
        if (loaded.count === 0) throw new Error("The document has no pages.")
        footer.content = "q / Esc quit  ·  ←/→ or PgUp/PgDn page  ·  Home/End"
        await renderPage(loaded, 0)
        break
      case "animation":
        await playFrame(loaded, image, 0)
        break
    }
  }

  function showText(loaded: Extract<ViewContent, { kind: "markdown" | "code" }>): void {
    registerGrammars(path.resolve(import.meta.dir, ".."))
    const syntaxStyle = SyntaxStyle.fromStyles({
      default: { fg: "#d4d4d4" },
      keyword: { fg: "#ff7b72", bold: true },
      string: { fg: "#a5d6ff" },
      comment: { fg: "#a3a3a3", italic: true },
      number: { fg: "#79c0ff" },
      function: { fg: "#d2a8ff" },
      type: { fg: "#ffa657" },
      property: { fg: "#79c0ff" },
      "markup.heading": { fg: "#7dd3fc", bold: true },
      "markup.bold": { bold: true },
      "markup.italic": { italic: true },
      "markup.link": { fg: "#7dd3fc", underline: true },
      "markup.raw": { fg: "#a5d6ff" },
    }, renderer.nativeScene)
    scrollbox = new ScrollBoxRenderable(renderer, { width: "100%", height: "100%", scrollY: true })
    const options = { content: loaded.content, syntaxStyle, width: "100%" as const }
    const text = loaded.kind === "markdown"
      ? new MarkdownRenderable(renderer, { ...options, conceal: true })
      : new CodeRenderable(renderer, { ...options, filetype: loaded.filetype, wrapMode: "char" })
    scrollbox.add(text)
    body.add(scrollbox)
    footer.content = "q / Esc quit  ·  ↑/↓ or j/k scroll  ·  PgUp/PgDn  ·  Home/End"
  }

  async function renderPage(loaded: Extract<ViewContent, { kind: "pages" }>, next: number): Promise<void> {
    const target = image
    if (!target || renderer.isDestroyed) return
    const index = Math.min(Math.max(next, 0), loaded.count - 1)
    if (pageRequest !== 0 && index === page && !failure) return
    page = index
    const request = ++pageRequest
    header.content = `${label}  ·  ${index + 1}/${loaded.count}  ·  Loading…`
    if (failure) {
      message.visible = false
      target.visible = true
    }
    try {
      const source = await loaded.pagePath(index)
      if (renderer.isDestroyed || request !== pageRequest) return
      await showImage(target, source)
      if (renderer.isDestroyed || request !== pageRequest) return
      header.content = `${label}  ·  ${index + 1}/${loaded.count}`
      failure = undefined
      exitCode = 0
    } catch (error) {
      if (request === pageRequest) showError(error)
    }
  }

  async function playFrame(
    loaded: Extract<ViewContent, { kind: "animation" }>,
    target: ImageRenderable,
    index: number,
  ): Promise<void> {
    if (renderer.isDestroyed) return
    const frame = loaded.frames[index]!
    await showImage(target, frame.path)
    if (renderer.isDestroyed) return
    frameTimer = setTimeout(() => {
      void playFrame(loaded, target, (index + 1) % loaded.frames.length).catch(showError)
    }, frame.delayMs)
  }

  async function showImage(target: ImageRenderable, source: string): Promise<void> {
    target.source = source
    await target.loadPromise
    if (target.source === source && target.loadError) throw target.loadError
  }

  function showError(error: unknown): void {
    if (renderer.isDestroyed) return
    failure = error instanceof Error ? error.message : String(error)
    exitCode = 1
    if (image) image.visible = false
    header.content = label
    message.content = failure
    message.fg = "#fca5a5"
    message.visible = true
  }
}
