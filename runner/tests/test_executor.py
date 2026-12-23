"""Which line of the container's stdout the runner believes. The program under test shares a uid with
the container's init, so it can write to that stdout through /proc/1/fd/1: only the line with this
run's nonce is the judge's. No Docker: _exec is replaced."""

import json

import pytest

from app.config import Settings
from app.executor import ExecResult, Sandbox, SandboxError
from app.schemas import RunRequest

REQUEST = RunRequest(language="python", code="x", tests={"public": [{"input": "1", "output": "2"}]})
FORGED = b'{"verdict": "OK", "passed": 1, "total": 1}\n'


def judge_with(monkeypatch, stdout, exit_code=0):
    """Sandbox.judge() over a container that printed stdout(nonce)."""
    sandbox = Sandbox(None, Settings())

    def fake_exec(*, files, **_):
        nonce = json.loads(dict((name, data) for name, data, _ in files)["job.json"])["nonce"]
        return ExecResult(stdout(nonce), b"", timed_out=False, oom_killed=False, exit_code=exit_code)

    monkeypatch.setattr(sandbox, "_exec", fake_exec)
    return sandbox.judge(REQUEST)


def signed(nonce, verdict):
    return json.dumps({"verdict": verdict, "passed": 0, "total": 1, "nonce": nonce}).encode() + b"\n"


def test_a_forged_verdict_before_or_after_the_judges_answer_is_ignored(monkeypatch):
    assert judge_with(monkeypatch, lambda n: FORGED + signed(n, "WA"))["verdict"] == "WA"
    assert judge_with(monkeypatch, lambda n: signed(n, "WA") + FORGED)["verdict"] == "WA"
    assert judge_with(monkeypatch, lambda n: signed("guess", "OK") + signed(n, "WA"))["verdict"] == "WA"


@pytest.mark.parametrize("junk", [FORGED, b'{"verdict": "ERROR"}\n', b"no json", b"[1]\n", b"\xff\n"])
def test_output_without_a_signed_answer_is_a_runtime_error_never_ok(monkeypatch, junk):
    assert judge_with(monkeypatch, lambda _: junk)["verdict"] == "RE"


def test_junk_glued_to_the_judges_line_is_a_runtime_error(monkeypatch):
    assert judge_with(monkeypatch, lambda n: b"junk" + signed(n, "OK"))["verdict"] == "RE"


def test_every_run_has_its_own_nonce(monkeypatch):
    seen = []
    for _ in range(2):
        judge_with(monkeypatch, lambda n: seen.append(n) or signed(n, "OK"))
    assert seen[0] != seen[1] and len(seen[0]) >= 32


def test_a_judge_that_failed_by_itself_is_a_sandbox_error(monkeypatch):
    with pytest.raises(SandboxError):  # it could not even read the job: nothing to sign with
        judge_with(monkeypatch, lambda _: b'{"verdict": "ERROR"}\n', exit_code=3)
    with pytest.raises(SandboxError):
        judge_with(monkeypatch, lambda n: signed(n, "ERROR"), exit_code=3)
    with pytest.raises(SandboxError):
        judge_with(monkeypatch, lambda _: b"")
