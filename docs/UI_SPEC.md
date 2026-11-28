# Claude Code prompt: UI, UX and visual identity

Copy everything below the line into Claude Code, in the same repo where `DISENO_TRAMITES.md` lives.

---

You are the design engineer for a case-management platform for Mexican *trámites*: business credit, supplier onboarding, government filings and HR processes. Before writing any code, read `DISENO_TRAMITES.md` end to end: it defines the domain, the data model, the API and the UI vocabulary. This prompt defines how the product looks, feels and behaves. Follow it as a spec. Where it says "must", it is not optional.

## 1. Scope

Build these surfaces, responsive for desktop web (primary, ≥1280 px) and mobile web (≥360 px):

1. Marketing home page (`/`)
2. Auth: log in, sign up, email verification, forgot password (`/entrar`, `/crear-cuenta`, `/verificar`, `/recuperar`)
3. Organization onboarding wizard (`/bienvenida/*`)
4. App shell with sidebar, top bar and command palette
5. Flow designer: create and edit a *flujo* (case type) with its steps, required documents, data fields and party roles (`/flujos/nuevo`, `/flujos/:id`)
6. Resource pages: document catalog, parties and their document history, team and roles, flows index (`/documentos`, `/partes`, `/partes/:id`, `/equipo`, `/flujos`)
7. After the above: the case console (inbox, case list, case detail) and the external portal described in `DISENO_TRAMITES.md` §10, using the same system

Also build `/sistema` (design-system page): a living style guide that renders every token, type style, component and state. Build it first. Every later screen is assembled only from what is on that page.

If the backend is not ready, put a typed mock API layer (`src/mocks`) in front of the real endpoints from `DISENO_TRAMITES.md` §9. Seed it with the La Norteña data from the seed and the two example flows, so every screen shows real-looking content.

## 2. Stack

Use the repo's existing frontend stack if there is one. Otherwise:

- Next.js (App Router) + TypeScript (strict)
- Tailwind CSS v4 with every token below declared as a CSS variable and mapped in `@theme`. Utility classes reference tokens only, never raw hex values.
- Radix primitives via shadcn/ui as a starting point, restyled completely to these tokens. Nothing should look like stock shadcn.
- `motion` (Framer Motion) for the few transitions allowed, `lucide-react` icons at stroke width 1.5
- TanStack Query and TanStack Table, react-hook-form + zod; generate step-config forms from the JSON Schema in `contracts/definition.schema.json` where practical
- Fonts via `next/font`: IBM Plex Serif, IBM Plex Sans, IBM Plex Mono
- Playwright for screenshots, `@axe-core/playwright` for accessibility checks

## 3. Identity

**Working name: Folio.** In Mexico a *folio* is the official number that identifies a record, and every expediente in the product has one. Keep the name in one constant (`BRAND_NAME`) so it can change.

**Direction: institutional and formal.** The reference is the best of the institutions this product serves: a well-run notaría, a bank's credit department, a modern government registry. The product should feel trustworthy enough to hold someone's acta constitutiva, and precise enough that an analyst can review fifty expedientes a day without fatigue. Its authority comes from order, typography and restraint, never from ornament.

That means:

- No illustrations, stamps, seals, guilloché, textures, gradients, blobs, glassmorphism, stock photos or emoji.
- One accent color, institutional navy, used sparingly.
- Information laid out the way formal records are: labeled fields, aligned values, clear hierarchy, numbered sections only where the content is a real sequence.
- Motion is functional by default, with exactly the signature moments listed in §6.

**Formal, never boring.** This is built to win a hackathon, so it must also be charming and a little theatrical. The rule is: **a serious system with delightful moments**. The charm comes from the subject itself, Mexican paperwork done right, never from decoration:

- the *foliadora* (numbering machine)
- the *careo* (confronting two testimonies)
- the *días hábiles*
- the "vuelva mañana" every Mexican has heard

Each moment is one precise, memorable interaction. Between them, the product stays calm. The audience should leave remembering three things: the folio rolling into place, the document being "read" in front of them, and scanning a QR to verify a constancia on their own phone.

**Spend boldness in two places:**

1. The record: its *ficha* and the *constancias* the system issues (§6).
2. The signature moments (§6).

Everything else is quiet and disciplined.

**Voice.** Spanish (México), formal but warm. Address the user as *usted* everywhere: console, portal, emails and documents. Precise, courteous and brief, like the best notarial clerk you ever met. A dry wit is allowed in exactly two places, the landing page and empty states, and always about bureaucracy, never about the user. No exclamation marks.

## 4. Tokens

Declare these in `:root` and `[data-theme="dark"]`. Every contrast pair used for text has been checked to meet WCAG AA; do not introduce new text colors without checking them.

Light:

```css
--canvas: #F4F5F7;          /* page background: cool neutral */
--surface: #FFFFFF;         /* cards, tables, inputs, sheets, documents */
--surface-sunken: #ECEEF2;  /* wells, disabled fields, hover rows, table header */
--line: #D9DDE4;            /* dividers, card borders, table rules */
--line-strong: #858E9D;     /* input borders (only on --surface: 3.3:1) */
--ink: #141C28;             /* primary text */
--ink-2: #465062;           /* secondary text, field labels in records */
--ink-3: #5C6676;           /* tertiary text, placeholders, timestamps */
--brand: #1E3765;           /* institutional navy: primary buttons, links, focus, selection */
--brand-strong: #152A4F;    /* hover/pressed, brand text on --brand-soft */
--brand-soft: #E7EDF6;      /* selected rows, active nav, info backgrounds */
--success: #1B6B44;  --success-soft: #E4F2EA;
--warning: #8A5100;  --warning-soft: #FBF0DC;
--danger:  #A8261D;  --danger-soft:  #FBE9E7;
```

Dark:

```css
--canvas: #0D1219;  --surface: #141A23;  --surface-sunken: #1A212C;
--line: #252F3D;    --line-strong: #5C6879;
--ink: #E4E8EE;     --ink-2: #A5AEBC;    --ink-3: #8792A2;
--brand: #93B1E6;   --brand-strong: #B4C9EE; --brand-soft: #1C2A42;
--success: #62CF98; --success-soft: #12301F;
--warning: #EFB458; --warning-soft: #36280F;
--danger:  #F98C83; --danger-soft:  #3B1714;
```

In dark mode, primary buttons use `--brand` with `--canvas` text (8.6:1).

Meaning of color is fixed:

- Navy means "the institution / your focus / the primary action".
- Green, amber and red mean only success, attention and problem.

Never use a status color for decoration, and never use navy for status.

Spacing: 4 px base, steps of 4 up to 16, then 24, 32, 48, 64, 96.

Radius is small and has a hierarchy:

- 3 px: chips and badges
- 4 px: inputs and buttons
- 6 px: cards, popovers and document thumbnails
- 8 px: sheets and dialogs
- Full: avatars only

Elevation is mostly borders. Cards and tables get `1px solid var(--line)` and no shadow. Only floating layers (popover, sheet, dialog, command palette, toast) get a shadow: `0 16px 40px -16px rgb(20 28 40 / .30), 0 2px 6px rgb(20 28 40 / .08)`.

## 5. Typography

One superfamily, three styles, each with a job:

- **IBM Plex Serif**: authority. Page titles, the expediente ficha title, section titles inside records and every generated document (constancias, acuses). Weight 500 for titles, 400 for document body. Never for UI controls, tables or labels.
- **IBM Plex Sans**: everything operational. Navigation, controls, tables, forms, body copy in the app.
- **IBM Plex Mono**: identifiers only (folio, RFC, CURP, CLABE, hashes, version numbers in code). Never for labels or decoration.

Scale (size / line height):

- Display 56/62, Plex Serif 500 (landing hero only; 36/42 on mobile)
- H1 32/40, Plex Serif 500 (page titles and the ficha title)
- H2 22/30, Plex Serif 500 (sections inside records, landing sections)
- H3 16/24, Plex Sans 600 (card and panel titles)
- Body-lg 18/30 (landing)
- Body 16/26 (portal, forms, landing, documents)
- UI 14/20 (console default)
- Small 13/18 (field labels in records, table secondary lines)
- Micro 12/16 (timestamps, helper text)

Use tabular figures (`font-variant-numeric: tabular-nums`) for all numbers in tables, records, money, dates and progress. Right-align money in tables. Format with `Intl` in `es-MX`: `$850,000.00 MXN`, `28 de noviembre de 2026` in documents, `28 nov 2026` in the UI, `14:32` (24-hour). Relative times ("hace 3 min") show the absolute time in a tooltip.

Text rules:

- Sentence case everywhere. No all-caps labels.
- Do not accent single words in headings with italics or color.
- No `→` appended to buttons or links.
- Don't join metadata with middle dots; lay it out as separate labeled fields.
- Keep line length under 72 characters for prose; serif document body may run to 80.

## 6. Signature element: the ficha and the constancia

### The ficha del expediente

Every expediente opens with a *ficha*: a formal record header that reads like the first page of an official file. It is the most carefully designed component in the product.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Crédito PyME, versión 1                                    Abierto        │
│ Crédito capital de trabajo, La Norteña                         (serif H1) │
│ ───────────────────────────────────────────────────────────────────────── │
│ Folio            Titular                              RFC                 │
│ CPY-2026-000001  Tortillería La Norteña S.A. de C.V.  TNO150301AB1        │
│                                                                           │
│ Gestor responsable   Abierto el        Vence el          Avance           │
│ Ana Gestora          20 nov 2026       11 dic 2026       7 de 10 pasos    │
│ ───────────────────────────────────────────────────────────────────────── │
│ Siguiente: Firma del contrato de crédito, María López Chávez, vence 2 dic │
└───────────────────────────────────────────────────────────────────────────┘
```

Rules for the ficha:

- Title in Plex Serif H1. Above it, the flow name and version in Small `--ink-2`. The status badge sits at the top right.
- Metadata is a definition grid: label above (Small, `--ink-2`), value below (UI 14, `--ink`, identifiers in mono). Columns align to a 4-column grid on desktop and stack on mobile, label then value.
- A hairline rule separates the title, the metadata and the "Siguiente" line.
- The "Siguiente" line always answers what is next, who has it and when it is due. Overdue dates are shown in `--danger` with the word "Vencido".
- The ficha is sticky in compact form (title, folio, status, "Siguiente") when the user scrolls the case detail.
- Reuse the ficha pattern for the party detail, the flow detail and the team member detail, so every "record" in the product looks like a record.

### The constancia

The system issues formal documents. They are generated as PDF and also shown on screen:

- the *acuse de recibo* an external receives after submitting
- the *constancia de cierre* when an expediente is completed
- the *reporte de integridad* of the bitácora

They share one template:

- A4/carta page, 2.5 cm margins, Plex Serif 400 body at 11 pt with Plex Sans labels.
- Header: the organization's name and logo on the left, the document type and folio on the right.
- A ficha-style metadata block, then the body.
- A table of evidences (name, date, SHA-256 in mono, shortened with a copy affordance on screen).
- A footer with the issue date and time, page numbers, and a verification URL with its QR code (`/verificar/:folio/:hash`) where anyone can check that the document matches the bitácora.

There is no seal, signature graphic or decoration. The authority is the data and the verifiability.

On screen, the "Verificar integridad" action opens the integrity report in a sheet. The result is stated in words with a status badge: "Bitácora íntegra: 32 eventos verificados" or "Bitácora alterada en el evento 2". Below it is the event table: number, date, actor, event and shortened hash.

### Signature moments

These are the only theatrical interactions in the product. Build each as its own component, show it on `/sistema` with a "Reproducir" button, and make each work with `prefers-reduced-motion` (end state shown instantly, with the same information).

1. **El foliado.**
    - When an expediente is opened, its folio is assigned like a mechanical *foliadora*: each digit of `CPY-2026-000042` rolls vertically into place, odometer style, from left to right, 40 ms apart, 320 ms per digit with a slight overshoot.
    - The prefix and year appear first, then the counter rolls.
    - It happens once, in the ficha, the moment the expediente is created, and on the landing demo. It never happens on reload.
2. **La lectura del documento.**
    - When extraction results arrive for a document the user is viewing, each extracted value is highlighted on the page thumbnail with a thin navy box. A 1 px leader line then draws from the box to the matching field in the Datos panel, and the value types into the field in Plex Mono (about 25 ms per character).
    - Values arrive one after another, 150 ms apart. The confidence appears last, in `--ink-3`.
    - The lines fade out 2 s later; the source reference line remains.
    - This is the hackathon's "it reads the document in front of you" moment.
3. **El careo.**
    - The conflict panel is titled "Careo de documentos": the legal term for confronting two testimonies that don't match.
    - Candidate values are aligned one above the other in Plex Mono with a character-level diff: matching characters in `--ink-3`, differing ones in `--ink` on `--warning-soft`.
    - Choosing "Usar este valor" collapses the other candidates into a one-line note: "Descartado: valor del acta constitutiva, por Luis Analista, 28 nov 14:32".
4. **La verificación con QR.**
    - Every constancia and acuse carries a QR. Scanning it opens `/verificar/:folio/:hash`, a public mobile page in the formal style that recomputes the chain and states "Documento auténtico. Coincide con la bitácora del expediente CPY-2026-000001 al 28 de noviembre de 2026, 14:32."
    - If the bitácora was altered, it states "Este documento no coincide con la bitácora" in `--danger`, with the event number.
    - In the demo, a judge scans the PDF on the screen with their own phone.
5. **Los días hábiles.**
    - Due dates count *días hábiles*, skipping weekends and Mexican federal holidays (configurable list per organization).
    - The ficha says "Vence en 3 días hábiles (miércoles 3 de diciembre)", and the tooltip lists the skipped days ("No cuenta: sábado, domingo").
    - A small, very Mexican detail that experts notice.
6. **Presencia.**
    - Avatars of the users currently viewing an expediente appear at the top right of the ficha, with "Luis Analista está revisando Documentos".
    - Two people on the same expediente see each other's confirmations arrive live.
    - Implement with the same SSE channel plus a Redis presence key with a 30 s TTL.

## 7. Motion

- Durations: 120 ms (hover, press), 160 ms (popovers, row expand), 220 ms (sheets).
- Default easing: `cubic-bezier(.2,.8,.2,1)`.
- Motion must answer something: a user action, or live data arriving. Never animate sections into view on scroll. No hover lift on cards. No parallax. No generic celebration (no confetti, stamps or bouncing checkmarks); the charm lives only in the signature moments of §6, which may use up to 400 ms per element.
- Live data (SSE): new bitácora events appear at the top with a `--brand-soft` background that fades out over 1.5 s. Lists the user is reading never reflow under them. Instead, show a bar at the top ("3 cambios nuevos. Actualizar") that applies the changes on click.
- Respect `prefers-reduced-motion` everywhere. Keep fades, drop transforms.

## 8. Layout

App shell (desktop):

```
┌────────────┬───────────────────────────────────────────────────────┐
│ Folio      │  ⌘K Buscar folio, RFC o persona        Org ▾   🔔 (A) │
│            ├───────────────────────────────────────────────────────┤
│ Pendientes │  Page title (serif)                 [Secondary] [Main]│
│ Expedientes│  Filters / tabs                                       │
│ Flujos     │                                                       │
│ Partes     │  Content (left-aligned, max 1200 for lists,           │
│ Documentos │  720 for forms, full width for designer)              │
│ Equipo     │                                                       │
│            │                                                       │
│ Ajustes    │                                                       │
└────────────┴───────────────────────────────────────────────────────┘
```

- **Sidebar**: 232 px on `--surface` with a right border, collapsing to 64 px (icons with tooltips). Active item: `--brand-soft` background, `--brand-strong` text and a 2 px navy bar on the left edge.
- **Top bar**: 56 px, `--surface`, bottom border. The search field opens the command palette.
- **Alignment**: everything is left-aligned. Center alignment only for the auth card and empty states.
- **Page header**: serif H1 on the left, at most one primary and one secondary action on the right, and an optional one-line description in `--ink-2` below the title.
- **Lists are tables**, not card grids:
    - Rows are 44 px (36 px in compact mode), with a sticky header on `--surface-sunken` and horizontal rules only (no vertical rules, no zebra stripes).
    - The whole row is clickable. Row actions appear at the right on hover/focus.
- **Create and edit** happen in a right-side sheet (480 px, or 640 px for complex forms), not in modals. Modals are only for destructive confirmation and the publish diff.
- **Breakpoints**:
    - ≥1280: full layout
    - 1024–1279: sidebar collapsed
    - 768–1023: sheets become full-screen
    - <768: bottom tab bar with Pendientes, Expedientes, Buscar and Cuenta; tables become stacked rows showing the primary field, the identifier and the status badge

## 9. Components

Build each on `/sistema` with every state (default, hover, focus, active, disabled, loading, error).

- **Button**:
    - Variants: `primary` (navy background, white text), `secondary` (surface with `--line-strong` border, ink text), `ghost`, `danger`, `link`
    - Heights: 32 (compact), 36 (default), 44 (portal and landing)
    - Loading keeps the width and shows a spinner in place of the icon.
    - Use `primary` at most once per view.
- **Input / Select / Combobox / Textarea**: label above (14/20 `--ink`, with "(opcional)" in `--ink-3` when not required), helper text below (12/16 `--ink-3`). Errors replace the helper text in `--danger` and say how to fix the problem. Focus: 2 px `--brand` outline at 2 px offset, on every focusable element.
- **Status badge**: a 6 px square dot plus a word, on the soft background of its status (neutral statuses on `--surface-sunken` with `--ink-2`). Status never relies on color alone. Map every enum from the schema:
    - step: Bloqueado, Listo, En curso, En revisión, Con observaciones, Completado, Omitido, Cancelado
    - document: Pendiente, En revisión, Válido, Rechazado, Vencido, Dispensado
    - field value: Sugerido, Confirmado, Rechazado, Reemplazado
- **Identifier**: Plex Mono 13 on `--surface-sunken`, 3 px radius, with copy on click and a "Copiado" tooltip. Used for folio, RFC, CURP, CLABE and hashes (hashes shortened to 10 characters with the full value in the tooltip).
- **Ficha**: see §6. Includes the compact sticky variant.
- **Definition list**: the label-above-value grid used in the ficha, the inspector and detail sheets. Labels are never bold; values are never in color unless they are a status.
- **Document row**:
    - Left: file-type icon, document name and owner ("De: María López Chávez, representante legal").
    - Right: status badge, version ("Versión 3" when there is more than one file) and validity ("Vigente hasta 31 dic 2031", amber when within 30 days, red with "Vencido" when expired).
    - A reused document shows "Tomado de CPY-2026-000001" as a link.
- **Source reference**: next to a data value, a small line in `--ink-3` such as "Fuente: Constancia de situación fiscal, confianza 96%". It opens the document at the highlighted region.
- **Conflict panel**: an amber-bordered panel titled "Los documentos no coinciden". It holds a two- or three-column comparison, one column per candidate value, each with its source, a page thumbnail with the value highlighted, the confidence and "Usar este valor". "Capturar otro valor" goes last.
- **Step card** (designer and case): kind icon, name, assignee (role or person), the required documents it fulfills as small neutral chips, and "Requiere revisión" when applicable. Selected: 2 px `--brand` border.
- **Command palette** (⌘K / Ctrl K): searches folios, RFC, people, flows and documents; runs actions ("Abrir expediente", "Invitar participante", "Ir a Pendientes"); shows recents; fully keyboard-driven.
- **Other components**:
    - Sheet, Dialog, Popover, Tooltip
    - Toast: bottom-right, 5 s, with "Deshacer" where the action is reversible
    - Tabs (underline style, navy indicator)
    - Stepper (numbered, for the wizard)
    - Empty state
    - Skeleton that matches the final layout
- **Icons**: lucide only, 16 px in UI and 20 px in navigation, always paired with text except in the collapsed sidebar (tooltip required) and icon buttons (`aria-label` required).

## 10. UX rules (apply to every screen)

1. **Every expediente answers "what's next, who has it and by when"**: in the ficha's "Siguiente" line, and as the second column of every expediente list.
2. **One primary action per view.** If you need two, one of them is secondary.
3. **Status in words.** Color and icon support the word; they never replace it.
4. **Records over cards.** Anything with an identity (expediente, party, flow, document, person) is shown as a record (ficha plus definition lists and tables), not as a decorative card.
5. **Edit where you read.** Prefer inline edit and side sheets over navigating away. Back always returns to the same scroll position and filters.
6. **Filters live in the URL.** Every list is shareable and bookmarkable. Saved filters appear as tabs above the table.
7. **Keyboard first for reviewers.** In review views: `J`/`K` next/previous item, `A` approve, `R` request changes (focuses the required note), `?` shows the shortcuts. Shortcuts appear in tooltips.
8. **Empty states orient and act.** One sentence on what goes here, one primary action, and, where it helps, "Cargar datos de ejemplo". No illustrations.
9. **Errors explain and point.** State what happened and how to fix it, without apologizing. Validation errors link to the field. Server errors keep the user's input.
10. **Optimistic where safe, explicit where not.** Confirming a data value or ticking a checklist is optimistic. Approving, publishing and signing wait for the server and show progress.
11. **Undo beats confirm.** Use a toast with "Deshacer" for reversible actions. Confirmation dialogs are only for irreversible ones, and they name the object: "Eliminar el borrador de la versión 3 de Crédito PyME".
12. **Never lose work.** The designer and long forms autosave drafts, with "Guardado hace 5 s" next to the title.
13. **Same name end to end.** The button "Publicar flujo" produces the toast "Flujo publicado" and the bitácora event "Flujo publicado (versión 2)".
14. **Everything is traceable.** Any value, status or document can answer "where did this come from?" in one click: its source, who confirmed it and when.
15. **Externals never see internal vocabulary.** The portal says "Su solicitud", "Le faltan 2 documentos" and "Ya contamos con su INE vigente", never DAG, step or requirement.

## 11. UI vocabulary (es-MX)

Use these exact terms. The code names are in `DISENO_TRAMITES.md`.

- `case_type` → **Flujo** ("Flujo de Crédito PyME"). Version → **Versión** ("Versión 2, borrador").
- `case` → **Expediente**. In the portal: "su solicitud".
- `stage` → **Etapa**. `step` → **Paso**. `step_kind` → **Tipo de paso**.
- `document_type` → **Tipo de documento**. `requirement` → **Documento requerido**. `case_document` → **Documento**.
- `field` → **Dato**. `sources` → "Se obtiene de". `case_field_value` → **Valor**, with its **Fuente**.
- `party` → **Parte** (Persona física / Persona moral). The primary party → **Titular**.
- `manager` → **Gestor responsable**. `participant` → **Participante externo**.
- `evidence` → **Archivo** ("3 archivos").
- `case_event` → **Bitácora**. Integrity → "Bitácora íntegra" / "Bitácora alterada".
- Generated documents → **Acuse de recibo**, **Constancia de cierre**, **Reporte de integridad**.
- Buttons are verbs: "Abrir expediente", "Crear flujo", "Publicar flujo", "Invitar participante", "Validar documento", "Solicitar cambios", "Usar este valor", "Verificar integridad", "Descargar constancia".

## 12. Surfaces

### 12.1 Home page

Its job is to make a credit manager, procurement lead or notarial office think "this is serious software for serious processes" within one screen, and then show exactly how it works.

- **Hero** (left-aligned; text in the left 6 columns, product view in the right 6):
    - Headline (Display, Plex Serif): "Sin filas, sin copias y sin «vuelva mañana»."
    - Subcopy (Body-lg, `--ink-2`): "Defina cada trámite, reciba documentos de sus clientes sin que creen una cuenta y revise todo en un expediente que se puede verificar."
    - Buttons: "Solicitar acceso" (primary) and "Ver un expediente de ejemplo" (secondary)
    - Product view, built in React (not an image): a real ficha with the document list of the La Norteña credit, on `--surface` with a 1 px border. It runs one sequence, once, about 8 s, chaining three signature moments:
        1. The folio rolls into place (el foliado).
        2. The CSF arrives and is read: highlights, leader lines and values typing in (la lectura).
        3. The razón social conflicts with the acta and the careo appears, resolved by a simulated reviewer.
        4. The "Siguiente" line updates.
    - A ghost button "Repetir" sits below it.
- **Live sandbox**, right under the hero: "Pruébelo con su teléfono".
    - A QR opens a public demo expediente in the portal on the visitor's phone. The visitor photographs any document (an INE-like card, a receipt).
    - The landing page shows it arriving in the demo ficha in real time, with la lectura running on it.
    - Sandbox expedientes are rate-limited, auto-expire after 1 hour and never persist files beyond that.
    - This is the strongest moment of the pitch; make it reliable.
- **Then**, in this order, each with the layout its content needs (no repeated card grids):
    1. "Cómo funciona": three real steps (Defina el flujo, Invite a los participantes, Revise y cierre el expediente); this is a true sequence, so numbering is allowed
    2. "Para cada tipo de trámite": a two-column list of use cases with the documents each one requires (Crédito PyME: acta constitutiva, poderes, CSF, estados financieros…)
    3. "Trazabilidad completa": a real bitácora table excerpt next to a short explanation of the hash chain, with a "Verificar" button that shows "Bitácora íntegra: 32 eventos verificados". Next to it, an "Alterar un evento" toggle edits one row and makes verification fail at that event number. Visitors love breaking things.
    4. "Sus clientes no necesitan cuenta": a phone frame showing the portal
    5. "Seguridad y cumplimiento": a plain list of facts the product actually implements (bitácora encadenada, acceso por enlace con vigencia, archivos con huella SHA-256, roles y permisos)
    6. Final call to action
- **Never**: invented testimonials, fake client logos, made-up metrics, certifications the product doesn't have, pricing tables.
- **Visual treatment** (editorial / notarial, tokens only):
    - Ruled-paper background with a red margin rule behind the hero and the Trazabilidad section; hero headline at `clamp(40px, 5.6vw, 76px)` Plex Serif, with the «quoted» phrase highlighted by a stroke that draws once.
    - Each section opens with a mono folio mark (`Fol. 03`) that is purely decorative (`aria-hidden`).
    - The hero product view sits on two offset sheets; use cases are folders with a dotted-leader document index; Seguridad is written as numbered clauses (Primera, Segunda…).
    - One seal (`landing/Seal.tsx`) is stamped once, when it first scrolls into view: in the hero and next to the final call to action. Its only text is product facts (SHA-256, bitácora íntegra).
    - No extra motion beyond the signature moments and the seal; the global reduced-motion rule collapses all of it.

### 12.2 Auth

- **Layout**: a single centered column, 400 px wide, on `--canvas`. The wordmark is on top. The form sits in a `--surface` card with a 1 px border, with a one-line legal footer below (aviso de privacidad, términos). No side panel, no imagery.
- **Log in**: email and password, a "Recibir enlace de acceso por correo" alternative, and Google (optional, behind a flag). Below it, a muted note for externals: "¿Recibió un enlace para entregar documentos? Ábralo desde su correo o WhatsApp; no necesita una cuenta."
- **Sign up**: full name, work email, password (with its rules shown as a checklist that updates as the user types) and acceptance of the aviso de privacidad. Then email verification (6-digit code, with paste support and auto-advance), then straight into onboarding.
- **Errors** are inline and specific: "Ya existe una cuenta con este correo. Inicie sesión o recupere su contraseña." Never reveal whether an email exists on password reset.

### 12.3 Organization onboarding

A full-screen wizard:

- The left rail is a numbered stepper (a true sequence).
- The center holds the form.
- The right pane shows a **live preview** that updates as the user types.
- Progress is saved after every step, and the user can leave and resume.

Steps:

1. **Datos de la organización**: razón social, nombre comercial, RFC (validated format), slug (auto, editable: `folio.app/la-nortena`), logo and an institutional color. Externals see this in the portal and in the constancias, so the color picker offers only presets that pass contrast. Preview: the portal header and the header of an acuse de recibo with their data.
2. **Tipos de trámite**: multi-select of categories (financiero, proveedores y cumplimiento, gobierno, recursos humanos, inmobiliario, seguros). Preview: the document catalog they will start with, as a list grouped by category.
3. **Equipo**: invite by email with roles (Administrador, Gestor, Analista, Comité, Solo lectura). It can be skipped, and says so.
4. **Primer flujo**: pick a template (Crédito PyME, Alta de proveedor, Ingreso de colaborador, En blanco) with a preview of its stages and required documents. "Describirlo con el asistente" is shown with a "Próximamente" badge if the agent isn't built.
5. **Resumen**: a formal summary of what was configured (organization data, categories, invitations sent, first flow), laid out as a ficha, with "Ir a Pendientes". The Pendientes page then shows a "Configuración inicial" checklist until it is complete: publish your flow, invite someone, open your first expediente.

### 12.4 Flow designer

The most complex screen. It must feel like drafting a well-structured procedure, not programming.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Crédito PyME  [Versión 2, borrador]  Guardado hace 5 s   2 observaciones  [Probar] [Publicar flujo] │
├───────────┬──────────────────────────────────────────────────┬───────────────┤
│ Pasos     │  1 Integración  │  2 Análisis   │ 3 Formalización│  Inspector    │
│ Documentos│  ┌───────────┐  │ ┌───────────┐ │ ┌────────────┐ │  (selected    │
│ Datos     │  │ Acta y    │  │ │ Buró      │ │ │ Firma      │ │   step, doc,  │
│ Partes    │  │ poderes   │  │ └───────────┘ │ └────────────┘ │   field or    │
│           │  └───────────┘  │ ┌───────────┐ │                │   role)       │
│ (library) │  ┌───────────┐  │ │ Dictamen  │ │                │               │
│           │  │ INE       │  │ └───────────┘ │                │               │
│           │  └───────────┘  │               │                │               │
└───────────┴──────────────────────────────────────────────────┴───────────────┘
```

- **Canvas**:
    - Stages are numbered columns, left to right (a real sequence), on `--surface-sunken` with `--surface` step cards. Steps stack inside them with automatic layout, never free positioning.
    - Drag a step to reorder it or move it between stages. Drop a step kind from the library to create one.
    - "Agregar etapa" sits at the end of the columns.
- **Dependencies**: draw connectors only for the selected or hovered step (inputs in `--ink-3`, outputs in `--brand`), as orthogonal lines with rounded 4 px elbows, so the canvas never turns into spaghetti. A toggle "Mostrar todas las dependencias" exists for when they're wanted.
- **Left rail tabs**:
    - **Pasos**: library of the 7 step kinds, each with a one-line description.
    - **Documentos**: required documents as a table. Columns: document, tipo, de quién (party role) and cumplido por (step link), with an amber "Ningún paso lo cumple" where applicable.
    - **Datos**: each field with its type and a "Se obtiene de" list of its source documents, plus the conflict policy as a two-option segmented control (Bloquear autorización / Solo advertir). A field with no source and no form shows "Se captura al abrir el expediente".
    - **Partes**: roles, with the titular marked and the allowed person types.
- **Inspector**: a form generated from the selected kind's config schema, labeled in plain Spanish, laid out as definition-style fields. Changing assignee, review or dependencies updates the canvas live.
- **Validation**:
    - Run the validator (port of `tools/validate_definition.py`, or call the API) on every change, debounced 300 ms.
    - The "2 observaciones" button opens a panel listing each validator message in Spanish with an "Ir" link that selects the offending element. The element gets a red marker on the canvas.
    - "Publicar flujo" stays enabled. Pressing it with observations open shows the panel instead of publishing.
- **Probar**: opens a split preview with the internal view on the left and the external portal on the right (as a chosen role), on a throwaway expediente. Clicking through it does not persist anything.
- **Publicar flujo**: a dialog with the differences against the previous version (steps, documents and data added, removed or modified, as three grouped lists) and a required "Motivo del cambio" field (saved as `changelog`). It also states: "Los 12 expedientes abiertos continuarán con la versión 1." On success, a toast and the version label changes to "Versión 2, publicada".
- **Agent hook (stub)**: a single-line field above the canvas, "Describa el trámite y el asistente propondrá un flujo", disabled with "Próximamente". Keep the component ready to receive a draft definition and fill the columns.

### 12.5 Resource pages

Shared pattern: page header with a primary "Nuevo …" action, a search plus filter chips, a table, a side sheet for create/edit, and a detail page with a ficha only when the resource has real depth.

- **Documentos** (catalog): rows show name, person type, "De la parte / Del expediente", the validity rule in words ("Máximo 90 días desde su emisión", "Con fecha de vencimiento"), and "Usado en 3 flujos". Items in use can't be deleted, only archived, and the dialog explains why.
- **Partes** (directory): physical and legal persons, with RFC as an identifier, open expedientes and last activity.
- **Party detail**: a ficha (name, kind, RFC, CURP if physical, representatives), then "Documentos de la parte". This is a table of every document the party has provided, with validity, the expediente it came from and "Reutilizable" while valid. It is what makes reuse visible and is a strong demo moment. Then "Expedientes" (a table) and "Historial" (a chronological event list). Header actions: "Abrir expediente", "Invitar representante".
- **Equipo**: members, roles, pending invitations (resend, revoke) and a plain-language explanation of what each role can do.
- **Flujos**: rows show flow name, category, published version, whether a draft exists, open expedientes and median time to complete. Row click opens the designer.

### 12.6 Case console and portal

Apply everything above to the screens described in `DISENO_TRAMITES.md` §10, with:

- the ficha on every expediente
- document rows, source references and the conflict panel in the Datos and Documentos tabs
- the integrity report sheet from the Bitácora panel
- "Descargar constancia de cierre" when the expediente is completed

Portal rules:

- Mobile-first, 44 px touch targets and a 16 px base font.
- One task per screen, addressing the user as *usted*, with the organization's logo and institutional color in the header.
- Camera capture via `<input capture="environment">` with a framing guide.
- A signature canvas with "Borrar" and "Firmar".
- The final screen shows the acuse de recibo (folio, date and time, list of files with their hash) and "Descargar acuse".

## 13. Accessibility and quality floor

- WCAG 2.2 AA. Use the token pairs as given, and check any new pair before using it.
- Visible focus on everything. Full keyboard support in the designer: arrow keys move the selection between steps, Enter opens the inspector, and moving between stages with the keyboard is provided as an alternative to dragging.
- Semantic landmarks, labeled forms, `aria-live="polite"` for live bitácora updates and toasts.
- `lang="es-MX"` on `<html>`.
- Generated PDFs are tagged and have real text (not images).
- Performance: no layout shift on load (fixed skeleton dimensions), fonts preloaded with `display: swap`, and lists over 100 rows virtualized.

## 14. Definition of done and self-review

For every route, at 1440×900 and 390×844, in light and dark:

1. Take a Playwright screenshot to `screenshots/<route>-<width>-<theme>.png` and look at it.
2. Run axe; zero serious or critical violations.
3. Check against this list and fix before moving on:
    - Does it use only tokens? No raw hex, no off-system radius or shadow.
    - Is there exactly one primary action?
    - Is every status a word, not just a color?
    - Is serif used only for titles and documents, and mono only for identifiers?
    - Is there no all-caps label, no single-word accent in a heading, no `→` on buttons, no middot-joined metadata?
    - Is there no ornament: illustrations, stamps, textures, gradients or decorative icons?
    - Are records shown as fichas and tables, with no card grids where a table would do?
    - Does motion only answer an action or live data? Does reduced motion work?
    - Is the copy in es-MX, *usted*, sentence case, with verbs on buttons and the vocabulary from §11?
    - Are empty, loading and error states present?
    - Would a bank's compliance officer trust this screen? Would a demanding designer mistake it for a stock template? Fix whatever fails either test.
    - On the surfaces where a signature moment belongs, is it there, reliable and under 1 s of waiting? Is there no extra theatrics anywhere else?

Build order:

1. Tokens, fonts, themes and `/sistema`, including the ficha, the constancia template and the six signature moments rendered with La Norteña data
2. App shell and command palette
3. Home page
4. Auth
5. Onboarding
6. Resource pages
7. Flow designer
8. Console, portal and PDF generation

After each step, commit with a message describing what was built, and post the screenshots for review before starting the next.