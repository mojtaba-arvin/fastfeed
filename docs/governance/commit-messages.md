# Commit Message Policy

## Header

Use this format:

```text
<type>(<optional-scope>)<optional-breaking-marker>: <summary>
```

Examples:

```text
feat(feed): add cursor-based pagination
fix(parser): preserve empty item metadata
test(api): cover malformed response payloads
docs: explain local development
feat(api)!: remove the legacy response field
```

Allowed types are exactly:

- `feat`: add a user-visible capability.
- `fix`: correct a defect.
- `docs`: documentation and policy.
- `test`: tests and verification.
- `refactor`: restructure without intended behavior change.
- `perf`: performance improvements.
- `ci`: CI and automation.
- `build`: packaging and build infrastructure.
- `chore`: maintenance not covered by a more specific type.
- `revert`: revert a prior change.

The scope is optional; when present it must be lowercase kebab-case. The summary must be specific, lowercase (standard uppercase acronyms (API, HTTP, CLI, URL, JSON, SQL, ID, PR, CI) are acceptable), action-oriented, and no longer than 100 characters for the complete subject. Do not use vague progress messages such as `updates`, `work`, `misc`, `fix stuff`, or `WIP`. Do not end the subject with a period.

Imperative wording and meaningfulness are contributor/reviewer requirements; automation validates deterministic syntax rather than pretending to infer intent from arbitrary prose.

## Breaking changes

A breaking change uses `!` immediately before the colon and must include a non-empty `BREAKING CHANGE:` footer:

```text
feat(api)!: remove the legacy response field

BREAKING CHANGE: clients must read the replacement field
```

A footer without the header marker is invalid, and a marker without a non-empty footer is invalid.

## PR titles and merge behavior

PR titles follow the same header policy because the repository may use squash merging and the title can become the final commit subject. Every commit subject in the PR is validated, not only the latest commit. Full commit messages are inspected for breaking-change footers.

## Local validation

Install the repository hook once per clone:

```sh
python3 scripts/install_git_hooks.py
```

Validate a message file:

```sh
python3 scripts/check_commit_message.py --file .git/COMMIT_EDITMSG
```

Validate a literal message:

```sh
python3 scripts/check_commit_message.py --message "feat(feed): add cursor pagination"
```

The hook is local developer feedback and can be bypassed or may not be installed. CI validates PR inputs after a PR exists. Merge enforcement is only claimed when GitHub confirms the aggregate check is required by branch protection or a ruleset.

The canonical executable validator is `scripts/check_commit_message.py`; tests live in `tests/test_governance.py`.
