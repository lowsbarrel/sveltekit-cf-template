# DESIGN

The design rules of this template: one visual language for the marketing site,
the auth screens and the app.

- **Rules** are requirements. Break one only with a written reason recorded next
  to the code, citing the rule id.
- If a screen needs something this file does not cover, extend the primitive in
  `packages/ui` and then this file; never add local CSS.
- Tokens live in `packages/ui/src/app.css`, primitives in
  `packages/ui/src/components/ui/`, copy in Paraglide. Rule ids are stable: cite
  them in reviews.
- `bun run check:invariants` enforces the rules a machine can see.

---

## 1. Principles

- **PR1** Utility-first Tailwind v4 is the styling system. Reach for classes, not
  hand-written CSS.
- **PR2** You own the component code. Primitives are vendored in `packages/ui`,
  built on [Bits UI](https://bits-ui.com) headless parts and `@lucide/svelte`
  icons; edit them to fit the brand.
- **PR3** Every surface follows the theme. Nothing renders correctly in only one
  of light and dark.

## 2. Tokens

### 2.1 Home

- **TK1** `packages/ui/src/app.css` is the only global stylesheet: the Tailwind
  import, the `@theme` tokens and the `.prose` block for rendered Markdown (blog,
  legal pages). `apps/web/src/app.css` only imports `@template/ui/app.css`.
- **TK2** No `<style>` blocks for one-offs and no second global stylesheet;
  prefer a utility class.

### 2.2 Brand

- **CO1** The brand hue has one home: the `primary-*` scale under `@theme`.
  Rebrand by editing those values; nothing else changes.
- **CO2** Fills, borders and rings use the scale (`bg-primary-600`,
  `border-primary-600`, `focus:ring-primary-500`). Never a raw palette like
  `blue-600`.
- **CO3** Brand-colored text (links, active tabs, icons) uses `text-link`, which
  maps to `primary-700` in light and `primary-400` in dark. `text-primary-*` is
  unreadable on the dark theme.

### 2.3 Semantic neutrals and status

- **CO4** Neutrals come from semantic tokens: `background`, `foreground`, `card`,
  `card-foreground`, `popover`, `popover-foreground`, `muted`,
  `muted-foreground`, `border`, `input`, `ring`. Use them as utilities
  (`bg-background`, `text-muted-foreground`, `border-border`, `ring-ring`). Never
  `bg-white`, `text-gray-900`, `border-gray-200`.
- **CO5** Status uses `destructive` (+ `destructive-foreground`), `success` and
  `warning`, tinted with opacity for panels and badges
  (`border-success/30 bg-success/10 text-success`). Never `red-*`, `green-*`,
  `amber-*`.
- **CO6** A new theme-aware color is a token defined in both `:root` and `.dark`,
  never a hex in a component. `--ring` references the `primary-*` scale.

### 2.4 Dark theme

- **DK1** `@theme inline` maps each `--color-<token>` to a runtime
  `var(--<token>)`; raw values sit on `:root` (light) and are overridden under
  `.dark`. The dark theme only swaps tokens.
- **DK2** `@custom-variant dark (&:where(.dark, .dark *));` keys every `dark:`
  utility off a `.dark` class on `<html>`.
- **DK3** The mode (`light` | `dark` | `system`, default `system`) is stored in a
  `theme` cookie, so prerendered marketing pages follow it. An inline script in
  `apps/web/src/app.html` adds `.dark` before first paint. No `localStorage`.
- **DK4** `#lib/theme.svelte.ts` holds the mode and writes the cookie;
  `#lib/components/ThemeToggle.svelte` sits in the marketing and app headers.

## 3. Components

- **CP1** Use the primitives from `@template/ui`; apps do not render raw
  `<button>`, `<input>`, `<textarea>` or `<label>` where a primitive exists.

| Component                                                                    | Import                                          | Notes                                                                                                                                       |
| ---------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                                     | `@template/ui/components/ui/Button.svelte`      | `variant` (default, secondary, outline, ghost, destructive, item, link), `size` (sm, default, lg, icon, icon-sm, inline); `<a>` with `href` |
| `Input`, `Textarea`, `Label`                                                 | `@template/ui/components/ui/Input.svelte` etc.  | native elements, `value` `$bindable`, token focus ring, forward `...rest`                                                                   |
| `Card`                                                                       | `@template/ui/components/ui/Card.svelte`        | `header` / `footer` snippets                                                                                                                |
| `Dialog`, `DropdownMenu`, `Tabs`                                             | `@template/ui/components/ui/Dialog.svelte` etc. | Bits UI wrappers driven by props; `Dialog` takes a translated `closeLabel`                                                                  |
| `Avatar`, `Checkbox`, `Popover`, `Progress`, `Select`, `Table`, `GoogleLogo` | `@template/ui/components/ui/<Name>.svelte`      | one file per primitive in `packages/ui/src/components/ui/`                                                                                  |

- **CP2** No barrel files. Import each component from its own file. A component
  pulled from [shadcn-svelte](https://shadcn-svelte.com)
  (`bunx --bun shadcn-svelte@latest add <name>`) is split into one `.svelte` per
  part, its generated `index.ts` deleted, and restyled with tokens.
- **CP3** Variants are a plain `Record<Variant, string>` resolved through `cn()`
  (`packages/ui/src/utils/cn.ts`, `twMerge(clsx(...))`), so a caller's `class`
  wins regardless of source order. No `tailwind-variants`.
- **CP4** A component used by one route lives next to that route; shared app
  components in `apps/web/src/lib/components/`; primitives in `packages/ui`.

## 4. Reactivity

- **RX1** Svelte 5 runes only (`$props`, `$bindable`, snippets).
- **RX2** A value computed from other state is `$derived` / `$derived.by`. Never
  assign to `$state` inside `$effect`.
- **RX3** A response to a user action is an event handler, not an effect watching
  a flag. State from `page` or props is `$derived`.
- **RX4** `$effect` only for a real side effect that is not a value: measuring the
  DOM, focusing a node, drawing to a canvas, subscribing to a non-reactive source
  (return the teardown). The one shipped is the `matchMedia` subscription in
  `#lib/theme.svelte.ts`.

## 5. Forms

- **FM1** `Input` / `Textarea` forward `...rest` and bind `value`, so `name`,
  `aria-invalid` and form bindings pass through.
- **FM2** Validation errors come from the use case (`AppError('invalid')` with
  fields, returned by `failFrom`) and render next to their field.
- **FM3** Internal links go through `resolve()`. For a dynamic route interpolate
  the pathname: ``resolve(`/app/notes/${id}`)``, not
  `resolve('/app/notes/[id]', { id })`.

## 6. Feedback

- **FB1** Transient messages go through `#lib/toasts.svelte.ts` (`showToast`,
  `showError`), rendered once by `Toasts.svelte` in the app shell. A client
  failure in front of a user is an error toast with a Paraglide message, never
  silence.

## 7. Copy

- **CY1** Every user-facing string comes from Paraglide (`apps/web/messages/en.json`,
  rendered as `{m.key()}`); snake_case keys. Never hardcode UI text
  ([i18n](docs/guides/i18n.md)).
- **CY2** AI surfaces render `AiDisclosure` ([ai-compliance](docs/guides/ai-compliance.md)).

## 8. Review checklist

**Color**: CO1 to CO6 · DK1

**Structure**: TK1 · TK2 · CP1 · CP2 · CP4

**Behaviour**: RX2 · RX3 · RX4 · FM2 · FB1

**Text**: CY1 · CY2
