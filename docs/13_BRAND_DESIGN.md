# Assam Tea Mandi - Approved Brand Direction

**Status:** Approved design direction from the project owner on 17 November 2026.

Visual reference: references/Brand_Direction_Modern_Tea_Market.png

## Brand personality

Modern Tea Market. Fresh, approachable, warm, credible, comfortable, and digital-first. Assam Tea Mandi should feel like an inviting place where serious tea-business people connect, not a stiff corporate SaaS template or an overdesigned lifestyle storefront.

**Critical direction:** The website must not look like a generic AI-generated website. Use intentional art direction, authentic content, and carefully controlled layouts for the actual tea-industry workflows.

## Mandatory color palette

| Token                 | Hex     | Recommended usage                                                 |
| --------------------- | ------- | ----------------------------------------------------------------- |
| Forest / primary      | #183F35 | Masthead, headings, primary actions, dark panels                  |
| Leaf / secondary      | #77A17A | Supporting accents, selected chips, soft UI emphasis              |
| Paper / background    | #F6F7F0 | Main page background, content surfaces                            |
| Sage / subtle surface | #E1EBDD | Highlight panels, neutral filters, supporting background sections |
| Clay / warm accent    | #C17B48 | Small editorial highlights and thoughtful details                 |
| Honey / warm accent   | #F0BD62 | Select accents, badges, small visual moments                      |

Treat these six hex values as fixed brand tokens. Derive accessible border, disabled, overlay, focus, and foreground variations only when necessary, document them, and do not substitute unrelated bright gradients or trendy palettes.

### CSS variable suggestion

    :root {
      --brand-forest: #183F35;
      --brand-leaf: #77A17A;
      --brand-paper: #F6F7F0;
      --brand-sage: #E1EBDD;
      --brand-clay: #C17B48;
      --brand-honey: #F0BD62;
    }

Main backgrounds should read as warm paper rather than stark pure white. Primary body text and buttons should lean on Forest. Leaf, Clay, and Honey are supporting accents; do not use low-contrast warm accents for small body text on light backgrounds. Check contrast in actual components.

## Typography

- **Outfit:** headlines, main identity, editorial display text and strong section titles.
- **DM Sans:** body copy, navigation, listing cards, filters, buttons, tables, forms, dashboard labels and metadata.
- Preserve strong hierarchy and human-feeling rhythm. Do not make every section use the same oversized headline style.
- Avoid gimmicky display fonts, artificially spaced uppercase everywhere and tiny light-grey labels.
- Use local or properly licensed web fonts with fallbacks; optimize loading.

## Layout and interaction direction

- Editorial clarity meets useful business tools. Different page types should have different information densities: open, expressive home; systematic directory; information-rich company profile; precise rate table; comfortable longform reading.
- Use the reference's solid Forest masthead and generous Paper surfaces as inspiration, not a pixel-for-pixel clone.
- Buttons are clear, stable and legible; primary action usually Forest on a light surface.
- Use grid and alignment discipline, asymmetric editorial balance when appropriate, and restrained border/section treatments.
- Radius should be modest and intentional; not all panels should be giant pill-shaped cards.
- Favor authentic licensed tea gardens, factories, leaves, real product photography and editorial images. Do not invent farms, facilities, people, testimonials, or company claims through AI images.
- Subtle motion is okay for meaningful state changes; avoid decorative animation that harms mobile performance.

## Avoid generic AI-looking patterns

- No glowing orbs, floating 3D blobs, random waves, glassmorphism, gradient text, or enormous decorative gradients.
- No repetitive uniform-card sections for every piece of information.
- No generic 'Revolutionizing the future of...' copy, fake metrics, fake testimonials, invented badges, or inflated numbers.
- No one-size-fits-all hero for directory, catalog, rates and articles.
- No distracting scroll effects, excessive parallax or auto-playing decorative content.
- No inconsistent color substitutions or random icon styles.

## Apply to key pages

### Home

Friendly but useful editorial masthead; clearly visible company/tea search; restrained brand panels; categories and representative businesses; compact rates preview and learning content. No generic startup SaaS hero.

### Company and product discovery

Dense enough to be practical. Clear filter chips, strong readable names, transparent verified states, meaningful product detail and real supplier information. Avoid e-commerce-style fake discounts.

### Wholesale rate board

Professional trade-board feel with well-spaced headers and mobile-adapted rows, subtle Sage background, Forest CTAs, and unambiguous price/grade/MOQ/last-updated labels. Avoid trying to make a spreadsheet look like a luxury shopping site.

### Knowledge Hub

Outfit headings, DM Sans comfortable body, human editorial layout, readable line length, article authors/dates/sources, restrained warm accent details. It should look like a serious tea-industry publication.

### Dashboards

Functional and consistent with the public brand: simple navigation, legible tables/forms, minimal distraction, clear state labels, accessible errors.

## Mobile and accessibility requirements

- Verify at 320, 360, 375, 390 and 430 px plus representative desktop.
- Ensure no horizontal clipping, tiny pricing cells, unreadable contrast or overlapping sticky CTAs.
- Test button/label contrast; accent colors may be decorative but not the sole status indicator.
- Support keyboard and visible focus states and reduced motion.
- Review actual screenshots, not only passing CSS breakpoints.

## Visual acceptance before feature handoff

1. Compare homepage header, typography and palette against the provided approved image.
2. Check primary and secondary buttons, filter controls, rate tables, article typography and mobile cards.
3. Inspect desktop and narrow-device screenshots and remove anything that looks templated or artificial.
4. Use real/safely licensed images, accurate factual copy and placeholders clearly marked as demo.
5. Do not mark the visual direction approved without user review of a small, concrete UI preview.

The example design in the supplied image demonstrates mood and tokens; it is not a requirement to copy every spacing, shape or sample headline.
