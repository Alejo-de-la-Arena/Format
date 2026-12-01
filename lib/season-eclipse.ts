import type { Fecha, Season } from "@/lib/types";

/** Constantes locales de ECLIPSE para el preview de dev (mismos datos que supabase/seeds/0022_eclipse.sql). */
export const ECLIPSE_SEASON: Season = {
  slug: "eclipse",
  numero: "005",
  nombre: "ECLIPSE",
  forma: "eclipse",
  colores: ["#A65A08", "#7A3A06", "#F5B324", "#FDE3B0", "#FFFFFF"],
  concepto: "Everything aligns.",
  fechaInicio: "2026-12-04",
  fechaFin: "2026-12-18",
  about: {
    relato: `La alineación. Por un momento, todo coincide.

ECLIPSE es el cierre de la primera parte del ciclo. Lo que apareció, subió, aprendió a latir junto y creció hasta desbordarse, ahora se alinea: la música, la terraza y la gente en el mismo punto, al mismo tiempo.

Un eclipse no apaga la luz. La cubre un instante, y en ese instante se ve lo que nunca se ve.`,
    colorDescripcion: `Ámbar.

Cálido, dorado, encendido en los bordes.

Es el color de la luz cuando algo se le pone delante: el último resplandor alrededor de la sombra.

No ilumina la terraza: la envuelve.`,
    formaDescripcion: `Eclipse.

Un círculo que tapa a otro.

En el centro, la sombra. En el borde, la luz que no se deja tapar.`,
  },
  intro: { text: "BEFORE THE LIGHT RETURNS.", motion: "eclipse" },
};

export const ECLIPSE_FECHAS: Fecha[] = [4, 11, 18].map((day) => ({
  seasonSlug: ECLIPSE_SEASON.slug,
  fecha: `2026-12-${String(day).padStart(2, "0")}`,
  especial: day === 4,
}));
