# Design System Engineering Guide (`design-system-spec`)

> **Nota de arquitectura agéntica:** Este `README.md` está escrito **para humanos** (ingenieros que quieren entender el *por qué* de cada decisión y dominar diseño de sistemas a nivel profesional sin ser diseñadores gráficos). Los agentes **no** cargan este archivo durante la ejecución normal para ahorrar tokens y evitar ruido en el contexto; los agentes solo leen `SKILL.md` (`<=150` líneas) y `references/*.md` bajo demanda.

---

## 1. La filosofía central: Diseño como ingeniería determinística

> *"Bad programmers worry about the code. Good programmers worry about data structures and their relationships."* — Linus Torvalds

Un error clásico en equipos de ingeniería es tratar el diseño visual como "arte subjetivo" o dejar que un LLM escriba archivos `.css` a mano cada vez que nace un proyecto o pantalla. Eso falla por tres razones:

1. **Deriva silenciosa (drift):** Un día alguien usa `bg-slate-900`, otro día `#111827`, otro día `z-[999]`. A los 3 meses cambiar el tema o arreglar dark mode requiere tocar 150 archivos.
2. **Alucinación de accesibilidad:** Un modelo de lenguaje no "ve" contraste matemático en hexadecimales; puede elegir un gris elegante que tiene contraste `2.8:1` y es ilegible en un monitor con luz natural.
3. **Sobrecarga de contexto agéntico:** Meter 500 líneas de valores de color crudos en el prompt de un agente que solo construye una tabla de facturas quema tokens y degrada la atención del modelo.

La solución profesional divide el problema en **tres artefactos con una sola fuente de verdad (SSOT)** y un **compilador determinístico**:

```text
.agents/ui/tokens.dtcg.json  ──┐
  (W3C DTCG 2025.10, OKLCH)    │
                               ├──▶ node scripts/ds-sync.mjs apply
.agents/ui/design-system.json ─┘        │
  (Manifiesto v2 / Grafo DAG)           ├─ 1. Valida esquema + referencias del grafo L1->L4
                                        ├─ 2. Calcula contraste WCAG 2.1 exacto (OKLCH -> sRGB)
                                        ├─ 3. Compila src/styles/tokens.css (Tailwind v4 @theme inline)
                                        ├─ 4. Inyecta @import "./tokens.css" en globals.css (idempotente)
                                        ├─ 5. Exporta registry-theme.json (compatible shadcn/effectcn)
                                        └─ 6. (Opcional) Instala primitivos L1 faltantes
```

El diseño ocurre en JSON estructurado; el CSS se **compila**, nunca se edita a mano.

---

## 2. Por qué `.agents/ui/` separa dos archivos JSON

| Archivo | Consumidor principal | Estándar | Por qué existe separado |
| :--- | :--- | :--- | :--- |
| **`.agents/ui/tokens.dtcg.json`** | Compilador (`ds-sync.mjs`), Figma, Style Dictionary, Design System Studio | **W3C DTCG (2025.10)** | Contiene los números exactos (OKLCH, medidas, radios, duraciones, modos light/dark). Un worker que programa una pantalla `L4` jamás necesita leer coordenadas OKLCH. |
| **`.agents/ui/design-system.json`** | Orquestadores (`create-plan`), workers (`ui-craft`), auditor (`ui-ds.mjs`) | **Manifiesto Agéntico v2.0** | Es un grafo liviano y consultable: rutas de capas, cómo instalar CSS (`install`), glosario cerrado, arquetipos, contratos `L2`/`L3` (`uses`, `consumers`, `slots`, `events`, `states`) y reglas de gobernanza. |
| **`.agents/ui/SPEC.md`** *(opcional)* | Humanos / Stakeholders / PRs | Markdown | Documentación narrativa, decisiones de arquitectura y matriz de roles para revisión humana. |

### Por qué `design-system.json` funciona como un grafo y no una lista plana

En lugar de listas planas de componentes, cada contrato `L2`/`L3` declara explícitamente sus relaciones:
- `uses`: qué primitivos `L1` o patrones `L2` compone.
- `consumers`: qué pantallas `L4` lo consumen.
- `slots` y `variants`: la superficie pública cerrada (adiós boolean soup tipo `isCompact`, `hasFooter`, `isHomePreview`).
- `events`: qué mensajes emite hacia arriba (props down, events up).
- `states`: qué estados de resiliencia soporta explícitamente (`loading`, `empty`, `error`, `reconciling`).

Con eso, un script determinístico puede **verificar matemáticamente antes de escribir código**:
- Que no existan dependencias huérfanas (`uses` apuntando a un componente inexistente).
- Que ningún bloque `L3` se cree prematuramente para una sola pantalla (regla de promoción `consumers.length >= 2`).
- Que el prompt de cada worker reciba solo su `[UI STATIC PREFIX]` (byte-idéntico para máximo *prompt caching*) más el *slice* exacto de los contratos que toca su tarea.

---

## 3. Estándares de la industria y el *por qué* de cada uno

### A. W3C Design Tokens Community Group (DTCG 2025.10)

Es el estándar abierto adoptado por Figma Variables, Style Dictionary v4, Tokens Studio y Terrazzo.
- Usa propiedades con prefijo `$`: `$value`, `$type`, `$description`, `$extensions`.
- Usa alias declarativos `{ref.color.neutral.950}` para trazar de dónde sale cada color.
- Al guardar el modo oscuro en `$extensions.mode.dark` manteniendo `$value` como el modo base (light), el archivo sigue siendo 100% válido para cualquier herramienta DTCG del mercado y compila indistintamente a **Web (Tailwind v4 CSS)**, **HTML CDN**, o **Desktop/Native (Swift/Kotlin/Rust/Qt)** sin CSS.

### B. Por qué OKLCH y nunca Hex ni HSL para diseñar sistemas

HSL es una ilusión rota para el ojo humano: `hsl(60, 100%, 50%)` (amarillo puro) y `hsl(240, 100%, 50%)` (azul puro) tienen el mismo `L = 50%`, pero el amarillo brilla con una luminancia relativa de `0.93` mientras el azul apenas llega a `0.07`.

**OKLCH** (`oklch(L C H)`) es un espacio de color **perceptualmente uniforme** diseñado por Björn Ottosson:
- **`L` (Lightness, `0` a `1`):** Representa el brillo percibido real. Dos colores con `L = 0.48` se ven igual de oscuros sin importar si son azul, verde o rojo.
- **`C` (Chroma, `0` a `~0.37`):** Saturación real. `C = 0` es gris puro. Neutros profesionales llevan un toque mínimo de chroma (`C = 0.004` a `0.015`) teñido con el `H` de la marca para evitar grises "muertos".
- **`H` (Hue, `0°` a `360°`):** El ángulo de color (`~25°` rojo, `~85°` ámbar, `~150°` verde, `~255°` azul).

**Por qué esto te da superpoderes sin ser diseñador gráfico:**
1. **Estados semánticos armoniosos por fórmula:** Mantén `L` y `C` similares y rota solo `H` (`150` success, `25` destructive, `255` info). Todos los badges tendrán el mismo peso visual sin "ojímetro".
2. **Hover y Active determinísticos:** `hover = L - 0.04` en light mode (`L + 0.05` en dark mode).
3. **Dark mode profesional:** En modo oscuro, la saturación alta "vibra" en pantallas OLED/IPS. En OKLCH simplemente subes `L` del color de acento (`0.42 -> 0.72`), bajas levemente `C` (`0.14 -> 0.12`) e inviertes la rampa de neutros (`0.985 -> 0.145` fondo, `1.0 -> 0.19` tarjetas para dar elevación tonal sin sombras sucias).
4. **Contraste verificable:** `ds-sync.mjs` convierte cada par OKLCH a sRGB lineal usando las matrices exactas de Oklab y calcula la razón de contraste WCAG 2.1 `(L1 + 0.05) / (L2 + 0.05)`. Si un par texto/fondo cae bajo `4.5:1` (o un anillo de foco bajo `3.0:1`), el compilador falla el build.

### C. La arquitectura de 3 Tiers (`ref` -> `sys` -> `comp`)

| Tier | Prefijo | Qué define | Ejemplo | ¿Cuándo se edita? |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: Reference** | `ref.*` | Qué valores *existen* en el universo del sistema | `ref.color.slate.950`, `ref.radius.md` | Al definir la paleta o escala base. **Nunca** se importa directo en pantallas `L1-L4`. |
| **Tier 2: System** | `sys.*` | Qué *significa* cada valor en la interfaz | `sys.color.background`, `sys.color.destructive`, `sys.zIndex.modal` | Aquí ocurren **dark mode**, **alto contraste** y **rebranding**. |
| **Tier 3: Component** | `comp.*` | Contratos geométricos y ergonómicos de componentes | `comp.hitTarget.min = 44px`, `comp.row.minHeight = 44px` | Cuando cambia la densidad o plataforma (ej. touch mobile vs desktop denso). |

**Prueba de fuego (Theme Isolation):** Si quieres cambiar completamente la apariencia visual de tu app mañana, debes editar **solo** `.agents/ui/tokens.dtcg.json` y correr `ds-sync.mjs apply`. Si tuviste que tocar una sola pantalla `L4`, tu arquitectura fugó tokens crudos.

### D. Por qué Tailwind CSS v4 `@theme inline` + convención `shadcn`/`effectcn`

En Tailwind CSS v4 existen dos formas de registrar variables CSS en `@theme`:
- `@theme { --color-primary: var(--primary); }` *(SIN `inline`)*: Tailwind resuelve la variable en el scope `:root`, lo que **rompe** cambios de tema dinámicos en contenedores hijos o modos locales (`[data-mode="dark"]`).
- `@theme inline { --color-primary: var(--primary); }` *(CON `inline`)*: La clase `.bg-primary` compila literalmente a `background-color: var(--primary);`. Cualquier cambio en `:root`, `.dark` o `[data-mode="dark"]` reacciona al instante en toda la cascada CSS.

Además, para la escalera cerrada de `z-index` (`base`, `sticky`, `dropdown`, `overlay`, `modal`, `toast`), Tailwind v4 no expone `--z-index-*` dentro de `@theme`, por lo que `ds-sync.mjs` genera utilidades oficiales `@utility z-modal { z-index: var(--z-modal); }`. Así `z-modal` es una clase real de primera clase y el auditor puede prohibir `z-50` y `z-[999]` para siempre.

Y al mapear directamente los nombres semánticos estándar de `shadcn`/`effectcn` (`--background`, `--foreground`, `--card`, `--primary`, `--destructive`, `--border`, `--ring`, `--radius`), los primitivos instalados vía `ui:add` heredan tu tema **cero configuración**, y `ds-sync.mjs --emit-registry` exporta un `registry:theme` JSON 100% compatible con el esquema oficial de `shadcn`.

### E. El DAG de 5 capas (`L0` a `L4`)

Las dependencias solo apuntan hacia abajo. Nunca hacia arriba:

1. **`L0a` Tokens:** CSS compilado / DTCG JSON. Cero dependencias.
2. **`L0b` Foundations:** Formateadores `Intl` puros (moneda CLP, fechas `es-CL`, RUT), mapas estado -> tono, glosario cerrado. Cero UI.
3. **`L1` Primitives (`src/ui` / `#ui/*`):** Envoltorios estilizados sobre headless kits (`effect/ui/kit`, Radix, Base UI). **Cero sustantivos de dominio** (existe `Button`, `Dialog`, `Badge`; jamás `OficioBadge`). Mantienen `cn()` abierto.
4. **`L2` Patterns & Layouts (`src/patterns`):** Estructuras reutilizables sin dominio (`AppShell`, `PageHeader`, `DataTable`, `FilterBar`, `EmptyState`, `ErrorCard`, `ConfirmDialog`). API cerrada por `variants` + `slots`.
5. **`L3` Domain Blocks (`src/blocks`):** Bloques con semántica del negocio promovidos solo cuando tienen **`>=2` pantallas consumidoras reales**. Reciben datos por props y emiten eventos (`$.emit` / callbacks); nunca hacen `fetch` ni navegación hardcodeada.
6. **`L4` Screens / Routes (`src/screens`):** Cargan datos, verifican permisos, coordinan mutaciones y ensamblan `L2` + `L3`. Prohibido definir colores crudos, formateadores inline o modales ad-hoc.

---

## 4. Guía rápida de criterio visual para ingenieros (cero "ojímetro")

Cuando diseñes una interfaz o revises lo que generó un agente, aplica estas 7 reglas mecánicas:

1. **Presupuesto de color 90 / 10 (en apps de trabajo y dashboards):** Al menos 90% de la pantalla debe ser neutro (canvas, superficies de tarjetas, texto primario/secundario, bordes sutiles). Reserva el color saturado exclusivamente para (a) el CTA principal de la vista y (b) estados semánticos (`success`, `warning`, `destructive`). Si todo tiene color, nada tiene prioridad.
2. **Jerarquía espacial antes que cajas:** Antes de poner un `border` o una `shadow` alrededor de algo, prueba separarlo con espacio (múltiplos de `4px`/`8px`), tamaño/peso tipográfico y contraste de texto (`text-foreground` vs `text-muted-foreground`). Evita "tarjetas dentro de tarjetas".
3. **Un solo acento focal por vista:** Cada pantalla debe tener exactamente una acción primaria evidente (`variant="primary"`). Las acciones secundarias van en `secondary` o `outline`; las destructivas en `destructive` con fricción proporcional al daño.
4. **Tipografía disciplinada:** Usa máximo 5–6 roles tipográficos y aplica siempre `tabular-nums` + alineación a la derecha en columnas de dinero, porcentajes y conteos para que los dígitos se alineen verticalmente al escanear.
5. **Theme != Role (Regla crítica en apps multi-rol):** Jamás uses dark mode o cambiar el color de fondo entero para indicar que el usuario es "Administrador" o "Superintendente". Light/dark es una preferencia de accesibilidad del usuario. Distingue roles privilegiados o cambios de alcance (multi-tenant / multi-cuerpo) con un **indicador estructural persistente** (banner o badge fijo en el header + context-lock banner dentro de flujos críticos).
6. **Accesibilidad como física, no cosmética:**
   - Contraste `>= 4.5:1` en texto normal, `>= 3:1` en controles, iconos activos y anillos de foco.
   - Área táctil `>= 44x44px` en mobile/híbrido (`>= 32px` de alto en desktop denso con puntero).
   - Nunca codifiques estado solo por color: acompaña siempre color + texto/icono (un usuario con daltonismo debe distinguir "Aprobado" de "Rechazado" en escala de grises).
7. **La prueba de entrecerrar los ojos (Squint Test):** Entrecierra los ojos mirando la pantalla desenfocada. En menos de 2 segundos deben distinguirse sin esfuerzo: (1) dónde estás, (2) cuál es la información más importante, y (3) cuál es el botón principal. Si todo se funde en una sopa gris o en un carnaval de badges, simplifica.

---

## 5. Flujo de uso rápido ("pin pun pam")

```bash
# 1. Crear estructura inicial .agents/ui/ con paleta OKLCH Theme 0 validada
node scripts/ds-sync.mjs init --project mi-app

# 2. Validar DTCG, alias, contraste WCAG AA (light + dark) y grafo de contratos v2
node scripts/ds-sync.mjs validate --ds .agents/ui/design-system.json

# 3. Compilar e instalar tokens.css + inyectar @import en globals.css + exportar shadcn registry:theme
node scripts/ds-sync.mjs apply --ds .agents/ui/design-system.json --emit-registry

# 4. (Opcional) Previsualizar sin escribir archivos
node scripts/ds-sync.mjs apply --ds .agents/ui/design-system.json --dry-run

# 5. (Opcional) Instalar también los primitivos L1 faltantes usando install.uiAddCommand
node scripts/ds-sync.mjs apply --ds .agents/ui/design-system.json --with-primitives

# 6. Obtener CSS autocontenido para un prototipo HTML CDN
node scripts/ds-sync.mjs cdn --ds .agents/ui/design-system.json

# 7. Correr tests unitarios del compilador
node --test scripts/ds-sync.test.mjs
```
