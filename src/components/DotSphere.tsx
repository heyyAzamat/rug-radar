"use client";

import { useEffect, useRef } from "react";

/**
 * Dotted 3D sphere on a canvas. Idles with a slow spin; when the pointer is over its tile it
 * speeds up, swells, tilts toward the cursor and a wave runs across the dots.
 */
export function DotSphere({ className = "", n = 600 }: { className?: string; n?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const host = canvas.parentElement ?? canvas;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Fibonacci lattice on the unit sphere
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts = Array.from({ length: n }, (_, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      return { x: Math.cos(golden * i) * r, y, z: Math.sin(golden * i) * r };
    });

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const b = canvas.getBoundingClientRect();
      w = b.width;
      h = b.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const s = { angle: 0, speed: 0.25, hover: 0, tiltX: 0.4, tiltY: 0, px: 0, py: 0, over: false, t: 0 };
    const enter = () => (s.over = true);
    const leave = () => {
      s.over = false;
      s.px = 0;
      s.py = 0;
    };
    const move = (e: PointerEvent) => {
      const b = host.getBoundingClientRect();
      s.px = ((e.clientX - b.left) / b.width) * 2 - 1;
      s.py = ((e.clientY - b.top) / b.height) * 2 - 1;
    };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointermove", move);

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      const k = 1 - Math.exp(-dt * 5); // easing factor
      s.hover += ((s.over ? 1 : 0) - s.hover) * k;
      s.speed += ((s.over ? 1.8 : 0.25) - s.speed) * k;
      s.tiltX += (0.4 + s.py * 0.5 - s.tiltX) * k;
      s.tiltY += (s.px * 0.6 - s.tiltY) * k;
      s.angle += s.speed * dt;
      s.t += dt;

      const color = getComputedStyle(canvas).color;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      const R = (Math.min(w, h) / 2) * 0.8 * (1 + 0.08 * s.hover);
      const cx = w / 2;
      const cy = h / 2;
      const ca = Math.cos(s.angle + s.tiltY);
      const sa = Math.sin(s.angle + s.tiltY);
      const cx2 = Math.cos(s.tiltX);
      const sx2 = Math.sin(s.tiltX);
      for (const p of pts) {
        // spin around y, then tilt around x
        const x1 = p.x * ca + p.z * sa;
        const z1 = -p.x * sa + p.z * ca;
        const y2 = p.y * cx2 - z1 * sx2;
        const z2 = p.y * sx2 + z1 * cx2;
        if (z2 < -0.2) continue;
        // ripple travelling pole to pole on hover
        const wave = 1 + s.hover * 0.12 * Math.sin(p.y * 9 - s.t * 6);
        const depth = (z2 + 1) / 2;
        ctx.globalAlpha = 0.18 + depth * 0.82;
        ctx.beginPath();
        ctx.arc(cx + x1 * R * wave, cy + y2 * R * wave, (0.5 + depth * 0.9) * (R / 60), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (reduce) cancelAnimationFrame(raf); // draw once
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointermove", move);
    };
  }, [n]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
