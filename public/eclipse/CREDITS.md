# Telones de Eclipse

Tres recortes de dos diseños históricos de telón de teatro. No son tres obras originales.

## chenavard

- Obra: Design for a Theater Curtain MET DP841161.jpg
- Autor: Aimé Chenavard (1798–1838). Fecha: 1818–1838.
- Colección: The Metropolitan Museum of Art, 58.601.2.
- Fuente: https://commons.wikimedia.org/wiki/File:Design_for_a_Theater_Curtain_MET_DP841161.jpg
- Museo: https://www.metmuseum.org/art/collection/search/395676
- Archivo: https://upload.wikimedia.org/wikipedia/commons/1/1c/Design_for_a_Theater_Curtain_MET_DP841161.jpg
- Licencia de la imagen: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Verificación: ficha de Commons y metadatos imageinfo/extmetadata (LicenseShortName y LicenseUrl); comprobados al generar.
- SHA-256 del original: 35992102adffc042e219a780a9f400641db2b80055173c75422b407d69396428
- Piezas: curtain-left, curtain-right.

## ciceri

- Obra: Design for a Stage Curtain MET DP809810.jpg
- Autor: Eugène Cicéri (1813–1890). Fecha: 1830–1890.
- Colección: The Metropolitan Museum of Art, 53.529.48.
- Fuente: https://commons.wikimedia.org/wiki/File:Design_for_a_Stage_Curtain_MET_DP809810.jpg
- Museo: https://www.metmuseum.org/art/collection/search/357871
- Archivo: https://upload.wikimedia.org/wikipedia/commons/2/2b/Design_for_a_Stage_Curtain_MET_DP809810.jpg
- Licencia de la imagen: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Verificación: ficha de Commons y metadatos imageinfo/extmetadata (LicenseShortName y LicenseUrl); comprobados al generar.
- SHA-256 del original: 03fbfd7e6528971d9b8be686e2e422dc76064b3fc18f6e5d362873c03648aea6
- Piezas: valance-wide.

## Tratamiento

Recorte manual del contorno, grises y contraste por percentiles. Dos capas por pieza, del mismo tamaño y alineadas píxel a píxel: base (silueta sólida, sin trama; en el sitio, crema #E8DCC4) y shade (trama de puntos sólo en las zonas oscuras del grabado, pliegues y sombras, por encima del umbral --shade-threshold; en el sitio, cobre #7A3A06 sobre la base). Negro puro; alpha binario (0/255). WebP lossless. Tamaños de 800 y 1600px en el lado largo; celda de 6px a 800 y 12px a 1600.

## Descartes

- Cenefa con pliegues (Cicéri): se leía como banderín; retirada.
- Borde recogido (Chenavard): corte raro arriba a la izquierda; retirado.
- Wellcome M0016872: Commons indica CC BY 4.0; no cumple el filtro PD/CC0.
- Curtain-939464.jpg: CC0 verificada, pero no permite extraer cenefas o recogidos; descartada por composición.
- Practical drapery cutting and designing (1897): PD verificado en Commons; descartado por resolución y contexto doméstico.

## Reproducir

Desde la raíz: node scripts/assets/prepare-eclipse.mjs [destino] [--cell 6] [--shade-threshold 0.5]

Procesador genérico: node scripts/assets/process.mjs <origen> <destino> [--cell 6] [--shade-threshold 0.5]

Requiere Node 22 y sharp (disponible en las dependencias locales de Next). La preparación descarga las fuentes y comprueba CC0; los originales y recortes intermedios quedan en una carpeta temporal. No hubo un procesador de Jungle en las ramas disponibles: se creó uno nuevo, sin compatibilidad previa que verificar.

## Tipografía de la lámina

Inter, Rasmus Andersson / Inter Project Authors. SIL Open Font License 1.1 (INTER-LICENSE.txt). Subconjunto latin de la fuente variable ya usada por el sitio mediante next/font/google; copia del archivo local de build, sin cambios. Fuente y licencia: https://github.com/google/fonts/tree/main/ofl/inter . Esta fuente es un recurso auxiliar de la lámina, no una imagen de telón.
