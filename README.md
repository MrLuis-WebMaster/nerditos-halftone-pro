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


## v1.2: lienzo y presets de tela
Importa el documento activo con el fondo no deseado oculto. El plugin vincula ese documento. Los cambios de parámetros se envían automáticamente al lienzo tras una breve pausa; se genera una capa temporal opaca de simulación de tela (vista aproximada de hasta 1200 px, ampliada al tamaño de lienzo), sin tocar las capas originales. Quitar vista previa la elimina y muestra el original. No edites o guardes con la capa TEMP activa; si cierras el panel sin quitarla, puedes ocultarla o borrarla manualmente. Antes de aplicar, revisa el recorte central 1:1. Aplicar como capa procesa a resolución original, inserta el PNG transparente como capa y retira la vista previa. Si está marcada la opción de ocultar originales, sus capas quedan ocultas, no borradas. Puedes volver a mostrarlas desde Capas. Nuevo documento conserva el método anterior. Los presets son puntos de partida ajustables, no calibraciones de RIP ni sustitutos de prueba física.

La mensajería se serializa y valida el documento objetivo y dimensiones. La duplicación y transformación de capas usan el modelo de Photopea, y requieren validación real en el editor. Si fallan se conserva el método de exportación PNG / documento nuevo. No se modifican los documentos originales durante la vista previa salvo por la capa temporal.

## v1.3 — Photopea primero
Al abrir el panel en Photopea se conecta automáticamente con el documento activo; si no hay ninguno abierto espera a que abras uno. La web independiente queda como alternativa. Ajusta los controles y el lienzo se actualiza en cuanto Photopea termina de recibir la última trama disponible (actualizaciones agrupadas cada 120 ms, sin solapar mensajes al editor). La vista auxiliar se puede desplegar para inspeccionar un recorte real 1:1. El lienzo usa una simulación opaca temporal de hasta 1600 px y media de cobertura para tramas menores que un píxel visible; no es una capa final ni una prueba física DTF. Aplicar al diseño genera el PNG binario a resolución original y lo coloca en una capa. Usa Ver original antes de editar o guardar el archivo; luego sincroniza para volver a capturar los cambios. Los presets conservan tamaño, DPI, ángulo y forma personalizados. Si cambias de documento, sincroniza explícitamente para evitar aplicar sobre otro archivo. Los tiempos dependen de Photopea y de la resolución; no se garantiza 60 FPS. Se requiere prueba real en Photopea.

## v1.4 — una sola pestaña
El panel se conecta automáticamente al documento activo y consulta cambios de pestaña cada 1,6 s cuando está libre. Sincronización manual en Conexión y recuperación, solo para recuperar o releer cambios internos del PSD. No se envía ningún PNG como ArrayBuffer al editor: se usa app.open(dataURL, null, true) para insertar un objeto inteligente en el documento activo. Se verifica el número de pestañas, el documento y la alineación; no hay fallback que abra otro documento. Se recuperan capas temporales del plugin de sesiones anteriores y se conserva el original. La URL de datos es local, no sube imágenes, pero añade memoria base64. Requiere validar app.open con data URI, orden de capas y transformaciones en Photopea real; los tests son simulados. La descarga PNG conserva dimensiones y alfa binario aunque la integración no pueda colocar el resultado.

## v1.5 — ciclo de vida y validación
Abrir el panel no genera una capa; la primera modificación del control activa la vista previa. Se usa un nombre estable, y al reconectar se eliminan capas TEMP / Vista previa / Pendiente del plugin. El cierre intenta retirar la vista; la reapertura limpia residuos si el editor no entregó el evento de cierre. La captura excluye resultados anteriores; si hay una única capa original oculta por un resultado previo se lee temporalmente y se restaura su visibilidad. Para un PSD con varias capas ocultas, actívalas manualmente. Antes de aplicar se rechaza cualquier resultado con cero píxeles opacos. Se coloca una capa pendiente, se exporta aislada desde Photopea restaurando la visibilidad después y se verifica por bloques su tamaño, cantidad de píxeles opacos, ausencia de alfa parcial y huella del patrón alfa. Solo entonces se sustituyen las capas generadas y se ocultan originales si se eligió esa opción. Si falla, se retira la capa pendiente y la vista previa y queda la descarga PNG disponible. La comprobación aumenta el tiempo de aplicación y el consumo de memoria, pero evita aceptar una capa vacía. Pruebas simuladas; falta validar en Photopea real el motivo de la capa vacía.
