# PTSCPS Lightweight Slider — prototype, not production

## Purpose
A small, progressively enhanced, WordPress CMS-managed slider to **test** whether replacing Slider Revolution 7 can materially improve Speed Index (SI), LCP and JavaScript network/main-thread cost **without losing CMS editing**. This prototype is **not installed on production** and does not change Slider Revolution, Elementor, Jannah, the existing homepage, or the active CSS bundles.

Current project production website: https://ptscps.com.vn/ (Astro is not used for this site). Existing banner is native `sr7-module#SR7_1_1` and the customer carousel is an Elementor Image Carousel; these are two distinct CMS data sources.

## What is implemented
- Single self-contained WordPress plugin `ptscps-light-slider.php`.
- A custom WordPress slide content type **PTSCPS Slider**, with draft/publish status, order, Media Library desktop/mobile images, alt text, link URL and caption. Admin only has standard WordPress edit permissions and nonce checks.
- WordPress shortcode `[ptscps_light_slider]` or `[ptscps_light_slider ratio="16/5" interval="5500"]` can be used in an Elementor Shortcode widget / regular content. Slides are fetched from the CMS **on render**, never hard-coded, exported to a static file or built by GitHub Actions; when a published slide changes or is published/unpublished, the plugin schedules a WP Super Cache HTML purge if that site's native function is available.
- The first visible slide uses a real HTML `<picture><img src=... loading=eager fetchpriority=high>` and WordPress responsive `srcset` (incl. optional mobile image); it renders **with JavaScript disabled**.
- Secondary slides have **no `src` or `srcset`** until selected; do not compete with LCP. JavaScript simply hydrates one image at a time and toggles classes.
- No jQuery/Swiper/Canvas/animation framework for public slider. Tiny single JS and CSS assets in `assets/`; no custom REST API exposed. Native CSS transitions only, auto-pause on tab hidden/hover/keyboard focus, reduced-motion support, pause and previous/next buttons, semantic aria labels, inert inactive slides.
- CSS is enqueued early in `wp_head` through WordPress on homepages and content where shortcode is directly present; not deferred until the body renders. JS uses `defer`.
- No plugin/CMS code touched or disabled in existing production. **The current SR7 slides are not automatically imported.** This is a CMS prototype with a new WordPress content type; migration with review is a separate gate.

## How to test without replacing the homepage
1. **On staging only**, install the `prototype/ptscps-light-slider` folder as `wp-content/plugins/ptscps-light-slider` and activate it.
2. In WordPress, use menu **PTSCPS Slider** to add/edit slide images, set Order, add links, publish. For migration testing, initially copy published banner images and ordering from the existing SR7 CMS records (do not delete SR7 entries). Keep link/alt/content equivalence checks.
3. Create an unlisted staging page with an Elementor Shortcode widget containing `[ptscps_light_slider]`; retain SR7 on the actual homepage during evaluation.
4. Compare **identical images, ordering, dimensions, visible text and network conditions** to the SR7 widget. Run five to ten alternating Lighthouse samples per device. Check actual Speed Index, FCP, LCP, CLS, TBT; JS bytes and API count; first slide rendering with JS disabled; autoplay/manual, browser back navigation, CMS media/slide reorder and cached HTML invalidation.
5. Only after repeatable benefit and verified edit experience, replace the public widget via a reversible staged deployment, preserve a rollback path and **then consider removing SR7** once *all* other shortcode/slider usages are accounted for.

## Performance targets and caveats
- Source file budgets: frontend JS roughly **3–4 KB raw** and CSS roughly **2 KB raw**, compared with historical SR7 script requests around 112 KB + 80 KB transferred on some pages (different formats/conditions). Do **not** claim those 190 KB are saved while SR7 remains enqueued for other elements. Also note our bundled CSS will need to coexist with existing Jannah/Elementor CSS; header/canvas performance and total site SI might not improve.
- Zero JS is needed for the first slide's initial paint (progressive enhancement).
- Do **not** call this a proven SI optimization until controlled A/B is available. Past PTSCPS experiments: removing native sliders or replacing with a static first image did **not** consistently reduce SI or FCP (see `docs/ptscps-two-sliders-hard-remove-si-ab-2026-11-17.md` and `docs/ptscps-mobile-fcp-slider-vs-static-2026-11-17.md`).
- A smaller custom codebase is not inherently secure. Review WordPress capabilities, sanitation, public escaping and dependencies, and keep any live plugin maintained and up to date. Existing SR7 should be patched/updated independently while still installed.
- The current prototype is designed primarily for the **hero/banner** carousel. The Elementor partner-logo multi-column carousel has a different layout/content model and needs a **separate adapter or renderer**, not blind replacement with the banner layout.
- Published slide edit/publish/unpublish now calls the native `wp_cache_clear_cache` hook at shutdown when available. This integration still needs an **actual WordPress admin edit + public cache QA** before a production switch. Unrelated cache plugins/CDNs are not automatically invalidated.
- The prototype uses a new CMS content type and does **not** yet provide a one-click import from SR7, a drag-and-drop order editor, scheduling, responsive image crop GUI, or a WordPress admin end-to-end integration test. Existing WordPress “Order” number is available, but not drag-and-drop.

## QA
- `php -l prototype/ptscps-light-slider/ptscps-light-slider.php`
- `node --check prototype/ptscps-light-slider/assets/{slider,admin}.js`
- `node prototype/ptscps-light-slider/test-browser.cjs` — Playwright on mobile 390 and desktop 1440: confirms CSS first slide without JS, no second/third slide network, arrow navigation and pause behavior, no overflow, no JS errors.
- GitHub Actions `.github/workflows/ptscps-light-slider-prototype-qa.yml` runs those checks without deploying anything.

## No production change
There is no FTPS deployment workflow for this prototype. Existing SR7 + Elementor and three production CSS bundles remain in place. The exact cutover needs its own user-accepted migration, rollback and Lighthouse A/B checkpoint.
