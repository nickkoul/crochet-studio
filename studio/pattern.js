import { z } from "zod";
import { shade, supplies, colorFor } from "./yarn.js";

const label = z.string().trim().min(1).max(180);
const operation = z.strictObject({
  stitch: z.enum(["sc", "inc", "dec"]),
  count: z.int().min(1).max(96),
  yarn: shade.optional().describe("Switch to this named Parfait Plush shade before the operation.")
});
export const patternSchema = z.strictObject({
  title: label, attribution: label.optional(), materials: supplies,
  yarns: z.array(z.strictObject({ name: shade, hex: z.string().optional().describe("Optional legacy value. The catalog swatch takes precedence.") })).min(1).max(16),
  piece: label.describe("One continuous piece worked top down. Give it a descriptive name."),
  rounds: z.array(z.strictObject({
    groups: z.array(z.strictObject({ times: z.int().min(1).max(96), ops: z.array(operation).min(1).max(32) })).min(1).max(64),
    stitches: z.int().min(1).max(96).describe("Expected output stitch count."),
    loop: z.enum(["both", "front"]).default("both"),
    after: z.string().max(1000).optional().describe("Timed finishing instruction after this round.")
  })).min(2).max(64),
  finish: z.string().min(1).max(2000)
});
export const gaugeSchema = z.strictObject({ measured: z.literal(true), stitchesPer4in: z.number().min(3).max(60), roundsPer4in: z.number().min(3).max(60) }).describe("Omit for the Studio reference swatch. Override only with a measured Parfait Plush swatch using a 5.5 mm hook.");

export function compile(input) {
  const pattern=patternSchema.parse(input);
  pattern.yarns=pattern.yarns.map(({name})=>({name,hex:colorFor(name).hex}));
  const colors=new Map(pattern.yarns.map(y=>[y.name,y.hex]));
  if(colors.size!==pattern.yarns.length) throw new Error("Give each yarn a unique name.");
  let yarn=pattern.yarns[0].name, previous=0, total=0;
  const program=["ring"], lines=[], stitchColors=[], warnings=new Set();
  for(const [i,round] of pattern.rounds.entries()){
    let used=0,made=0;
    const tokens=[], groups=[], roundColors=[];
    const where=`${pattern.piece}, R${i+1}`;
    for(const [j,group] of round.groups.entries()){
      const phrases=group.ops.map(op=>(op.yarn?`with ${op.yarn}, `:"")+`${op.count} ${op.stitch}`);
      groups.push(group.times===1?phrases.join(", "):`(${phrases.join(", ")}) × ${group.times}`);
      for(let rep=0;rep<group.times;rep++) for(const op of group.ops){
        if(i===0 && op.stitch!=="sc") throw new Error(where+": use single crochet into the magic ring.");
        yarn=op.yarn??yarn;
        if(!colors.has(yarn)) throw new Error(`${where}, group ${j+1}: unknown yarn "${yarn}".`);
        const consumed=op.count*(op.stitch==="dec"?2:1);
        used+=consumed;
        made+=op.count*(op.stitch==="inc"?2:1);
        if(made>96 || (i>0 && used>previous)) throw new Error(`${where}, group ${j+1}: exceeds the available stitches or round size.`);
        roundColors.push(...Array(op.count*(op.stitch==="inc"?2:1)).fill(colors.get(yarn)));
        if(i===0) {
          for(let k=0;k<op.count;k++) tokens.push(tokens.some(t=>t==="sc")?"sc@[@]":"sc");
        } else {
          tokens.push(op.count+({inc:"sc2inc",dec:"sc2tog",sc:"sc"})[op.stitch]);
        }
      }
    }
    if(i && used!==previous) throw new Error(`${where}: consumes ${used} of ${previous} previous stitches.`);
    if(made!==round.stitches) throw new Error(`${where}: produces ${made} stitches; expected ${round.stitches}.`);
    if(round.loop==="front") warnings.add("Front-loop placement is written in the pattern; its ridge is approximated in the preview.");
    if(round.after || pattern.finish) warnings.add("Stuffing, embroidery and finishing instructions are written; their physical effects are not simulated.");
    program.push(tokens.join(","));
    stitchColors.push(roundColors);
    lines.push(`R${i+1}. ${round.loop==="front"?"FLO: ":""}${groups.join(", ")}${i===0?" in a magic ring":""} (${made} sts)`);
    if(round.after) lines.push(round.after);
    previous=made;
    total+=made;
    if(total>1200) throw new Error(where+": this layout supports up to 1200 stitches per piece.");
  }
  return {pattern,stitchColors,program:program.join("\n"),lines,warnings:[...warnings]};
}
