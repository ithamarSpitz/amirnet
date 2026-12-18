# Design references (DEC-35 item 02)

The visual direction is the travel journal agreed with the client. The design baseline
is the approved interactive prototype v0.3 (SPEC v0.11, Appendix C, spec part 14); the
colourful v0.2 screenshots show the direction. Preserve every learning function: the
references are visual guides, not replacements for working components.

## Files

- `prototype-v03.css`: the complete CSS of prototype v0.3, copied verbatim (it contains
  no Hebrew). Use its tokens (`:root` variables), its per-country palettes
  (`:root[data-country="england"|"italy"|"japan"]`; Switzerland is the default) and its
  component rules as the source for the app's styles. Breakpoints: 800px (sidebar
  becomes top bar and bottom navigation), 600px, 520px.
- The prototype HTML and script with Hebrew UI strings stay outside the repository:
  `/home/ubuntu/projects/amirnet-source/AMIRNET_SPEC_v0.11_UNIFIED.he.md`, lines
  2117-2205 (read only; never copy its Hebrew into code).
- Reference screenshots, outside the repository (read only, never copy into the repo):
  `/home/ubuntu/projects/amirnet-source/feedback-v10/`
  - `image2.png` desktop dashboard, Switzerland palette (v0.2);
  - `image3.png` the same dashboard, Japan palette;
  - `image4.png` journal and journey: chapter route and conditions to pass;
  - `image5.png` mobile dashboard with bottom navigation;
  - `image6.png`, `image7.png` earlier green design, historical only.

## Screen map (prototype ids -> app)

| Prototype screen | Key classes | App |
|---|---|---|
| home | `.hero`, `.hero-art`, `.metric`, `.task`, `.num`, `.guide-avatar`, `.energy`, `.progressring` | Today |
| journey, country | `.journal-page`, `.journal-route`, `.route`, `.stop`, `.locked`, `.current`, `.bar` | Journal |
| report, mastery | `.metricgrid`, `.chart`, `.bar` | Progress, daily report |
| word, game, grammar, reading, restatement | `.story`, `.story-hero`, `.mission-strip`, `.mission-step`, `.options`, `.option`, `.choice-feedback`, `.tilegrid`, `.matched`, `.wrong` | Play, games, assessments |
| dictionary, notebook | `.dictrow`, `.word`, `.tabs` | Dictionary, Notebook |
| exam | `.timer`, `.options` | Simulation |
| settings, onboarding | `.settingsgrid`, `.field`, `.input` | Setup, sign-in, sign-up |
| shell | `.shell`, `.sidebar`, `.brand`, `.mark`, `.nav`, `.nav-label`, `.top`, `.smallnav`, `.wrap` | App shell |

## Rules

- No colour picker in the product: the palette follows the learner's current country.
- Illustrations (hero art, guide portrait) are original inline SVG coloured with theme
  variables. Realistic licensed photos (spec part 1) are a separate, later item.
- System fonts only; no web fonts, CDNs or new dependencies.
- Contrast at least 4.5:1 for text in every palette; no horizontal scroll at 320px.
