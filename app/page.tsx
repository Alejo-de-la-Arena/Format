import Link from "next/link";
import EclipseGarland from "@/components/EclipseGarland";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import Footer from "@/components/Footer";
import SectionTitle from "@/components/SectionTitle";
import PosterCard from "@/components/PosterCard";
import ArchiveCard from "@/components/ArchiveCard";
import ShapeSticker from "@/components/ShapeSticker";
import WhatIsFormat from "@/components/WhatIsFormat";
import VideoPlayer from "@/components/VideoPlayer";
import HomeReveal from "@/components/home/HomeReveal";
import {
  getFechasProximasConFlyer,
  getFechasPasadas,
  getFechasEspeciales,
} from "@/lib/data/fechas";
import { getSeasons, getActiveSeason } from "@/lib/data/seasons";
import { getSeasonColors } from "@/lib/season-colors";
import { isVideoUrl } from "@/lib/embed";
import { getAftermoviePoster } from "@/lib/aftermovie-poster";
import { getAftermovieSeason, seasonDisplayName } from "@/lib/aftermovie-season";
import { fechaPunto } from "@/lib/dates";

const wrap = "mx-auto max-w-[1400px] px-[clamp(18px,4vw,48px)]";
const sectionPad = "py-[clamp(44px,5vw,72px)]";

/** Red de seguridad: revalida aunque una mutación desde /admin no dispare revalidatePath. */
export const revalidate = 300;

/** Sin aftermovie de ninguna Season: texto genérico, sin nombres del lineup. */
const EXPERIENCE_FALLBACK =
  "Una noche distinta: escenografía completa, cocktail propio y la terraza transformada. Una vez por mes.";

export default async function Home() {
  const [proximosConFlyerAll, pasadosAll, seasons, activeSeason, especiales] =
    await Promise.all([
      getFechasProximasConFlyer(),
      getFechasPasadas(),
      getSeasons(),
      getActiveSeason(),
      getFechasEspeciales(),
    ]);

  const seasonBySlug = new Map(seasons.map((s) => [s.slug, s]));
  const proximosConFlyer = proximosConFlyerAll.slice(0, 6);
  const pasados = pasadosAll.slice(0, 6);
  const heroSeason = activeSeason;
  const eclipse = activeSeason?.forma === "eclipse";
  // Opening (especial=true) de la Season activa, para "te espera el viernes DD.MM".
  const activeOpening = activeSeason ? especiales.find((f) => f.seasonSlug === activeSeason.slug) : undefined;
  // El aftermovie y su portada pertenecen a la Season activa; si todavía no
  // empezó (Opening posterior a hoy), se usa el de la Season anterior.
  const experienceSeason = getAftermovieSeason(activeSeason, seasons, { startsOn: activeOpening?.fecha });
  const aftermovieFallback = experienceSeason && activeSeason && experienceSeason.slug !== activeSeason.slug;
  const experienceColors = experienceSeason ? getSeasonColors(experienceSeason) : null;
  // Se filtra por URL parseable y no sólo por "hay algo cargado": una URL
  // que no parsea hace que VideoPlayer devuelva null, y la sección quedaría
  // con un hueco en vez de caer al estado vacío. Las Server Actions ya
  // validan al guardar; esto cubre filas editadas a mano en la base.
  const aftermovieUrl =
    experienceSeason?.aftermovieUrl && isVideoUrl(experienceSeason.aftermovieUrl)
      ? experienceSeason.aftermovieUrl
      : null;
  // FORMAT Lab está desactivado: por ahora no hay sets ni clips para mostrar.
  // Al reactivarlo, restaurar este dato derivado junto con la sección de abajo.
  // const lab = activeSeason
  //   ? {
  //       season: activeSeason,
  //       colors: getSeasonColors(activeSeason),
  //       clips: activeSeason.labClips.filter((clip) => isVideoUrl(clip.url)),
  //     }
  //   : null;

  return (
    <>
      <Nav />
      {heroSeason ? (
        <Hero season={heroSeason} />
      ) : (
        <header className="flex min-h-[40vh] items-center justify-center border-b border-line bg-paper text-center">
          <p className="text-muted">Todavía no hay Seasons cargadas.</p>
        </header>
      )}

      {/* PRÓXIMOS VIERNES — slider de posters, sólo fechas con flyer cargado */}
      {proximosConFlyer.length > 0 && (
        <section id="proximos" className={`bg-ink text-white ${sectionPad}`}>
          <div className={wrap}>
            <HomeReveal><SectionTitle title="Próximos eventos" moreHref="/proximas-fechas" dark /></HomeReveal>
            <HomeReveal className="slider" staggered>
              {proximosConFlyer.map((f) => {
                const season = seasonBySlug.get(f.seasonSlug);
                if (!season) return null;
                return (
                  <PosterCard
                    key={`${f.seasonSlug}-${f.fecha}`}
                    fecha={f}
                    season={season}
                    dark
                  />
                );
              })}
            </HomeReveal>
          </div>
        </section>
      )}

      {eclipse && <EclipseGarland tone="paper" />}
      {/* EDICIONES ANTERIORES — slider con fotos de la puesta en escena */}
      <section id="archivo" className={sectionPad}>
        <div className={wrap}>
          <HomeReveal><SectionTitle
            title="Ediciones anteriores"
            moreHref="/calendario"
            moreLabel="Ver calendario"
          /></HomeReveal>
          {pasados.length > 0 ? (
            <HomeReveal className="slider" staggered>
              {pasados.map((f) => {
                const season = seasonBySlug.get(f.seasonSlug);
                if (!season) return null;
                return (
                  <ArchiveCard
                    key={`${f.seasonSlug}-${f.fecha}`}
                    fecha={f}
                    season={season}
                  />
                );
              })}
            </HomeReveal>
          ) : (
            <p className="text-sm text-muted">
              {/* Todavía no hay ediciones anteriores. */}
              Próximamente...
            </p>
          )}
        </div>
      </section>

      {eclipse && <EclipseGarland tone="ink" />}
      {/* FORMAT EXPERIENCE — banda ink, copy corto, link a página propia */}
      <section id="experience" className={`bg-ink text-paper ${sectionPad}`}>
        <div className={wrap}>
          <HomeReveal><SectionTitle title="FORMAT Experience" dark /></HomeReveal>
          <div className="grid items-center gap-[clamp(28px,5vw,76px)] md:items-start md:grid-cols-[minmax(0,0.85fr)_minmax(360px,1.15fr)]">
            <HomeReveal staggered>
              <h3 className="m-0 text-[clamp(30px,4.6vw,56px)] font-extrabold leading-none tracking-[-0.025em]">
                Nuestro evento
                <br />
                estrella del mes.
              </h3>
              {aftermovieFallback && activeSeason ? (
                <>
                  <p className="mt-5 text-[clamp(24px,3vw,36px)] font-extrabold leading-tight">
                    Esto fue {seasonDisplayName(experienceSeason.nombre)}.
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <ShapeSticker forma={activeSeason.forma} color={getSeasonColors(activeSeason)[0]} size={48} rotate={-6} />
                    <p className="text-lg font-bold">
                      {seasonDisplayName(activeSeason.nombre)} te espera{activeOpening ? ` el ${fechaPunto(activeOpening.fecha)}` : ""}.
                    </p>
                  </div>
                </>
              ) : (
                <p className="mt-5 max-w-[38ch] text-[17px] text-paper/70">
                  {experienceSeason && aftermovieUrl ? `Así se vivió ${seasonDisplayName(experienceSeason.nombre)}.` : EXPERIENCE_FALLBACK}
                </p>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                {aftermovieFallback && <Link
                  href="/proximas-fechas"
                  className="label-mono inline-flex items-center gap-1.5 bg-accent-1 px-[22px] py-3.5 text-on-accent-1 motion-safe:transition-transform motion-safe:hover:-translate-y-1 motion-safe:hover:-rotate-1 hover:bg-paper hover:text-ink"
                >
                  Ver fechas
                </Link>}
                <Link
                  href="/experience"
                  className={aftermovieFallback
                    ? "label-mono inline-flex min-h-11 items-center underline underline-offset-4"
                    : "label-mono inline-flex items-center gap-1.5 bg-accent-1 px-[22px] py-3.5 text-on-accent-1 motion-safe:transition-transform motion-safe:hover:-translate-y-1 motion-safe:hover:-rotate-1 hover:bg-paper hover:text-ink"}
                >
                  Ver Experience
                </Link>
              </div>
            </HomeReveal>
            {/* AFTERMOVIE — vertical 9:16. Ancho completo de la columna en
                mobile; en desktop se acota por ALTO (no por ancho) para que
                el 9:16 no estire la banda entera. */}
            {experienceSeason && aftermovieUrl && experienceColors ? (
              <div className="mx-auto w-full md:-mt-[62px] md:max-w-[calc(min(92svh,980px)*9/16)]">
                <div className="mb-3 flex items-center gap-2.5">
                  <ShapeSticker forma={experienceSeason.forma} color={experienceColors[0]} size={30} rotate={-8} />
                  <span className="label-mono inline-block bg-paper px-2.5 py-1.5 text-ink" style={{ transform: "rotate(-1.2deg)" }}>
                    Aftermovie · {experienceSeason.nombre.toUpperCase()}
                  </span>
                </div>
                <VideoPlayer
                  url={aftermovieUrl}
                  titulo={experienceSeason.nombre}
                  kicker="Aftermovie"
                  forma={experienceSeason.forma}
                  accent={experienceColors[0]}
                  posterSrc={getAftermoviePoster(experienceSeason)}
                  className="w-full"
                />
              </div>
            ) : (
              <div className="relative mx-auto flex aspect-[9/16] w-full flex-col items-center justify-center gap-4 overflow-hidden border border-paper/15 bg-ink md:-mt-[62px] md:max-w-[calc(min(92svh,980px)*9/16)]">
                {/* Misma trama que el poster del player: el hueco lee como
                    fotocopia y no como un rectángulo negro vacío. */}
                {experienceColors && (
                  <span
                    aria-hidden
                    className="absolute inset-0 opacity-30"
                    style={{
                      backgroundImage: `radial-gradient(${experienceColors[0]} 1px, transparent 1.2px), radial-gradient(${experienceColors[0]} 1px, transparent 1.2px)`,
                      backgroundSize: "9px 9px",
                      backgroundPosition: "0 0, 4.5px 4.5px",
                    }}
                  />
                )}
                {experienceColors && experienceSeason && (
                  <ShapeSticker
                    forma={experienceSeason.forma}
                    color={experienceColors[0]}
                    size={132}
                    rotate={-6}
                    className="relative"
                    withLogo
                  />
                )}
                <p className="relative max-w-[22ch] px-6 text-center text-sm text-paper/60">
                  El aftermovie de esta Season todavía no está listo.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/*
      FORMAT Lab está desactivado temporalmente: no hay sets ni clips para
      mostrar en la home. Reactivar este bloque y el dato `lab` de arriba
      cuando vuelva a existir contenido publicado para las Seasons.

      <section id="lab" className={sectionPad}>
        <div className={wrap}>
          <HomeReveal><SectionTitle title="FORMAT Lab" /></HomeReveal>
            <p className="-mt-4 mb-6 text-[15px] text-muted">
              Los DJs de la Season, en corto.
            </p>
            {lab.clips.length > 0 ? (
              <HomeReveal className="grid gap-4 sm:grid-cols-2 md:grid-cols-3" staggered>
                {lab.clips.map((clip, i) => (
                  <VideoPlayer
                    // `orden` no tiene unique en la base: se combina con la
                    // URL para que la key no colisione entre dos clips.
                    key={`${clip.orden}-${clip.url}`}
                    url={clip.url}
                    titulo={clip.titulo || `Clip ${i + 1}`}
                    kicker={lab.season.nombre}
                    forma={lab.season.forma}
                    accent={lab.colors[0]}
                  />
                ))}
              </HomeReveal>
            ) : (
              <p className="text-sm text-muted">
                Todavía no hay clips de esta Season.
              </p>
            )}
          </div>
        </section>
      */}

      {/* Identidad activa y sólo el adelanto siguiente, resuelto en servidor. */}
      <WhatIsFormat
        activa={
          activeSeason
            ? {
                numero: activeSeason.numero,
                nombre: activeSeason.nombre,
                forma: activeSeason.forma,
                color: getSeasonColors(activeSeason)[0],
              }
            : null
        }
        className="border-t border-line py-[clamp(36px,4vw,60px)]"
        wrapClassName={wrap}
      />

      {/*
        FORMAT SPECIAL — eventos fuera de JET. Página futura; fuera de la home
        y de la navegación por ahora. Se reactiva cuando exista /special.

        <section id="special" className={sectionPad}>
          <div className={wrap}>
            <SectionTitle title="FORMAT Special" moreHref="/special" />
            <p className="text-muted">FORMAT fuera de JET.</p>
          </div>
        </section>
      */}

      <Footer />
    </>
  );
}
