/**
 * Marcas de performance de la intro y del hero (diagnóstico de fluidez).
 * Sólo `performance.mark`: no cambia el comportamiento y se lee con
 * `performance.getEntriesByType("mark")` filtrando el prefijo "intro:" o "hero:".
 */
export function introMark(name: string, detail?: Record<string, unknown>) {
  try { performance.mark(`intro:${name}`, detail ? { detail } : undefined); } catch { /* Sin Performance API. */ }
}

export function heroMark(name: string, detail?: Record<string, unknown>) {
  try { performance.mark(`hero:${name}`, detail ? { detail } : undefined); } catch { /* Sin Performance API. */ }
}

/**
 * Marca `intro:phase:<nombre>` cuando el tiempo real del timeline cruza el
 * inicio de cada fase. Lee `time` de los controles de Motion en cada frame,
 * así refleja lo que efectivamente se animó y no lo que se programó.
 */
export function trackPhases(controls: () => { time: number } | undefined, phases: [string, number][]) {
  const pending = [...phases].sort((a, b) => a[1] - b[1]);
  let raf = 0;
  const tick = () => {
    const time = controls()?.time ?? 0;
    while (pending.length && time >= pending[0][1]) {
      const [name, at] = pending.shift()!;
      introMark(`phase:${name}`, { at, time });
    }
    if (pending.length) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
