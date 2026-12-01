"use client";

import { useEffect, useState, type CSSProperties } from "react";
import styles from "./eclipse-valance.module.css";

/** Lamparitas de sobra para cualquier ancho; las que caen fuera de pantalla no se ven. */
const BULBS = 64;

/**
 * Cenefa de ECLIPSE bajo el nav (todas las páginas mientras la Season activa sea
 * Eclipse): franja crema en festón con sombras cobre en trama y una guirnalda que
 * cuelga de cada onda y se enciende escalonada una vez al cargar. Fija como el
 * header, sin eventos de puntero y sin ocupar lugar en el flujo.
 */
export default function EclipseValance() {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setLit(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div aria-hidden className={styles.valance} data-eclipse-valance>
      <div className={styles.cloth} />
      {Array.from({ length: BULBS }, (_, i) => (
        <span key={i} className={styles.bulb} data-lit={lit || undefined}
          style={{ left: `calc(var(--wave) * ${i} + var(--wave) / 2)`, transitionDelay: `${120 + i * 30}ms` } as CSSProperties} />
      ))}
    </div>
  );
}
