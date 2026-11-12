"""Tests for scripts/verify.py (the Harness validation runner); stdlib only."""

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

_spec = importlib.util.spec_from_file_location("harness_verify", ROOT / "scripts" / "verify.py")
verify = importlib.util.module_from_spec(_spec)
assert _spec.loader is not None
_spec.loader.exec_module(verify)


class HarnessVerifyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "harness").mkdir()
        (self.root / "backend").mkdir()
        (self.root / "backend" / "pyproject.toml").write_text('[project]\nname="demo"\n')
        (self.root / "docs").mkdir()
        self.config = {
            "schema_version": 1,
            "components": {
                "backend": {
                    "root": "backend",
                    "detect_any": ["backend/pyproject.toml"],
                    "exclude": ["*.md"],
                    "quick": [[sys.executable, "-c", 'print("lint ok")']],
                    "focused": [[sys.executable, "-c", 'print("tests ok")']],
                    "full": [],
                },
                "frontend": {
                    "root": "frontend",
                    "detect_any": ["frontend/package.json"],
                    "quick": [[sys.executable, "-c", 'print("front lint")']],
                    "focused": [],
                    "full": [],
                },
                "docs": {
                    "root": "docs",
                    "detect_any": ["docs"],
                    "paths": ["*.md"],
                    "quick": [[sys.executable, "-c", 'print("links ok")']],
                    "focused": [],
                    "full": [],
                },
            },
            "review_paths": ["backend/auth/*"],
            "shared_paths": ["Makefile"],
        }
        self.write_config()

    def write_config(self):
        (self.root / "harness" / "commands.json").write_text(json.dumps(self.config))

    def test_config_and_detection(self):
        cfg = verify.load_config(self.root)
        self.assertEqual(verify.active_components(cfg, self.root), ["backend", "docs"])

    def test_changed_scope(self):
        cfg = verify.load_config(self.root)
        active = ["backend", "frontend"]
        self.assertEqual(
            verify.choose_components(cfg, active, {"backend/a.py"}, "focused"), ["backend"]
        )
        self.assertEqual(verify.choose_components(cfg, active, {"Makefile"}, "focused"), active)
        self.assertEqual(verify.choose_components(cfg, active, {"docs/spec.md"}, "full"), active)
        self.assertEqual(verify.choose_components(cfg, active, None, "quick"), active)

    def test_exclude_keeps_markdown_out_of_app_components(self):
        cfg = verify.load_config(self.root)
        active = ["backend", "frontend", "docs"]
        self.assertEqual(
            verify.choose_components(cfg, active, {"backend/CLAUDE.md"}, "focused"), ["docs"]
        )

    def test_paths_select_component_outside_its_root(self):
        cfg = verify.load_config(self.root)
        active = ["backend", "docs"]
        self.assertEqual(verify.choose_components(cfg, active, {"CLAUDE.md"}, "quick"), ["docs"])
        self.assertEqual(
            verify.choose_components(cfg, active, {"docs/a.md", "backend/app/x.py"}, "quick"),
            ["backend", "docs"],
        )

    def test_paths_and_exclude_must_be_lists(self):
        self.config["components"]["docs"]["paths"] = "*.md"
        self.write_config()
        with self.assertRaises(verify.ConfigurationError):
            verify.load_config(self.root)

    def test_focused_executes_configured_commands(self):
        self.assertEqual(verify.main(["focused", "--changed", "backend/a.py"], root=self.root), 0)

    def test_command_shared_by_two_components_runs_once(self):
        shared = [sys.executable, "-c", 'print("db tests")']
        self.config["components"]["backend"]["focused"] = [shared]
        self.config["components"]["frontend"]["focused"] = [shared]
        cfg = self.config
        planned = list(verify.commands_for(cfg, ["backend", "frontend"], "focused"))
        self.assertEqual([cmd for _, _, cmd in planned].count(shared), 1)

    def test_failing_command_fails(self):
        self.config["components"]["backend"]["focused"] = [
            [sys.executable, "-c", "raise SystemExit(3)"]
        ]
        self.write_config()
        self.assertEqual(verify.main(["focused", "--changed", "backend/a.py"], root=self.root), 1)

    def test_missing_tool_fails(self):
        self.config["components"]["backend"]["quick"] = [["no-such-binary-81238"]]
        self.write_config()
        self.assertEqual(verify.main(["quick", "--changed", "backend/a.py"], root=self.root), 1)

    def test_dry_run_never_claims_pass(self):
        rc = verify.main(["full", "--dry-run", "--json-report", "out.json"], root=self.root)
        self.assertEqual(rc, 0)
        report = json.loads((self.root / "out.json").read_text())
        self.assertIsNone(report["passed"])
        self.assertEqual(report["checks"][0]["status"], "DRY_RUN")

    def test_no_app_cannot_succeed(self):
        (self.root / "backend" / "pyproject.toml").unlink()
        (self.root / "docs").rmdir()
        self.assertEqual(verify.main(["full"], root=self.root), 2)

    def test_git_diff_limits_focused_checks_to_changed_component(self):
        repo = self.root
        for command in (
            ["git", "init", "-q"],
            ["git", "config", "user.name", "Harness Test"],
            ["git", "config", "user.email", "harness@example.invalid"],
            ["git", "config", "commit.gpgsign", "false"],
            ["git", "add", "."],
            ["git", "commit", "-qm", "baseline"],
        ):
            subprocess.run(command, cwd=repo, check=True, capture_output=True)
        (repo / "docs" / "notes.md").write_text("Documentation change\n")
        self.assertEqual(verify.get_changed_files(repo, "HEAD"), {"docs/notes.md"})
        self.assertEqual(verify.main(["focused"], root=repo), 0)
        (repo / "backend" / "service.py").write_text("pass\n")
        self.assertEqual(
            verify.get_changed_files(repo, "HEAD"), {"docs/notes.md", "backend/service.py"}
        )
        self.assertEqual(verify.main(["focused"], root=repo), 0)

    def test_review_paths(self):
        cfg = verify.load_config(self.root)
        self.assertTrue(verify.matches_any("backend/auth/policy.py", cfg["review_paths"]))
        self.assertFalse(verify.matches_any("backend/app/widgets.py", cfg["review_paths"]))


class ProjectConfigTests(unittest.TestCase):
    """The committed harness/commands.json must load and detect every component here."""

    def test_project_config_is_valid_and_all_components_detected(self):
        cfg = verify.load_config(ROOT)
        self.assertEqual(verify.active_components(cfg, ROOT), list(cfg["components"]))

    def test_markdown_only_change_runs_only_the_docs_check(self):
        cfg = verify.load_config(ROOT)
        active = verify.active_components(cfg, ROOT)
        changed = {"CLAUDE.md", "backend/CLAUDE.md", "docs/spec.md", "frontend/CLAUDE.md"}
        self.assertEqual(verify.choose_components(cfg, active, changed, "focused"), ["docs"])

    def test_full_runs_the_whole_vitest_suite(self):
        # focused runs only the Vitest files related to changes; full (= CI) must run them all.
        cfg = verify.load_config(ROOT)
        planned = [cmd for _, _, cmd in verify.commands_for(cfg, ["frontend"], "full")]
        self.assertIn(["npm", "--prefix", "frontend", "test", "--", "--run"], planned)

    def test_review_paths_cover_the_cross_module_invariants(self):
        cfg = verify.load_config(ROOT)
        for path in (
            "backend/app/engine/status_engine.py",
            "backend/app/engine/query_executor.py",
            "backend/app/services/link_sync.py",
            "backend/app/auth/adapter.py",
            "backend/app/clock.py",
            "db/migrations/V026__x.sql",
        ):
            self.assertTrue(verify.matches_any(path, cfg["review_paths"]), path)


if __name__ == "__main__":
    unittest.main()
