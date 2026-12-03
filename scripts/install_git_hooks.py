#!/usr/bin/env python3
"""Configure this clone to use the repository's versioned Git hooks."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOOKS = ROOT / ".githooks"


def main() -> int:
    result = subprocess.run(
        ["git", "-C", str(ROOT), "rev-parse", "--show-toplevel"],
        text=True,
        capture_output=True,
    )
    if result.returncode:
        print("Run this installer from a Git working tree.", file=sys.stderr)
        return 1
    hook = HOOKS / "commit-msg"
    hook.chmod(0o755)
    subprocess.run(
        ["git", "-C", str(ROOT), "config", "core.hooksPath", str(HOOKS)],
        check=True,
    )
    print(f"Configured core.hooksPath={HOOKS}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
