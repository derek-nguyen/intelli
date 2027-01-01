## 1. Navigation

- [x] 1.1 Add the shared section switcher and local navigation, preserving standalone and private boundaries.

## 2. Reader

- [x] 2.1 Enrich committed metadata and rank filtered matches before pagination.
- [x] 2.2 Add the tree, favorites, recent notes, result excerpts and filters.
- [x] 2.3 Keep the preview and search context across navigation and handle denied reads.

## 3. Verification

- [x] 3.1 Document the components in Storybook and the guide, and update the roadmap.
- [x] 3.2 Test navigation, ranking, filters, favorites, preview restoration, downloads, isolation and denial at phone and desktop sizes. Validate specs and rebuild.

## Verification

- The offline browser suite exercises section links, sample Goals, dated comparisons, preserved filing data, the embedded widget and Storybook controls.
- The reader test uses an isolated repository and owner proxy fixture at 320 × 850, 850 × 375, 1024 × 850 and 1280 × 850. It checks collections, ranking over 29 hits, filter intersections, search highlights, favorites across edits, recent views, restored list and document positions, downloads and refusal.
- Hosted packaging checks keep private records out of the sample. Physical devices and production routing remain deployment checks.
