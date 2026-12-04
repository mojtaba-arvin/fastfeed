#!/usr/bin/env python3
"""Fail closed when the generated CycloneDX SBOM is incomplete or malformed."""
from __future__ import annotations

import json
import sys
from pathlib import Path


def verify(path: Path) -> tuple[str, int]:
    document = json.loads(path.read_text(encoding="utf-8"))
    if document.get("bomFormat") != "CycloneDX":
        raise ValueError("SBOM must use CycloneDX format")
    if not document.get("specVersion"):
        raise ValueError("SBOM is missing the CycloneDX specification version")

    root = document.get("metadata", {}).get("component", {})
    if root.get("name") != "fastfeed":
        raise ValueError("SBOM root component must identify fastfeed")
    if not root.get("version"):
        raise ValueError("SBOM root component is missing its version")

    components = document.get("components", [])
    if not isinstance(components, list) or not components:
        raise ValueError("SBOM must contain dependency components")
    names = {item.get("name") for item in components if isinstance(item, dict)}
    if "astro" not in names:
        raise ValueError("SBOM does not include the Astro framework dependency")

    return str(root["version"]), len(components)


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: verify_sbom.py PATH", file=sys.stderr)
        return 2
    try:
        version, count = verify(Path(sys.argv[1]))
    except (OSError, json.JSONDecodeError, ValueError) as error:
        print(f"SBOM validation failed: {error}", file=sys.stderr)
        return 1
    print(f"Valid CycloneDX SBOM for fastfeed {version}: {count} dependency components")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
