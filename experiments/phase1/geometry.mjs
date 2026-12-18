// Lab only. Rectangular limits in mm, resting region x,z in [-500,500], y in [0,500].
// Positive yaw rotates local X toward -Z. Exact contact is not penetration.
function axes(yaw) {
  const r = yaw * Math.PI / 180;
  return [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]];
}
const dot = ([x,z], [u,v]) => x*u + z*v;
function radius({ whd: [w,,d], yaw }, axis) {
  const [u,v] = axes(yaw);
  return (w * Math.abs(dot(axis, u)) + d * Math.abs(dot(axis, v))) / 2;
}
export function footprint(whd, yaw) {
  return axes(0).map(axis => radius({ whd, yaw }, axis) * 2);
}

export function relation(a, b) {
  const eps = 1e-7;
  const bodies = b ? [a,b] : [a];
  for (const p of bodies) {
    if (p.whd.length !== 3 || !p.whd.every(v => Number.isFinite(v) && v > 0) ||
        ![p.x,p.y,p.z,p.yaw].every(Number.isFinite)) return 'unknown';
  }
  for (const p of bodies) {
    const [w,d] = footprint(p.whd, p.yaw);
    if (Math.abs(p.x) + w/2 > 500 + eps || Math.abs(p.z) + d/2 > 500 + eps ||
        p.y < -eps || p.y + p.whd[1] > 500 + eps) return 'outside';
  }
  if (!b || a.y + a.whd[1] <= b.y + eps || b.y + b.whd[1] <= a.y + eps) return 'clear';
  const delta = [a.x-b.x, a.z-b.z];
  for (const axis of [...axes(a.yaw), ...axes(b.yaw)]) {
    if (Math.abs(dot(delta, axis)) >= radius(a, axis) + radius(b, axis) - eps) return 'clear';
  }
  return 'overlap';
}
