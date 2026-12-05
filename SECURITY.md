# Security Policy

## Supported versions

FastFeed is currently in pre-release development. No production release line is supported yet. Once releases are published, this document will list supported versions.

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in public issues. Use GitHub's private vulnerability reporting feature for this repository when available. If private reporting is unavailable, contact the repository maintainer through the security contact listed in the GitHub repository profile.

Include the affected version or commit, impact, reproduction steps, and any suggested mitigation. Do not include real user data, credentials, or secrets.

## Triage and response process

1. Acknowledge the private report and confirm a safe communication channel.
2. Reproduce the issue against the reported commit or release without using real user data.
3. Identify affected versions, attack prerequisites, reachable code paths, and impact. Record severity and the rationale for prioritization.
4. If credentials or tokens may be exposed, recommend immediate rotation and remove exposed material from active systems and repository history where applicable.
5. Prepare a fix, regression test, and affected-version assessment. Keep exploit details private while a fix is being prepared.
6. Publish a patched release and GitHub Security Advisory when appropriate. Credit the reporter only with their consent.
7. Coordinate public disclosure after users have a reasonable opportunity to update; document any remaining risk and mitigation.

Target response: acknowledge within 5 business days and provide an initial triage assessment within 10 business days where maintainer capacity permits. These are operational targets, not a guaranteed SLA. Critical, actively exploited issues take priority; if capacity prevents meeting a target, update the reporter rather than implying the report is being actively handled.

## Dependency and artifact security

- Install the exact committed dependency graph with `npm ci`; do not use a mutable install when validating a proposed dependency update.
- Run the complete dependency audit with `npm audit --audit-level=high` after the Astro foundation manifest is present.
- Do not suppress advisories or lower audit severity thresholds to make CI pass.
- Review transitive dependencies, peer compatibility, package provenance, and license impact before accepting a new production dependency.
- Generate a CycloneDX SBOM from the committed lockfile for release artifacts. The release workflow also supports manual execution so the SBOM can be validated before the first release.

## Security engineering

- Never commit credentials or production personal data.
- Keep CI permissions minimal.
- Do not expose write tokens to untrusted pull-request code.
- Review dependency and workflow changes.
- Publish security fixes, relevant advisories, and release notes when releases exist.
