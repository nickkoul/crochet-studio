// Can a crocheter choose a revision when one set of rounds drives both outputs?
export const colors = { red: "#c53f42", white: "#eeeae1", black: "#292526", blue: "#36728d", yellow: "#e5b846", green: "#538266", pink: "#cf829c" };

export function compile(rounds, button) {
  const instructions = [];
  const program = ["ring"];
  if (rounds[0].stitches !== 6 || rounds.at(-1).stitches !== 6)
    throw new Error("Start and finish with 6 stitches.");
  for (const [i, { color, stitches }] of rounds.entries()) {
    program.push("COLOR:" + colors[color]);
    let written = "6 sc in a magic ring";
    let dsl = "sc6inc";
    if (i > 0) {
      const previous = rounds[i - 1].stitches;
      const delta = stitches - previous;
      const changes = Math.abs(delta);
      if (delta === 0) {
        written = "Sc in every stitch";
        dsl = stitches + "sc";
      } else {
        // One increase consumes one stitch. One decrease consumes two.
        const plain = previous - changes * (delta > 0 ? 1 : 2);
        if (plain < 0 || plain % changes !== 0)
          throw new Error(`Round ${i + 1}: cannot evenly distribute ${changes} shaping stitches across ${previous}. Use multiples of six and change by six per shaping round.`);
        const group = plain / changes;
        const operation = delta > 0 ? "inc" : "dec";
        written = group ? `(${group} sc, ${operation}) × ${changes}` : `${operation} × ${changes}`;
        const token = delta > 0 ? "sc2inc" : "sc2tog";
        dsl = group ? `${changes}*[${group}sc,${token}]` : `${changes}${token}`;
      }
    }
    instructions.push(`R${i + 1} · ${color} · ${written} (${stitches} sts)`);
    program.push(dsl);
  }
  const setup = "Use equal-weight yarn in the listed colors, a hook that makes a tight fabric, stuffing, a stitch marker, and a yarn needle. Work top down in a continuous spiral using US terms. Mark each round’s first stitch. An increase is 2 sc in one stitch. A decrease is sc2tog. Change color on the final pull-through before the new color.";
  const finish = "Stuff before the opening gets too small. After the last round, cut the yarn, draw the tail through the front loops of the last 6 stitches and pull closed. Weave in the ends." + (button ? " For the front button, work 6 white sc into a separate magic ring. Join black and work 2 sc in each stitch (12 sts). Fasten off and sew the disk centered over the band." : "");
  return { program: program.join("\n"), instructions, setup, finish };
}
