# Landing page performance

Measured by `scripts/perf-landing.mjs` against the fixture backed mock server (`DIST=dist PORT=4350 node scripts/mock-server.mjs`), so the API answers with the audit fixtures and the images are the fixture SVGs; the real site's photos are larger, the JS, the fonts and the document are the real build. Profile: Slow 4G (1.6 Mbps down, 750 Kbps up, 150 ms latency), CPU 4x slower, 390 x 844 at 3x, touch, no cache, no service worker. Each column is the median of 3 loads of `/`, each in a fresh context; the scroll is a scripted touch flick to the bottom.

| Metric | Baseline (2026-10-14) | After (2026-12-30) |
|---|---|---|
| First contentful paint | 600 ms | 616 ms |
| Largest contentful paint | 1552 ms | 1968 ms |
| LCP element | img visualize-icon-reversed.svg | h1.hero-title |
| Cumulative layout shift | 0 | 0 |
| INP, the slowest interaction of the scroll | 0 ms | 0 ms |
| JS over the wire (gzipped) | 195 KB | 89 KB |
| JS decoded | 652 KB | 256 KB |
| CSS over the wire | 9 KB | 9 KB |
| Fonts | 29 KB | 48 KB |
| Images over the wire | 12 KB | 6 KB |
| Document | 5 KB | 11 KB |
| Requests | 21 | 21 |
| Long tasks over 50 ms (whole load) | 11 | 1 |
| Longest task (whole load) | 318 ms | 70 ms |
| Long tasks over 50 ms during the scroll | 7 | 0 |
| Longest task during the scroll | 60 ms | 0 ms |
| Dropped frames during the scroll | 59 | 0 |
| Worst frame gap during the scroll | 67 ms | 33 ms |
| Frames sampled during the scroll | 1287 | 581 |
| Page height | 13569 px | 6106 px |

Chunks that loaded:
- Baseline: index-BJYFUBdh.js, Home-C898QPoF.js, SceneTest-DIf0pIl8.js, gsap-CcZvk_NV.js
- After: Home-CNmFfTcu.js, bits-3GRD417Q.js, Section-fadfP3eI.js, showcase-84jSwbVA.js, index-BCaNK2wo.js, ScrollRoot-C0sWPJIH.js, Navbar-lap6JuKM.js, Footer-CP-oshc9.js, blockRule-D3c2QjXO.js, HomeBelow-vfnrQXbe.js

Targets, against the After column:
- met: LCP under 2500 ms (1968 ms)
- met: CLS under 0.05 (0)
- met: no long task over 200 ms during the scroll (0 ms)
- met: no dropped frames during the scroll (0)
- met: landing JS under 150 KB gzipped, or 30 percent under the baseline (89 KB (54 percent under the baseline's 195 KB))

## Notes

- Baseline (2026-10-14): the LCP element is the splash screen's logo icon, not the headline. The hero's text waits on the Home chunk, the SceneTest chunk the motion primitives were hoisted into, the gsap chunk and the showcase fetch before it paints, and by then the scripted scroll has begun, which ends LCP tracking. INP reads 0 ms because no interaction from the touch flicks took over 16 ms. The 59 dropped frames and the 7 long tasks during the scroll are the scrubbed pins writing styles on every frame under a 4x slower CPU.
- The real site's images are Cloudinary photos; the mock serves the fixture SVGs, so the image column is small in both runs and the transforms added in milestone 2 are judged by the request URLs, not by this table.
