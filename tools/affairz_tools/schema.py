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
        return None
    return Draft7Validator({"definitions": schema["definitions"], **branch})


def _path(error) -> str:
    return ".".join(str(p) for p in error.absolute_path) or "(document)"


def validate_document(doc: dict) -> list[str]:
    """Return readable `path: message` errors; an empty list means valid."""
    if not isinstance(doc, dict):
        return ["(document): must be a JSON object"]
    validator = _validator_for(doc)
    if validator is None:
        return ["kind: kind must be PYQ or ARTICLE"]
    errors = sorted(validator.iter_errors(doc), key=lambda e: [str(p) for p in e.absolute_path])
    messages = [f"{_path(e)}: {e.message}" for e in errors]
    if not messages and doc.get("kind") == "PYQ":
        messages = _semantic_pyq_errors(doc)
    return messages


def _semantic_pyq_errors(doc: dict) -> list[str]:
    """Mirror the API's pyqItemSchema.superRefine rules (apps/api/src/modules/imports/format.ts)."""
    errors: list[str] = []
    stage = doc["paper"]["stage"]
    for index, item in enumerate(doc["items"]):
        at = f"items.{index}"
        if not (item.get("questionEn") or "").strip() and not (item.get("questionHi") or "").strip():
            errors.append(f"{at}.questionEn: questionEn or questionHi is required")
        options = item.get("options") or []
        if stage == "MAINS" and item["format"] != "DESCRIPTIVE":
            errors.append(f"{at}.format: Mains questions must be DESCRIPTIVE")
        elif stage == "PRELIMS" and item["format"] == "DESCRIPTIVE":
            errors.append(f"{at}.format: Prelims questions cannot be DESCRIPTIVE")
        if item["format"] == "DESCRIPTIVE":
            if options:
                errors.append(f"{at}.options: Descriptive questions cannot have options")
            if item.get("answerLabel"):
                errors.append(f"{at}.answerLabel: Descriptive questions cannot have an answer label")
            continue
        if not 2 <= len(options) <= 6:
            errors.append(f"{at}.options: Expected 2 to 6 options")
        labels = [o["label"] for o in options]
        if len(set(labels)) != len(labels):
            errors.append(f"{at}.options: Option labels must be unique")
        if item.get("answerLabel") and item["answerLabel"] not in labels:
            errors.append(f"{at}.answerLabel: answerLabel must be one of the option labels")
    return errors
