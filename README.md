# crochet-studio
Interactive Crochet Studio to work with an AI agent and iterate on Crochet patterns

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
