import type { CSSProperties } from "react";
import type { Forma } from "@/lib/types";
import { getShapePath } from "@/components/shapePaths";
import DoubleLine from "@/components/DoubleLine";
import { isDoubleLine, isEclipse } from "@/lib/season-shape";
import { EclipseFill } from "@/components/Eclipse";
import { readableTextOn } from "@/lib/color-contrast";

/**
 * La forma de la Season como sticker sólido (relleno, no sólo línea) en el
 * color de acento. Rotable, con logo opcional adentro. Usado en placeholders
 * de flyer/galería, la banda Experience y ExperienceBadge.
 */
export default function ShapeSticker({
  forma,
  color,
  rotate = 0,
  size = 96,
  withLogo = false,
  opacity = 1,
  seed,
  className,
  style,
}: {
  forma: Forma;
  color: string;
  rotate?: number;
  size?: number;
  withLogo?: boolean;
  opacity?: number;
  /** Varía el jitter de vértices entre instancias de la misma forma — misma
   * seed siempre da el mismo resultado. Sin seed, jitter fijo por forma. */
  seed?: string | number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden
      className={`relative shrink-0 ${className ?? ""}`}
      style={{
        width: size,
        height: size,
        opacity,
        transform: `rotate(${rotate}deg)`,
        ...style,
      }}
    >
      {isDoubleLine(forma) ? (
        <DoubleLine forma={forma} className="h-full w-full" style={{ color }} />
      ) : <svg viewBox="0 0 72 72" className="h-full w-full">
        {isEclipse(forma) ? <EclipseFill color={color} /> : <path d={getShapePath(forma, seed)} fill={color} />}
      </svg>}
      {withLogo && (
        <span
          className="absolute inset-0 flex items-center justify-center text-center font-body text-[9px] font-extrabold uppercase leading-none tracking-[0.08em]"
          // Sobre el relleno del sticker: papel o tinta según contraste. Las
          // formas de doble línea llevan su propia cinta negra; el eclipse
          // apoya el logo sobre la luna de tinta.
          style={{ transform: `rotate(${-rotate}deg)`, color: isDoubleLine(forma) || isEclipse(forma) ? "var(--color-paper)" : readableTextOn(color) }}
        >
          {isDoubleLine(forma) ? <span className="bg-ink px-2 py-1">Format</span> : "Format"}
        </span>
      )}
    </div>
  );
}
