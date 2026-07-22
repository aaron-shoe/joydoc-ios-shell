# Joydoc iOS Shell

Experimental mobile UI layer for Joydoc forms. Reads the same Joydoc JSON the Joyfill web editor uses, but renders pages and fields with an iOS-style grouped-list interface instead of the desktop grid layout.

Standalone Vite + React project — load any Joydoc JSON (including NFPA forms from your knowledge folder).

## What it does

- Parses Joydoc structure: `files[0].pages`, `pageOrder`, `fieldPositions`, `fields`, collections, and mobile views
- **Pages view** — original section-by-section Joydoc navigation
- **Tasks view** — NFPA-style workflow grouped by parent asset → system → component
- Maps Joydoc field types to iOS-style controls (toggle, picker sheet, date input, grouped rows)
- Loads ServiceTrade dispatch payload JSON to populate asset hierarchy (or add assets in-app)
- Writes values back into `field.value` and collection row cells — same backend data model
- Exports the filled Joydoc JSON

## Run locally

```bash
cd joydoc-ios-shell
npm install
npm run dev
```

Open http://localhost:5174

## Joydoc as backbone

The task view is a **projection** — it never owns field definitions. Everything resolves through `FieldBinding` pointers:

| Task scope | Joydoc storage | Binding kind |
|------------|----------------|--------------|
| Job (site info, sign-off) | `field.value` on static pages | `scalar` |
| System (repeat page) | Row in collection matching `page._repeatField`, keyed by `asset_id` | `repeat_row` |
| Component (devices) | `collection.value[rowIndex][columnId]` | `collection_cell` |

```
ServiceTrade payload          Joydoc (backbone)              Task view (projection)
─────────────────────         ─────────────────              ────────────────────
assets + parent_id      →     collections + rows       →     parent → system → component tasks
repeatField on page     →     system collection row    →     "Inspect Wet Sprinkler" task
field identifiers       →     column.identifier match  →     same fields, iOS UI
```

Implementation: `src/lib/joydocLogic.ts` — uses `@joyfill/conditional-logic` (same library as Joyfill SDK).

### Conditional logic

Joydoc items carry a `logic` block with `action` (`show`/`hide`), `eval` (`and`/`or`), and `conditions` referencing other fields by `_id` or `identifier`:

| Target | Logic lives on | Re-evaluated when |
|--------|----------------|-------------------|
| Page | `page.logic` | Any field value changes → page list/tasks update |
| Field | `field.logic` | Same — hidden fields drop from pages and tasks |
| Collection | `field.logic` on collection | Entire table hidden |
| Column | `column.logic` in schema | Per-row (e.g. Severity only when Pass = false) |

**Try it in the demo:** Toggle **Pressure Gauge in Green** on the System task — **Tamper Seal Intact** appears. Set **Pass** to off on an extinguisher — **Severity** appears. Remove **Monthly** from Service Tags — **Devices** page/task disappears.

**Real NFPA forms (knowledge folder):** Load `NFPA 25 Water-Based...json` via **Load Joydoc JSON**. Use the **Inspection setup** panel on the home screen:

| Field | Type | Controls |
|-------|------|----------|
| `main_frequency_select` | dropdown | Annual / Semi-Annual / Quarterly / Monthly pages |
| `main_system_select` | multiSelect | Dry, Wet, Preaction, Deluge, Standpipe, etc. |
| `additional_system_select` | multiSelect | Extra system pages (Foam, Water Mist, Outside…) |
| `other_frequency_select` | multiSelect | 5-Year / extended cycle pages |
| `select_frequencies` | dropdown | NFPA 72 frequency pages |

Page logic uses `hidden: true` + `action: "show"` with `eval: "and"` — both frequency **and** system must match. Values are stored as option `_id` strings (not display labels).

## Architecture

```
Joydoc JSON (backend)
    ↓ parseJoydoc()
Pages + fieldPositions + fields
    ↓ iOS UI renderers
User input
    ↓ updateFieldValue() / updateCollectionCell()
Updated Joydoc JSON
```

## Supported field types

| Joydoc type | iOS presentation |
|-------------|------------------|
| text, email, number | Inline text field row |
| textarea, richText | Multi-line row |
| checkbox | Toggle switch |
| dropdown, radio | Bottom sheet picker |
| multiSelect | Multi-select sheet |
| date | Native date input |
| signature | Text placeholder (canvas signing is a future step) |
| collection | Grouped repeating items with add/remove |
| block | Section description text |

## Not yet implemented

- Joyfill SDK hidden renderer sync (currently direct Joydoc mutation)
- Image/file upload fields
- Logic conditions and fieldSettings-driven visibility
- Repeat-field asset iteration (pages with `_repeatField` are labeled but not expanded per asset)
- True canvas signature capture

## Try your own form

- Tap **Load Joydoc JSON** (Pages view) for the form definition
- Tap **Load ServiceTrade Data** (Tasks view) for dispatch payload with assets
- Use **Add Building / Area** or **Add Extinguisher** to create assets/rows in-app

## Build

```bash
npm run build
npm run preview
```
