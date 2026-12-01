import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// Pure production modules only: no database, HTTP requests or SQL execution.
async function moduleUrl(file) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  for (const match of outputText.matchAll(/from "@\/(.*?)"/g)) {
    outputText = outputText.replace(match[0], `from "${await moduleUrl(`${match[1]}.ts`)}"`);
  }
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}

const { PULSE, PULSE_FECHAS } = await import(await moduleUrl("lib/season-pulse.ts"));
const { JUNGLE, JUNGLE_FECHAS } = await import(await moduleUrl("lib/season-jungle.ts"));
const { ECLIPSE_SEASON, ECLIPSE_FECHAS } = await import(await moduleUrl("lib/season-eclipse.ts"));
const { getDevSeasonOverride, getDevPreview } = await import(await moduleUrl("lib/season-previews.ts"));
const { normalizeForma, isForma, isEclipse, isDoubleLine, shapeIntroVariant } = await import(await moduleUrl("lib/season-shape.ts"));
const { SHAPE_PATHS, getShapePath, ECLIPSE } = await import(await moduleUrl("components/shapePaths.ts"));
const { SEASON_SEQUENCE, getNextSeason } = await import(await moduleUrl("lib/season-sequence.ts"));
const { getIntroSeasons } = await import(await moduleUrl("lib/season-intro.ts"));

test("Pulse becomes active in the October gap without changing Ascent's identity", () => {
  const previous = { slug: "ascent", numero: "002", forma: "triangle", colores: ["#7B3FE4"],
    fechaInicio: "2026-09-11", fechaFin: "2026-10-02" };
  assert.equal(getIntroSeasons([previous, PULSE], "2026-10-05").current, PULSE);
  assert.equal(getIntroSeasons([previous, PULSE], "2026-09-25").current, previous);
  assert.equal(previous.forma, "triangle");
  assert.deepEqual(previous.colores, ["#7B3FE4"]);
  assert.deepEqual(PULSE_FECHAS.map((f) => [f.fecha, f.especial]), [
    ["2026-10-09", true], ["2026-10-16", false], ["2026-10-23", false], ["2026-10-30", false],
  ]);
});

test("the Pulse override supports local production builds but never Vercel production", () => {
  const original = { nodeEnv: process.env.NODE_ENV, vercelEnv: process.env.VERCEL_ENV, override: process.env.NEXT_PUBLIC_SEASON_OVERRIDE };
  try {
    for (const nodeEnv of ["production", "test", "development"]) {
      process.env.NODE_ENV = nodeEnv;
      process.env.NEXT_PUBLIC_SEASON_OVERRIDE = "pulse";
      for (const vercelEnv of [undefined, "development", "preview", "production"]) {
        if (vercelEnv === undefined) delete process.env.VERCEL_ENV;
        else process.env.VERCEL_ENV = vercelEnv;
        assert.equal(getDevSeasonOverride(), vercelEnv === "production" ? null : PULSE);
      }
    }
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_SEASON_OVERRIDE;
    assert.equal(getDevSeasonOverride(), null);
    process.env.NEXT_PUBLIC_SEASON_OVERRIDE = "unknown";
    assert.equal(getDevSeasonOverride(), null);
    process.env.NEXT_PUBLIC_SEASON_OVERRIDE = "__proto__";
    assert.equal(getDevSeasonOverride(), null);
    process.env.NEXT_PUBLIC_SEASON_OVERRIDE = "jungle";
    assert.equal(getDevSeasonOverride(), JUNGLE);
    assert.equal(getDevPreview().fechas, JUNGLE_FECHAS);
    process.env.NEXT_PUBLIC_SEASON_OVERRIDE = "eclipse";
    assert.equal(getDevSeasonOverride(), ECLIPSE_SEASON);
    assert.equal(getDevPreview().fechas, ECLIPSE_FECHAS);
    process.env.VERCEL_ENV = "production";
    assert.equal(getDevSeasonOverride(), null);
    assert.equal(getDevPreview(), null);
    delete process.env.VERCEL_ENV;
  } finally {
    for (const [key, value] of [["NODE_ENV", original.nodeEnv], ["VERCEL_ENV", original.vercelEnv], ["NEXT_PUBLIC_SEASON_OVERRIDE", original.override]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("unrecognized shapes, missing values and prototype keys fall back safely", () => {
  for (const value of ["future-shape", "__proto__", "constructor", "", null, undefined, 6]) {
    assert.equal(normalizeForma(value), "square");
    assert.equal(getShapePath(value, "fallback"), getShapePath("square", "fallback"));
  }
  assert.equal(normalizeForma("double-circle"), "double-circle");
  assert.equal(normalizeForma("triangle"), "triangle");
  assert.equal(getShapePath("double-circle", "one"), SHAPE_PATHS["double-circle"]);
  assert.equal(getShapePath("double-circle", "two"), SHAPE_PATHS["double-circle"]);
});

test("Jungle: double-diamond shape and November Fridays with the opening on 06.11", () => {
  assert.equal(normalizeForma("double-diamond"), "double-diamond");
  assert.equal(getShapePath("double-diamond", "one"), SHAPE_PATHS["double-diamond"]);
  assert.equal(JUNGLE.forma, "double-diamond");
  assert.deepEqual(JUNGLE_FECHAS.map((f) => [f.fecha, f.especial]), [
    ["2026-11-06", true], ["2026-11-13", false], ["2026-11-20", false], ["2026-11-27", false],
  ]);
  // Entre Pulse y Jungle, la activa es la próxima: Jungle.
  assert.equal(getIntroSeasons([PULSE, JUNGLE], "2026-11-02").current, JUNGLE);
  assert.equal(getIntroSeasons([PULSE, JUNGLE], "2026-11-02").previous, PULSE);
});

test("Eclipse: two-disc shape, December Fridays with the opening on 04.12", () => {
  assert.equal(normalizeForma("eclipse"), "eclipse");
  assert.equal(isForma("eclipse"), true);
  assert.equal(isEclipse("eclipse"), true);
  assert.equal(isDoubleLine("eclipse"), false);
  assert.equal(getShapePath("eclipse", "one"), SHAPE_PATHS.eclipse);
  // Óvalo del flyer: más ancho que alto, inclinado hacia abajo a la derecha, con
  // el halo corrido hacia abajo a la derecha (más intenso de ese lado).
  assert.ok(ECLIPSE.ratio > 1.1 && ECLIPSE.ratio < 1.3);
  assert.ok(ECLIPSE.rotation > 0);
  assert.ok(ECLIPSE.haloOffset[0] > 0 && ECLIPSE.haloOffset[1] > 0);
  assert.ok(ECLIPSE.halo > Math.hypot(...ECLIPSE.haloOffset), "el halo rodea todo el borde");
  assert.equal(ECLIPSE_SEASON.forma, "eclipse");
  assert.equal(ECLIPSE_SEASON.intro.motion, "eclipse");
  assert.equal(ECLIPSE_SEASON.intro.text, "BEFORE THE LIGHT RETURNS.");
  assert.equal(ECLIPSE_SEASON.aftermovieUrl, undefined);
  assert.deepEqual(ECLIPSE_SEASON.colores, ["#A65A08", "#7A3A06", "#F5B324", "#FDE3B0", "#FFFFFF"]);
  assert.deepEqual(ECLIPSE_FECHAS.map((f) => [f.fecha, f.especial]), [
    ["2026-12-04", true], ["2026-12-11", false], ["2026-12-18", false],
  ]);
  // Entre Jungle y Eclipse, la activa es la próxima: Eclipse; Jungle queda como anterior.
  assert.equal(getIntroSeasons([JUNGLE, ECLIPSE_SEASON], "2026-11-30").current, ECLIPSE_SEASON);
  assert.equal(getIntroSeasons([JUNGLE, ECLIPSE_SEASON], "2026-11-30").previous, JUNGLE);
  assert.equal(shapeIntroVariant({ forma: "eclipse", motion: "eclipse" }), "eclipse");
  // Catálogo de "Qué es FORMAT": Eclipse es la 005 y la última, sin adelanto de la siguiente.
  assert.equal(SEASON_SEQUENCE.at(-1).forma, "eclipse");
  assert.deepEqual(getNextSeason({ numero: "005" }), { siguiente: null, restantes: 0 });
});
