/** Static dotted sphere (Fibonacci lattice, orthographic). Rendered on the server. */
export function DotSphere({ className = "", n = 520 }: { className?: string; n?: number }) {
  const tilt = 0.45;
  const dots: { x: number; y: number; r: number; o: number }[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y0 = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y0 * y0);
    const th = golden * i;
    const x0 = Math.cos(th) * rad;
    const z0 = Math.sin(th) * rad;
    // tilt around x axis
    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    if (z < -0.15) continue;
    const depth = (z + 1) / 2;
    dots.push({ x: 50 + x0 * 44, y: 50 + y * 44, r: 0.35 + depth * 0.55, o: 0.25 + depth * 0.75 });
  }
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <g className="spin-slow">
        {dots.map((d, i) => (
          <circle key={i} cx={d.x.toFixed(2)} cy={d.y.toFixed(2)} r={d.r.toFixed(2)} fill="currentColor" opacity={d.o.toFixed(2)} />
        ))}
      </g>
    </svg>
  );
}
