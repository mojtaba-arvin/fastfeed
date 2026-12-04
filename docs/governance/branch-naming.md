# Branch Naming Policy

## Canonical pattern

All human-authored branches other than the default branch must match this exact full-string regular expression:

```regex
^(main|(feat|fix|test|docs|refactor|perf|ci|build|chore|audit|quality)/issue-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*)$
```

The default branch is `main`. Allowed prefixes are exactly:

- `feat`, `fix`, `test`, `docs`, `refactor`, `perf`
- `ci`, `build`, `chore`, `audit`, `quality`

Examples:

- `feat/issue-123-add-feed-ranking`
- `fix/issue-124-handle-empty-response`
- `docs/issue-125-update-api-guide`

Invalid examples include `agent/issue-123-work`, `feature/issue-123-work`, `feat/add-feed`, `feat/issue-123_Add-feed`, and `feat/issue-123-work/extra`.

## Issue and slug requirements

- Create or identify a real, relevant GitHub Issue in this repository before creating a work branch.
- The number in the branch must be that Issue's actual number.
- Use a lowercase ASCII kebab-case slug that describes the human task.
- Do not use agent names, command/session identifiers, dates, or opaque generated identifiers.
- Do not add additional prefixes or exceptions for human-authored branches.

## Validation and enforcement boundary

Run:

```sh
python3 scripts/check_branch_name.py "$(git branch --show-current)"
```

The GitHub Actions workflow validates the actual PR head branch after a PR is opened or updated. This is PR-time validation; it does not prevent arbitrary branch/ref creation.

GitHub-generated automation refs remain outside the human validator. The PR workflows exempt only the exact `dependabot[bot]` actor from the human branch-name check; commit-message validation and governance tests still run. Every other actor, including a human pushing to a `dependabot/*` ref, remains subject to the canonical pattern. This exception does not broaden the validator's accepted names.

## Legacy refs and ownership

Existing historical branches and open PR heads are preserved during rollout. They are not valid examples or permitted names for new human-authored work. Inventory and safely migrate nonconforming active PR heads only through a separately reviewed process that preserves commits and PR/review history. Never mass-delete, force-push, or rewrite shared work to make the inventory appear compliant.

This document is the canonical human-readable source. The executable validator is `scripts/check_branch_name.py`; tests live in `tests/test_governance.py`.
