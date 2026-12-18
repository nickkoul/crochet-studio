const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => a.map(x => x / Math.hypot(...a));
const minus = (a,b) => a.map((x,i) => x-b[i]);

export function orient(graph, rounds, stitchColors) {
  const points = graph.objects.map(node => ({
    xyz: node.pos.split(",").map(Number), index:Number(node.name.split("|")[0].split(",")[1]), round: Number(node.name.split(",")[0])
  })).filter(p => p.round > 0);
  for (const [i, round] of rounds.entries()) {
    if (points.filter(p => p.round === i+1).length !== round.stitches)
      throw new Error(`Renderer stitch count disagrees with round ${i+1}.`);
  }
  const center = list => [0,1,2].map(i => list.reduce((n,p) => n+p.xyz[i],0)/list.length);
  const top = center(points.filter(p => p.round === 1));
  const bottom = center(points.filter(p => p.round === rounds.length));
  const origin = top.map((x,i) => (x+bottom[i])/2);
  const up = unit(minus(top,bottom));
  const right = unit(cross(up, Math.abs(up[0]) < 0.8 ? [1,0,0] : [0,1,0]));
  const front = cross(right,up);
  return points.map(p => {
    const local = minus(p.xyz,origin);
    return { x: dot(local,right), y: dot(local,up), z: dot(local,front), color: stitchColors[p.round-1][p.index] };
  });
}
