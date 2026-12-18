import json
import shutil
import subprocess
import tempfile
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

    def test_branch_cli_exit_codes(self):
        good = subprocess.run(
            [sys.executable, str(ROOT / "scripts/check_branch_name.py"), "feat/issue-42-add-feed-reader"],
            capture_output=True, text=True,
        )
        bad = subprocess.run(
            [sys.executable, str(ROOT / "scripts/check_branch_name.py"), "agent/issue-42-task"],
            capture_output=True, text=True,
        )
        self.assertEqual(good.returncode, 0)
        self.assertNotEqual(bad.returncode, 0)

    def test_invalid_names_are_rejected(self):
        invalid = (
            "master", "agent/issue-1-task", "feature/issue-1-task",
            "feat/add-feed", "feat/issue-task", "feat/issue-1",
            "feat/issue-1_Add-feed", "Feat/issue-1-task",
            "feat/issue-1-task/extra", "feat/issue-1--task", "dependabot/issue-1-update-astro",
            "feat/issue-1-task\n",
        )
        for name in invalid:
            with self.subTest(name=name):
                self.assertFalse(valid_branch(name))


class WorkflowBranchExemptionTests(unittest.TestCase):
    def test_ci_exempts_only_the_exact_dependabot_actor_from_branch_validation(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        self.assertIn('if [ "${PR_AUTHOR:-}" != "dependabot[bot]" ]; then', workflow)
        self.assertIn('python3 scripts/check_branch_name.py "$BRANCH_NAME"', workflow)
        self.assertIn('python3 scripts/check_pr_messages.py', workflow)

    def test_governance_gate_accepts_skipped_branch_policy_only_for_dependabot(self):
        workflow = (ROOT / ".github/workflows/validate-governance.yml").read_text(encoding="utf-8")
        self.assertIn("if: github.event_name == 'pull_request' && github.event.pull_request.user.login != 'dependabot[bot]'", workflow)
        self.assertIn('if [ "$PR_AUTHOR" = "dependabot[bot]" ]; then', workflow)
        self.assertIn('test "$BRANCH_RESULT" = "skipped"', workflow)
        self.assertIn('test "$BRANCH_RESULT" = "success"', workflow)
        self.assertIn("if: github.event_name == 'pull_request'", workflow)
        self.assertIn("commit-message-policy", workflow)


class PendingWorkWorkflowTests(unittest.TestCase):
    def test_privileged_refresh_uses_completed_unprivileged_pull_request_signal(self):
        workflow = (ROOT / ".github/workflows/pending-actions.yml").read_text(encoding="utf-8")
        self.assertIn('workflows: ["Pending work PR event"]', workflow)
        self.assertIn("github.event.workflow_run.event == 'pull_request'", workflow)
        self.assertIn("github.event.workflow_run.conclusion == 'success'", workflow)
        self.assertNotIn("pull_request_target", workflow)
        self.assertIn("ref: " + "${{ github.event.repository.default_branch }}", workflow)
        self.assertNotIn("ref: " + "${{ github.event.pull_request.head.sha }}", workflow)
        self.assertIn("issues: write", workflow)
        self.assertIn("pull-requests: read", workflow)

    def test_pull_request_signal_is_unprivileged_and_does_not_checkout_pr_code(self):
        workflow = (ROOT / ".github/workflows/pending-actions-pr-event.yml").read_text(encoding="utf-8")
        self.assertIn("pull_request:", workflow)
        self.assertIn("types: [opened, reopened, synchronize, closed, ready_for_review, converted_to_draft]", workflow)
        self.assertIn("permissions:" + chr(10) + "  contents: read", workflow)
        self.assertNotIn("issues: write", workflow)
        self.assertNotIn("pull-requests: write", workflow)
        self.assertNotIn("actions/checkout", workflow)
        self.assertNotIn("pull_request_target", workflow)


class BrowserBenchmarkWorkflowTests(unittest.TestCase):
    def test_css_benchmark_uses_runner_chrome_without_external_shell_download(self):
        workflow = (ROOT / ".github/workflows/css-pipeline-benchmark.yml").read_text(encoding="utf-8")
        browser_script = (ROOT / "scripts/validate_html_pipeline_browser.mjs").read_text(encoding="utf-8")
        self.assertIn('command -v google-chrome', workflow)
        self.assertIn('echo "CHROME_BIN=$chrome_bin" >> "$GITHUB_ENV"', workflow)
        self.assertNotIn("browsers install", workflow)
        self.assertIn("headless: true", browser_script)
        self.assertNotIn('headless: "shell"', browser_script)


class CommitMessageTests(unittest.TestCase):
    def test_valid_subjects(self):
        for message in (
            "feat(feed): add cursor pagination",
            "fix: preserve empty metadata",
            "test(api-client): cover malformed payloads",
            "revert(feed): revert cursor pagination",
            "feat(api): add HTTP response caching",
            "test(governance): cover PR audit failure paths",
            "ci: validate CI workflow",
            "security: upgrade to patched astro 7.4.14",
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

    def test_pr_message_audit_accepts_valid_title_and_all_commits(self):
        with tempfile.TemporaryDirectory() as directory:
            commits = Path(directory) / "commits.json"
            title = Path(directory) / "title.txt"
            commits.write_text(json.dumps([[
                {"sha": "first", "commit": {"message": "feat: add feed reader"}},
                {"sha": "head", "commit": {"message": "fix: preserve empty metadata"}},
            ]]), encoding="utf-8")
            title.write_text("chore: enforce commit policy", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts/check_pr_messages.py"), str(commits), str(title)],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("2 commit messages", result.stdout)

    def test_pr_message_audit_skips_only_github_generated_merge_commits(self):
        with tempfile.TemporaryDirectory() as directory:
            commits = Path(directory) / "commits.json"
            title = Path(directory) / "title.txt"
            commits.write_text(json.dumps([[
                {"sha": "first", "parents": [{"sha": "base"}], "commit": {"message": "feat: add feed reader"}},
                {"sha": "merge", "parents": [{"sha": "base"}, {"sha": "head"}], "commit": {"message": "Merge branch 'main' into fix/example"}},
                {"sha": "head", "parents": [{"sha": "first"}], "commit": {"message": "fix: preserve empty metadata"}},
            ]]), encoding="utf-8")
            title.write_text("fix: keep PR metadata valid", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts/check_pr_messages.py"), str(commits), str(title)],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("2 commit messages", result.stdout)
            self.assertIn("1 GitHub-generated merge commit(s) skipped", result.stdout)

    def test_pr_message_audit_rejects_invalid_title_and_non_head_commit(self):
        with tempfile.TemporaryDirectory() as directory:
            commits = Path(directory) / "commits.json"
            title = Path(directory) / "title.txt"
            script = str(ROOT / "scripts/check_pr_messages.py")
            commits.write_text(json.dumps([[
                {"sha": "invalid-non-head", "commit": {"message": "WIP"}},
                {"sha": "valid-head", "commit": {"message": "fix: preserve empty metadata"}},
            ]]), encoding="utf-8")
            title.write_text("bad title", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, script, str(commits), str(title)],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 1)
            self.assertIn("PR title", result.stderr)
            self.assertIn("invalid-non-head", result.stderr)

    def test_pr_message_audit_fails_closed_on_incomplete_metadata(self):
        with tempfile.TemporaryDirectory() as directory:
            commits = Path(directory) / "commits.json"
            title = Path(directory) / "title.txt"
            commits.write_text("[]", encoding="utf-8")
            title.write_text("chore: enforce commit policy", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts/check_pr_messages.py"), str(commits), str(title)],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 2)

    def test_subject_length_boundary(self):
        self.assertEqual(commit_errors("feat: " + "a" * 94), [])
        self.assertTrue(commit_errors("feat: " + "a" * 95))

    def test_commit_msg_hook_in_disposable_repository(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            scripts = root / "scripts"
            hooks = root / ".githooks"
            scripts.mkdir()
            hooks.mkdir()
            shutil.copy(ROOT / "scripts/check_commit_message.py", scripts / "check_commit_message.py")
            shutil.copy(ROOT / "scripts/install_git_hooks.py", scripts / "install_git_hooks.py")
            hook = hooks / "commit-msg"
            shutil.copy(ROOT / ".githooks/commit-msg", hook)
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.name", "Test User"], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.email", "test@example.invalid"], check=True)
            installed = subprocess.run(
                [sys.executable, str(scripts / "install_git_hooks.py")],
                capture_output=True, text=True,
            )
            self.assertEqual(installed.returncode, 0, installed.stderr)
            self.assertTrue(hook.stat().st_mode & 0o111)
            tracked = root / "sample.txt"
            tracked.write_text("first", encoding="utf-8")
            subprocess.run(["git", "-C", str(root), "add", "sample.txt"], check=True)
            good = subprocess.run(
                ["git", "-C", str(root), "commit", "-m", "feat: add sample file"],
                capture_output=True, text=True,
            )
            self.assertEqual(good.returncode, 0, good.stderr)
            tracked.write_text("second", encoding="utf-8")
            subprocess.run(["git", "-C", str(root), "add", "sample.txt"], check=True)
            bad = subprocess.run(
                ["git", "-C", str(root), "commit", "-m", "WIP"],
                capture_output=True, text=True,
            )
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn("Invalid commit message", bad.stderr)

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
