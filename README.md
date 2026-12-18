# Crochet Studio

Design a plush in ChatGPT and keep Crochet Studio open beside it. The Mac app shows saved previews, versions and printable instructions, even after the chat ends.

## Using the Mac app

1. Unzip **Crochet Studio.zip** and move **Crochet Studio.app** to Applications. Drag the app to the Dock to keep it handy. This build requires Apple silicon, macOS 14 or later and Google Chrome for new layouts and PDFs. It includes Node and is locally signed, without Apple notarization.
2. Open the app. For a new setup, choose **Crochet Studio → Connect ChatGPT… → Copy Command**. In a ChatGPT client that supports local MCP, add a stdio server named `crochet-studio`, paste the command and leave arguments empty. If the development server is already configured on this Mac, keep it and restart the client to refresh the tools.
3. Start a chat and try “Use Crochet Studio to preview a round blue plush with a cream belly and two raised arms in Parfait Plush.” The status bar appears when the preview tool starts work. It shows the current piece while rendering. ChatGPT's thinking time, generated illustrations and approval waits are outside this indicator. Wait for the new version before reviewing it.
4. The sidebar lists plushes. Hide or show it with the button beside the design title. **Pieces** lets you choose a single part of the current plush. **Whole plush** restores the assembly. Separate one-piece saves are under **Standalone patterns**.
5. Drag to rotate, use **−** or **+** to zoom and click the percentage to reset the view. Choose **Compare** and click an older thumbnail to compare it with the selection. Choose **Done comparing** before changing which version to edit.
6. **Pattern** shows the selected piece's rounds and assembly notes or the whole design's instructions. **Export PDF** or **Full PDF** opens the complete version in the default PDF viewer. Check provisional attachments and draft details before crocheting.

### Yarn and printed patterns

New designs use **Premier Parfait Plush 2186** with a **5.5 mm hook**. Open the yarn bar to see the 35 solid shades from [Premier's catalog](https://www.premieryarns.com/products/parfplush). The catalog is local. Its shade numbers identify the yarn, screen colors are approximations and availability in stores can change. Felt and embroidery floss can use additional colors. Older revisions keep their original materials. When adapting them, supply the rounds with Parfait Plush shades in a new revision.

Premier's label gauge uses a 9 mm hook. Studio labels that as a reference. When designing for a specific size you can give an explicit target gauge in the assembly guide. To use measured dimensions instead, tell ChatGPT the number of single crochets and rows you count across 4 inches with your 5.5 mm hook. This overrides the target for that preview. Stuffing, fabric stretch and seam placement can affect the result.

**Export PDF** and the MCP tool `export_pattern` use the same saved rounds, placement instructions and geometry. The booklet groups identical rounds, preserves timed notes and counts, and includes views for assembly. For felt parts, the optional assembly guide accepts shape, quantity, width in stitches and height in rounds. Check the one-inch square when printing at 100%. Without a measured or target gauge, use those diagrams as proportions only.

### Return to an older version

Select its thumbnail, then choose **Continue in ChatGPT**. For a fresh iteration, **New chat with this version** opens a draft prompt with the exact revision ID and optional piece. Add a change such as “Raise just this arm and keep everything else the same” and send it. The agent uses `get_selection` with that ID and saves the preview with the original as its parent. This still works if the current selection changes before you send the prompt.

To keep the original discussion handy, open it in ChatGPT desktop and press **⌘⌥L**. Under **Link an existing chat**, paste the local deep link and choose **Link chat**. The link is saved locally for the project across versions. **Copy prompt & open linked chat** puts the version prompt on the clipboard for you to paste. **Unlink** removes only the local shortcut. ChatGPT's [desktop commands](https://learn.chatgpt.com/docs/app/commands) cover the supported links.

Closing the window or quitting stops the workspace. ChatGPT runs its MCP server separately and can still save previews while the window is closed. **Open in Browser** works on the same Mac while the app is running. Each Mac has its own library. The ZIP contains no personal designs and there is no phone sync.

## Building and testing

From a checkout with the submodule initialized, use Node 24, npm, Chrome and the macOS command line developer tools for the Mac build.

```sh
git submodule update --init
cd studio
npm ci
npm test
npm run test:workspace
npm run workspace
```

Open the printed loopback URL for browser development. Stop with Ctrl+C. Run `npm run build:mac` in `studio` to produce the app and ZIP in `studio/build`. The build verifies the pinned Node download and bundles the checked-out CrochetPARADE commit with its license. Quit the app before replacing it in Applications. Keep its path unchanged when a local MCP connection points into the bundle.

New projects have distinct IDs. Earlier revisions are grouped by parent links, then matching title, kind and piece. Older independent saves with identical names can appear together. The workspace reads saved stitch coordinates directly, and the local server streams library changes to the Angular view.

## Local stitch-pattern plugin

ChatGPT supplies a complete stitch pattern. Crochet Studio checks its ordered operations, computes a CrochetPARADE layout, and saves a revision before showing it. Use `export_pattern` with a preview's revision ID to print its instructions and reference view.

With Node.js and Google Chrome installed on the Mac, run:

```sh
git submodule update --init
cd studio
npm ci
npm test
codex mcp add crochet-studio -- "$(command -v node)" "$PWD/server.js"
```

Start a fresh local ChatGPT conversation and ask it to use Crochet Studio. Use `preview_pattern` for one piece. For a whole plush, `preview_assembly` accepts ordered stitch patterns or saved piece IDs, repeated placements, sewing directions, and optional surface marks. Use `get_assembly` to reopen a revision and `export_pattern` to print it. The CLI uses the same compiler and revision store:

```sh
node cli.js validate fixtures/psyduck-body.json
node cli.js preview fixtures/psyduck-body.json
node cli.js export <revision-id>
```

The first implementation supports one top-down magic-ring piece worked in continuous rounds of US single crochet, increases, and decreases. The pattern carries ordered repeat groups, yarn changes within a round, expected counts, timed instructions, attribution and finishing. Front-loop instructions are preserved in print; the renderer approximates their geometry. Optional gauge estimates the dimensions of the piece. Multi-piece placement and surface marks are schematic. Oval chain foundations, simulated seam tension, and finished-plush calibration are future work.

Revisions and their PDFs live in the user's Library/Application Support/Crochet Studio/revisions folder. Set CROCHET_STUDIO_LIBRARY to choose another directory. The bundled example covers the supplied head/body excerpt only.
