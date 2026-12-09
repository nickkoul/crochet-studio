import { colors } from "./pattern.js";
const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => a.map(x => x / Math.hypot(...a));
const minus = (a,b) => a.map((x,i) => x-b[i]);

export function orient(graph, rounds) {
  const points = graph.objects.map(node => ({
    xyz: node.pos.split(",").map(Number), round: Number(node.name.split(",")[0])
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
    return { x: dot(local,right), y: dot(local,up), z: dot(local,front), color: rounds[p.round-1].color };
  });
}

export function draw(stitches, angle, button) {
  const yaw = angle*Math.PI/180;
  const points = stitches.map(p => ({ x:p.x*Math.cos(yaw)-p.z*Math.sin(yaw), y:p.y,
    depth:p.x*Math.sin(yaw)+p.z*Math.cos(yaw), color:p.color })).sort((a,b) => a.depth-b.depth);
  const radius = Math.max(...stitches.map(p => Math.hypot(p.x,p.z)));
  const scale = 96 / Math.max(radius,...points.map(p=>Math.abs(p.y)),1);
  const shapes = points.map(p => {
    const x=130+p.x*scale, y=115-p.y*scale, width=scale*0.72;
    const shade=(0.08+0.18*(1-p.depth/radius)).toFixed(2);
    return `<g transform="translate(${x} ${y})"><ellipse rx="${width}" ry="${width*0.9}" fill="${colors[p.color]}" stroke="#333" stroke-opacity=".28" stroke-width=".8"/><ellipse rx="${width}" ry="${width*0.9}" opacity="${shade}"/><path d="M${-width*.65},${-width*.3} Q0,${width*.62} ${width*.56},${-width*.45}" fill="none" stroke="white" stroke-opacity=".28" stroke-width="1.5"/></g>`;
  });
  if (button && Math.cos(yaw)>0) {
    const band = stitches.filter(p => p.color==="black");
    const y = band.length ? band.reduce((n,p)=>n+p.y,0)/band.length : 0;
    shapes.push(`<ellipse cx="${130-radius*scale*Math.sin(yaw)}" cy="${115-y*scale}" rx="${1.65*scale*Math.cos(yaw)}" ry="${1.65*scale}" fill="#eeeae1" stroke="#292526" stroke-width="${scale*.45}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 230" width="260" height="230" role="img" aria-label="Stitch layout of the ball">${shapes.join("")}</svg>`;
}
