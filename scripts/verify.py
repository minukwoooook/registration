#!/usr/bin/env python3
"""Small, deterministic validation runner shared by Claude Code and Codex.

Python >= 3.10; no third-party dependencies. Project commands are configured
in harness/commands.json rather than hard-coded in agent instructions.
Policy: docs/harness.md.
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]


class ConfigurationError(Exception):
    pass


def load_config(root: Path = ROOT) -> dict[str, Any]:
    file = root / "harness" / "commands.json"
    try:
        config = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ConfigurationError(f"Cannot read {file}: {exc}") from exc
    if config.get("schema_version") != 1:
        raise ConfigurationError("Unsupported schema_version (expected 1)")
    components = config.get("components")
    if not isinstance(components, dict) or not components:
        raise ConfigurationError("components must be a non-empty object")
    for name, component in components.items():
        if not isinstance(component, dict):
            raise ConfigurationError(f"{name}: expected object")
        root_dir = component.get("root")
        if not isinstance(root_dir, str) or not root_dir:
            raise ConfigurationError(f"{name}: root must be a non-empty string")
        for key in ("detect_any", "quick", "focused", "full"):
            if not isinstance(component.get(key), list):
                raise ConfigurationError(f"{name}: {key} must be a list")
        for key in ("paths", "exclude"):
            if not isinstance(component.get(key, []), list):
                raise ConfigurationError(f"{name}: {key} must be a list")
        for phase in ("quick", "focused", "full"):
            for command in component[phase]:
                if (
                    not isinstance(command, list)
                    or not command
                    or not all(isinstance(item, str) and item for item in command)
                ):
                    raise ConfigurationError(f"{name}.{phase}: command must be a list of strings")
    for key in ("review_paths", "shared_paths"):
        if not isinstance(config.get(key, []), list):
            raise ConfigurationError(f"{key} must be a list")
    return config


def normalize(path: str) -> str:
    path = path.replace("\\", "/")
    return path[2:] if path.startswith("./") else path


def active_components(config: dict[str, Any], root: Path) -> list[str]:
    active = []
    for name, component in config["components"].items():
        if any((root / pattern).exists() for pattern in component["detect_any"]):
            active.append(name)
    return active


def git_command(root: Path, args: list[str]) -> subprocess.CompletedProcess[bytes] | None:
    try:
        return subprocess.run(["git", *args], cwd=root, capture_output=True, check=False)
    except OSError:
        return None


def get_changed_files(root: Path, base: str) -> set[str] | None:
    inside = git_command(root, ["rev-parse", "--is-inside-work-tree"])
    if inside is None or inside.returncode or inside.stdout.strip() != b"true":
        return None
    tracked = git_command(root, ["diff", "--name-only", "-z", base, "--"])
    if tracked is None or tracked.returncode:
        return None  # Missing base / initial Git commit: never silently skip app checks
    untracked = git_command(root, ["ls-files", "--others", "--exclude-standard", "-z"])
    if untracked is None or untracked.returncode:
        return None
    return {
        normalize(item.decode("utf-8", errors="replace"))
        for item in (tracked.stdout + untracked.stdout).split(b"\x00")
        if item
    }


def matches_any(path: str, patterns: list[str]) -> bool:
    # fnmatch's "*" also matches "/", so "backend/app/*" covers every file below it.
    return any(fnmatch.fnmatchcase(path, p) for p in patterns)


def selects(component: dict[str, Any], path: str) -> bool:
    """A path selects a component by its `paths` globs, or else by its root folder."""
    if matches_any(path, component.get("exclude", [])):
        return False
    if "paths" in component:
        return matches_any(path, component["paths"])
    root = component["root"].rstrip("/")
    return path == root or path.startswith(root + "/")


def choose_components(
    config: dict[str, Any], active: list[str], changed: set[str] | None, mode: str
) -> list[str]:
    if mode == "full" or not changed:
        return active
    if any(matches_any(path, config.get("shared_paths", [])) for path in changed):
        return active
    return [name for name in active if any(selects(config["components"][name], p) for p in changed)]


def commands_for(config: dict[str, Any], selected: list[str], mode: str):
    phases = ["quick"]
    if mode in ("focused", "full"):
        phases.append("focused")
    if mode == "full":
        phases.append("full")
    seen: list[list[str]] = []
    for name in selected:
        for phase in phases:
            for command in config["components"][name][phase]:
                if command in seen:  # e.g. backend and db both run tests/db
                    continue
                seen.append(command)
                yield name, phase, command


def run_check(label: str, command: list[str], root: Path, dry_run: bool) -> dict[str, Any]:
    print(f"[{label}] $ {' '.join(command)}", flush=True)
    if dry_run:
        return {
            "name": label,
            "command": command,
            "status": "DRY_RUN",
            "returncode": None,
            "duration_seconds": 0,
        }
    start = time.monotonic()
    try:
        result = subprocess.run(command, cwd=root, check=False)
        rc = result.returncode
    except FileNotFoundError:
        print(f"ERROR: executable not found: {command[0]}", file=sys.stderr)
        rc = 127
    duration = round(time.monotonic() - start, 3)
    status = "PASS" if rc == 0 else "FAIL"
    print(f"[{label}] {status} ({duration:.2f}s)", flush=True)
    return {
        "name": label,
        "command": command,
        "status": status,
        "returncode": rc,
        "duration_seconds": duration,
    }


def doctor(config: dict[str, Any], root: Path) -> int:
    print("Development Harness configuration diagnostics")
    active = active_components(config, root)
    for name, component in config["components"].items():
        print(
            f"  {name}: {'ACTIVE' if name in active else 'NOT DETECTED'} "
            f"({', '.join(component['detect_any'])})"
        )
        for mode in ("quick", "focused", "full"):
            for command in component[mode]:
                availability = "present" if shutil.which(command[0]) else "missing"
                print(f"    {mode}: {' '.join(command)} [executable: {availability}]")
    if not active:
        print("NOTE: no app detected; adapt harness/commands.json to your repo before validation.")
    print("NOTE: doctor checks executable paths, not installed Python or npm packages.")
    return 0


def main(argv: list[str] | None = None, *, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["doctor", "quick", "focused", "full"])
    parser.add_argument("--base", default="HEAD", help="Git comparison ref (default: HEAD)")
    parser.add_argument(
        "--changed",
        nargs="+",
        metavar="PATH",
        help="Explicit changed paths (overrides Git discovery)",
    )
    parser.add_argument("--all", action="store_true", help="Check all detected components")
    parser.add_argument("--dry-run", action="store_true", help="Print commands only")
    parser.add_argument("--json-report", metavar="PATH", help="Save machine-readable result")
    args = parser.parse_args(argv)
    try:
        config = load_config(root)
    except ConfigurationError as exc:
        print(f"CONFIG ERROR: {exc}", file=sys.stderr)
        return 2
    if args.mode == "doctor":
        return doctor(config, root)

    active = active_components(config, root)
    if not active:
        print(
            "ERROR: no application component detected. Update harness/commands.json.",
            file=sys.stderr,
        )
        return 2

    if args.changed is not None:
        changed: set[str] | None = {normalize(p) for p in args.changed}
    elif args.all or args.mode == "full":
        changed = None
    else:
        changed = get_changed_files(root, args.base)
    selected = choose_components(config, active, changed, args.mode)
    print(
        f"Mode: {args.mode}; active: {active}; selected: {selected}; "
        f"changed files: {'unknown/all' if changed is None else len(changed)}"
    )
    review_paths = sorted(
        path for path in (changed or set()) if matches_any(path, config.get("review_paths", []))
    )
    if review_paths:
        print(
            "REVIEW REQUIRED: critical paths modified (policy requires independent "
            "review/approval where applicable):"
        )
        for path in review_paths:
            print(f"  - {path}")

    records = []
    git_status = git_command(root, ["rev-parse", "--is-inside-work-tree"])
    if git_status is not None and git_status.returncode == 0:
        records.append(run_check("git.diff-check", ["git", "diff", "--check"], root, args.dry_run))
        records.append(
            run_check(
                "git.cached-diff-check", ["git", "diff", "--cached", "--check"], root, args.dry_run
            )
        )
    else:
        print("NOTE: not a Git working tree; git diff whitespace checks unavailable.")

    for name, phase, cmd in commands_for(config, selected, args.mode):
        records.append(run_check(f"{name}.{phase}", cmd, root, args.dry_run))
    if not selected:
        print("NOTE: no application component selected; likely documentation-only changes.")
    failures = [r for r in records if r["status"] == "FAIL"]
    if not records:
        print(
            "ERROR: no executable checks were available; cannot claim verification passed.",
            file=sys.stderr,
        )
        return 2
    result = {
        "mode": args.mode,
        "active_components": active,
        "selected_components": selected,
        "changed_paths": sorted(changed) if changed is not None else None,
        "review_required_for": review_paths,
        "checks": records,
        "passed": None if args.dry_run else not bool(failures),
        "dry_run": args.dry_run,
    }
    if args.json_report:
        outfile = (root / args.json_report).resolve()
        outfile.parent.mkdir(parents=True, exist_ok=True)
        report = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        outfile.write_text(report, encoding="utf-8")
        print(f"Report: {outfile}")
    if args.dry_run:
        print(f"RESULT: DRY RUN ({len(records)} commands planned; no verification executed)")
    else:
        print(
            f"RESULT: {'PASS' if not failures else 'FAIL'} "
            f"({len(records) - len(failures)}/{len(records)} checks non-failing)"
        )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
