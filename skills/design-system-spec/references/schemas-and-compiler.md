# Schemas & Compiler Reference (`tokens.dtcg.json`, `design-system.json` v2.0, `ds-sync.mjs`)

## 1. File Split in `.agents/ui/`

- **`.agents/ui/tokens.dtcg.json`** — W3C DTCG (2025.10) visual tokens (`ref`, `sys`, `comp`). Read by `ds-sync.mjs` and external design tools; NEVER dumped verbatim into worker prompts.
- **`.agents/ui/design-system.json`** — v2.0 agentic manifest & component graph. Consumed by `ds-sync.mjs`, `ui-ds.mjs` (`prefix`, `slice`, `audit`), `create-plan`, and `ui-craft`.
- **`.agents/ui/SPEC.md`** *(optional)* — Human-readable narrative specification.

---

## 2. `.agents/ui/tokens.dtcg.json` (W3C DTCG 2025.10)

Rules:
- Use OKLCH (`oklch(L C H)` or `oklch(L C H / alpha)`) for all color tokens.
- Keep Tier 1 (`ref.*`) concrete; keep Tier 2 (`sys.*`) aliased to `{ref.*}` wherever possible.
- Store light mode in `$value` and dark mode overrides in `$extensions.mode.dark`.
- Name `sys.color.*` tokens using shadcn/`effectcn` semantic keys (`background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `destructive`, `destructive-foreground`, `border`, `input`, `ring`) plus only needed extensions (`success`, `success-foreground`, `warning`, `warning-foreground`, `info`, `info-foreground`, `surface-subtle`).

Minimal example:

```json
{
  "$schema": "https://design-tokens.github.io/community-group/format/",
  "ref": {
    "color": {
      "$type": "color",
      "neutral": {
        "0": { "$value": "oklch(1 0 0)" },
        "50": { "$value": "oklch(0.985 0.002 247)" },
        "900": { "$value": "oklch(0.18 0.015 260)" },
        "950": { "$value": "oklch(0.145 0.012 260)" }
      },
      "brand": {
        "400": { "$value": "oklch(0.72 0.13 255)" },
        "600": { "$value": "oklch(0.42 0.14 255)" }
      }
    },
    "radius": {
      "$type": "dimension",
      "md": { "$value": "0.5rem" }
    }
  },
  "sys": {
    "color": {
      "$type": "color",
      "background": {
        "$value": "{ref.color.neutral.50}",
        "$extensions": { "mode": { "dark": "{ref.color.neutral.950}" } }
      },
      "foreground": {
        "$value": "{ref.color.neutral.900}",
        "$extensions": { "mode": { "dark": "{ref.color.neutral.50}" } }
      },
      "primary": {
        "$value": "{ref.color.brand.600}",
        "$extensions": { "mode": { "dark": "{ref.color.brand.400}" } }
      },
      "primary-foreground": {
        "$value": "{ref.color.neutral.50}",
        "$extensions": { "mode": { "dark": "{ref.color.neutral.950}" } }
      }
    },
    "font": {
      "$type": "fontFamily",
      "sans": { "$value": "Inter, ui-sans-serif, system-ui, sans-serif" },
      "mono": { "$value": "JetBrains Mono, ui-monospace, monospace" }
    },
    "radius": {
      "$type": "dimension",
      "base": { "$value": "{ref.radius.md}" }
    },
    "zIndex": {
      "$type": "number",
      "base": { "$value": 0 },
      "sticky": { "$value": 10 },
      "dropdown": { "$value": 20 },
      "overlay": { "$value": 30 },
      "modal": { "$value": 40 },
      "toast": { "$value": 50 }
    },
    "motion": {
      "duration": {
        "$type": "duration",
        "fast": { "$value": "120ms" },
        "normal": { "$value": "200ms" }
      }
    }
  },
  "comp": {
    "hitTarget": {
      "min": { "$type": "dimension", "$value": "44px" }
    },
    "row": {
      "minHeight": { "$type": "dimension", "$value": "44px" }
    }
  }
}
```

### Automatic Contrast Verification Rules

`ds-sync.mjs validate` checks every pair in both `light` and `dark` modes:
1. **Auto-discovered pairs:** Every `sys.color.<name>` paired with `sys.color.<name>-foreground` (plus `background`/`foreground`, `background`/`muted-foreground`, `card`/`muted-foreground`) MUST meet `>= 4.5:1` (`wcag-aa`) or `>= 7.0:1` (`wcag-aaa`).
2. **Auto-discovered focus ring:** `sys.color.ring` against `sys.color.background` MUST meet `>= 3.0:1`.
3. **Custom pairs:** Declare extra pairs in `design-system.json` under `governance.contrastPairs`: `[{ "bg": "sys.color.surface-subtle", "fg": "sys.color.foreground", "minRatio": 4.5 }]`.

---

## 3. `.agents/ui/design-system.json` (v2.0 Agentic Manifest)

```json
{
  "schemaVersion": "2.0",
  "project": "demo-app",
  "targetBinding": "web-effect-ui",
  "tokensFile": ".agents/ui/tokens.dtcg.json",
  "install": {
    "targetAdapter": "tailwind-v4-shadcn",
    "cssEntry": "src/styles/globals.css",
    "generatedTokensFile": "src/styles/tokens.css",
    "darkSelector": ".dark, [data-mode=\"dark\"]",
    "registryThemeOut": ".agents/ui/registry-theme.json",
    "uiAddCommand": ["pnpm", "ui:add"]
  },
  "theme": {
    "archetypeDefault": "app-workflow",
    "iconLibrary": "lucide"
  },
  "paths": {
    "formattersDir": "src/lib/formatters",
    "primitivesDir": "src/ui",
    "patternsDir": "src/patterns",
    "domainBlocksDir": "src/blocks",
    "screensDir": "src/screens"
  },
  "primitives": ["Button", "Dialog", "Badge", "Input"],
  "glossary": [
    { "canonical": "Oficio", "forbidden": ["Ticket", "Solicitud genérica"] }
  ],
  "multiScope": {
    "enabled": true,
    "scopeNoun": "Cuerpo",
    "contextBanner": "ScopeLockBanner",
    "roleCue": "HeaderRoleBadge",
    "highStakesFlows": ["sign-oficio", "post-expense"]
  },
  "archetypes": {
    "list-catalog": {
      "layout": "AppShell > PageHeader + FilterBar + DataTable",
      "urlState": ["q", "status", "page"]
    }
  },
  "contracts": [
    {
      "id": "OficioCard",
      "layer": "L3",
      "path": "src/blocks/oficio-card.ts",
      "uses": ["Badge", "Button"],
      "consumers": ["OficiosListScreen", "CuerpoOverviewScreen"],
      "slots": ["leading", "title", "meta", "badges", "trailing"],
      "variants": ["compact", "detailed"],
      "events": ["OnSelect", "OnOpenPreview"],
      "states": ["ready", "loading", "error"],
      "invariants": ["Always display folio + Cuerpo badge", "Never trigger mutations internally"],
      "nonResponsibilities": ["Permission checks", "Direct routing", "PDF signing"]
    }
  ],
  "governance": {
    "contrastStandard": "wcag-aa",
    "viewports": [390, 768, 1280],
    "allowlistPaths": ["src/styles/tokens.css"],
    "strictGlossary": false,
    "contrastPairs": []
  }
}
```

### Target Adapters (`install.targetAdapter`)

| Adapter | Emitted CSS / Artifact | Notes |
| --- | --- | --- |
| `tailwind-v4-shadcn` | `:root` + dark selector + `@theme inline` + `@utility z-*` + reduced-motion + optional `registry:theme` JSON | Default for Tailwind v4 + `shadcn` / `effectcn` / Effect UI. |
| `tailwind-v4` | Same Tailwind v4 CSS without shadcn registry requirement | Pure Tailwind v4 projects. |
| `dtcg-native` | Skips CSS compilation; validates DTCG + WCAG contrast and emits resolved JSON token map for Swift/Kotlin/Rust/Qt | Non-CSS desktop/native targets. |

---

## 4. `scripts/ds-sync.mjs` CLI Reference

All commands emit pure JSON on `stdout` and concise errors on `stderr`.

```text
node scripts/ds-sync.mjs init     [--dir .agents/ui] [--project my-app] [--force]
node scripts/ds-sync.mjs validate --ds .agents/ui/design-system.json [--tokens path]
node scripts/ds-sync.mjs apply    --ds .agents/ui/design-system.json [--dry-run] [--emit-registry [path]] [--with-primitives]
node scripts/ds-sync.mjs cdn      --ds .agents/ui/design-system.json [--tokens path]
node scripts/ds-sync.mjs registry --ds .agents/ui/design-system.json [--out path]
```

Exit codes: `0` = success, `1` = validation/contrast failure, `2` = CLI/runtime error.
Run compiler self-tests locally with `node --test scripts/ds-sync.test.mjs`.
