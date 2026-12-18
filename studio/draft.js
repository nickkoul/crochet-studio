import { z } from "zod";
import { shade,colorFor } from "./yarn.js";

// A draft shorthand expands to ordinary rounds before validation and layout.
export const roughPiece = z.strictObject({
  shape: z.enum(["rounded", "open", "disc"]),
  yarn: shade,
  hex: z.string().optional().describe("Ignored. Studio uses the Parfait Plush swatch."),
  widest: z.number().int().min(6).max(48).multipleOf(6).describe("Stitches around the widest round."),
  plainRounds: z.number().int().min(0).max(12).optional().describe("Straight rounds after shaping, for rounded or open pieces.")
});

export function draftPattern(name, spec) {
  const steps = spec.widest / 6;
  const counts = Array.from({length:steps}, (_,i) => (i+1)*6);
  if (spec.shape !== "disc") {
    const plain = spec.plainRounds ?? Math.max(1, Math.round(steps/2));
    const decreases = counts.slice(0,-1).reverse();
    counts.push(...Array(plain).fill(spec.widest));
    if (spec.shape === "rounded") counts.push(...decreases);
  } else if (spec.plainRounds) {
    throw new Error(name + ": choose open or rounded to add straight rounds to a disc.");
  }
  const rounds = counts.map((stitches,i) => {
    const previous = counts[i-1];
    if (!previous || stitches === previous)
      return {stitches,groups:[{times:1,ops:[{stitch:"sc",count:stitches}]}]};
    const increase = stitches > previous;
    const plain = previous/6 - (increase ? 1 : 2);
    const ops = plain ? [{stitch:"sc",count:plain}] : [];
    ops.push({stitch:increase?"inc":"dec",count:1});
    return {stitches,groups:[{times:6,ops}]};
  });
  if(rounds.length < 2) throw new Error(name + ": use at least two rounds for a preview.");
  return {title:name,piece:name,materials:"Stitch marker, yarn needle and stuffing as needed.",yarns:[{name:spec.yarn,hex:colorFor(spec.yarn)?.hex??spec.hex}],rounds,
    finish:spec.shape==="rounded"?"Stuff before the opening narrows. Draw the tail through the last six front loops to close.":"Fasten off and leave a sewing tail."};
}
