"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Forma } from "@/lib/types";
import { isDoubleLine, isEclipse, normalizeForma } from "@/lib/season-shape";
import { ECLIPSE, ECLIPSE_72, getShapePath } from "@/components/shapePaths";
import { heroMark } from "@/lib/intro-marks";

/** Fijo — mismo valor que --color-paper en app/globals.css. */
const PAPER = "#c8d0d2";
// CSS pixels and cell units: tunable without changing the shader equations.
const PULSE_RADIUS = .36;
const CELL_DESKTOP = 6;
const CELL_MOBILE = 3;
const RING_STROKE_CELLS = 1.5;
const RING_GAP_CELLS = 2.5;

/** season.forma → #define SHAPE del shader (una forma por programa). */
const SHAPE_INDEX: Record<Forma, number> = {
  square: 0,
  circle: 1,
  triangle: 2,
  hexagon: 3,
  "hexagon-organic": 3,
  infinity: 4,
  cross: 5,
  "double-circle": 6,
  "double-diamond": 7,
  eclipse: 8,
};

function hexToVec3(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uCellPx;
  uniform vec3 uAccent;
  uniform vec3 uPaper;
  uniform vec2 uPointer;
  // Una forma por programa (#define SHAPE, ver SHAPE_INDEX): con la forma como
  // constante el compilador descarta las demás ramas. Con un uniform, ANGLE
  // D3D11 (Chrome en Windows) tardaba 10–21s en compilar el programa completo.
  const float uShape = float(SHAPE);
  // Familias de forma. Antes se comparaba uShape por rango (> 5.5 doble línea,
  // > 6.5 rombo); con Eclipse (8) eso dejó de valer.
  const bool DOUBLE_LINE = SHAPE == 6 || SHAPE == 7;
  const bool DIAMOND = SHAPE == 7;
  const vec3 INK = vec3(17.0 / 255.0);
  // Óvalo de tinta del eclipse en la celda actual (0–1) y desvanecido del halo;
  // los escribe shapeMaskAt.
  float gMoon = 0.0;
  float gHaloFade = 1.0;

  // Jungle keeps six upright diamond treatments, visible from the first frame.
  // Other Seasons retain their eight original print treatments.
  vec3 modeAt() {
  #if SHAPE == 8
    // Los ocho tratamientos de siempre más el tránsito (8): la luna cruza el sol.
    float phaseE = uTime / 2.8;
    float idE = mod(floor(phaseE), 9.0);
    return vec3(idE, mod(idE + 1.0, 9.0), smoothstep(.56, 1.0, fract(phaseE)));
  #endif
    if (DIAMOND) {
      float phase = uTime / 2.4;
      float id = mod(floor(phase), 6.0);
      return vec3(id, mod(id + 1.0, 6.0), smoothstep(.78, 1.0, fract(phase)));
    }
    float phase = uTime / 2.8;
    float id = mod(floor(phase), 8.0);
    return vec3(id, mod(id + 1.0, 8.0), smoothstep(.56, 1.0, fract(phase)));
  }

  // Projection only: preserve the original mode equations and 2.8s timeline.
  // Conservative support includes drift, warp, pointer, outlines and antialiasing.
  float pulseFrameScale() {
    float radius = min(uResolution.x, uResolution.y) * ${PULSE_RADIUS};
    float units = radius / 1.18;
    float available = min(uResolution.x, uResolution.y) * .5 - uCellPx;
    vec3 mode = modeAt();
    float currentBound = abs(mode.x - 5.0) < .1 ? 1.8 : 1.6;
    float nextBound = abs(mode.y - 5.0) < .1 ? 1.8 : 1.6;
    float bound = mix(currentBound, nextBound, mode.z);
    return min(units, available / bound);
  }

  // Ashima simplex noise (2D), dominio público.
  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
  float snoise(vec2 v){
    const vec4 C = vec4(0.211324865405187,0.366025403784439,
                        -0.577350269189626,0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
            + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float sdCircle(vec2 p, float r) { return length(p) - r; }
  float sdRing(vec2 p, float r, float w) { return abs(length(p) - r) - w; }

  float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }

  float sdTriangle(vec2 p, float r) {
    const float k = 1.7320508;
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
  }

  float sdHexagon(vec2 p, float r) {
    const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
    p = abs(p);
    p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
    p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
  }

  float sdInfinity(vec2 p, float r) {
    float d1 = length(p - vec2(r * 0.55, 0.0)) - r * 0.62;
    float d2 = length(p + vec2(r * 0.55, 0.0)) - r * 0.62;
    float k = 0.35;
    float h = clamp(0.5 + 0.5 * (d2 - d1) / k, 0.0, 1.0);
    return mix(d2, d1, h) - k * h * (1.0 - h);
  }

  float sdCross(vec2 p, float r) {
    const float c = 0.70710678;
    vec2 p1 = mat2(c, -c, c, c) * p;
    vec2 p2 = mat2(c, c, -c, c) * p;
    return min(sdBox(p1, vec2(r, r * 0.3)), sdBox(p2, vec2(r, r * 0.3)));
  }

  // Rombo (cuadrado girado 45°) de media diagonal r, esquinas redondeadas tipo neón.
  float sdRoundDiamond(vec2 p, float r) {
    const float c = 0.70710678;
    vec2 q = mat2(c, -c, c, c) * p;
    float b = r * c;
    float k = b * .18;
    return sdBox(q, vec2(b - k)) - k;
  }

  // Doble línea con el mismo grosor y separación en celdas que los anillos.
  float sdDoubleDiamond(vec2 p, float r, float halfWidth, float gap) {
    float d = sdRoundDiamond(p, r);
    float offset = 2.0 * halfWidth + gap;
    return min(abs(d) - halfWidth, abs(d + offset) - halfWidth);
  }

  // ECLIPSE (constantes ECLIPSE de components/shapePaths.ts, medidas del flyer):
  // óvalo de tinta con un halo ámbar alrededor, corrido hacia abajo a la derecha.
  // La silueta de acento es el halo (banda entre el óvalo y su halo); el óvalo
  // se pinta en tinta aparte (gMoon). En coordenadas del shader +y es arriba.
  const float E_RATIO = ${ECLIPSE.ratio.toFixed(4)};
  const float E_ROT = ${(ECLIPSE.rotation * Math.PI / 180).toFixed(5)};
  const float E_HALO = ${ECLIPSE.halo.toFixed(4)};
  const vec2 E_HALO_OFFSET = vec2(${ECLIPSE.haloOffset[0].toFixed(4)}, ${(-ECLIPSE.haloOffset[1]).toFixed(4)});
  float eclipseMinor(float r) { return r * .52; }
  // Distancia aproximada a una elipse rotada (alcanza para el halftone).
  float sdOval(vec2 p, vec2 semi) {
    vec2 q = mat2(cos(E_ROT), sin(E_ROT), -sin(E_ROT), cos(E_ROT)) * p;
    return (length(q / semi) - 1.0) * min(semi.x, semi.y);
  }
  float sdEclipseOval(vec2 p, float r) {
    float b = eclipseMinor(r);
    return sdOval(p, vec2(b * E_RATIO, b));
  }
  float sdEclipseHaloOuter(vec2 p, float r) {
    float b = eclipseMinor(r);
    float h = b * E_HALO;
    return sdOval(p - E_HALO_OFFSET * b, vec2(b * E_RATIO + h, b + h));
  }
  float sdEclipse(vec2 p, float r) {
    return max(sdEclipseHaloOuter(p, r), -sdEclipseOval(p, r));
  }
  // Halo que se desvanece hacia afuera: 1 pegado al óvalo, 0 en el borde exterior
  // (más ancho, y por lo tanto más intenso, abajo a la derecha).
  float eclipseHaloFade(vec2 p, float r) {
    float h = eclipseMinor(r) * E_HALO;
    return clamp(.25 - sdEclipseHaloOuter(p, r) / (h * .8), 0.0, 1.0);
  }
  // Tránsito (modo 8): el halo se apaga y se vuelve a encender alrededor del óvalo.
  float transitCover() {
    float s = sin(3.14159265 * smoothstep(.06, .94, fract(uTime / 2.8)));
    return s * s;
  }

  float sdShape(vec2 p, float shapeId, float r) {
  #if SHAPE == 0
    return sdBox(p, vec2(r * 0.82));
  #elif SHAPE == 1
    return sdCircle(p, r);
  #elif SHAPE == 2
    return sdTriangle(p, r * 0.95);
  #elif SHAPE == 3
    return sdHexagon(p, r * 0.9);
  #elif SHAPE == 4
    return sdInfinity(p, r * 1.05);
  #elif SHAPE == 5
    return sdCross(p, r * 0.8);
  #elif SHAPE == 8
    return sdEclipse(p, r);
  #else
    float halfWidth = uCellPx * ${RING_STROKE_CELLS} * .5 / pulseFrameScale();
    float gap = uCellPx * ${RING_GAP_CELLS} / pulseFrameScale();
    #if SHAPE == 7
    return sdDoubleDiamond(p, r, halfWidth, gap);
    #else
    return min(sdRing(p, r, halfWidth), sdRing(p, max(halfWidth, r - 2.0 * halfWidth - gap), halfWidth));
    #endif
  #endif
  }

  #if SHAPE == 7
  float sdDiamondVariant(vec2 p, float variant, float r) {
    float halfWidth = uCellPx * ${RING_STROKE_CELLS} * .5 / pulseFrameScale();
    float gap = uCellPx * ${RING_GAP_CELLS} / pulseFrameScale();
    float base = sdDoubleDiamond(p, r, halfWidth, gap);
    if (variant < .5) return base;
    if (variant < 1.5) return min(base, abs(sdRoundDiamond(p, r * .72)) - halfWidth * .65);
    if (variant < 2.5) return min(base, min(
      abs(sdRoundDiamond(p, r * .68)) - halfWidth * .7,
      abs(sdRoundDiamond(p, r * .4)) - halfWidth * .6));
    if (variant < 3.5) return min(
      sdDoubleDiamond(p - vec2(0.0, .12), r * .88, halfWidth, gap),
      abs(sdRoundDiamond(p + vec2(0.0, .12), r * .88)) - halfWidth * .65);
    if (variant < 4.5) {
      float angle = atan(p.x, p.y);
      float broken = max(abs(sdRoundDiamond(p, r * .76)) - halfWidth,
        sin(angle * 12.0 + uTime * .65) * .025);
      return min(base, broken);
    }
    // Taller rhombus: tips stay vertical; never rotate into a square.
    vec2 q = vec2(p.x * 1.12, p.y / 1.06);
    return min(sdDoubleDiamond(q, r * .94, halfWidth, gap),
      abs(sdRoundDiamond(q, r * .6)) - halfWidth * .6);
  }
  #endif

  vec2 rotatePoint(vec2 p, float angle) {
    float c = cos(angle), s = sin(angle);
    return mat2(c, -s, s, c) * p;
  }

  // Same field, amplitude and time as the original domain warp.
  vec2 flowAt(vec2 p) {
    return vec2(snoise(p + uTime * .12), snoise(p + vec2(5.2,1.3) + uTime * .12)) * .075;
  }

  // Circular SDFs ignore rotation: rotate the field's sampling frame instead.
  // Subtract the original field before replacing it, never adding a second warp.
  vec2 printPoint(vec2 p, vec2 noiseP, float angle, float shapeId) {
    if (SHAPE != 6) return rotatePoint(p, angle);
    return p - flowAt(noiseP) + rotatePoint(flowAt(rotatePoint(noiseP, angle)), -angle);
  }

  // Eight print treatments of ONE identity. No future Season shapes.
  float sdVariant(vec2 p, vec2 noiseP, float shapeId, float variantId, float r) {
  #if SHAPE == 7
    return sdDiamondVariant(p, variantId, r);
  #else
    float d = 1.0;
    if (variantId < 0.5) d = sdShape(printPoint(p, noiseP, sin(uTime * .4) * .12, shapeId), shapeId, r);
    else if (variantId < 1.5) d = abs(sdShape(p, shapeId, r)) - .07;
    else if (variantId < 2.5) d = min(min(
      abs(sdShape(p, shapeId, r)) - .035,
      abs(sdShape(printPoint(p, noiseP, .16, shapeId), shapeId, r * .66)) - .03),
      sdShape(p, shapeId, r * .28));
    else if (variantId < 3.5) {
      // Repeat without reflecting the top row into upside-down triangles.
      vec2 q = p - sign(p) * vec2(.36 + .07 * sin(uTime * 1.5));
      d = sdShape(printPoint(q, noiseP, sin(uTime) * .16, shapeId), shapeId, r * .36);
    }
    else if (variantId < 4.5) d = abs(sdShape(printPoint(p, noiseP, .7854, shapeId), shapeId, r * .92)) - .09;
    else if (variantId < 5.5) d = min(
      abs(sdShape(p - vec2(.13, .10), shapeId, r)) - .035,
      abs(sdShape(p + vec2(.13, .10), shapeId, r)) - .035);
    else if (variantId < 6.5) d = min(
      abs(sdShape(printPoint(p, noiseP, -.25, shapeId), shapeId, r)) - .04,
      abs(sdShape(printPoint(p, noiseP, .35, shapeId), shapeId, r * .68)) - .04);
    else if (variantId < 7.5) {
      vec2 tiled = mod(p + .27, .54) - .27;
      d = max(sdShape(tiled, shapeId, .23), sdShape(p, shapeId, r * 1.05));
    }
  #if SHAPE == 8
    else {
      // Tránsito: la misma silueta; el apagado del halo se aplica en main().
      d = sdShape(p, shapeId, r);
    }
  #endif
    return d;
  #endif
  }

  // Static reduced-motion contours retain the exact pixel-based radius and stroke.
  float pulsePair(vec2 p, float radius) {
    float halfWidth = uCellPx * ${RING_STROKE_CELLS} * .5;
    float gap = uCellPx * ${RING_GAP_CELLS};
    float inner = max(halfWidth + uCellPx, radius - 2.0 * halfWidth - gap);
    if (DIAMOND) return sdDoubleDiamond(p, radius, halfWidth, gap);
    return min(sdRing(p, radius, halfWidth), sdRing(p, inner, halfWidth));
  }
  // Máscara de forma [0,1] en un punto uv dado, con warp + envolvente ya aplicados.
  float shapeMaskAt(vec2 uv, float phase) {
    vec2 aspect = uResolution.x > uResolution.y
      ? vec2(uResolution.x / uResolution.y, 1.0)
      : vec2(1.0, uResolution.y / uResolution.x);
    vec2 center = vec2(.5, .52);
    vec2 p = DOUBLE_LINE
      ? (uv - .5) * uResolution / pulseFrameScale()
      : (uv - center) * 2.0 * aspect;
    p -= vec2(sin(uTime * .25), cos(uTime * .31)) * (DIAMOND ? .025 : .09);
    vec2 noiseP = p;
    p += flowAt(noiseP) * (DIAMOND ? .22 : 1.0);
    p += uPointer * .045;
    vec3 mode = modeAt();
    float d = mix(sdVariant(p, noiseP, uShape, mode.x, 1.18), sdVariant(p, noiseP, uShape, mode.y, 1.18), mode.z);
  #if SHAPE == 8
    // Óvalo de tinta y halo desvanecido: en el tratamiento lleno (0, con su
    // misma rotación) y en el tránsito (8). Los demás tratamientos son contornos.
    vec2 q = printPoint(p, noiseP, sin(uTime * .4) * .12, uShape);
    float fullOval = 1.0 - smoothstep(-.028, .028, sdEclipseOval(q, 1.18));
    float transitOval = 1.0 - smoothstep(-.028, .028, sdEclipseOval(p, 1.18));
    float wX = mode.x < .5 || mode.x > 7.5 ? 1.0 - mode.z : 0.0;
    float wY = mode.y < .5 || mode.y > 7.5 ? mode.z : 0.0;
    gMoon = (mode.x < .5 ? fullOval : transitOval) * wX + (mode.y < .5 ? fullOval : transitOval) * wY;
    gHaloFade = mix(1.0, mix(eclipseHaloFade(q, 1.18), eclipseHaloFade(p, 1.18), mode.x > 7.5 ? 1.0 : 0.0), clamp(wX + wY, 0.0, 1.0));
  #endif
    return 1.0 - smoothstep(-.028, .028, d);
  }

  void main() {
    vec2 uv = vUv;

    // Fixed registration grid: no breathing density / crawling while scrolling.
    float phase = uTime / 2.8;
    float aspectRatio = uResolution.x / uResolution.y;
    vec2 density = DOUBLE_LINE ? uResolution / uCellPx : vec2(48.0 * aspectRatio, 48.0);
    vec2 cellUv = (floor(uv * density) + 0.5) / density;
    float mask = shapeMaskAt(cellUv, phase);
    if (DOUBLE_LINE && uTime == 0.0) {
      vec2 p = (cellUv - .5) * uResolution;
      float radius = min(uResolution.x, uResolution.y) * ${PULSE_RADIUS};
      mask = 1.0 - smoothstep(-uCellPx * .15, uCellPx * .15, pulsePair(p, radius));
    }
    float grain = fract(sin(dot(floor(uv * density), vec2(12.9898,78.233))) * 43758.5453);
    float amt = clamp((DIAMOND ? 0.0 : .045 + grain * .055) + mask * .89, 0.0, 1.0);
  #if SHAPE == 8
    // Halo que se desvanece hacia afuera; en el tránsito se apaga y se vuelve a encender.
    vec3 modeNow = modeAt();
    float transitWeight = (modeNow.x > 7.5 ? 1.0 - modeNow.z : 0.0) + (modeNow.y > 7.5 ? modeNow.z : 0.0);
    amt = clamp(.045 + grain * .055 + mask * .89 * gHaloFade * (1.0 - .9 * transitCover() * transitWeight), 0.0, 1.0);
  #endif

    vec2 grid = fract(uv * density) - 0.5;
    float cellDist = mix(length(grid), max(abs(grid.x),abs(grid.y)), .5 + .5 * sin(uTime * .7));

    float minR = 0.05;
    float maxR = 0.46;
    float dotR = mix(minR, maxR, amt);
    float aa = 0.035;
    float dot = 1.0 - smoothstep(dotR - aa, dotR + aa, cellDist);
    if (DIAMOND) dot *= mask;

    vec3 color = mix(uPaper, uAccent, dot);
  #if SHAPE == 8
    // Media densidad: se lee como óvalo oscuro sin restarle contraste al wordmark negro.
    float moonR = mix(minR, maxR, gMoon * .45);
    float moonDot = 1.0 - smoothstep(moonR - aa, moonR + aa, cellDist);
    color = mix(color, INK, moonDot * step(.02, gMoon));
  #endif
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Si el shader no está listo a los 8s, queda la imagen estática y no se reintenta en la visita. */
const COMPILE_TIMEOUT_MS = 8000;
const GAVE_UP_KEY = "format:hero-shader:off";
let gaveUpThisVisit = false;

function shaderGaveUp() {
  if (gaveUpThisVisit) return true;
  try { return sessionStorage.getItem(GAVE_UP_KEY) === "1"; } catch { return false; }
}

function giveUpShader() {
  gaveUpThisVisit = true;
  try { sessionStorage.setItem(GAVE_UP_KEY, "1"); } catch { /* Memoria alcanza. */ }
}

const yieldToMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Resuelve cuando la intro terminó (el hero deja de estar pausado) y el main thread está libre.
 * Sin intro (visita recordada, reduced motion, otra página) resuelve en el primer idle. */
function afterIntroAndIdle(paused: { current: boolean }, disposed: () => boolean) {
  return new Promise<void>((resolve) => {
    const idle = () => {
      if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 2000 });
      else setTimeout(resolve, 200);
    };
    const check = () => {
      if (disposed()) return resolve();
      if (paused.current) setTimeout(check, 150);
      else idle();
    };
    check();
  });
}

/**
 * Trama halftone estática de la forma, mientras compila el shader (o si no
 * llega nunca). Mismo color, opacidad y escala aproximada que el primer frame.
 */
const maskOf = (svgBody: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 72 72'>${svgBody}</svg>`)}")`;
const dotsOf = (color: string, fill = 92) => `radial-gradient(circle closest-side, ${color} ${fill}%, transparent 100%)`;
const CELL = "clamp(3px, .42vw + 1.4px, 6px) clamp(3px, .42vw + 1.4px, 6px)";

function StaticHalftone({ forma, accent, hidden }: { forma: Forma; accent: string; hidden: boolean }) {
  const double = isDoubleLine(forma);
  const eclipse = isEclipse(forma);
  const layer = (mask: string, style: CSSProperties) => ({
    position: "absolute" as const, inset: 0, maskImage: mask, WebkitMaskImage: mask,
    maskSize: "100% 100%", WebkitMaskSize: "100% 100%", ...style,
  });
  const { cx, cy, rx, ry, rotation, halo } = ECLIPSE_72;
  const ellipse = (e: { cx: number; cy: number; rx: number; ry: number }) =>
    `<ellipse cx='${e.cx}' cy='${e.cy}' rx='${e.rx}' ry='${e.ry}' transform='rotate(${rotation} ${e.cx} ${e.cy})' fill='white'/>`;
  return (
    <div aria-hidden data-hero-static
      className={`pointer-events-none absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${hidden ? "opacity-0" : "opacity-60"}`}
      style={{ containerType: "size" }}>
      <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2" style={{
        top: double ? "50%" : "52%",
        width: `calc(min(100cqw, 100cqh) * ${double ? .76 : eclipse ? 1.05 : 1.4})`,
        aspectRatio: "1",
      }}>
        {eclipse ? <>
          {/* Halo ámbar, el papel tapa su centro y encima el óvalo de tinta a media densidad (como el shader). */}
          <div style={layer(maskOf(ellipse(halo)), { backgroundImage: dotsOf(accent), backgroundSize: CELL })} />
          <div className="bg-paper" style={layer(maskOf(ellipse({ cx, cy, rx, ry })), {})} />
          <div style={layer(maskOf(ellipse({ cx, cy, rx, ry })), { backgroundImage: dotsOf("var(--color-ink)", 55), backgroundSize: CELL })} />
        </> : <div style={layer(maskOf(`<path d='${getShapePath(forma)}' fill='white'/>`), { backgroundImage: dotsOf(accent), backgroundSize: CELL })} />}
      </div>
    </div>
  );
}

/**
 * Fondo animado del hero: trama halftone a pantalla completa donde la
 * forma de la Season se arma y disuelve en loop, deformada por un flow
 * field de ruido (domain warping) evaluado sobre un SDF. Un único plano +
 * shader custom, sin partículas ni geometría instanciada.
 *
 * Vive sólo en el hero. Decorativo: mientras compila (o si WebGL, three o el
 * shader fallan) queda una trama estática de la forma. El programa se compila
 * para la forma de la Season activa sola, después de la intro y en idle; con
 * KHR_parallel_shader_compile la compilación no bloquea el main thread.
 * Respeta prefers-reduced-motion (un frame estático). Pausa fuera de
 * viewport / pestaña oculta.
 */
export default function HeroBackground({
  forma,
  accent,
  paused = false,
}: {
  forma: Forma;
  accent: string;
  paused?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState(false);
  const shape = normalizeForma(forma);
  const diamond = shape === "double-diamond";
  const pausedRef = useRef(paused);
  const updateRef = useRef<() => void>(() => {});
  useEffect(() => { pausedRef.current = paused; updateRef.current(); }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    let disposed = false;
    let cleanup = () => {};
    setPainted(false);
    if (shaderGaveUp()) { heroMark("static-only"); return; }

    (async () => {
      // three (~1 MB de JS), el contexto WebGL (~300ms de IPC con la GPU) y la
      // compilación arrancan cuando termina la intro y hay un momento libre:
      // nada de eso compite con la intro. Mientras, se ve la trama estática.
      heroMark("deferred");
      await afterIntroAndIdle(pausedRef, () => disposed);
      if (disposed) return;
      let THREE: typeof import("three");
      heroMark("three-import");
      try {
        THREE = await import("three");
      } catch {
        return;
      }
      heroMark("three-ready");
      // Ceder el main thread entre evaluar three, crear el contexto y compilar:
      // tres tareas cortas en vez de una larga.
      await yieldToMain();
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      heroMark("context-start");
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power" });
      } catch {
        return;
      }
      heroMark("context-end");
      // Sin el getProgramParameter(LINK_STATUS) sincrónico del primer uso en producción.
      renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const uniforms = {
        // Double outlines start fully visible, also in reduced motion.
        uTime: { value: isDoubleLine(shape) ? 0 : .7 },
        uCellPx: { value: CELL_DESKTOP },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uAccent: { value: new THREE.Vector3(...hexToVec3(accent)) },
        uPaper: { value: new THREE.Vector3(...hexToVec3(diamond ? "#ffffff" : PAPER)) },
        uPointer: { value: new THREE.Vector2(0, 0) },
      };

      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        defines: { SHAPE: SHAPE_INDEX[shape] },
        uniforms,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      scene.add(mesh);
      const release = () => {
        mesh.geometry.dispose();
        material.dispose();
        renderer.dispose();
      };

      // Compilar antes del primer render: con KHR_parallel_shader_compile, en otro
      // hilo; sin la extensión, el primer uso bloquea, pero el programa de una sola
      // forma es chico y ya pasó la intro.
      const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
      await yieldToMain();
      if (disposed) { release(); return; }
      heroMark("compile-start", { parallel });
      let timer = 0;
      const compiling = renderer.compileAsync(scene, camera).then(() => true, () => false);
      const ready = await Promise.race([
        compiling,
        new Promise<false>((resolve) => { timer = window.setTimeout(() => resolve(false), COMPILE_TIMEOUT_MS); }),
      ]);
      clearTimeout(timer);
      // compileAsync no se puede cancelar: consulta isReady() cada 10ms hasta que el
      // programa esté listo. Para abandonarlo, ese programa deja de esperar y se
      // libera recién cuando la promesa resuelve (liberar antes rompe su loop).
      const abandon = () => {
        const program = (renderer.properties.get(material) as { currentProgram?: { isReady: () => boolean } }).currentProgram;
        if (program) program.isReady = () => true;
        void compiling.finally(release);
      };
      if (disposed) { if (ready) release(); else abandon(); return; }
      if (!ready) {
        heroMark("compile-timeout");
        giveUpShader();
        abandon();
        return;
      }
      heroMark("compile-ready");

      let lastW = 0;
      let lastH = 0;
      function resize(width: number, height: number) {
        if (!width || !height || (lastW === width && lastH === height)) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, width < 768 ? 1 : 1.5));
        renderer.setSize(width, height, false);
        uniforms.uResolution.value.set(
          width * renderer.getPixelRatio(),
          height * renderer.getPixelRatio(),
        );
        uniforms.uCellPx.value = (width < 768 ? CELL_MOBILE : CELL_DESKTOP) * renderer.getPixelRatio();
        const first = !lastW;
        lastW = width;
        lastH = height;
        if (first) heroMark("first-render-start");
        renderer.render(scene, camera);
        if (first) heroMark("first-render-end");
        setPainted(true);
      }
      resize(parent.clientWidth, parent.clientHeight);
      // Observe the stable svh host, not browser chrome resize events.
      const ro = new ResizeObserver(([entry]) => resize(entry.contentRect.width, entry.contentRect.height));
      ro.observe(parent);

      // Puntero: posición relativa al centro del hero, suavizada.
      const pointerTarget = { x: 0, y: 0 };
      const pointerCurrent = { x: 0, y: 0 };
      function onPointerMove(e: PointerEvent) {
        if (e.pointerType !== "mouse" || !running) return;
        const r = parent!.getBoundingClientRect();
        pointerTarget.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointerTarget.y = -((e.clientY - r.top) / r.height - 0.5) * 2;
      }
      const resetPointer = () => { pointerTarget.x = 0; pointerTarget.y = 0; };
      parent.addEventListener("pointermove", onPointerMove, { passive: true });
      parent.addEventListener("pointerleave", resetPointer);

      let raf = 0;
      let inView = true;
      let running = false;
      let previousTime = 0;

      function updateRunning() {
        const next = inView && !document.hidden && !motion.matches && !pausedRef.current;
        canvas!.dataset.motion = next ? "running" : "paused";
        if (next === running) return;
        running = next;
        previousTime = 0;
        cancelAnimationFrame(raf);
        if (running) raf = requestAnimationFrame(frame);
      }

      function frame(t: number) {
        if (!running) return;
        // Elapsed visible time, so resuming never jumps to another shape.
        const dt = previousTime ? Math.min((t - previousTime) / 1000, .05) : 0;
        previousTime = t;
        uniforms.uTime.value += dt;
        pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.06;
        pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.06;
        uniforms.uPointer.value.set(pointerCurrent.x, pointerCurrent.y);
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      }

      const io = new IntersectionObserver((entries) => {
        for (const e of entries) inView = e.isIntersecting;
        updateRunning();
      });
      io.observe(parent);

      const onVisibility = () => updateRunning();
      document.addEventListener("visibilitychange", onVisibility);
      motion.addEventListener("change", updateRunning);
      updateRef.current = updateRunning;
      updateRunning();

      cleanup = () => {
        io.disconnect();
        ro.disconnect();
        updateRef.current = () => {};
        document.removeEventListener("visibilitychange", onVisibility);
        motion.removeEventListener("change", updateRunning);
        parent.removeEventListener("pointermove", onPointerMove);
        parent.removeEventListener("pointerleave", resetPointer);
        cancelAnimationFrame(raf);
        release();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [shape, accent, diamond]);

  return (
    <>
    <StaticHalftone forma={shape} accent={accent} hidden={painted} />
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`absolute inset-0 h-full w-full transition-opacity duration-300 motion-reduce:transition-none ${painted ? "opacity-60" : "opacity-0"}`}
    />
    </>
  );
}
