"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/** Tres tramos colgando en catenaria, nueve lamparitas por tramo. */
const SPANS = 3;
const PER_SPAN = 9;
const K = 3;
const sagAt = (t: number) => 1 - (Math.cosh(K * (t - .5)) - 1) / (Math.cosh(K * .5) - 1);
const BULBS = Array.from({ length: SPANS }, (_, span) => Array.from({ length: PER_SPAN }, (_, i) => {
  const t = i / (PER_SPAN - 1);
  return { x: 2 + (span + t) / SPANS * 96, y: sagAt(t) };
})).flat();

/**
 * Guirnalda de ECLIPSE: una franja entre secciones con hileras de lamparitas
 * que se encienden escalonadas la primera vez que entra en pantalla. Ámbar
 * oscuro sobre papel, ámbar claro sobre tinta. Sólo opacity/transform, sin
 * loops; con movimiento reducido se enciende sin transición. Decorativa.
 */
export default function EclipseGarland({ tone }: { tone: "paper" | "ink" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setLit(true);
      io.disconnect();
    }, { threshold: .6 });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  const color = tone === "ink" ? "#F5B324" : "#A65A08";
  return (
    <div ref={ref} aria-hidden data-eclipse-garland={tone}
      className={`pointer-events-none relative h-[clamp(30px,4vw,48px)] ${tone === "ink" ? "bg-ink" : "bg-paper"}`}>
      {BULBS.map((bulb, i) => (
        <span key={i}
          className="absolute h-[6px] w-[6px] -translate-x-1/2 rounded-full transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none"
          style={{
            left: `${bulb.x}%`, top: `calc(4px + ${bulb.y} * (100% - 14px))`, background: color,
            opacity: lit ? 1 : .22, transform: `translateX(-50%) scale(${lit ? 1 : .6})`,
            transitionDelay: lit ? `${i * 28}ms` : "0ms",
          } as CSSProperties} />
      ))}
    </div>
  );
}
