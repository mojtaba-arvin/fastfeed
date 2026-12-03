# Agent Instructions

## Work lifecycle
- Read this file and the relevant project documentation before making changes.
- Every task must be tracked by a relevant, open GitHub Issue in this repository. Reuse an existing Issue when it covers the exact work; otherwise create one before creating a branch.
- Create a dedicated issue-linked topic branch. Never commit directly to `main`.
- Use the exact branch contract in [Branch Naming](docs/governance/branch-naming.md): `<type>/issue-<number>-<kebab-case-slug>`.
- Validate the branch name before the first commit and before opening a PR:
  `python3 scripts/check_branch_name.py "$BRANCH_NAME"`.
- Never put agent, command, session, date, or opaque execution identifiers in branch names.
- Use the commit-message contract in [Commit Messages](docs/governance/commit-messages.md). Validate messages with `python3 scripts/check_commit_message.py --message "type(scope): summary"`.
- Preserve shared, merged, tagged, or otherwise published history. Do not force-push, reset, or rewrite commits without explicit authorization and a safe ownership check.
- Keep changes focused, add tests, and report exact verification evidence. Do not claim CI, review, merge, or protection status without GitHub evidence.

## Governance sources
- Branch naming: `docs/governance/branch-naming.md` and `scripts/check_branch_name.py`.
- Commit messages: `docs/governance/commit-messages.md` and `scripts/check_commit_message.py`.
- CI validates branch names at PR time; it does not prevent arbitrary Git ref creation.
- Historical refs are preserved. New human-authored branches and PR titles must comply.
