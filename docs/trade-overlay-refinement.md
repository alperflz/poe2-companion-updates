# PoE 2 Trade overlay refinement

## Initial audit

- The transparent surface let the game and desktop show through dense text.
- The item header took up vertical space while the league and item metadata had similar visual weight. Corruption needed a separate treatment.
- Min and Max were identified by placeholders. Filled values displaced those cues. Selected and unselected modifiers differed mostly by a faint border.
- Open-by-default comparisons reduced the number of visible listings. Green row fills gave exact matches and substantially better rolls equal emphasis.
- Price summaries emphasized a median from a small set of loaded results. Editing filters cleared previous results, making it difficult to see which search state the interface was in.
- The existing two-pane layout, grouped modifiers, stable scroll areas, Trade sorting, pagination, and overlay controls were reusable.

## Design changes

- Opaque palette with shared tokens, a compact item header, and a distinct corruption marker. Numeric filter columns keep visible labels as values change.
- Selected modifiers have a surface and leading marker. Text wraps independently of the numeric inputs.
- The search footer shows readiness, pending changes, loading, completion, or failure. Previous results stay visible and labeled while filters are edited. Their pagination and Trade link wait for a new search.
- The price area displays the lowest loaded price **per currency**, with the number of loaded listings in that currency. It does not infer exchange rates or a market valuation.
- Listing details open on demand. Comparisons display requested bounds, listed roll, and a signed distance to the relevant bound. Exact matches are neutral. Out-of-range or missing values are marked separately from unverified values. Unselected modifiers retain secondary styling.
- No suitable item or currency artwork is bundled, so the overlay uses text labels for those fields.

## Changed presentation files

- `src/overlay.html`
- `src/overlay.css`
- `src/overlay.js`

## Capture observations

On the running 0.7.4 build the equipped **Corruption Shackle / Plate Belt** was captured with Ctrl+D while hovering. The Trade search opened and returned no matches at 6/6. Two copied lines were unavailable as filters under the existing mapping rules. That did not prevent identification of the belt. The overlay uses the game’s item hover, so a belt-sized or armor-sized target comes from the actual inventory icon. A fixed per-item coordinate map would be sensitive to resolution, inventory layout, and DPI.

## Window and query behavior

The overlay retains its Electron window configuration, clipboard monitoring and activation flow, Trade request contract, item parsing, modifier identification, and match logic.

The user reproduced a rare **The pointer moved during capture** error in the game. The guard now tolerates up to 4 physical pixels on either axis, up from 2. The larger-movement and foreground checks still cancel capture. The UI points users at the center of the visible item icon and keeps the manual clipboard panel collapsed after an automatic capture error.

## Validation

- [Before](before.png) and [after](after.png) show the same live 4/6 listing data from the official Trade service. Both use a 760 × 690 viewport at 100% renderer zoom.
- Renderer checks covered 420 × 360, desktop sizes, 100% / 125% / 150% zoom, long wording, combined-roll metadata, corrupted headers, and numeric lower and upper bounds. Empty and rate-limit responses were exercised as test inputs.
- All five Trade regression tests passed. The 0.7.5 build was placed in `dist/win-unpacked` and its administrator manifest and bundled source files were verified. The Windows helper compiled, started, and rejected an outside-game window.
- Renderer zoom tests do not establish physical multi-monitor DPI behavior.
- [package.json](../package.json) and [src/index.html](../src/index.html) were updated for version 0.7.5. [src/main.js](../src/main.js) and [src/copy-hovered-item.ps1](../src/copy-hovered-item.ps1) contain the targeted capture change described above.

## 0.7.6 follow-up

- A pointer-movement cancellation now displays a short click-through notice and preserves the previous result. The guard against capturing a different item is still active.
- The price summary shows the lowest and median of loaded listings per currency. The first listing comparison opens automatically. Each card shows compact match indicators in its summary, with requested, listed, and difference values in the expanded table.
- The before and after images above document the initial 0.7.5 refinement.

## 0.7.9 layout and currency artwork

The captured item now anchors the filter pane. The league selector lives in the window header. Listing identity, stat comparison, and price/seller are presented as distinct parts of each card. Lowest shown and median still summarize loaded listings.

The original currency sheet is the former bundled currency PNG (removed in 0.8.0), generated with the built-in ImageGen tool. Prompt: “One production bitmap sprite sheet asset for an original dark fantasy desktop trading tool. Square canvas with EXACTLY FOUR separate objects in a precise evenly divided 2 x 2 grid. Each object centered exactly in its own quadrant, fills only about 60 percent of quadrant width and height, with clear transparent margins, no touching division edges. Upper left: amber gold glowing polished orb held in a small elegant sunburst gold cage (Divine currency symbol). Upper right: dark violet crystal sphere with jagged silver bands, very distinct violet glow (Chaos currency symbol). Lower left: icy pale blue jewel orb set into a silver crescent mount (Exalted symbol). Lower right: pristine small oval mirror in a bronze frame with a pale cyan surface (Mirror currency symbol). Hand-painted dark fantasy inventory art with distinct high contrast silhouettes and readable simplified forms at 24 pixels. Front-facing three-quarter view, crisp edges, isolated on actual transparent background. No labels, no typography, no borders or panels, no characters, no copyright logos, do not reproduce any existing game icons.”

## 0.8.0 interface refactoring

The former layout drew attention to ornamented item banners and individual boxes before the asking price or stat differences. The filter pane now uses consistently aligned rows, a compact inspector, and a fixed search footer. The results pane uses one price strip and compact, expandable listing headers. Each header has one match count, and the table retains numeric alignment and range-aware differences.

Interface controls use a local subset of [Lucide 0.468.0](../assets/ui/lucide/LICENSE). Currency names are text until authorized game artwork is supplied. The project has no new runtime dependency. Capture, Trade requests, modifier parsing, and filter semantics are unchanged.
