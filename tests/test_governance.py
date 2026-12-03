import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from check_branch_name import validate as valid_branch
from check_commit_message import validate as commit_errors


class BranchNameTests(unittest.TestCase):
    def test_main_is_valid(self):
        self.assertTrue(valid_branch("main"))

    def test_every_prefix_is_valid(self):
        for prefix in ("feat", "fix", "test", "docs", "refactor", "perf", "ci", "build", "chore", "audit", "quality"):
            with self.subTest(prefix=prefix):
                self.assertTrue(valid_branch(f"{prefix}/issue-42-add-feed-reader"))

    def test_invalid_names_are_rejected(self):
        invalid = (
            "master", "agent/issue-1-task", "feature/issue-1-task",
            "feat/add-feed", "feat/issue-task", "feat/issue-1",
            "feat/issue-1_Add-feed", "Feat/issue-1-task",
            "feat/issue-1-task/extra", "feat/issue-1--task",
            "feat/issue-1-task\n",
        )
        for name in invalid:
            with self.subTest(name=name):
                self.assertFalse(valid_branch(name))


class CommitMessageTests(unittest.TestCase):
    def test_valid_subjects(self):
        for message in (
            "feat(feed): add cursor pagination",
            "fix: preserve empty metadata",
            "test(api-client): cover malformed payloads",
            "revert(feed): revert cursor pagination",
            "feat(api): add HTTP response caching",
        ):
            with self.subTest(message=message):
                self.assertEqual(commit_errors(message), [])

    def test_breaking_change_requires_nonempty_footer(self):
        self.assertTrue(commit_errors("feat(api)!: remove legacy field"))
        self.assertEqual(
            commit_errors("feat(api)!: remove legacy field\n\nBREAKING CHANGE: clients must use the new field"),
            [],
        )
        self.assertTrue(commit_errors("feat(api): remove legacy field\n\nBREAKING CHANGE: clients must migrate"))

    def test_invalid_headers_and_summaries(self):
        for message in (
            "", "updates", "WIP", "feature: add a feature",
            "feat: Add uppercase summary", "feat: add trailing period.",
            "feat: " + "a" * 95,
            "feat(api_v2): add support",
        ):
            with self.subTest(message=message):
                self.assertTrue(commit_errors(message))

    def test_cli_exit_codes(self):
        good = subprocess.run(
            [sys.executable, str(ROOT / "scripts/check_commit_message.py"), "--message", "feat: add feed reader"],
            capture_output=True, text=True,
        )
        bad = subprocess.run(
            [sys.executable, str(ROOT / "scripts/check_commit_message.py"), "--message", "WIP"],
            capture_output=True, text=True,
        )
        self.assertEqual(good.returncode, 0)
        self.assertNotEqual(bad.returncode, 0)


if __name__ == "__main__":
    unittest.main()
