<div align="center">
  <img src="studio/workspace/simply-unwound.png" width="92" alt="Simply Unwound">
  <h1>Crochet Studio</h1>
  <p><strong>Design a plush in ChatGPT. Turn it around on your Mac. Print the version you love.</strong></p>
  <p>
    <a href="https://github.com/nickkoul/crochet-studio/releases/latest/download/Crochet-Studio-macOS-arm64.zip"><strong>Download for Mac</strong></a> ·
    <a href="#install-on-a-mac">Installation</a> ·
    <a href="https://github.com/nickkoul/crochet-studio/releases/latest/download/Crochet-Studio-demo.mp4">34-second video</a> ·
    <a href="docs/demo/pip.pdf">Sample pattern</a>
  </p>
</div>

Would this penguin look better in teal, with one flipper raised? Try both versions before you pick up a hook. Crochet Studio builds a 3D preview from the stitch instructions and keeps each version on your Mac. You can come back weeks later, change one piece and print the matching pattern.

<a href="https://github.com/nickkoul/crochet-studio/releases/latest/download/Crochet-Studio-demo.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo/pip.png">
    <img src="docs/demo/pip.gif" width="100%" alt="Two versions of Pip rotating together in Crochet Studio. The navy penguin has both flippers down. The teal one is waving.">
  </picture>
</a>

[Download the captioned walkthrough (MP4, 1.7 MB)](https://github.com/nickkoul/crochet-studio/releases/latest/download/Crochet-Studio-demo.mp4) · [Open the four-page pattern (PDF)](docs/demo/pip.pdf)

## Install on a Mac

You'll need an **Apple silicon Mac** (M1 or newer) running **macOS 14 Sonoma or later**, [Google Chrome](https://www.google.com/chrome/) in Applications for rendering and PDFs, and the [ChatGPT desktop app](https://chatgpt.com/download/) with local MCP support. Check for **Settings → MCP servers** in ChatGPT. The Mac download includes its own runtime. No Terminal setup or separate API key is needed.

1. **[Download Crochet Studio for Mac](https://github.com/nickkoul/crochet-studio/releases/latest/download/Crochet-Studio-macOS-arm64.zip)**. Open the ZIP in Downloads if Safari hasn't unpacked it. Drag **Crochet Studio** into **Applications** before opening it. You can also drag it from Applications to the Dock.
2. **Open Crochet Studio.** This early build is locally signed and hasn't been notarized by Apple. If macOS says it can't verify the developer, close the alert. Only if you trust the download, follow [Apple's instructions](https://support.apple.com/en-us/102445) under **System Settings → Privacy & Security → Open Anyway**.
3. **Copy the connection command.** In the Mac menu bar choose **Crochet Studio → Connect ChatGPT… → Copy Command**.
4. **Connect ChatGPT once.** Open [ChatGPT → Settings → MCP servers → Add server](https://learn.chatgpt.com/docs/extend/mcp). Use the settings below, then choose **Save** and **Restart**.

   | Setting | What to enter |
   | --- | --- |
   | Name | `crochet-studio` |
   | Type | STDIO (local) |
   | Command | Paste with **⌘V**. Keep the entire path in this field, including spaces. |
   | Arguments and environment variables | Leave blank |

5. **Make a first preview.** Keep both windows open. Start a new local conversation with access to `crochet-studio` (try Work or Codex mode if the tools are missing in Chat). Paste the first request below. Review any tool prompts from ChatGPT. Look for a progress bar in Studio, then **Version 1** beside the plush.

## Example conversation

These sample messages describe the two saved designs in the video. The walkthrough shows the real Studio workspace with example prompts in captions. Your design may come out a little differently.

> **You**<br>
> Use Crochet Studio to preview a round navy penguin named Pip. Give it a cream felt belly and face, two flippers, little yellow feet and an embroidered orange beak. Show me the whole plush.
>
> **ChatGPT**<br>
> I've saved Pip as version 1. The body and both flippers use Navy, and the feet use Summer Squash. The body is 36 stitches around at its widest.
>
> **You**<br>
> Try Teal instead of Navy. Raise the flipper on my left so Pip is waving. Keep the first version too.
>
> **ChatGPT**<br>
> Version 2 is ready. The flipper uses the same seven rounds. The sewing instructions now angle it upward and tack it to round 6. Choose **Compare** to see both poses.
>
> **You**<br>
> I like the wave. Export version 2 as a printable Crochet Studio pattern.

[![Pip’s pattern cover, round-by-round instructions and assembly views](docs/demo/booklet.png)](docs/demo/pip.pdf)

[**Pip the penguin · Version 2 · PDF**](docs/demo/pip.pdf) includes all five pieces, 576 stitches, stuffing notes, three assembly views and a felt sizing guide. Studio checked the stitch counts. This sample hasn't been test-crocheted.

## Working on a design

- **Try a variation.** Start with a description, a reference photo or a pattern in ChatGPT. Ask for a whole-plush preview. The progress bar covers Studio's rendering work. Wait for a new version before reviewing changes.
- **Check the shape.** Drag sideways to turn, down to see the top or up to see the underside. **Rotate** and **Tilt** each cover a full 360°. **Compare** moves both versions together. Use **−** and **+** to zoom. Double-click the preview or click the percentage to return to the front at 100%.
- **Check one part.** Choose **Pieces**, pick a flipper or foot, then open **Pattern** for its rounds. **Whole plush** restores the assembly. **Export PDF** and **Full PDF** both print the complete selected version.
- **Come back later.** Select a thumbnail and choose **Continue in ChatGPT → New chat with this version**. Add your change to the prepared prompt and send it. The original stays in your library.

<details>
<summary><strong>Reopen the original conversation</strong></summary>

In ChatGPT desktop, open the thread and press **⌘⌥L** to copy its [deep link](https://learn.chatgpt.com/docs/app/commands). In Studio choose **Continue in ChatGPT → Link an existing chat to this plush**, paste the link and select **Link chat**. Later, **Copy prompt & open linked chat** opens that conversation. Paste the prompt to identify the exact version and piece. **Unlink** removes the local shortcut.

</details>

<details>
<summary><strong>Yarn, size estimates and print accuracy</strong></summary>

New projects use **Premier Parfait Plush 2186** and a **5.5 mm hook**. Open the yarn bar for 35 solid shades from [Premier's catalog](https://www.premieryarns.com/products/parfplush). Shop by shade number. Screen colors are approximate and the palette doesn't track stock. Felt and embroidery floss can use other colors. Older versions retain their original materials.

Studio starts with a measured **13 single crochets across × 12 rows high in 4 × 4 inches** using Parfait Plush and a 5.5 mm hook. For example, Pip's 36-stitch body should measure about 11.1 inches around before stuffing. If your tension differs, tell ChatGPT your own stitch and row counts over 4 inches. A custom measurement takes priority over a requested target gauge, which takes priority over the default.

Older versions keep their saved estimates. To update a version marked **9 mm reference**, select it, choose **Continue in ChatGPT** and ask “Keep the same rounds and placement. Save a new version using Studio's default swatch.”

The preview approximates seams, front-loop shaping, stuffing and surface details. Pin pieces before sewing. Check provisional instructions on rough drafts. Print full-size felt templates at 100% and verify the one-inch square. Use reduced diagrams and older label-based diagrams as proportions only.

</details>

<details>
<summary><strong>Troubleshooting, updates and local storage</strong></summary>

**No preview?** In ChatGPT, check that `crochet-studio` is enabled in MCP servers. Restart ChatGPT and start a new local conversation. Ask it to “Call Crochet Studio's preview_assembly and save the whole plush.” A generated illustration or a stitch-count check alone won't create a version. If rendering or PDF export fails, check that Chrome is installed in Applications.

**Updating?** Quit Studio, replace the app in the same location with the [latest release](https://github.com/nickkoul/crochet-studio/releases/latest) and restart ChatGPT. If you moved the app, copy the command again and update the existing server. Keep only one `crochet-studio` entry.

**Where are my projects?** In Finder press **⇧⌘G** and paste `~/Library/Application Support/Crochet Studio/revisions`. Back up this folder to keep your designs and PDFs. A fresh install starts with an empty library. Each Mac has its own projects, without phone sync. ChatGPT handles the conversation and receives tool results.

The sidebar button beside the title toggles projects. Individual piece projects appear under **Standalone patterns**. **Open in Browser** works on the same Mac while Studio is open. Closing the window stops the workspace. ChatGPT can still run the local tools and save new designs.

</details>

## For developers

The Mac app hosts an Angular workspace in WebKit. ChatGPT calls a local [MCP server](studio/server.js) to validate ordered rounds, compute stitch layouts with [CrochetPARADE](https://github.com/stassev/CrochetPARADE), and save revisions. The workspace and PDF exporter read the same saved design.

<details>
<summary><strong>Build, test and package</strong></summary>

Use Node 24, npm and Google Chrome. For the Mac build, install the Xcode command line tools on Apple silicon.

```sh
git clone --recurse-submodules https://github.com/nickkoul/crochet-studio.git
cd crochet-studio/studio
npm ci
npm test
npm run test:workspace
npm run workspace
```

For an existing checkout run `git submodule update --init` first. Open the printed loopback URL. Stop the server with Ctrl+C. In `studio`, run `npm run build:mac` to produce the app and ZIP under `studio/build/`. The build verifies the pinned Node archive and bundles the pinned CrochetPARADE source and its [GPLv3 license](https://github.com/stassev/CrochetPARADE/blob/06e987b13ccfc94cfdfcebc1fe4664d37d2c6687/LICENSE).

</details>

<details>
<summary><strong>MCP tools and CLI</strong></summary>

To use the source checkout as the local server, run this in `studio` with the Codex CLI installed. Skip this if you're using the packaged server.

```sh
codex mcp add crochet-studio -- "$(command -v node)" "$PWD/server.js"
```

| Tool | Purpose |
| --- | --- |
| `get_yarn` | Read the yarn profile and shade numbers |
| `validate_pattern` | Check stitch counts without saving |
| `preview_pattern` | Save a standalone piece |
| `preview_assembly` | Save a whole plush, including repeated parts, placement and finishing details |
| `get_selection` / `get_assembly` | Reopen a version and use it as the parent for further edits |
| `export_pattern` | Generate the booklet for a saved revision |

The [CLI](studio/cli.js) uses the same compiler and store. Set `CROCHET_STUDIO_LIBRARY` to isolate development data. The fixture covers just the head and body of one design.

```sh
node cli.js validate fixtures/psyduck-body.json
revision=$(node cli.js preview fixtures/psyduck-body.json)
node cli.js export "$revision"
```

Patterns support top-down magic rings, continuous rounds of US single crochet, increases, decreases, repeat groups, color changes within rounds, timed notes and finishing. Oval chain foundations and physical seam simulation are outside the current model.

</details>

To publish a Mac release, update the app and MCP version together, review [the release notes](docs/release.md), then push a matching `vX.Y.Z` tag from tested `main`. The [release workflow](.github/workflows/release.yml) tests the packaged tools and publishes the app, demo, PDF and SHA-256 checksums.
