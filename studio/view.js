// Positive yaw moves the front toward the right. Positive tilt brings
// the top toward the viewer. Depth sorting happens after both rotations.
export function project(points, yaw, tilt) {
  const a = yaw * Math.PI / 180, b = tilt * Math.PI / 180;
  const cy = Math.cos(a), sy = Math.sin(a), ct = Math.cos(b), st = Math.sin(b);
  return points.map((p) => {
    const z = p.z * cy - p.x * sy;
    return {
      ...p,
      x: p.x * cy + p.z * sy,
      y: p.y * ct - z * st,
      z: p.y * st + z * ct,
    };
  }).sort((a, b) => a.z - b.z);
}

// A bounding sphere keeps the scale fixed through a full turn on either axis.
export function modelRadius(points) {
  return points.reduce((r, p) => Math.max(r, Math.hypot(p.x, p.y, p.z) + (p.size ?? 0.72)), 1);
}

function wrap(angle) {
  return ((Math.round(angle) % 360 + 540) % 360) - 180;
}

export function startOrbit(start, yaw, tilt, change) {
  if (!start.isPrimary || start.button !== 0) return;
  const target = start.currentTarget;
  const move = (event) => {
    if (event.pointerId !== start.pointerId) return;
    change(wrap(yaw + (event.clientX - start.clientX) * 0.65),
           wrap(tilt + (event.clientY - start.clientY) * 0.65));
  };
  const stop = (event) => {
    if (event.pointerId !== start.pointerId) return;
    target.removeEventListener("pointermove", move);
    target.removeEventListener("lostpointercapture", stop);
  };
  target.setPointerCapture(start.pointerId);
  target.addEventListener("pointermove", move);
  target.addEventListener("lostpointercapture", stop);
}

export function drawStitches(ctx, points, yaw, tilt, zoom = 1, extent = 0, mini = false) {
  const { width, height } = ctx.canvas;
  const sorted = project(points, yaw, tilt);
  const radius = extent || modelRadius(points);
  const scale = (Math.min(width, height) * (mini ? 0.475 : 0.437) * zoom) / radius;
  ctx.setTransform(scale, 0, 0, -scale, width / 2, height / 2);
  for (const p of sorted) {
    const r = p.size ?? 0.72;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, p.detail ? r : r * 0.93, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    if (p.detail) continue;
    const darkness = Math.min(
      0.42,
      Math.max(0.025, 0.24 - (0.18 * p.z) / radius - (0.09 * p.y) / radius + (0.08 * p.x) / radius),
    );
    ctx.fillStyle = "rgba(19,12,27," + darkness + ")";
    ctx.fill();
    if (mini) continue;
    ctx.lineWidth = 0.047;
    ctx.strokeStyle = "rgba(40,24,44,.19)";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.63, p.y + r * 0.33);
    ctx.quadraticCurveTo(p.x, p.y - r * 0.84, p.x + r * 0.58, p.y + r * 0.39);
    ctx.strokeStyle = "rgba(255,255,255,.33)";
    ctx.lineWidth = 0.13;
    ctx.lineCap = "round";
    ctx.stroke();
  }
}
