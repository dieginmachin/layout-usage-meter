<p align="center"><img src="site/app-icon.png" width="96" alt=""></p>
<h1 align="center">Layout Usage Meter</h1>
<p align="center"><b>Open-source meter for your email layouts.</b><br>See which layouts you send too often, which ones are resting, and what to send next.</p>
<p align="center"><a href="https://dieginmachin.github.io/layout-usage-meter/">Website</a> · <a href="https://dieginmachin.github.io/layout-usage-meter/island/?demo">Try the Island</a> · <a href="https://dieginmachin.github.io/layout-usage-meter/app/?demo">Report view</a> · <a href="#mac-app">Mac app</a> · <a href="https://dieginmachin.github.io/layout-usage-meter/media/launch.mp4">Launch film (1 min)</a></p>

---

Every email is a stack of modules: header, hero, product grid, reviews, footer. That order is its **layout**. When one layout runs seven of your last ten sends, your subscribers notice before you do. Layout Usage Meter reads your sends, fingerprints each layout, and gives every one a few **credits** per ten sends, so you can see what is worn out and what is fresh.

It comes in three shapes, all from the same code:

| | What it is | Where |
|---|---|---|
| **The Island** | A glass pill that shows your fresh credits. Hover to peek, open the meters, tap a layout to spotlight every use, step through them, preview a fresher pick and swap it. | Mac app under the menu bar, or [in the browser](https://dieginmachin.github.io/layout-usage-meter/island/?demo) |
| **The report** | Variety across your last sends, every layout with its share, a calendar of what went out, module counts, CSV and JSON export. | [In the browser](https://dieginmachin.github.io/layout-usage-meter/app/?demo) |
| **The command** | The same meter in a terminal or CI. Exits with code 1 when a layout crosses your line. | `npx github:dieginmachin/layout-usage-meter ./emails` |

Nothing is uploaded. HTML files are read in your browser or your terminal. Figma files are fetched straight from `api.figma.com` with your token. There is no server, no account and no tracking.

## Mac app

```sh
curl -fsSL https://raw.githubusercontent.com/dieginmachin/layout-usage-meter/main/mac/install.sh | sh
```

The script downloads the source, builds the app on your Mac with Swift (it installs Apple's Command Line Tools if they are missing) and puts **Layout Usage Meter.app** in Applications. Building locally means macOS opens it without a Gatekeeper warning. macOS 13 or newer.

- The pill sits under the menu bar and appears when Figma comes forward. **⌘⇧L** opens it from any app.
- The menu bar icon has *Watch a File…*, *Recount Now* and *Show in Every App* (off = only while Figma is in front).
- Tap the pill, paste a Figma file link and a [personal access token](https://help.figma.com/hc/en-us/articles/8085703771159) with the scope *File content: read*. The token goes in your Keychain.
- In Focus, *Open in Figma* moves Figma to that email's frame.

Prefer to build by hand: `./mac/build.sh --install`. There is also a zip on [Releases](https://github.com/dieginmachin/layout-usage-meter/releases); it is not notarized, so right-click the app and choose Open the first time.

## The Island, step by step

| State | How you get there | What it shows |
|---|---|---|
| **Rest** | Default | Ring + fresh credits + how many layouts are over |
| **Peek** | Hover the pill | What to rest, what is still fresh |
| **Open** | Click the pill, or ⌘⇧L | Every layout with its credit meter, by **Sections** or by whole **Emails**, and when each credit comes back |
| **Focus** | Tap any layout | The canvas dims and every use lights up. ← → step through them. Tap a fresher pick to preview it in place, **Apply swap** (↵), **Undo** for 7 s. **Done** (Esc) returns the camera and the list. **Stay here** keeps you on the email and leaves a *Back to where you were* chip (⌘[) |

Edge states: *Watch this file?* when nothing is paired, *Counting…* on the first read, a grey ring with the last count time when Figma cannot be reached, and *+1 Split back* when an old email leaves the window and returns a credit.

Swaps are a plan, kept in your browser. The Island never edits your Figma file.

## Credits, exactly

- A **section layout** (hero, split hero, product grid ×3, reviews…) gets **3 uses per 10 sends**. A whole **email template** gets **2**.
- Headers, footers, buttons and social rows are not counted: every send has them.
- Using a layout spends a credit. Credits come back as older emails roll out of the 10-send window.
- The report view uses a simpler rule you can tune: a layout used in at least *N%* of your last *K* sends (30% of 10 by default) is overused; one you own that is absent from them is resting.

## How a layout is read

**HTML** (`src/core/email.js`): a small zero-dependency parser builds the tree; the reader walks down through wrapper tables until rows stack, measures each row (text, images, columns, buttons, prices, social links, headline size) and names it. Hidden preheaders and tracking pixels are ignored. It reads table-based, MJML and hand-written emails.

**Figma** (`src/core/figma.js`): frames 320–900 wide and taller than wide are emails; their top-level layers are the modules. Layer names win (`Header`, `Hero`, `Product grid`, `Reviews`, `Footer`); unnamed layers are measured the same way as HTML rows.

**Dates** come from file or frame names (`2026-11-24-black-friday.html`), then the file's modified date, then the order added.

The read is a set of rules, so it can misname a block (a Feature you would call a Hero). It is consistent, so the same layout always gets the same fingerprint. If it misreads one of your emails, [open an issue](https://github.com/dieginmachin/layout-usage-meter/issues) with the HTML.

## Command line

```sh
npx github:dieginmachin/layout-usage-meter ./emails
npx github:dieginmachin/layout-usage-meter ./emails --window 12 --threshold 25 --csv layouts.csv
FIGMA_TOKEN=figd_… npx github:dieginmachin/layout-usage-meter --figma https://www.figma.com/design/FILEKEY/…
```

`--json <file|->`, `--csv <file>`, `--fail-on-overuse` (exit 1 for CI), `--no-color`. Node 18+.

## Run it yourself

```sh
git clone https://github.com/dieginmachin/layout-usage-meter.git
cd layout-usage-meter
npm start          # http://localhost:4173  (landing, /island/, /app/)
npm test           # parser, reader, credits, meter, Figma, CLI
```

No build step and no dependencies. Any static host works; this repo deploys to GitHub Pages as is.

```
src/core/    the engine: html.js parser · email.js reader · figma.js · classify.js · meter.js · credits.js
island/      the Island (web + the Mac app's UI)
app/         the report view
mac/         the Mac app: a SwiftUI-free AppKit shell around the Island (panel, glass, menu bar, ⌘⇧L, Keychain)
bin/lum.js   the command
samples/     28 sample emails for a made-up coffee brand
video/       the launch film, made with HyperFrames from the real Island UI
```

## Launch film

`media/launch.mp4`, 60 s. Built in `video/` with [HyperFrames](https://hyperframes.heygen.com): every screen in it is the Island's real DOM, captured from `island/island.js`. Voice: Kokoro (local, am_michael). Music: "Upbeat Piano Loop" by zPianodude, CC0, via Freesound. Sound effects: Pixabay Content License (see `video/assets/sfx/CREDITS.md`).

## License

MIT. The sample brand, products and reviews are invented.
