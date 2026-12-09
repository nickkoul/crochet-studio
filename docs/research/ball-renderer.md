# One ball pattern for the preview and written rounds

For the first trial, store one ordered list of rounds per revision. Generate US crochet instructions and a CrochetPARADE program from that list. CrochetPARADE supplies the 3D stitch layout, and CrochetBench supplies a precedent for capturing its canvas as a PNG. This leaves Crochet Studio responsible for a small pattern vocabulary, count validation and two formatters. [CrochetPARADE capabilities](https://github.com/stassev/CrochetPARADE/blob/main/capabilities.md) · [CrochetBench screenshot guide](https://github.com/Peiyu-Georgia-Li/crochetBench/blob/main/QUICKSTART_SCREENSHOT.md)

## What existing tools establish

| Option | Evidence | Implication for the trial |
| --- | --- | --- |
| CrochetPARADE | The author documents a single-crochet sphere generator with optional scattered increases and decreases, a yarn-color toggle, and 3D model export. The layout can appear inside out depending on the initial seed. [Capabilities §§2.5, 4.2, 4.6, 5.2](https://github.com/stassev/CrochetPARADE/blob/main/capabilities.md) | Use the generator as a reference. Feed the renderer the exact rounds from the current revision and enable yarn colors before capturing. |
| Knotly | Its guide shows a rendered ball. Its pattern language supports rounds, shaping and persistent yarn-color commands. [Ball example](https://www.knotly.com/docs/about) · [Language reference](https://www.knotly.com/docs/dsl/language-reference) | A crocheter can paste an equivalent pattern into the editor to compare previews. The reviewed docs establish a browser workflow. |
| CrochetBench | Task D uses CrochetPARADE for validation and rendering. It measures execution success and rendered-image similarity, and publishes a Playwright screenshot workflow. [Task D and metrics](https://github.com/Peiyu-Georgia-Li/crochetBench#task-d-instruction-to-dsl-translation) | Reuse the capture approach. Those metrics do not measure a finished ball. |

## Smallest pattern contract

- Start in a magic ring and work in a continuous spiral. Record each round's ordered operations, repeat counts and optional yarn change before its first stitch. Preserve repeat order because shaping positions depend on it.
- After the ring, a single crochet consumes one previous stitch and produces one stitch, an increase consumes one and produces two, and a decrease consumes two and produces one. Expand the repeats, verify that each round consumes its entire predecessor and derive the new count. Greer and Mould describe the corresponding stitch connections in Fig. 5. [Modeling crochet patterns](https://diglib.eg.org/server/api/core/bitstreams/4d4b9306-b5a6-44ee-a4da-1199ccf5aaf6/content#page=4)
- For example, after a 12-stitch round, a round with yarn red and six repeats of single crochet followed by increase consumes 12 and produces 18. Print “Change to red. (Sc, inc) 6 times (18 sts).” Emit the same color and operation order for the 3D view. A revision changing red to blue should change both outputs and preserve the count. Include stuffing and closure instructions in the written ball pattern.

## What would demonstrate accuracy

A published physical comparison illustrates the limit of a successful render. Greer and Mould produced a rounded raindrop whose preview was shorter than its crocheted counterpart. Their layout assumed uniform edge lengths and the physical stitches were taller than they were wide. [Physical comparison, Fig. 6](https://diglib.eg.org/server/api/core/bitstreams/4d4b9306-b5a6-44ee-a4da-1199ccf5aaf6/content#page=5)

For this trial, check the same revision's counts, visible color transition and change in silhouette after adding a plain middle round. Then crochet the revised ball and compare its height, widest circumference and stripe position with the preview. Record the yarn, hook and stuffing used. Physical agreement and automated capture on the crocheter's Mac remain to be tested.
