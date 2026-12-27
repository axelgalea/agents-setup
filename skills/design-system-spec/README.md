# Crear un sistema de diseño a partir de una referencia

`design-system-spec` estudia una captura, un sitio, un archivo de diseño o la interfaz de un proyecto. El resultado es un `DESIGN.md` que permite diseñar otra pantalla con el mismo criterio visual.

## Cómo pedirlo

> Usa estas capturas para crear el sistema de diseño de mi aplicación. La primera define la composición y la segunda muestra los estados de los controles. Explica cómo adaptarías la vista de detalle a un teléfono.

> Me interesa la tipografía y el tratamiento de las fotos de esta revista. Mantén la navegación y los colores de nuestra tienda. Escribe la guía y aplica los cambios al tema.

> Compara nuestra página de resultados con esta referencia a 1280 px. Dime qué diferencias cambian la jerarquía y qué corregirías primero. Entrega solo el diagnóstico.

Una captura completa ayuda a entender la composición. Una segunda vista con otro ancho o estado permite distinguir una decisión recurrente de una excepción. Si conoces el ancho de la ventana, la fuente o las restricciones de marca, inclúyelos. Con una sola imagen también se puede trabajar.

## Qué entrega

La guía se guarda en el documento de diseño del proyecto o en `.agents/ui/DESIGN.md`. El agente distingue lo que observó, lo que estimó y lo que propone para situaciones que la referencia no muestra. Si el proyecto ya define valores en su tema, la guía explica cuándo usarlos. Si todavía no hay código, incluye valores iniciales para poder implementar la primera vista.

La [guía de ejemplo](references/example.md) parte de una cartelera de teatro. La columna de horarios permite comparar funciones de un vistazo. La guía explica qué hacer con esa columna cuando falta una foto, el título ocupa tres líneas o la página describe una sala.

Una auditoría deja los archivos intactos. El agente modifica el tema solo cuando el pedido incluye su implementación. La [inspección en el navegador](references/inspection.md) es opcional.

## Cómo comprobar si funciona

Entrega la guía a alguien que no haya visto la referencia. Pídele que diseñe una pantalla distinta. Compara la jerarquía, la densidad, las alineaciones, los recortes y el uso del color. Si dos resultados incompatibles cumplen la guía, busca qué decisión quedó abierta.

En este repositorio, `create-plan` puede programar una primera vista para revisar antes de repartir las demás. `ui-craft` consulta la guía, el tema y los componentes reales para construirla. La extracción de la guía funciona por sí sola.

Para probar el inspector desde el directorio de la habilidad, ejecuta `node --test scripts/inspect.test.mjs`. La prueba usa una página local y un perfil temporal de Chromium. Si no hay un navegador disponible, revisa qué pruebas se omitieron.
