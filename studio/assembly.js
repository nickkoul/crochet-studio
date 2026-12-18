import {z} from "zod";
import {draftPattern,roughPiece} from "./draft.js";
import {patternSchema,gaugeSchema} from "./pattern.js";
import {save,load,renderPiece,measure} from "./revisions.js";
import {colorFor,yarnSettings} from "./yarn.js";

// The desktop MCP client drops an entire tool if a tuple emits an array
// of schemas in "items". Homogeneous fixed-length arrays keep the same wire format.
const number=z.number().finite(), xyz=z.array(number).length(3);
const label=z.string().trim().min(1).max(180);
const mark=z.strictObject({
  shape:z.enum(["oval","spiral","line"]),color:z.string().regex(/^#[0-9a-f]{6}$/i).describe("Felt or floss detail. For yarn embroidery use a Parfait Plush catalog swatch."),
  center:z.array(number.min(-1).max(1)).length(2),
  size:z.array(number.min(.02).max(2)).length(2).describe("Width and height in fractions of the placed piece's front-view width and height."),
  angle:number.default(0),turns:number.min(.5).max(6).default(2.5),
  instruction:label.describe("How to crochet, embroider or apply this visible detail.")
});
export const designSchema=z.strictObject({
  guide:z.strictObject({
    summary:z.string().min(1).max(260).describe("One short construction overview for the cover."),
    skill:z.enum(["Beginner","Easy","Intermediate","Advanced"]),
    targetGauge:gaugeSchema.omit({measured:true}).optional().describe("Optional design target for a requested size, never the user's measured gauge. Omit unless a target is known."),
    templates:z.array(z.strictObject({
      name:label,shape:z.enum(["oval","leaf","triangle","shield","rectangle"]),
      color:z.string().regex(/^#[0-9a-f]{6}$/i),count:z.int().min(1).max(64),
      stitches:number.positive().max(96),rounds:number.positive().max(96),
      mirror:z.boolean().optional(),chevrons:z.int().min(1).max(6).optional()
    })).max(16).optional().describe("Felt cutouts measured across the actual piece in stitches and rounds. Only include known dimensions.")
  }).optional(),
  title:label, draft:z.boolean().optional().describe("Provisional whole-plush revision."), pieces:z.array(z.strictObject({key:label,source:z.union([z.uuid(),z.strictObject({rough:roughPiece}),patternSchema])})).min(1).max(16),
  placements:z.array(z.strictObject({
    piece:label, name:label,center:xyz.describe("x right, y up, z forward. Coordinates in units of the first piece's half-width. Its center is the origin."),
    rotation:xyz.default([0,0,0]).describe("Euler degrees about X, then Y, then Z. Each piece starts with its magic ring at the top."),
    drapeOn:z.string().max(180).optional().describe("For a flat sewn appliqué: follow the front surface of this earlier named placement."),
    join:z.string().min(1).max(700).optional().describe("Written attachment location and orientation, or identify the foundation piece."),
    marks:z.array(mark).max(8).default([])
  })).min(1).max(32)
});

function extents(points){
  return ["x","y","z"].map(k=>{
    let lo=Infinity,hi=-Infinity;
    for(const p of points){lo=Math.min(lo,p[k]);hi=Math.max(hi,p[k]);}
    return {center:(lo+hi)/2,half:(hi-lo)/2};
  });
}
function rotated(points,angles){
  const [cx,cy,cz]=angles.map(a=>Math.cos(a*Math.PI/180)),[sx,sy,sz]=angles.map(a=>Math.sin(a*Math.PI/180));
  const bounds=extents(points);
  return points.map(p=>{
    const [x,y,z]=["x","y","z"].map((k,i)=>p[k]-bounds[i].center);
    const yy=y*cx-z*sx,zz=y*sx+z*cx,xx=x*cy+zz*sy;
    return {...p,x:xx*cz-yy*sz,y:xx*sz+yy*cz,z:-x*sy+zz*cy};
  });
}

// Finishing marks follow the visible front of their own piece before placement.
function applique(points,m,layer){
  const [bx,by]=extents(points);
  const rx=m.size[0]*bx.half,ry=m.size[1]*by.half;
  const a=m.angle*Math.PI/180, out=[];
  const add=(u,v,size)=>{
    const x=bx.center+bx.half*m.center[0]+u*Math.cos(a)-v*Math.sin(a);
    const y=by.center+by.half*m.center[1]+u*Math.sin(a)+v*Math.cos(a);
    let front=-Infinity;
    // Smooth over the gaps between stitches. Keep all eight layers close
    // enough to the fabric that the last detail still touches it in profile.
    for(const p of points){
      const d=(x-p.x)**2+(y-p.y)**2;
      if(d<1.25) front=Math.max(front,p.z+Math.sqrt(1.25-d));
    }
    if(Number.isFinite(front))out.push({x,y,z:front-.64+layer*.06,size,color:m.color,detail:true});
  };
  if(m.shape==="oval"){
    for(let y=-ry;y<=ry+.001;y+=.18)for(let x=-rx;x<=rx+.001;x+=.18)
      if((x/rx)**2+(y/ry)**2<=1)add(x,y,.19);
  }else{
    const n=Math.max(2,Math.ceil(Math.max(rx,ry)*70));
    for(let i=0;i<=n;i++){const t=i/n,theta=t*2*Math.PI*m.turns;
      if(m.shape==="spiral")add(t*rx*Math.cos(theta),t*ry*Math.sin(theta),.3);
      else add((2*t-1)*rx,(2*t-1)*ry,.22);
    }
  }
  return out;
}

export async function assemble(input,gauge,parent,progress) {
  const design=designSchema.parse(input);
  if(gauge)gaugeSchema.parse(gauge);
  const settings=yarnSettings(gauge);
  if(!gauge && design.guide?.targetGauge){
    settings.gauge=design.guide.targetGauge;
    settings.yarn.gaugeSource="target";
  }
  if(design.pieces.some(p=>p.source?.rough)) design.draft=true;
  if(!design.draft && design.placements.some(p=>!p.join))throw new Error("Supply attachment instructions or mark the assembly as a draft.");
  if(parent) await load(parent);
  const pieces=new Map(), points=[],lines=[],warnings=new Set(),materials=new Set(),yarns=new Map(),credits=new Set();
  for(const {key,source} of design.pieces){
    await progress?.(`Rendering ${key} (${pieces.size+1} of ${design.pieces.length})`);
    if(pieces.has(key))throw new Error("Duplicate piece key: "+key);
    const count=design.placements.filter(p=>p.piece===key).length;
    if(!count)throw new Error("Place each piece: "+key);
    const r=typeof source==="string"?await load(source):await renderPiece(source.rough?draftPattern(key,source.rough):source,gauge);
    if(r.design)throw new Error("Use a single piece as an assembly source.");
    if(!r.yarn)throw new Error("This older piece has no Parfait Plush profile. Supply its rounds inline with Parfait Plush shades and remove the old gauge.");
    if(typeof source!=="string"){
      if(source.rough)source.rough.hex=colorFor(source.rough.yarn).hex;
      else source.yarns=r.pattern.yarns;
    }
    pieces.set(key,r);materials.add(r.pattern.materials);
    if(r.pattern.attribution)credits.add(r.pattern.attribution);
    for(const y of r.pattern.yarns)yarns.set(y.name,y);
    lines.push(`${r.pattern.piece} · make ${count}`,...r.lines,r.pattern.finish);
    for(const w of r.warnings)warnings.add(w);
  }
  await progress?.("Assembling the plush");
  const placed=new Map();
  let unit;
  for(const p of design.placements){
    const r=pieces.get(p.piece);
    if(!r)throw new Error("Unknown placement piece: "+p.piece);
    if(unit===undefined)unit=Math.max(.5,extents(r.points)[0].half);
    if(placed.has(p.name))throw new Error("Give each placement a unique name.");
    const body=rotated(r.points,p.rotation).map(q=>({...q,x:q.x+unit*p.center[0],y:q.y+unit*p.center[1],z:q.z+unit*p.center[2]}));
    if(p.drapeOn){
      const support=placed.get(p.drapeOn);
      if(!support)throw new Error("Choose an earlier placement to support "+p.name);
      for(const q of body){
        let z=-Infinity;
        for(const v of support){
          const d=(q.x-v.x)**2+(q.y-v.y)**2;
          if(d<2)z=Math.max(z,v.z+Math.sqrt(2-d));
        }
        if(Number.isFinite(z))q.z=z+.15;
      }
    }
    placed.set(p.name,body);
    const extra=p.marks.flatMap((m,i)=>applique(body,m,i));
    if(points.length+body.length+extra.length>60000)throw new Error("Assembly exceeds preview detail budget.");
    points.push(...body,...extra);
  }
  const joins=design.placements.flatMap(p=>[p.name+" — "+(p.join??"Attachment provisional; see placement in preview."),...p.marks.map(m=>m.instruction)]);
  warnings.add("Assembly pose and surface details are placement guides. Pin the pieces before sewing.");
  const pattern={title:(design.draft?"Rough design · ":"")+design.title,piece:"Piece instructions",materials:[...materials].join("\n"),yarns:[...yarns.values()],attribution:[...credits].join("\n"),finish:joins.join("\n")};
  return save({design,pattern,lines,points,warnings:[...warnings],parent,...settings,estimates:measure(points,settings.gauge)});
}
