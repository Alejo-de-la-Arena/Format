import type { CSSProperties } from "react";
import { ECLIPSE } from "@/components/shapePaths";

/**
 * Relleno en dos tonos del eclipse, para usar dentro de un <svg viewBox="0 0 72 72">:
 * el sol en el color pedido y la luna en tinta encima.
 */
export function EclipseFill({ color, transform }: { color: string; transform?: string }) {
  const { sun, moon } = ECLIPSE;
  return (
    <g transform={transform}>
      <circle cx={sun.cx} cy={sun.cy} r={sun.r} fill={color} />
      <circle cx={moon.cx} cy={moon.cy} r={moon.r} fill="var(--color-ink)" />
    </g>
  );
}

/** ECLIPSE: disco de tinta sobre disco de acento, corona más ancha abajo a la izquierda. */
export default function Eclipse({ color = "currentColor", className, style }: {
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 72 72" className={className} style={style} aria-hidden>
      <EclipseFill color={color} />
    </svg>
  );
}
