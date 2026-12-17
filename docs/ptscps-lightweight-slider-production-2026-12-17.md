# PTSCPS Lightweight Slider production — 2026-12-17

## Verified state
**Deployed to production** on the Vietnamese homepage https://ptscps.com.vn/ . GitHub Actions [#49995426205](https://github.com/webnvnesc/ptscps-com-vn/actions/runs/49995426205): **SUCCESS** with FTPS checksum verification, WordPress admin import/enable, WP Super Cache purge, and browser QA **8/8** (mobile and desktop on /, /e, /lien-he, /dich-vu). Custom hero active in 2/2 root-home tests.

The source SR7 model contained **3 valid published slides**, and the WordPress admin importer created **3 published CPT slides** with the same media asset IDs and order. The migration is non-destructive: native SR7 data/plugin remain installed as rollback and for other pages. Root homepage frontend now renders new tiny custom HTML/CSS/JS slider. English /e and other URLs were not switched.

Production QA confirmed real first-image HTML paint, deferred next image, functional next button, customer logo carousel remains, correct header dimensions and native hero 382x202 on mobile and 652x321 on desktop, no SR7 JS requests on root, no page JavaScript errors, asset failures or horizontal overflow. Existing Jannah/Elementor CSS canaries remain unchanged, though Elementor optionally omits unused style groups.

## WordPress CMS editing and rollback
- CMS slide list: https://ptscps.com.vn/wp-admin/edit.php?post_type=ptscps_slide
- Migration/toggle: https://ptscps.com.vn/wp-admin/edit.php?post_type=ptscps_slide&page=ptscps-ls-migration
- Each CMS slide has desktop/mobile Media Library image, link, alt, caption, numeric order, draft/publish state. Native WP permissions and nonces required. Published edits schedule native WP Super Cache clearing when supported.
- Revert only public homepage instantly through the CMS "Khôi phục SR7 trên trang chủ" button and clear WP Super Cache, or trigger [manual restoration action](https://github.com/webnvnesc/ptscps-com-vn/actions/workflows/ptscps-light-slider-manual-rollback.yml). Imported CPT data remain intact.

## Code and operations
- Core plugin: prototype/ptscps-light-slider/ptscps-light-slider.php, plus assets/slider.css, assets/slider.js, assets/admin.js. Production path wp-content/plugins/ptscps-light-slider, auto-included by dedicated production MU bridge.
- Bridge: deploy/ptscps-light-slider-production-bridge.php installed as wp-content/mu-plugins/ptscps-light-slider-production-bridge.php. It is active only on exact / (WordPress also considers /e a translated front page). It replaces native SR7 module only when at least two valid published CMS slides exist. Admin, previews, feeds, REST are unaffected.
- It dequeues SR7/tptools JS for the replaced homepage and strips leftover SR7-specific inline head/footer bootstrap. Read-only [source audit #49995278558](https://github.com/webnvnesc/ptscps-com-vn/actions/runs/49995278558) identified the native SR7 head boot, SR7.PMH sizing and footer SR7.JSON blocks.
- Deployment script: scripts/ptscps-light-slider-production-deploy.py; WP admin migration/toggle: scripts/ptscps-light-slider-admin-cutover.cjs; browser QA: scripts/ptscps-light-slider-production-qa.cjs; production workflow: .github/workflows/ptscps-light-slider-production.yml.
- First production attempt [#49994597044](https://github.com/webnvnesc/ptscps-com-vn/actions/runs/49994597044) passed CMS import and first-image geometry but failed due orphaned SR7 inline JavaScript causing "getElementsByTagName" null and erroneous /e selection. Automated admin disable, FTPS rollback and cache purge completed before second success.

## Performance and limitations
- Prototype frontend JS about 3.6KB raw, CSS about 2KB raw; no frontend jQuery, Swiper, SR7 Canvas dependency for the new hero.
- Browser-only, same-source-image controlled A/B [#49990491402](https://github.com/webnvnesc/ptscps-com-vn/actions/runs/49990491402) found median mobile SI -1139ms and desktop SI -425ms, but this is NOT proof of equivalent results in live WordPress.
- Independent real untouched production Lighthouse is being measured via .github/workflows/ptscps-light-slider-production-lighthouse.yml (3 runs/device). Check actual result before claiming speed increase on production.
- Preserved the existing SR7 first-image preload MU plugin; it currently references the same first imported image. SR7 remains installed for /e/rollback; **do not claim that its attack surface is completely removed**. Updating and auditing SR7 remains a separate action.
- Migration copies background image and order, not all SR7 advanced layers, links or animations; new CMS allows adding links/captions manually. End-to-end admin edit of every field after cutover not yet independently QA-tested.


## Verified real production Lighthouse after cutover (2026-12-17)
Both jobs **SUCCESS 3/3 samples** on [Actions run #49996128438](https://github.com/webnvnesc/ptscps-com-vn/actions/runs/49996128438), using unmodified real production HTML and Chrome Lighthouse 13.5.0.

| Device | Performance score median | SI median | FCP median | LCP median | TBT median | CLS median |
|---|---:|---:|---:|---:|---:|---:|
| Mobile | 89 | 4803ms | 1828ms | 3253ms | 0ms | 0 |
| Desktop | 96 | 1894ms | 558ms | 849ms | 0ms | 0.000645 |

Sample variability: mobile SI 4506-6546ms, desktop SI 1841-2460ms. Each production network audit found banner ruby-banner.jpg, but Lighthouse LCP element descriptor was not provided by that version. Do not assert an LCP element from this empty audit field.

**Important nuance**: these 3 raw live runs do **not** prove an SI improvement compared with the historical 2026-11-17 baseline (mobile median ~4360ms, desktop ~1681ms, with entirely different time/runner load); live numbers are slightly higher here. By contrast, the paired same-run browser-only renderer A/B indicated improvement, so there is a plausible performance benefit but the actual production impact needs same-environment comparison and/or 10+ repeats from the user's PSI. No promise of higher Lighthouse score from code size alone.

No rollback after final production success. The user requested immediate live deployment and has a separate backup.
