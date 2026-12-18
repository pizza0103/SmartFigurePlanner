export function stats(samples) {
  const v = [...samples].sort((x, y) => x - y);
  const n = v.length;
  if (!n || v.some(x => !Number.isFinite(x) || x < 0)) throw Error('invalid samples');
  const round = x => Number(x.toFixed(6));
  return {
    n, mean: round(v.reduce((a,b) => a+b, 0) / n),
    median: round((v[Math.floor((n-1)/2)] + v[Math.floor(n/2)]) / 2),
    p95: round(v[Math.ceil(.95*n)-1])
  };
}
