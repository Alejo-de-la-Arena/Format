"use client";

import { useId, type CSSProperties } from "react";
import { ECLIPSE_72 } from "@/components/shapePaths";

/**
 * Relleno de ECLIPSE para usar dentro de un <svg viewBox="0 0 72 72">, como en
 * el flyer del Opening: óvalo de tinta con un halo ámbar (#F5B324 → #DB7A12 →
 * transparente) alrededor de todo el borde, corrido hacia abajo a la derecha,
 * donde es más intenso. Medidas en ECLIPSE (components/shapePaths.ts).
 * El halo usa siempre el ámbar de la Season; `color` queda por compatibilidad.
 */
export function EclipseFill({ transform }: { color?: string; transform?: string }) {
  const id = `eclipse-halo-${useId().replace(/:/g, "")}`;
  const { cx, cy, rx, ry, rotation, halo } = ECLIPSE_72;
  const inner = ry / halo.ry;
  return (
    <g transform={transform}>
      <defs>
        <radialGradient id={id}>
          <stop offset={inner * .9} stopColor="#F5B324" />
          <stop offset={inner} stopColor="#F5B324" />
          <stop offset={inner + (1 - inner) * .45} stopColor="#DB7A12" stopOpacity=".75" />
          <stop offset="1" stopColor="#DB7A12" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={halo.cx} cy={halo.cy} rx={halo.rx} ry={halo.ry} fill={`url(#${id})`}
        transform={`rotate(${rotation} ${halo.cx} ${halo.cy})`} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="var(--color-ink)" transform={`rotate(${rotation} ${cx} ${cy})`} />
    </g>
  );
}

/** ECLIPSE: óvalo de tinta con halo ámbar, como en el flyer del Opening. */
export default function Eclipse({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 72 72" className={className} style={style} aria-hidden>
      <EclipseFill />
    </svg>
  );
}
