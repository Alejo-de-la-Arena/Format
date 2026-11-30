import type { Forma } from "@/lib/types";
import { PULSE } from "@/lib/season-pulse";
import { JUNGLE } from "@/lib/season-jungle";
import { ECLIPSE_SEASON } from "@/lib/season-eclipse";

/**
 * Secuencia completa de Seasons para la pieza "Qué es FORMAT" — forma,
 * paleta, número y nombre de cada una en orden. Es un catálogo editorial;
 * la Season activa y sus fechas se resuelven desde Supabase.
 *
 * La pieza NO muestra la secuencia entera: revela sólo la Season siguiente
 * a la activa (ver `getNextSeason`). Las demás quedan acá como dato del
 * modelo, sin llegar nunca a pantalla mientras no les toque el turno.
 *
 * Ojo: estos colores son LOCALES a esa sección. No tocan --accent-1..5 ni
 * el theming por Season del resto del sitio (ver lib/theme.ts).
 *
 * `colores` respeta el orden de roles del resto del sitio:
 * [0] principal · [1] secundario · [2] gradiente/glow · [3] detalle ·
 * [4] highlight. La pieza usa [0] para la silueta y [3] como tinte de fondo.
 */
export interface SeasonSequenceItem {
  numero: string;
  nombre: string;
  forma: Forma;
  colores: [string, string, string, string, string];
  /** Ángulo de reposo del sticker, en grados. Distinto por Season para que
   *  cada una quede "pegada a mano" en vez de alineada a la grilla. */
  tilt: number;
}

export const SEASON_SEQUENCE: SeasonSequenceItem[] = [
  {
    numero: "001",
    nombre: "Origin",
    forma: "square",
    colores: ["#1E38F5", "#0E1A6B", "#5B72FF", "#B8C7FF", "#FFFFFF"],
    tilt: -4,
  },
  {
    numero: "002",
    nombre: "Ascent",
    forma: "triangle",
    colores: ["#7B3FE4", "#2E1065", "#A06BFF", "#D9C7FF", "#FFFFFF"],
    tilt: 3,
  },
  {
    numero: PULSE.numero,
    nombre: PULSE.nombre,
    forma: PULSE.forma,
    colores: PULSE.colores as SeasonSequenceItem["colores"],
    tilt: -2,
  },
  {
    numero: JUNGLE.numero,
    nombre: JUNGLE.nombre,
    forma: JUNGLE.forma,
    colores: JUNGLE.colores as SeasonSequenceItem["colores"],
    tilt: 5,
  },
  {
    numero: ECLIPSE_SEASON.numero,
    nombre: ECLIPSE_SEASON.nombre,
    forma: ECLIPSE_SEASON.forma,
    colores: ECLIPSE_SEASON.colores as SeasonSequenceItem["colores"],
    tilt: -3,
  },
];

/**
 * La Season que sigue a la activa, y cuántas quedan detrás de ella.
 *
 * Con la edición 001 activa devuelve la 002 y 3 restantes.
 * El match es por `numero` (Supabase guarda
 * "001", igual que acá) y cae a `nombre` por las dudas.
 *
 * `restantes` no identifica nada: es sólo cuántas siluetas anónimas dibujar
 * después de la revelada para que se vea que la secuencia sigue.
 */
export function getNextSeason(
  activa?: { numero?: string; nombre?: string } | null,
): { siguiente: SeasonSequenceItem | null; restantes: number } {
  if (!activa) return { siguiente: null, restantes: 0 };

  const i = SEASON_SEQUENCE.findIndex(
    (s) =>
      s.numero === activa.numero ||
      s.nombre.toLowerCase() === activa.nombre?.toLowerCase(),
  );
  // Season activa fuera de la secuencia, o última: no hay nada que revelar.
  if (i === -1 || i === SEASON_SEQUENCE.length - 1) {
    return { siguiente: null, restantes: 0 };
  }

  return {
    siguiente: SEASON_SEQUENCE[i + 1],
    restantes: SEASON_SEQUENCE.length - (i + 2),
  };
}
