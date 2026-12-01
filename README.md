# NERDITOS Halftone Pro

Plugin independiente para Photopea, orientado a DTF. Procesamiento RGBA local en un Web Worker; no requiere backend o claves. La salida conserva dimensiones y solo admite alfa 0 o 255.

## Publicación (una sola vez)
En [Settings → Pages](https://github.com/MrLuis-WebMaster/nerditos-halftone-pro/settings/pages) seleccionar Deploy from a branch, main, / (root), Save. Esperar publicación de https://mrluis-webmaster.github.io/nerditos-halftone-pro/.

## Instalar
Descargar [plugin.json](https://mrluis-webmaster.github.io/nerditos-halftone-pro/plugin.json). En Photopea: Window → Plugins → Add Plugin y seleccionar el JSON. También se puede abrir https://mrluis-webmaster.github.io/nerditos-halftone-pro/ y usar Abrir Photopea con plugin. El panel carga desde Pages, las actualizaciones son automáticas.

## Usar
1. Abrir diseño y ocultar capas de fondo no deseadas. Importar documento activo (composición visible como PNG).
2. Elegir modo, tamaño px/LPI, ángulo, forma, color de tela, tinta, densidad y tratamiento de alfa.
3. La vista previa automática se reduce a 1200 px; comprobar detalle con el recorte central 100% y generar a resolución completa. Exportar PNG o enviar a Photopea como otro documento, sin modificar el original.

El modo estricto borra cualquier píxel con alfa original menor de 255. Umbral convierte los restantes en opacos. Trama de alfa convierte la cobertura en puntos. El modo eliminar color de tela descarta píxeles cercanos al color elegido; no es segmentación semántica. La tolerancia y densidad requieren ajuste según diseño y proveedor. DPI es metadato de impresión y no aumenta resolución. Desde v1.1 no hay un límite fijo de megapíxeles: el motor procesa bloques de hasta 2048 × 128 px, conserva coordenadas globales de la trama y comprime PNG por bandas. El navegador todavía debe poder decodificar el original y almacenar el PNG comprimido; Photopea tiene sus propios límites de memoria. Presets guardados localmente si el navegador lo permite. La preview reducida es aproximada. Los PNG no contienen una capa específica para tinta blanca ni perfiles de un RIP.

## Pruebas
`node test.mjs` (Node moderno). 189 comprobaciones originales, más pruebas de continuidad por bloques de RGBA, formas, colores, tamaños, eliminación por umbral y modo estricto. La prueba de integración real con Photopea debe efectuarse luego de publicar: importar, generar, verificar PNG, abrir resultado y comprobar original intacto.

API oficial: https://www.photopea.com/api/plugins y https://www.photopea.com/api/live.
