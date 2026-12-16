import subprocess
from dataclasses import dataclass, field
from datetime import datetime, timezone

WINDOW_DAYS = 365
MIN_CANDIDATES = 20
CUTOFFS = (5, 10)
K1, B = 1.5, 0.75


def parse_when(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def question_text(q: dict) -> str:
    return "\n".join(p for p in (q.get("textEn"), q.get("textHi")) if p)


def git_sha() -> str | None:
    try:
        out = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError):
        return None
    sha = out.stdout.strip()
    return sha if out.returncode == 0 and sha else None


@dataclass
class RunResult:
    kind: str
    method: str
    params: dict
    dataset_summary: dict
    metrics: dict
    misses: list[dict] = field(default_factory=list)

    def to_body(self) -> dict:
        body = {"kind": self.kind, "method": self.method, "params": self.params, "datasetSummary": self.dataset_summary, "metrics": self.metrics, "misses": self.misses}
        sha = git_sha()
        if sha:
            body["gitSha"] = sha
        return body
