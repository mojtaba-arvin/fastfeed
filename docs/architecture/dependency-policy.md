# Dependency policy

## Default: do not add a dependency

A dependency is accepted only when it provides material user or maintainer value that cannot be delivered adequately by Astro or the platform. Popularity alone is not evidence.

Before adding a production dependency, record:
- the concrete capability and why it belongs in production;
- alternatives, including no dependency;
- direct and transitive dependency count and compressed browser bytes (if client-side);
- Astro, Vite, Node, TypeScript, and peer-dependency compatibility;
- release cadence, maintenance health, security advisories, license, and supply-chain posture;
- duplicate functionality or plugin ordering conflicts;
- an owner, test strategy, and removal criteria.

## Current decisions

| Capability | Decision | Rationale |
| --- | --- | --- |
| Site framework | Astro 6.x | Static-first HTML rendering with opt-in client islands. |
| Bundler | Astro-managed Vite | Avoid a second build system or manually pinned Vite unless required. |
| Language | TypeScript via Astro strictest config | Static checks and editor support without a runtime payload. |
| UI framework renderer | Not installed | No interactive requirement exists yet; a renderer adds dependencies and can ship client JS. |
| CSS framework | Not installed | Small hand-authored CSS is cheaper for the initial surface. |
| CSS minifier | Astro/Vite defaults | Do not add a second minifier or Lightning CSS until measured. |
| HTML minifier | Astro `compressHTML` | Avoid duplicate HTML transforms. |
| Image processing | Astro assets pipeline, evaluated per content need | Avoid a parallel image plugin before image formats and delivery are measured. |
| SEO integration | Not installed yet | Native metadata first; sitemap requires a real canonical origin. |
| Analytics / tag manager | Excluded by default | Third-party scripts can delay rendering and add privacy/consent obligations. |
| Partytown | Conditional, not installed | Off-main-thread execution is not a substitute for removing unnecessary third-party tags. |
| Runtime adapter | Excluded | Static hosting is the simplest and lowest-runtime-cost deployment model. |

## Conflict rules

- Never run two HTML minifiers over the same output.
- Never combine multiple CSS utility frameworks or independent purge/minify pipelines.
- Do not install Sharp separately merely because Astro image processing may use it internally; verify the selected Astro image service and deployment environment first.
- Do not enable both a framework hydration strategy and manually duplicated event handlers for the same interaction.
- Do not add a client-side router to a content site without evidence that native navigation is insufficient.
- Do not add analytics, consent managers, or ad scripts to the critical rendering path by default.

## Version and upgrade policy

The current manifest declares Astro `^6.0.0` as a bootstrap range. This is not a substitute for a committed lockfile. Issue #14 owns reproducible lockfile generation, clean-room builds, and release supply-chain controls. Before production releases, commit the lockfile, use immutable installs in CI, and review dependency changes as code.

Use supported even-numbered Node LTS releases; the current Astro installation documentation specifies Node.js 22.23.4 or newer. Recheck the official support matrix at each major upgrade.

## Security

Keep GitHub Actions permissions minimal, avoid executing untrusted PR code with write credentials, audit direct and transitive dependencies, and publish an SBOM for releases. Do not treat automated vulnerability counts as proof of exploitability or safety.
