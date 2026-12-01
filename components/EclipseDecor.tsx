import styles from "./eclipse-decor.module.css";

/**
 * Telones de ECLIPSE enmarcando el hero: caída izquierda, caída derecha y
 * cenefa superior (public/eclipse, ver CREDITS.md). Estático, decorativo y sin
 * eventos de puntero; se monta sólo con la Season Eclipse activa.
 */
export default function EclipseDecor() {
  return (
    <div aria-hidden className={styles.decor} data-eclipse-decor>
      <div className={`${styles.piece} ${styles.left}`} />
      <div className={`${styles.piece} ${styles.right}`} />
      <div className={`${styles.piece} ${styles.valance}`} />
    </div>
  );
}
