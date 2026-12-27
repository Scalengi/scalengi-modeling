import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest import mock

SOURCE = Path(__file__).resolve().parents[2]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, SOURCE / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


guard = load('guard', 'scripts/guard.py')
WORKFLOW = '.github/workflows/publish.yml'


def git(root, *args):
    subprocess.run(['git', '-C', str(root), '-c', 'user.name=test', '-c', 'user.email=test@scalengi.invalid',
                    '-c', 'core.hooksPath=/dev/null', *args], check=True, capture_output=True)


class Repository(unittest.TestCase):
    """A small repository on a work branch, next to an unrelated one."""

    def setUp(self):
        # Git gives its hooks variables that point to the repository being committed: without this,
        # the commits below would land there.
        clean = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
        patched = mock.patch.dict(os.environ, clean, clear=True)
        patched.start()
        self.addCleanup(patched.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root, self.other = (Path(self.tmp.name).resolve() / n for n in ('ours', 'other'))
        for root in (self.root, self.other):
            (root / 'tests').mkdir(parents=True)
            (root / 'tests/api-surface.json').write_text('{}\n')
            (root / WORKFLOW).parent.mkdir(parents=True)
            (root / WORKFLOW).write_text('jobs:\n  release:\n    runs-on: ubuntu-latest\n')
            git(root, 'init', '-q', '-b', 'main')
            git(root, 'add', '.')
            git(root, 'commit', '-qm', 'first')
            git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
        git(self.root, 'switch', '-qc', 'fix/something')

    def command(self, text, directory=None):
        return guard.check_command(text, directory or self.root, self.root)


class Commands(Repository):
    def test_refused(self):
        for text in [
            'git commit --no-verify -m "x"',
            'git commit -n -m x',
            'git commit -anm x',
            'git add . && git commit -m x --no-verify',
            'cd tests\ngit commit --no-verify',
            'CI=1 timeout 60 git push --no-verify origin fix/something',
            'git -c core.hooksPath=/dev/null commit -m x',
            'git config core.hooksPath /dev/null',
            'git config --unset core.hooksPath',
            'bash -c "git commit --no-verify"',
            'git push origin main',
            'git push --force origin HEAD:main',
            'git push origin +fix/something:refs/heads/main',
            'git push origin --delete main',
            'git push --all',
            'result=$(git push origin main 2>&1)',
            'git push --tags',
            'git push origin v1.4.1',
            'git push origin :refs/tags/v1.4.0',
            'gh release create v1.4.1 archive.tgz',
            'gh release delete v1.4.0 --yes',
            'gh release upload v1.4.0 archive.tgz --clobber',
            'gh api -X DELETE repos/Scalengi/scalengi-modeling/releases/12',
            'gh api -XDELETE repos/Scalengi/scalengi-modeling/git/refs/tags/v1.4.0',
            'gh api repos/Scalengi/scalengi-modeling/git/refs -f ref=refs/tags/v1.4.1 -f sha=0',
            'gh api repos/Scalengi/scalengi-modeling/actions/runs/5/pending_deployments -f state=approved',
            "gh api graphql -f query='mutation { approveDeployments(input: {}) { clientMutationId } }'",
            'gh pr merge 12 --squash --admin',
            'gh pr comment 12 --body done',
            'gh pr review 12 --approve',
            'gh issue create --title x',
            'gh issue comment 3 -R Scalengi/scalengi --body x',
            'gh api repos/Scalengi/scalengi/issues/3/comments -f body=x',
        ]:
            with self.subTest(text):
                self.assertIsNotNone(self.command(text))

    def test_allowed(self):
        for text in [
            'git commit -m "never use --no-verify"',
            'git commit -m --no-verify',
            'git commit -mnote',
            'git commit -am note',
            "git commit -F - <<'EOF'\nIt's about git push origin main\ngit commit --no-verify\nEOF",
            "cat > notes.md <<EOF\ngit push origin main\nEOF\ngit status",
            'grep -rn "git push origin main" docs; echo "a; git push --tags"',
            "git status # don't git push",
            'git push -u origin fix/something',
            'git push',
            'git push --force-with-lease origin fix/something',
            'git push -n origin fix/main',
            'git config core.hooksPath .githooks',
            'git config --get core.hooksPath',
            'git fetch origin main && git rebase origin/main',
            'gh pr create --title x --body-file body.md',
            'gh pr view 12 --comments',
            'gh pr merge 12 --squash',
            'gh pr edit 12 --add-assignee somebody',
            'gh issue view 3',
            'gh issue comment 3 -R Scalengi/another --body x',
            'gh api repos/Scalengi/scalengi/pulls/3/comments',
            'gh api -X GET repos/Scalengi/scalengi/issues/3/comments -f per_page=5',
            'gh release view v1.4.0',
            'gh release edit v1.4.0 --notes-file notes.md',
            'gh release create v1 -R Scalengi/another',
            'gh api repos/Scalengi/scalengi-modeling/releases/latest',
            "gh api graphql -f query='{ viewer { login } }'",
            'gh api -X PATCH repos/Scalengi/scalengi-modeling/releases/12 -f body=x',
            'gh api repos/Scalengi/scalengi-modeling/actions/runs/5/pending_deployments',
            'git tag v1.4.1',
            '',
        ]:
            with self.subTest(text):
                self.assertIsNone(self.command(text))

    def test_a_push_without_a_branch_follows_the_current_one(self):
        self.assertIsNone(self.command('git push origin HEAD'))
        git(self.root, 'switch', '-q', 'main')
        self.assertIsNotNone(self.command('git push'))
        self.assertIsNotNone(self.command('git push origin HEAD'))

    def test_a_version_tag_leaves_alone_and_only_when_the_release_waits_for_an_approval(self):
        git(self.root, 'tag', 'v1.4.1', 'main')
        self.assertIn('approval', self.command('git push origin v1.4.1'))

        git(self.root, 'switch', '-q', 'main')
        with (self.root / WORKFLOW).open('a') as workflow:
            workflow.write('    environment: release\n')
        git(self.root, 'commit', '-qam', 'approval')
        git(self.root, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
        git(self.root, 'switch', '-q', 'fix/something')
        git(self.root, 'commit', '-q', '--allow-empty', '-m', 'not merged')
        git(self.root, 'tag', 'v1.4.2')

        for text in ['git push origin v1.4.1', 'git push origin refs/tags/v1.4.1', 'git push origin tag v1.4.1']:
            with self.subTest(text):
                self.assertIsNone(self.command(text))
        for text in [
            'git push origin v1.4.2',
            'git push origin v1.4.3',
            'git tag v1.4.3 && git push origin v1.4.3',
            'git push origin HEAD:refs/tags/v1.4.1',
            'git push --force origin v1.4.1',
            'git push origin +v1.4.1',
            'git push -d origin v1.4.1',
            'git push origin --delete v1.4.1',
            'git push origin :v1.4.1',
            'git push origin v1.4.1 v1.4.2',
            'git push origin fix/something v1.4.1',
            'git push --tags',
        ]:
            with self.subTest(text):
                self.assertIsNotNone(self.command(text))

    def test_another_repository_keeps_its_own_rules(self):
        for text in [f'git -C {self.other} push origin main', f'cd {self.other} && git push origin main']:
            self.assertIsNone(self.command(text))
        self.assertIsNotNone(self.command(f'git -C {self.root} push origin main', self.other))

    def test_a_worktree_is_the_same_repository(self):
        worktree = self.root.parent / 'worktree'
        git(self.root, 'worktree', 'add', '-qb', 'feat/else', str(worktree))
        self.assertIsNotNone(self.command('git push origin main', worktree))
        self.assertIsNotNone(guard.check_file(str(worktree / 'tests/api-surface.json'), root=self.root))


class Files(Repository):
    def test_a_file_written_by_a_command_is_not_edited_by_hand(self):
        for name in guard.GENERATED:
            self.assertTrue((SOURCE / name).is_file(), name)
        self.assertIn('UPDATE_API_SURFACE=1', guard.check_file('tests/api-surface.json', self.root, self.root))
        self.assertIsNone(guard.check_file('tests/api-surface.test.mjs', self.root, self.root))
        self.assertIsNone(guard.check_file(str(self.other / 'tests/api-surface.json'), root=self.root))
        self.assertIsNone(guard.check_file('/nowhere/at/all.json', root=self.root))


class Actions(Repository):
    """The forms in which assistants describe an action."""

    GENERATED = 'tests/api-surface.json'

    def action(self, **action):
        return guard.check_action({'cwd': str(self.root), **action}, self.root)

    def patch(self, *lines):
        return '\n'.join(['*** Begin Patch', *lines, '*** End Patch', ''])

    def test_a_patch_is_read_like_an_edit(self):
        change = ['@@', '-{}', '+{"core": []}']
        for name, lines in {
            'update': [f'*** Update File: {self.GENERATED}', *change],
            'second file': ['*** Update File: README.md', *change, f'*** Update File: {self.GENERATED}', *change],
            'delete': [f'*** Delete File: {self.GENERATED}'],
            'overwrite': [f'*** Add File: {self.GENERATED}', '+{"core": []}'],
            'move away': [f'*** Update File: {self.GENERATED}', '*** Move to: tests/surface.json'],
            'move over': ['*** Update File: notes.json', f'*** Move to: {self.GENERATED}'],
            'absolute': [f'*** Update File: {self.root / self.GENERATED}', *change],
        }.items():
            patch = self.patch(*lines)
            with self.subTest(name):
                self.assertIn('UPDATE_API_SURFACE=1', self.action(tool_name='apply_patch', tool_input={'command': patch}) or '')
                shell = f"apply_patch <<'PATCH'\n{patch}PATCH"
                self.assertIn('UPDATE_API_SURFACE=1', self.action(tool_name='Bash', tool_input={'command': shell}) or '')

    def test_a_unified_diff_is_read_like_an_edit(self):
        for old, new in [(f'a/{self.GENERATED}', f'b/{self.GENERATED}'), (f'a/{self.GENERATED}', '/dev/null'), (self.GENERATED, self.GENERATED)]:
            diff = f'--- {old}\n+++ {new}\n@@ -1 +1 @@\n-{{}}\n+[]\n'
            with self.subTest(new):
                self.assertIn('UPDATE_API_SURFACE=1', self.action(tool_input={'command': f"git apply <<'EOF'\n{diff}EOF"}) or '')

    def test_a_patch_elsewhere_is_allowed_and_its_text_is_not_a_command(self):
        patch = self.patch('*** Add File: tests/other.json', '+{}',
                           '*** Update File: docs/notes.md', '@@', '+git push origin main',
                           f'+*** Update File: {self.GENERATED}', "+it's")
        self.assertIsNone(self.action(tool_name='apply_patch', tool_input={'command': patch}))

    def test_a_command_in_words_or_outside_tool_input(self):
        self.assertIsNotNone(self.action(tool_input={'command': ['bash', '-lc', 'git push origin main']}))
        self.assertIsNone(self.action(tool_input={'command': ['git', 'commit', '-m', 'about; git push origin main']}))
        self.assertIsNotNone(self.action(command='git push origin main'))
        self.assertIsNotNone(self.action(file_path=self.GENERATED))
        self.assertIsNone(self.action())


class Hook(unittest.TestCase):
    """The command written in the settings, run the way an assistant runs it."""

    def run_hook(self, action, project=SOURCE):
        entry = json.loads((SOURCE / '.claude/settings.json').read_text())['hooks']['PreToolUse'][0]
        self.assertEqual(entry['matcher'], 'Bash|Edit|Write|NotebookEdit')
        return subprocess.run(['sh', '-c', entry['hooks'][0]['command']], input=json.dumps(action), text=True,
                              capture_output=True, env={'PATH': '/usr/bin:/bin:/usr/local/bin', 'CLAUDE_PROJECT_DIR': str(project)})

    def test_exit_codes(self):
        action = {'tool_name': 'Bash', 'cwd': str(SOURCE), 'tool_input': {'command': 'git commit --no-verify'}}
        refused = self.run_hook(action)
        self.assertEqual(refused.returncode, 2)
        self.assertIn('hooks are never skipped', refused.stderr)
        action['tool_input']['command'] = 'git status'
        self.assertEqual(self.run_hook(action).returncode, 0)

    def test_a_branch_without_the_script_does_not_block_everything(self):
        with tempfile.TemporaryDirectory() as empty:
            self.assertEqual(self.run_hook({'tool_input': {'command': 'git status'}}, empty).returncode, 0)


if __name__ == '__main__':
    unittest.main()
