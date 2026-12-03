# Contributing

1. Find or create a relevant GitHub Issue before starting work.
2. Create an issue-linked branch using the exact format documented in [Branch Naming](docs/governance/branch-naming.md).
3. Run `python3 scripts/check_branch_name.py "$(git branch --show-current)"` before committing and opening a PR.
4. Use Conventional Commit messages as specified in [Commit Messages](docs/governance/commit-messages.md). The repository's `commit-msg` hook can be installed with `python3 scripts/install_git_hooks.py`.
5. Run the tests with `python3 -m unittest discover -s tests -v`.
6. Open a PR linked to the tracking Issue. The PR validation workflow checks the head branch, PR title, and every commit subject.

Do not rewrite shared or merged history to repair message style. Correct future commits or use a separately authorized safe remediation plan.
