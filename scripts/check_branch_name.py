#!/usr/bin/env python3
"""Validate a human-authored FastFeed branch name."""
import argparse
import re
import sys

PATTERN = re.compile(
    r"^(main|(feat|fix|test|docs|refactor|perf|ci|build|chore|audit|quality)"
    r"/issue-[0-9]+-[a-z0-9]+(-[a-z0-9]+)*)$"
)


def validate(name: str) -> bool:
    return bool(PATTERN.fullmatch(name))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("branch_name")
    args = parser.parse_args()
    if not validate(args.branch_name):
        print(
            "Invalid branch name. Use main or "
            "<feat|fix|test|docs|refactor|perf|ci|build|chore|audit|quality>"
            "/issue-<number>-<lowercase-kebab-slug>.",
            file=sys.stderr,
        )
        return 1
    print(f"Valid branch name: {args.branch_name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
