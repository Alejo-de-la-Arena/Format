"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAnimate, type AnimationSequence } from "motion/react";
import { EDGES } from "@/components/TapeBlock";
import { ECLIPSE_72 } from "@/components/shapePaths";
import { introStorageKey } from "@/lib/season-intro";
import { readableTextOn } from "@/lib/color-contrast";
import { introMark, trackPhases } from "@/lib/intro-marks";
import type { IntroIdentity } from "./SeasonIntro";
import styles from "./eclipse-intro.module.css";

/*
 * Entrada de ECLIPSE: papel con el sol ámbar → la luna entra en diagonal y lo
 * tapa → totalidad: el fondo pasa a tinta (la única vez que el sitio usa fondo
 * oscuro) y queda el óvalo negro con el halo ámbar del flyer → anillo de
 * diamante → cintas → la luz vuelve, el fondo vuelve a papel y el óvalo hace
 * de iris que revela la home. Geometría: ECLIPSE (components/shapePaths.ts).
 *
 * Cada capa (sol, halo, anillo de diamante, luna, noche) es un SVG
 * o un div renderizado una sola vez; sólo se animan transform y opacity. El
 * iris final recorta con clip-path, igual que las entradas de Pulse y Jungle.
 * Mismo ciclo de vida que ShapeIntro: overlay desde el SSR, skip con click o
 * tecla, sessionStorage al completar y versión con movimiento reducido.
 */

/** Segundos de un único timeline de Motion, salida en iris incluida. */
const T = {
  SUN: 0, MOON: .25, MOON_DURATION: 1.75,
  NIGHT: 1.72, NIGHT_DURATION: .4,
  HALO: 1.85, DIAMOND: 2.05, DIAMOND_DURATION: .5,
  TAPE: 2.35, TAPE_DURATION: .45, TAPE_DELAY: .15, TAPE_OUT: 3.35,
  DAWN: 3.4, DAWN_DURATION: .6, IRIS: 3.95, TOTAL: 4.65,
};
const REDUCED = { TAPE: .12, TAPE_DURATION: .18, OUT: .75, OUT_DURATION: .25 };
const DRAW_EASE: [number, number, number, number] = [.7, 0, .2, 1];
/** La luna se acerca lento y frena al tapar. */
const SLOW_EASE: [number, number, number, number] = [.42, 0, .22, 1];
/** Recorrido diagonal de la luna, en % de su tamaño: entra abajo a la izquierda, sale arriba a la derecha. */
const MOON_FROM = { x: "-150%", y: "95%" };
const MOON_TO = { x: "150%", y: "-95%" };
/** La luna es apenas más grande que el sol: en la totalidad lo tapa por completo. */
const MOON_SCALE = 1.03;
/** Las capas usan el viewBox 72 de ECLIPSE_72 en una caja 72/(2·ry) veces el ancho del cielo
 * (el semieje menor del óvalo mide la mitad del cielo × 0,72). */
const SKY_RY = .36;

const seen = new Set<string>();

/** Óvalo del eclipse (misma proporción y giro que la forma) como lista de puntos en px. */
function ovalPoints(x: number, y: number, ry: number) {
  const rx = ry * ECLIPSE_72.rx / ECLIPSE_72.ry;
  const a = ECLIPSE_72.rotation * Math.PI / 180;
  return Array.from({ length: 65 }, (_, i) => {
    const t = i / 64 * Math.PI * 2;
    const [lx, ly] = [rx * Math.cos(t), ry * Math.sin(t)];
    return `${x + lx * Math.cos(a) - ly * Math.sin(a)}px ${y + lx * Math.sin(a) + ly * Math.cos(a)}px`;
  });
}
function irisCutout(x: number, y: number, ry: number) {
  const hole = ovalPoints(x, y, ry);
  return "polygon(evenodd, 0px 0px, 100% 0px, 100% 100%, 0px 100%, 0px 0px, " + hole.join(", ") + ", " + hole[0] + ")";
}

const { cx, cy, rx, ry, rotation, halo } = ECLIPSE_72;
const rotate = (x: number, y: number) => `rotate(${rotation} ${x} ${y})`;
/** Punto del borde del óvalo arriba a la derecha, donde destella el anillo de diamante. */
const DIAMOND_AT = (() => {
  const t = -75 * Math.PI / 180, a = rotation * Math.PI / 180;
  const [lx, ly] = [rx * Math.cos(t), ry * Math.sin(t)];
  return { x: cx + lx * Math.cos(a) - ly * Math.sin(a), y: cy + lx * Math.sin(a) + ly * Math.cos(a) };
})();

/** Halo del flyer: ámbar alrededor de todo el óvalo, más intenso abajo a la derecha. */
function Halo() {
  const inner = ry / halo.ry;
  return (
    <svg viewBox="0 0 72 72" className={styles.halo} data-halo aria-hidden overflow="visible">
      <defs>
        <radialGradient id="eclipse-intro-halo">
          <stop offset={inner * .9} stopColor="#FDE3B0" />
          <stop offset={inner} stopColor="#F5B324" />
          <stop offset={inner + (1 - inner) * .45} stopColor="#DB7A12" stopOpacity=".8" />
          <stop offset="1" stopColor="#DB7A12" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={halo.cx} cy={halo.cy} rx={halo.rx} ry={halo.ry} fill="url(#eclipse-intro-halo)" transform={rotate(halo.cx, halo.cy)} />
    </svg>
  );
}

function Sun() {
  return (
    <svg viewBox="0 0 72 72" className={styles.sun} data-sun aria-hidden>
      <defs>
        <radialGradient id="eclipse-sun" cx=".42" cy=".4" r=".7">
          <stop offset="0" stopColor="#F5B324" />
          <stop offset=".72" stopColor="#E9951A" />
          <stop offset="1" stopColor="#DB7A12" />
        </radialGradient>
        <pattern id="eclipse-sun-dots" width="2.3" height="2.3" patternUnits="userSpaceOnUse">
          <circle cx="1.15" cy="1.15" r=".4" fill="#7A3A06" />
        </pattern>
      </defs>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#eclipse-sun)" transform={rotate(cx, cy)} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#eclipse-sun-dots)" opacity=".28" transform={rotate(cx, cy)} />
    </svg>
  );
}

function Moon() {
  return (
    <svg viewBox="0 0 72 72" className={styles.moon} data-moon aria-hidden
      style={{ transform: `translate(${MOON_FROM.x}, ${MOON_FROM.y})`, opacity: 0 }}>
      <ellipse cx={cx} cy={cy} rx={rx * MOON_SCALE} ry={ry * MOON_SCALE} fill="#111111" transform={rotate(cx, cy)} />
    </svg>
  );
}

/** Anillo de diamante: un destello puntual en el borde (arriba a la derecha) con su brillo horizontal. */
function Diamond() {
  const { x, y } = DIAMOND_AT;
  return (
    <svg viewBox="0 0 72 72" className={styles.diamond} data-diamond aria-hidden overflow="visible"
      style={{ transformOrigin: `${(x / 72 * 100).toFixed(2)}% ${(y / 72 * 100).toFixed(2)}%` }}>
      <defs>
        <radialGradient id="eclipse-diamond" cx={x} cy={y} r="9" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".25" stopColor="#FFFFFF" stopOpacity=".95" />
          <stop offset=".55" stopColor="#FDE3B0" stopOpacity=".55" />
          <stop offset="1" stopColor="#F5B324" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="eclipse-flare" x1={x - 28} x2={x + 28} y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset=".5" stopColor="#FFFFFF" stopOpacity=".9" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx={x} cy={y} rx="28" ry=".6" fill="url(#eclipse-flare)" />
      <circle cx={x} cy={y} r="9" fill="url(#eclipse-diamond)" />
    </svg>
  );
}

export default function EclipseIntro({ current, onState, showReplay, pathname }: {
  current: IntroIdentity;
  onState: (state: { introOpen: boolean; ready: boolean }) => void;
  showReplay?: boolean;
  pathname: string;
}) {
  const [scope, animate] = useAnimate<HTMLDialogElement>();
  const replay = useRef<HTMLButtonElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const wasReplay = useRef(false);
  const [open, setOpen] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [run, setRun] = useState(0);
  const key = introStorageKey(current);
  const welcome = `WELCOME TO ${current.nombre.toUpperCase()}`;
  const phrase = current.text;
  const close = useCallback(() => {
    introMark("end");
    seen.add(key);
    try { sessionStorage.setItem(key, "1"); } catch { /* Storage is optional. */ }
    scope.current?.close();
    delete document.documentElement.dataset.introPreflight;
    setOpen(false);
    onState({ introOpen: false, ready: true });
    if (wasReplay.current) replay.current?.focus({ preventScroll: true });
  }, [key, onState, scope]);

  useEffect(() => {
    introMark("mount", { variant: "eclipse", ssrOpen: Boolean(scope.current?.open), preflight: "introPreflight" in document.documentElement.dataset });
    return () => introMark("unmount");
    // Sólo montaje/desmontaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    setPrepared(true);
    const sync = () => setReduced(media.matches);
    media.addEventListener("change", sync);
    const start = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", start);
      let remembered = seen.has(key);
      try { remembered ||= sessionStorage.getItem(key) === "1"; } catch { /* Memory fallback. */ }
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      introMark("decide", { remembered, navigation: nav?.type ?? null });
      if (!remembered && nav?.type !== "back_forward") {
        setOpen(true);
      } else {
        setOpen(false);
        scope.current?.close();
        delete document.documentElement.dataset.introPreflight;
        onState({ introOpen: false, ready: true });
      }
    };
    if (document.hidden) {
      onState({ introOpen: true, ready: false });
      document.addEventListener("visibilitychange", start);
    } else start();
    return () => { media.removeEventListener("change", sync); document.removeEventListener("visibilitychange", start); };
  }, [key, onState, scope]);

  useEffect(() => {
    const dialog = scope.current;
    if (!prepared || !open || !dialog) return;
    let disposed = false;
    let skipping = false;
    let remembered = seen.has(key);
    try { remembered ||= sessionStorage.getItem(key) === "1"; } catch { /* Memory fallback. */ }
    if (remembered && !wasReplay.current) return;
    if (dialog.open) dialog.close();
    try { dialog.showModal(); } catch { introMark("showmodal-failed"); close(); return; }
    introMark("open", { reduced });
    dialog.dataset.active = "";
    delete document.documentElement.dataset.introPreflight;
    onState({ introOpen: true, ready: true });
    dialog.querySelector<HTMLElement>("[data-paper]")?.focus({ preventScroll: true });
    const body = document.body;
    const overflow = body.style.overflow;
    const padding = body.style.paddingRight;
    const gutter = innerWidth - document.documentElement.clientWidth;
    if (gutter > 0) body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + gutter}px`;
    body.style.overflow = "hidden";
    const home = document.querySelector<HTMLElement>("[data-home-content]");
    const oldClip = home?.style.clipPath ?? "";

    // El disco del sol se vuelve la ventana que revela la home.
    const iris = (at: number): AnimationSequence => {
      const rect = dialog.querySelector<HTMLElement>("[data-sky]")!.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      // Semieje menor del óvalo en px y el que alcanza para cubrir toda la pantalla.
      const radius = rect.width * SKY_RY;
      const maxRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
      const duration = T.TOTAL - T.IRIS;
      const times = at > 0 ? [0, (at - .001) / (at + duration), at / (at + duration), 1] : [0, 1];
      const ease = at > 0 ? ["linear", "linear", DRAW_EASE] as const : DRAW_EASE;
      const seq: AnimationSequence = [
        ["[data-paper]", { clipPath: at > 0
          ? [irisCutout(x, y, 0), irisCutout(x, y, 0), irisCutout(x, y, radius), irisCutout(x, y, maxRadius)]
          : [irisCutout(x, y, radius), irisCutout(x, y, maxRadius)] },
          { at: 0, duration: at + duration, times, ease: ease as never }],
        ["[data-sun]", { scale: [1, maxRadius / radius], opacity: [1, 0] }, { at, duration, ease: DRAW_EASE }],
      ];
      if (home) {
        const origin = home.getBoundingClientRect();
        const [hx, hy] = [x - origin.left, y - origin.top];
        const start = `polygon(${ovalPoints(hx, hy, radius).join(", ")})`;
        const end = `polygon(${ovalPoints(hx, hy, maxRadius).join(", ")})`;
        seq.push([home, { clipPath: at > 0 ? ["none", "none", start, end] : [start, end] },
          { at: 0, duration: at + duration, times, ease: ease as never }]);
      }
      return seq;
    };

    const tapes = (step: AnimationSequence[number]) => phrase || !(Array.isArray(step) && step[0] === "[data-secondary]");
    const sequence: AnimationSequence = (reduced ? [
      // Eclipse estático (la totalidad del flyer: óvalo negro con su halo) y cintas con fade, 1s.
      ["[data-paper]", { opacity: 1 }, { at: 0, duration: 0 }],
      ["[data-night]", { opacity: 1 }, { at: 0, duration: 0 }],
      ["[data-sun]", { opacity: 1 }, { at: 0, duration: 0 }],
      ["[data-halo]", { opacity: 1 }, { at: 0, duration: 0 }],
      ["[data-moon]", { x: "0%", y: "0%", opacity: 1 }, { at: 0, duration: 0 }],
      ["[data-primary]", { opacity: [0, 1] }, { at: REDUCED.TAPE, duration: REDUCED.TAPE_DURATION }],
      ["[data-secondary]", { opacity: [0, 1] }, { at: REDUCED.TAPE + T.TAPE_DELAY, duration: REDUCED.TAPE_DURATION }],
      ["[data-paper]", { opacity: [1, 0] }, { at: REDUCED.OUT, duration: REDUCED.OUT_DURATION, ease: "linear" }],
    ] as AnimationSequence : [
      ["[data-sun]", { opacity: [0, 1], scale: [.92, 1] }, { at: T.SUN, duration: .5, ease: DRAW_EASE }],
      ["[data-moon]", { x: [MOON_FROM.x, "0%"], y: [MOON_FROM.y, "0%"] }, { at: T.MOON, duration: T.MOON_DURATION, ease: SLOW_EASE }],
      ["[data-moon]", { opacity: [0, 1] }, { at: T.MOON, duration: .35, ease: "linear" }],
      ["[data-night]", { opacity: [0, 1] }, { at: T.NIGHT, duration: T.NIGHT_DURATION, ease: "linear" }],
      ["[data-halo]", { opacity: [0, 1], scale: [.9, 1] }, { at: T.HALO, duration: .5, ease: DRAW_EASE }],
      ["[data-diamond]", { opacity: [0, 1, .3, 0], scale: [.3, 1.25, .9, .6] },
        { at: T.DIAMOND, duration: T.DIAMOND_DURATION, times: [0, .22, .6, 1], ease: "linear" }],
      ["[data-primary]", { opacity: [0, 1], y: [8, 0] }, { at: T.TAPE, duration: T.TAPE_DURATION, ease: DRAW_EASE }],
      ["[data-secondary]", { opacity: [0, 1], y: [8, 0] }, { at: T.TAPE + T.TAPE_DELAY, duration: T.TAPE_DURATION, ease: DRAW_EASE }],
      ["[data-primary], [data-secondary]", { opacity: [null, 0], y: [null, -8] }, { at: T.TAPE_OUT, duration: .15, ease: "linear" }],
      // La luz vuelve: la luna sigue su camino y el fondo vuelve a papel.
      ["[data-moon]", { x: [null, MOON_TO.x], y: [null, MOON_TO.y] }, { at: T.DAWN, duration: T.DAWN_DURATION, ease: [.45, 0, .55, 1] }],
      ["[data-halo]", { opacity: [null, 0] }, { at: T.DAWN, duration: .35, ease: "linear" }],
      ["[data-night]", { opacity: [null, 0] }, { at: T.DAWN + .05, duration: .4, ease: "linear" }],
      ...iris(T.IRIS),
    ] as AnimationSequence).filter(tapes);

    const phases: [string, number][] = reduced
      ? [["tape", REDUCED.TAPE], ["out", REDUCED.OUT]]
      : [["sun", T.SUN], ["moon", T.MOON], ["totality", T.NIGHT], ["halo", T.HALO], ["diamond", T.DIAMOND],
        ["tape", T.TAPE], ["dawn", T.DAWN], ["iris", T.IRIS]];
    let controls: ReturnType<typeof animate> | undefined;
    let raf = 0;
    let stopPhases = () => {};
    const animated = dialog.querySelectorAll<HTMLElement>("[data-paper], [data-night], [data-sun], [data-moon], [data-halo], [data-diamond], [data-primary], [data-secondary]");
    let generation = 0;
    const finishAfter = (animation: ReturnType<typeof animate>) => {
      const token = ++generation;
      void animation.then(() => { if (!disposed && generation === token) close(); });
    };
    const startAnimation = async () => {
      await document.fonts.ready;
      introMark("fonts-ready");
      if (disposed || skipping || document.hidden) return;
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => {
          if (disposed || skipping || document.hidden) return;
          animated.forEach((el) => { el.style.willChange = "transform, opacity"; });
          dialog.dataset.started = String(performance.now());
          controls = animate(sequence);
          introMark("start", { variant: "eclipse", reduced });
          stopPhases = trackPhases(() => controls, phases);
          finishAfter(controls);
        });
      });
    };
    void startAnimation();
    skipRef.current = () => {
      if (skipping) return;
      introMark("skip", { time: controls?.time ?? null });
      stopPhases();
      skipping = true;
      generation++;
      controls?.stop();
      const exit: AnimationSequence = reduced
        ? [["[data-paper]", { opacity: [null, 0] }, { duration: .15 }]]
        : [
            ["[data-night], [data-halo], [data-diamond], [data-primary], [data-secondary]", { opacity: 0 }, { at: 0, duration: 0 }],
            ["[data-moon]", { x: MOON_TO.x, y: MOON_TO.y }, { at: 0, duration: 0 }],
            ["[data-sun]", { opacity: 1, scale: 1 }, { at: 0, duration: 0 }],
            ...iris(0),
          ];
      controls = animate(exit);
      finishAfter(controls);
    };
    const keydown = (event: KeyboardEvent) => { event.preventDefault(); skipRef.current(); };
    const hidden = () => {
      if (document.hidden) { cancelAnimationFrame(raf); controls?.pause(); }
      else if (controls) controls.play();
      else void startAnimation();
    };
    window.addEventListener("keydown", keydown);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      disposed = true; cancelAnimationFrame(raf); stopPhases(); controls?.stop();
      animated.forEach((el) => { el.style.willChange = ""; });
      delete dialog.dataset.active; delete dialog.dataset.started; skipRef.current = () => {};
      window.removeEventListener("keydown", keydown); document.removeEventListener("visibilitychange", hidden);
      body.style.overflow = overflow; body.style.paddingRight = padding;
      if (home) home.style.clipPath = oldClip;
      dialog.close();
    };
  }, [animate, close, key, onState, open, phrase, prepared, reduced, run, scope]);

  useEffect(() => {
    return () => { onState({ introOpen: false, ready: true }); };
  }, [onState, pathname]);

  return <>
    {showReplay && <button ref={replay} className={styles.replay} onClick={() => {
      wasReplay.current = true; setRun((n) => n + 1); setOpen(true);
    }}>↻ Repetir intro</button>}
    <dialog open={open} ref={scope} className={styles.intro} aria-labelledby="season-welcome" data-season-intro="eclipse"
      onClick={() => skipRef.current()} onCancel={(event) => { event.preventDefault(); skipRef.current(); }}>
      {open && <div key={run} className={styles.stage} data-paper tabIndex={-1} data-reduced={reduced || undefined}>
        <div className={styles.halftone} aria-hidden />
        <div className={styles.night} data-night aria-hidden />
        <div className={styles.sky} data-sky aria-hidden>
          <Halo />
          <Sun />
          <Moon />
          <Diamond />
        </div>
        <div className={styles.welcome}>
          <h2 id="season-welcome" data-primary className={styles.primary}>
            <span style={{ clipPath: EDGES[2] }}>{welcome}</span>
          </h2>
          {phrase && <p data-secondary className={styles.secondary}>
            <span style={{ clipPath: EDGES[1], background: current.color, color: readableTextOn(current.color) }}>{phrase}</span>
          </p>}
        </div>
        <span className={styles.edition}>FORMAT / {current.numero.padStart(3, "0")}</span>
      </div>}
    </dialog>
  </>;
}
