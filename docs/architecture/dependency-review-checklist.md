# Dependency review checklist

Use this checklist for every direct or indirect production dependency proposal and every major upgrade.

## Required evidence

- [ ] The feature cannot be delivered adequately by Astro, the browser platform, or a small local module.
- [ ] The package is actively maintained and compatible with the supported Node.js and Astro major versions.
- [ ] Peer dependencies and supported Vite ranges are checked from the package manifest, not inferred from examples.
- [ ] License and transitive licenses are acceptable for this open-source project.
- [ ] Known vulnerabilities, maintainer ownership, release history, and package provenance are reviewed.
- [ ] Direct and transitive dependency counts are recorded before and after the change.
- [ ] Browser bundle impact is measured for client-side dependencies; server/build-only dependencies are not misreported as browser bytes.
- [ ] No existing Astro/Vite stage performs the same optimization.
- [ ] CI proves a clean production build and relevant behavior on the exact proposed commit and current target base.
- [ ] A removal or rollback path is documented.

## Candidate decisions

| Candidate | Use only when | Avoid when |
| --- | --- | --- |
| `@astrojs/sitemap` | A real canonical site origin is configured and sitemap generation is required. | The deployment origin is unknown or sitemap generation duplicates another pipeline. |
| `@astrojs/mdx` | Editorial content genuinely needs embedded components in Markdown. | Plain Markdown/content collections are sufficient. |
| `@astrojs/preact` | A measured, isolated interactive island is required and Preact's smaller runtime is a fit. | The interaction can use links, forms, CSS, or browser-native APIs. |
| `@astrojs/react` | Existing React code or ecosystem dependency justifies it. | Starting from scratch with simple content pages. |
| `@astrojs/partytown` | A third-party script is mandatory, cannot be removed, and worker compatibility is tested. | Script removal, server-side measurement, or a first-party alternative is possible. |
| Tailwind / CSS frameworks | A measured team productivity or design-system need outweighs generated CSS and maintenance cost. | The site is small and native CSS remains maintainable. |
| Sharp | A custom image pipeline demonstrably beats Astro's supported image service for the actual deployment target. | It duplicates Astro's image service or adds deployment-specific native binary friction. |
| Lighthouse CI / Playwright | Used as dev-only quality gates against production output. | They are accidentally shipped as production dependencies. |

## Known overlap hazards

- Astro already owns the Vite build pipeline: do not pin another Vite major without checking Astro's peer range.
- Astro HTML compression and Vite minification should not be followed by a second equivalent minifier.
- Choose one CSS authoring strategy and one CSS optimization pipeline.
- Choose one image transformation owner and keep source images out of public paths when they need build-time optimization.
- A sitemap plugin is not a substitute for canonical URL policy, robots directives, valid internal links, or structured data.
- Partytown does not make an unnecessary third-party script free.

## Review record template

For each accepted package, append: package/version, date, direct/transitive count, official compatibility source, peer dependency result, license, security review, production build result, bundle delta, and maintainer/removal owner.
