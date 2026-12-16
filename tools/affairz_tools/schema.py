import json
from functools import lru_cache
from pathlib import Path

from jsonschema import Draft7Validator

SCHEMA_PATH = Path(__file__).resolve().parents[2] / "docs" / "import-format-v1.schema.json"


@lru_cache(maxsize=1)
def _load() -> dict:
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def _validator_for(doc: dict) -> Draft7Validator:
    schema = _load()
    branches = schema["definitions"]["ImportDocumentV1"]["anyOf"]
    kind = doc.get("kind")
    branch = next((b for b in branches if b["properties"]["kind"]["const"] == kind), None)
    if branch is None:
        # Unknown kind: validate against the first branch so `kind` is reported.
        branch = branches[0]
    return Draft7Validator({"definitions": schema["definitions"], **branch})


def _path(error) -> str:
    return ".".join(str(p) for p in error.absolute_path) or "(document)"


def validate_document(doc: dict) -> list[str]:
    """Return readable `path: message` errors; an empty list means valid."""
    if not isinstance(doc, dict):
        return ["(document): must be a JSON object"]
    validator = _validator_for(doc)
    errors = sorted(validator.iter_errors(doc), key=lambda e: [str(p) for p in e.absolute_path])
    return [f"{_path(e)}: {e.message}" for e in errors]
