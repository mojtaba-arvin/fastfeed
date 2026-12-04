# Security Policy

## Supported versions

FastFeed is currently in pre-release development. No production release line is supported yet. Once releases are published, this document will list supported versions.

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in public issues. Use GitHub's private vulnerability reporting feature for this repository when available. If private reporting is unavailable, contact the repository maintainer through the security contact listed in the GitHub repository profile.

Include affected version or commit, impact, reproduction steps, and any suggested mitigation. Do not include real user data, credentials, or secrets.

## Response expectations

This is a maintainer-led open-source project without a guaranteed commercial SLA. Reports will be triaged as capacity allows. Please allow maintainers time to investigate before public disclosure.

## Dependency security

- Install the exact committed dependency graph with `npm ci`; do not use a mutable install when validating a proposed dependency update.
- Run the complete dependency audit with `npm audit --audit-level=high` after the Astro foundation manifest is present.
- Do not suppress advisories or lower audit severity thresholds to make CI pass.
- Review transitive dependencies, peer compatibility, package provenance, and license impact before accepting a new production dependency.

## Security engineering

- Never commit credentials or production personal data.
- Keep CI permissions minimal.
- Do not expose write tokens to untrusted pull-request code.
- Review dependency and workflow changes.
- Publish security fixes and relevant release notes when releases exist.
