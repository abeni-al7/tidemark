---
name: Tidemark
description: A timetable change notice for logs, printed from before and after files.
colors:
  blue: "#123a6b"
  blue-2: "#1d4f8c"
  blue-ink: "#ffffff"
  blue-ink-2: "#c9d6e6"
  blue-tint: "#e8eef6"
  signal: "#ffc61a"
  signal-edge: "#9a7200"
  signal-hover: "#ffd54d"
  step-n2: "#0f6b6b"
  step-n1: "#3f9a9a"
  step-0: "#8592a0"
  step-p1: "#8a63c2"
  step-p2: "#5b2a91"
  tint-n2: "#dbefef"
  tint-n1: "#edf7f7"
  tint-p1: "#f6f1fb"
  tint-p2: "#ece3f7"
  bar: "#b4bdc6"
  error: "#c42430"
  warn: "#b26b00"
  info: "#6b7684"
  platform: "#e3e7eb"
  platform-2: "#d6dce1"
  stock: "#ffffff"
  rule: "#c5cdd5"
  rule-soft: "#e6eaee"
  ink: "#111a24"
  ink-2: "#3c4856"
  ink-3: "#5a6573"
typography:
  display:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
  title:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 800
  body:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1"
  label:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    fontFeature: "\"tnum\" 1"
  mark:
    fontFamily: "Overpass, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.5
  log:
    fontFamily: "Overpass Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  tag: "2px"
  control: "3px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-action:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "36px"
  button-action-hover:
    backgroundColor: "{colors.signal-hover}"
  button-plain:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-rail:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  button-rail-hover:
    backgroundColor: "{colors.blue-2}"
  input-field:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "36px"
  segmented-selected:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink}"
    height: "32px"
    padding: "0 12px"
  table-head:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.label}"
    padding: "7px 10px"
  row-selected:
    backgroundColor: "{colors.blue-tint}"
    textColor: "{colors.ink}"
  change-mark:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.ink}"
    typography: "{typography.mark}"
    rounded: "{rounded.tag}"
    padding: "1px 6px 0"
  change-mark-new:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.stock}"
    typography: "{typography.mark}"
    rounded: "{rounded.tag}"
  slot-box:
    backgroundColor: "{colors.platform}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.tag}"
    padding: "0 5px"
  verdict-lead:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink}"
    padding: "9px 16px 9px 22px"
  tab:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink-2}"
    padding: "0 18px"
    height: "40px"
  tab-selected:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.blue-ink}"
---

# Design System: Tidemark

## Overview

**Creative North Star: "The Change Notice"**

Tidemark reads as the sheet a railway operator posts when the timetable changes: white notice stock pinned on a cool platform grey, the operator's deep timetable blue across the top rail and every table head, and a printed list of services that are new, withdrawn, running more or less often, or calling at new stations. Log patterns are the services. The page is dense in the way a timetable is dense: tabular figures in strict right-aligned columns, a hairline under every row, and words in boxed tabs where a dashboard would use colour.

The one signature device is the change rule: a single vertical rule, drawn in ink with a gap of stock on each side, standing at the change moment in every timeline on the page, from the header's volume chart down to each row's onset strip. In single-file mode the header's rule carries a blue grip and can be dragged or moved with the arrow keys, and the whole notice re-times. The wordmark and favicon draw the same rule in signal yellow among before and after bars.

The surface is flat. Depth comes from the stock sheet sitting on the platform and from reversed blue bands, not from shadows; only the menu and the panels that open under the rail cast one. Motion is close to absent: a linear progress meter while a file is read, and nothing else.

**Key Characteristics:**
- White stock sheet inset on a platform-grey ground; deep timetable blue rail, table heads, verdict lead and tab strip.
- Overpass for the interface with tabular figures everywhere; Overpass Mono only for log text.
- Change kinds are printed words in boxed tabs, graded on one fixed five-step ramp (teal for less, violet for more).
- Levels are a small square with the level written beside it: red error, amber warn, grey info.
- One shared change rule across every timeline; draggable in single-file mode.
- One signal-yellow action per surface.

## Colors

A cool, mostly achromatic sheet with one institutional blue, one yellow for the action, two level colours, and a two-hued change ramp that never borrows either level colour.

### Primary
- **Timetable Blue** (blue): the rail, the reversed table head bands, the segmented control's selected half, the inspector's tab strip, the "Check first" verdict lead, the read meter, the rule grip, focus outlines on stock and link text. White type on it (11.4:1).
- **Rail Hover Blue** (blue-2): hover and open state for rail buttons only.
- **Band Ink** (blue-ink) and **Band Ink Soft** (blue-ink-2): white primary text on blue, and the pale blue for units, idle tabs and disabled rail buttons (7.7:1 on blue).
- **Selected Tint** (blue-tint): the selected row, menu and segmented hover, the drop zone while a file is held over it, the shared-report banner, citation chips.

### Secondary
- **Signal Yellow** (signal): the single primary action in each surface (Share on the rail, Compare in the open panel, Make link, Explain these changes), the active tab's underline, focus outlines on blue, the grip's inner ring, and the wordmark's change rule. Ink type on it (11.2:1).
- **Signal Edge** (signal-edge): the printed 1px border round an action on stock (4.4:1).
- **Signal Hover** (signal-hover): action hover.

### Tertiary: the change ramp
- **Withdrawn Teal** (step-n2) and **Less Teal** (step-n1): bars after the change for patterns that dropped or went.
- **Steady Grey** (step-0): bars after the change for unchanged patterns, and the default level square.
- **More Violet** (step-p1) and **New Violet** (step-p2): bars after the change for patterns that rose or are new.
- **Ramp Tints** (tint-n2, tint-n1, tint-p1, tint-p2): fills inside the change marks, the before/after value chips (tint-p2 for a value new after the change, tint-n2 struck through for a value gone).
- **Before Bar** (bar): every bar before the change, in every timeline.

### Levels
- **Error Red** (error): the error square, the danger text button, error messages (5.8:1, may be text).
- **Warn Amber** (warn): the warn square only (4.2:1; never body text).
- **Info Grey** (info): the info square.

### Neutral
- **Platform** (platform): the page ground behind the sheet; also slot boxes, log line wells, empty drop zones.
- **Platform Recess** (platform-2): the read meter's track.
- **Notice Stock** (stock): the sheet, panels, inputs, plain buttons, marks.
- **Hairline** (rule) and **Soft Hairline** (rule-soft): borders and dividers between structural parts; the per-row rule inside tables.
- **Ink** (ink), **Ink 2** (ink-2), **Ink 3** (ink-3): primary text, secondary text (9.3:1), and the quietest text, hints and magnitude bars (5.9:1 on stock, 4.8:1 on platform).

### Named Rules
**The One Ramp Rule.** Change is graded on the fixed five steps from step-n2 to step-p2 and their tints, never on a free colour scale, and the ramp shares no hue with a level colour.

**The Word First Rule.** No change kind or level is carried by colour alone: every mark is a printed word, every level square has its level written beside it, and withdrawn is struck through.

**The One Action Rule.** Signal yellow fills one button per surface, the thing to do next. Every other pressable thing is a plain stock button, a rail button or an underlined text button.

## Typography

**Display Font:** Overpass (with Helvetica Neue, Arial)
**Body Font:** Overpass, weights 400, 600, 700, 800
**Label/Mono Font:** Overpass Mono (with ui-monospace, Menlo, Consolas), weight 400

**Character:** Overpass descends from US highway signage, so the interface speaks in public-notice letterforms; heavy 800 weights do the work that size does elsewhere. Overpass Mono is reserved for the log itself, so the reader can always tell what came from the file and what Tidemark wrote.

### Hierarchy
- **Display** (800, 2rem, 1.1, -0.02em): the notice title, "Changes from 09:25:23 UTC", once per page. Drops to the headline size below 640px.
- **Headline** (800, 1.375rem): the failure title and the drop-anywhere veil.
- **Title** (800, 1.0625rem): panel headings, the empty-list head, the reading status. The date beside the notice title uses this size at 600 in ink-3.
- **Body** (400, 0.9375rem, 1.45): all interface prose; long prose capped at 62 to 70ch.
- **Label** (700, 0.8125rem): table heads, window labels, hints, facts. 800 for divider rows and inspector sub-heads.
- **Mark** (800, 0.75rem, 1.5): the boxed change words, kbd keys and slot boxes (600).
- **Log** (Overpass Mono 400, 0.875rem, 1.5): pattern text in the list; 0.9375rem in the inspector head; 0.75rem in example and matching lines.

### Named Rules
**The Mono Is Content Rule.** Overpass Mono appears only on text that came out of a log: patterns, example lines, slot values, pasted input. File names, times, counts and slot placeholders are Overpass.

**The Tabular Rule.** The body sets tabular figures globally; every count, rate and time lines up in right-aligned columns.

## Layout

The app is a fixed frame on wide screens: a 56px blue rail, then the stock sheet inset 12px from the platform on three sides. Inside the sheet, the notice header spans the width (title and windows at left, the volume timeline at right, roughly 1 : 1.3), the verdict band runs edge to edge beneath it, and the body splits 62 : 38 into the change list and the inspector, each scrolling on its own. Open and share panels drop in as full-width strips between the rail and the sheet.

Spacing moves in 2px steps around a loose core of 4, 8, 12, 16 and 24px; cells pad 8px by 10px, panels 20px by 24px, the header 18px by 22px. Controls are 36px tall on the rail and in panels, 32px in the list tools, tabs 40px.

Responsive behaviour, from the build:
- **Up to 1200px:** the page scrolls as one; the inspector stacks below the list; the j/k hint hides.
- **Up to 980px:** the notice header becomes one column; the Over time column leaves the table and each row shows an inline onset strip under its pattern; drop zones stack.
- **Up to 640px:** rail labels hide to icons; the Before column hides and the after rate carries "was N" beneath it; the magnitude key hides.
- **Up to 420px:** the wordmark hides to its mark, the sheet goes edge to edge with no border, the examples menu becomes a fixed full-width sheet.

**The Shared Axis Rule.** Every timeline on the page uses the same time axis and draws the change rule at the same fraction; a row's onset strip is read against the header's.

## Elevation & Depth

Flat by default. The sheet is separated from the platform by tone and a hairline, not a shadow; table heads and the verdict lead are reversed bands rather than raised surfaces. Shadows appear only on things that open over the sheet.

### Shadow Vocabulary
- **Menu lift** (`box-shadow: 0 10px 28px rgb(17 26 36 / 0.18), 0 2px 6px rgb(17 26 36 / 0.08)`): the Examples menu.
- **Strip drop** (`box-shadow: 0 8px 18px rgb(17 26 36 / 0.08)`): the open and share panels under the rail.
- **Grip ring** (`box-shadow: inset 0 0 0 2px` signal, swapping to blue on hover and focus): the change rule's grip.

**The Flat Sheet Rule.** Nothing on the sheet itself casts a shadow; only a menu or a panel opened from the rail does.

## Shapes

Nearly square. Controls, inputs, drop zones and the menu take a 3px radius; inline tags (change marks, slot boxes, value chips, citations, the rule grip, menu items) take 2px. Timelines, meters, level squares and magnitude bars are unrounded. Borders carry meaning: a dashed drop zone is empty, solid is filled; a change mark's box is solid for counted changes, dashed for New values, dotted while the rule is being dragged and the counts are a preview; a mark is struck through for Withdrawn. Inspector sections open with a 2px ink rule above their heading, like a timetable section break.

## Components

### Buttons
- **Shape:** gently squared (3px), 36px tall.
- **Action:** signal yellow with a signal-edge border, ink 700 type, 16px sides; hover lightens to signal-hover; disabled drops to 55% opacity. One per surface.
- **Plain:** stock with a hairline border, 600 type, 14px sides; hover darkens the border to ink-3. Cancel, Paste, Choose file, Try an example.
- **Rail button:** transparent on blue, white 600 type with a Lucide icon, 12px sides; hover or open fills blue-2; labels drop below 640px.
- **Text button:** blue, 600, underlined at 1px with a 3px offset, 2px on hover; the danger variant is error red.

### Chips
- **Change mark:** a printed word (New, Withdrawn, More often, Less often, New values, Steady, Too rare to tell) in a 1.5px ink box at 0.75rem 800, filled with its ramp tint. New is reversed (ink fill, stock type). Steady and Too rare to tell drop to a hairline box in ink-3.
- **Level mark:** a 10px square in error, warn or info, followed by the level word in 0.8125rem 600.
- **Slot box:** a named placeholder inside mono pattern text, in Overpass 600 0.75rem on platform with a hairline and 2px corners. Positional slots are named by the word before them.
- **Value chip:** a slot value on tint-p2 (new) or tint-n2 struck through (gone).

### Inputs / Fields
- **Style:** stock, 1px ink-3 border, 3px radius, 36px tall (32px for search), 10px sides.
- **Focus:** the global 2px blue outline at 2px offset; on blue surfaces it turns signal.
- **Segmented control:** ink-3 outline, 32px halves divided by a hairline; the checked half is blue with white type and carries its count.

### Navigation
- **Rail:** 56px timetable blue, wordmark (Overpass 800, 1.1875rem) then rail buttons, the action at the far end.
- **Inspector tabs:** a blue strip of 40px tabs in blue-ink-2 700; the selected tab turns white with a 3px signal underline.

### The change list
A timetable table with a sticky reversed head (Level, Change, Pattern, Before /min, After /min, Over time). Rows pad 8px by 10px over a soft hairline, hover to a pale grey, select to blue-tint, and divide into groups with an 800 ink-2 divider row. Rates sit right-aligned in 600 with a magnitude bar beneath on a fixed width ramp (0, 4, 10, 18, 28, 40px for under 1, 1+, 10+, 100+, 1k+ per minute), keyed above the table. Withdrawn rows are struck through and keep their last-seen time.

### The change rule and timelines
Bars before the change in bar grey, after it in the row's ramp step; bars stop 4px below the top so the 2px ink rule visibly runs past them, with a 6px stock gap behind the rule. The header's timeline is 56px tall, the inspector's 64px, row strips 24px. In single-file mode a 14 by 18px blue grip with a signal inner ring sits on top of the header rule; it is a slider with arrow-key steps.

### Verdict band
One line under the header: a blue "Check first" lead in 800 white, then the single first thing to check as a link that tints blue on hover.

## Do's and Don'ts

### Do:
- **Do** put every change on the five-step ramp (step-n2 to step-p2) with its tint, and pair it with a printed word.
- **Do** write the level beside its square; keep warn amber to the square.
- **Do** set every count, rate and time in tabular figures, right-aligned in its column.
- **Do** draw the change rule at the same moment in every timeline, in ink with a stock gap.
- **Do** keep withdrawn patterns listed, struck through, with their last-seen time.
- **Do** use reversed blue bands (white on blue) for table heads and section leads.
- **Do** keep Overpass Mono to log text and Overpass for everything Tidemark writes.

### Don't:
- **Don't** use more than one signal-yellow action in a surface, or yellow on data.
- **Don't** grade change with a free colour scale, or reuse a ramp hue for a level or a notice.
- **Don't** use red or amber for change: they belong to levels.
- **Don't** cast shadows on the sheet; only a menu or rail panel lifts.
- **Don't** round beyond 3px.
- **Don't** hide a gone pattern: withdraw it.
