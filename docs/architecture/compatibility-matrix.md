# Dependency and compatibility matrix

**Research snapshot:** 2026-12-03. Revalidate upstream documentation and package metadata before each upgrade. This is a decision record, not a claim that every optional package is installed or runtime-tested.

| Layer | Selected baseline | Compatibility / evidence | Status |
| --- | --- | --- | --- |
| Runtime | Node.js >=22.23.4 | Current Astro install guide lists 22.23.4 or higher and excludes odd-numbered Node releases. | Selected |
| Framework | Astro 6.x | Current official docs are on Astro 6; Astro integrates its Vite pipeline. | Selected; clean CI build pending |
| Bundler | Astro-managed Vite | Avoid a separately installed Vite unless an integration requires it. | Selected |
| Language | TypeScript strictest preset | Astro docs recommend strict/strictest TS config. | Selected |
| Package manager | npm (bootstrap) | Ships with supported Node; no global package-manager install needed. | Selected provisionally |
| Lockfile | package-lock.json | Must be committed and used with `npm ci` before reproducible release. | Open: Issue #14 |
| Sitemap | `@astrojs/sitemap` | Official integration; requires canonical `site` origin. | Deferred until domain configured |
| Images | Astro assets / built-in image pipeline | Native asset imports and Astro image tooling avoid parallel processing stacks. | Evaluate with content fixtures |
| CSS | Native CSS + Astro/Vite defaults | No CSS framework/minifier dependency in baseline. | Selected |
| UI islands | None | Add official `@astrojs/preact` or another renderer only for a demonstrated interactive island. | Deferred |
| Analytics | None | First-party/field measurement strategy before any third-party script. | Deferred |
| Browser testing | Playwright | Evaluate in Issue #6; browser test tooling remains dev-only. | Planned |
| Performance audit | Lighthouse CI | Evaluate stable production-build checks and budgets in Issue #6. | Planned |
| Deployment | Static host/CDN | No server adapter required for current static output. | Selected |

## Compatibility and conflict notes

- Astro integrations are configured through the `integrations` array; prefer integrations maintained by Astro for core framework capabilities.
- Do not install a second Vite version alongside Astro's managed Vite unless peer-dependency constraints require it.
- A UI renderer is not free: it increases dependency surface and may emit browser JavaScript. Keep Astro-native components as the default.
- `@astrojs/sitemap` is useful but should be configured only after the canonical public origin is known; do not generate sitemap URLs against a fake domain.
- Partytown is only a possible containment tool for unavoidable third-party scripts. Removing scripts is preferred.
- Sharp should not be added as a direct dependency until the actual image service, target platform, and build/runtime compatibility are established.
- Compression at the HTTP delivery layer (Brotli/Gzip) is separate from build-time minification; configure it once at the CDN/static host and verify response headers.

## Primary sources

- [Astro installation and runtime prerequisites](https://docs.astro.build/en/install-and-setup/)
- [Astro integrations guide](https://docs.astro.build/en/guides/integrations/)
- [Astro imports and static asset handling](https://docs.astro.build/en/guides/imports/)
- [Astro image optimization guide](https://docs.astro.build/en/guides/images/)
- [Astro configuration reference](https://docs.astro.build/en/reference/configuration-reference/)
- [Google Core Web Vitals](https://web.dev/articles/vitals)

## Validation still required

The matrix does not assert transitive peer compatibility from documentation alone. CI must resolve the actual dependency graph and build it. Before a production dependency is accepted, inspect its current package metadata, peer ranges, advisories, and license; then run a clean install and production build on the supported Node version.
