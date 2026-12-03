#!/usr/bin/env python3
"""Fail-closed validation of a PR title and all commits returned by gh api --paginate --slurp."""
import json
import sys
from pathlib import Path

from check_commit_message import validate


def flatten_pages(value):
    if isinstance(value, list):
        for item in value:
            yield from flatten_pages(item)
    elif isinstance(value, dict) and "commit" in value:
        yield value
    else:
        raise ValueError("unexpected GitHub commits response shape")


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: check_pr_messages.py COMMITS_JSON PR_TITLE_FILE", file=sys.stderr)
        return 2
    try:
        payload = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
        commits = list(flatten_pages(payload))
        if not commits:
            raise ValueError("GitHub returned no PR commits; refusing incomplete validation")
        title = Path(sys.argv[2]).read_text(encoding="utf-8")
    except (OSError, json.JSONDecodeError, ValueError, TypeError) as exc:
        print(f"Unable to validate complete PR metadata: {exc}", file=sys.stderr)
        return 2

    failures = []
    for label, message in [("PR title", title)] + [
        (f"commit {item.get('sha', '<unknown>')}", item["commit"].get("message"))
        for item in commits
    ]:
        if not isinstance(message, str):
            failures.append(f"{label}: missing or malformed commit message")
            continue
        errors = validate(message)
        failures.extend(f"{label}: {error}" for error in errors)

    if failures:
        for failure in failures:
            print(f"Invalid: {failure}", file=sys.stderr)
        return 1
    print(f"Validated PR title and {len(commits)} commit messages.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
