#!/usr/bin/env python3
"""Validate Conventional Commit messages used by FastFeed."""
import argparse
import re
import sys
from pathlib import Path

TYPES = "feat|fix|docs|test|refactor|perf|ci|build|chore|revert|security"
HEADER = re.compile(
    rf"^(?P<type>{TYPES})(?:\((?P<scope>[a-z0-9]+(?:-[a-z0-9]+)*)\))?"
    r"(?P<breaking>!)?: (?P<summary>.+)$"
)
VAGUE = {"updates", "work", "misc", "fix stuff", "wip"}


def validate(message: str) -> list[str]:
    errors: list[str] = []
    normalized = message.rstrip("\n")
    if not normalized.strip():
        return ["message is empty"]
    lines = normalized.splitlines()
    subject = lines[0]
    if len(subject) > 100:
        errors.append(f"subject is {len(subject)} characters; maximum is 100")
    match = HEADER.fullmatch(subject)
    if not match:
        errors.append("subject must use <type>(<optional-scope>)<optional-!>: <summary>")
        return errors
    summary = match.group("summary")
    if summary.endswith("."):
        errors.append("subject must not end with a period")
    normalized_summary = re.sub(r"\b(?:API|HTTP|CLI|URL|JSON|SQL|ID|PR|CI)\b", "acronym", summary)
    if normalized_summary.lower() != normalized_summary:
        errors.append("summary must be lowercase except standard uppercase acronyms (API, HTTP, CLI, URL, JSON, SQL, ID, PR, CI)")
    if summary.strip().lower() in VAGUE:
        errors.append("summary is too vague")
    footer_lines = [line for line in lines[1:] if line.startswith("BREAKING CHANGE:")]
    has_footer = any(line.partition(":")[2].strip() for line in footer_lines)
    breaking = bool(match.group("breaking"))
    if breaking and not has_footer:
        errors.append("breaking marker (!) requires a non-empty BREAKING CHANGE: footer")
    if not breaking and footer_lines:
        errors.append("BREAKING CHANGE: footer requires ! in the subject")
    if footer_lines and not has_footer:
        errors.append("BREAKING CHANGE: footer must contain a non-empty explanation")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--message")
    source.add_argument("--file", type=Path)
    args = parser.parse_args()
    try:
        message = args.message if args.message is not None else args.file.read_text(encoding="utf-8")
    except OSError as exc:
        print(f"Unable to read commit message: {exc}", file=sys.stderr)
        return 2
    errors = validate(message)
    if errors:
        for error in errors:
            print(f"Invalid commit message: {error}", file=sys.stderr)
        return 1
    print("Commit message is valid.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
