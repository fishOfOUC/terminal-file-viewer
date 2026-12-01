# Terminal File Viewer

Preview images, documents, and source files directly in your terminal. Use one command to open a file, then flip pages or scroll with the keyboard.

## Run from source

Use Bun 1.4.3 or later and an interactive terminal. Office and SVG previews require LibreOffice (`soffice`).

```sh
git clone https://github.com/fishOfOUC/terminal-file-viewer.git
cd terminal-file-viewer
bun install --frozen-lockfile
bun run view "./report.pdf"
```

Pass `--protocol blocks` to preview graphics as colored Unicode blocks. The default, `auto`, lets OpenTUI select Kitty graphics, Sixel, or blocks according to terminal capabilities.

```sh
bun run view --protocol blocks "./image.png"
bun run view --help
```

## Controls

| Keys | Action |
| --- | --- |
| Left / Right | Turn pages |
| Up / Down | Scroll text or turn pages |
| Page Up / Page Down | Scroll a screenful or turn a page |
| Home / End | Jump to the beginning or end |
| Q / Esc | Return to the shell |

## Supported formats

- Images: PNG, WebP, JPEG, BMP, TIFF, and GIF. Animated GIFs play automatically.
- Paged documents: PDF, EPUB, and CBZ. Pages render on demand.
- Office and SVG: DOCX, DOC, PPTX, PPT, XLSX, XLS, ODT, ODS, ODP, RTF, and SVG. LibreOffice converts them to PDF for preview.
- Text and data: Markdown, source code, CSV, TSV, JSON, and plain text. Binary files get a hexadecimal preview.

## Development

Run `bun run typecheck`. The standalone entry point lives in `src/view.ts`, the OpenTUI interface in `src/standalone-viewer.ts`, and format handlers in `src/handlers/`.

## Credits and licensing

The file handlers and grammar integration build on Eddie Lau's [opencode-file-viewer v1.0.0](https://github.com/eddy-lau/opencode-file-viewer/tree/v1.0.0). The original copyright notice and MIT license are in [LICENSE](LICENSE).

MuPDF is installed as a separate dependency and has its own license. See [grammar sources and notices](assets/grammars/SOURCES.md) for the vendored Tree-sitter assets.
