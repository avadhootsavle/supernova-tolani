"""Local Fraud Radar web server. Run with .venv/bin/python app.py."""

import json
import mimetypes
import csv
import io
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import numpy as np
import pandas as pd

from train import features, make_models


ROOT = Path(__file__).resolve().parent
WEB = ROOT / "frontend" / "dist"
DATA_DIR = ROOT / ".data"
DATA_DIR.mkdir(exist_ok=True)
REVIEW_DB = DATA_DIR / "reviews.sqlite3"


@contextmanager
def db():
    connection = sqlite3.connect(REVIEW_DB, timeout=5)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


with db() as connection:
    connection.execute("CREATE TABLE IF NOT EXISTS reviews (transaction_id TEXT PRIMARY KEY, status TEXT NOT NULL, reviewer TEXT NOT NULL, note TEXT NOT NULL, updated_at TEXT NOT NULL)")
    connection.execute("CREATE TABLE IF NOT EXISTS review_events (id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_id TEXT NOT NULL, status TEXT NOT NULL, reviewer TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL)")
train = pd.read_csv(ROOT / "train.csv")
test = pd.read_csv(ROOT / "test.csv")
report = json.loads((ROOT / "validation_results.json").read_text())
model_name = report["selected_model"]
threshold = report["validation"][model_name]["threshold"]
model = make_models(features(train))[model_name].fit(features(train), train.fraud)
names = model.steps[0][1].get_feature_names_out()
weights = model.steps[-1][1].coef_[0]


def explain(frame):
    vector = model.steps[0][1].transform(features(frame))[0]
    contributions = vector * weights
    ranked = np.argsort(contributions)[::-1]
    return [names[i].split("__", 1)[-1].replace("_", " ") for i in ranked if contributions[i] > 0][:3]


def score(frame):
    risk = float(model.predict_proba(features(frame))[0, 1])
    vector = model.steps[0][1].transform(features(frame))[0]
    contributions = vector * weights
    base = float(model.steps[-1][1].intercept_[0])
    terms = [{"feature": name.split("__", 1)[-1].replace("_", " "),
              "contribution": float(value)} for name, value in zip(names, contributions)]
    terms.sort(key=lambda term: abs(term["contribution"]), reverse=True)
    return {"risk": risk, "fraud": int(risk >= threshold), "signals": explain(frame),
            "threshold": threshold, "intercept": base,
            "log_odds": base + float(contributions.sum()), "contributions": terms}


test_scores = model.predict_proba(features(test))[:, 1]
cases = []
for i, row in test.iterrows():
    cases.append({"transaction_id": row.transaction_id, "amount": float(row.amount),
                  "transaction_type": row.transaction_type,
                  "device_type": None if pd.isna(row.device_type) else row.device_type,
                  "transaction_hour": int(row.transaction_hour),
                  "risk": round(float(test_scores[i]), 4),
                  "fraud": int(test_scores[i] >= threshold)})
case_index = {row["transaction_id"]: i for i, row in enumerate(cases)}


def review_for(transaction_id):
    with db() as connection:
        current = connection.execute("SELECT status, reviewer, note, updated_at FROM reviews WHERE transaction_id = ?", (transaction_id,)).fetchone()
        events = connection.execute("SELECT status, reviewer, note, created_at FROM review_events WHERE transaction_id = ? ORDER BY id DESC LIMIT 20", (transaction_id,)).fetchall()
    return {"current": dict(current) if current else None, "history": [dict(event) for event in events]}


def save_review(transaction_id, payload):
    if transaction_id not in case_index:
        raise ValueError("Transaction not found.")
    if not isinstance(payload, dict):
        raise ValueError("Submit a review object.")
    status = payload.get("status")
    reviewer = str(payload.get("reviewer", "")).strip()
    note = str(payload.get("note", "")).strip()
    if status not in {"needs_review", "confirmed_fraud", "cleared"}:
        raise ValueError("Choose Needs review, Confirmed fraud, or Cleared.")
    if not 2 <= len(reviewer) <= 80:
        raise ValueError("Reviewer name must contain 2 to 80 characters.")
    if not 5 <= len(note) <= 1000:
        raise ValueError("Review note must contain 5 to 1,000 characters.")
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with db() as connection:
        connection.execute("INSERT INTO reviews VALUES (?, ?, ?, ?, ?) ON CONFLICT(transaction_id) DO UPDATE SET status=excluded.status, reviewer=excluded.reviewer, note=excluded.note, updated_at=excluded.updated_at", (transaction_id, status, reviewer, note, timestamp))
        connection.execute("INSERT INTO review_events (transaction_id, status, reviewer, note, created_at) VALUES (?, ?, ?, ?, ?)", (transaction_id, status, reviewer, note, timestamp))
    return review_for(transaction_id)

numeric_fields = {
    "amount": (0, 1_000_000), "transaction_hour": (0, 23), "new_device": (0, 1),
    "failed_attempts": (0, 1000), "location_risk": (0, 100), "merchant_risk": (0, 100),
    "account_age_days": (0, 100_000), "previous_transactions": (0, 1_000_000),
    "average_transaction_amount": (0, 1_000_000), "transactions_last_1h": (0, 1000),
    "international_transaction": (0, 1),
}


def validate(payload):
    if not isinstance(payload, dict):
        raise ValueError("Submit a transaction object.")
    clean = {}
    for field, (low, high) in numeric_fields.items():
        if field in {"location_risk", "merchant_risk", "average_transaction_amount"} and pd.isna(payload.get(field)):
            clean[field] = np.nan
            continue
        try:
            value = float(payload[field])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"{field} must be a number.") from None
        if not np.isfinite(value) or not low <= value <= high:
            raise ValueError(f"{field} must be between {low} and {high}.")
        clean[field] = value
    for field, choices in {"transaction_type": {"Card", "NetBanking", "UPI", "Wallet"},
                           "device_type": {"Android", "iOS", "Windows", "Mac", "Other"}}.items():
        value = payload.get(field)
        if field == "device_type" and pd.isna(value):
            clean[field] = np.nan
            continue
        if value not in choices:
            raise ValueError(f"{field} must be one of: {', '.join(sorted(choices))}.")
        clean[field] = value
    return clean


def score_csv(body):
    try:
        content = body.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValueError("The file is not valid UTF-8 CSV text.") from None
    reader = csv.DictReader(io.StringIO(content, newline=""), strict=True)
    header = reader.fieldnames
    if not header:
        raise ValueError("The CSV is empty or has no header row.")
    if len(header) != len(set(header)):
        raise ValueError("The CSV has duplicate column names.")
    required = {"transaction_id", *numeric_fields, "transaction_type", "device_type"}
    missing = sorted(required - set(header))
    if missing:
        raise ValueError("Missing columns: " + ", ".join(missing))
    rows, ids, errors = [], [], []
    seen = set()
    optional = {"device_type", "location_risk", "merchant_risk", "average_transaction_amount"}
    try:
        for row in reader:
            line = reader.line_num
            if len(rows) + len(errors) >= 10000:
                raise ValueError("The CSV exceeds the 10,000-row limit.")
            if None in row or any(value is None for value in row.values()):
                errors.append(f"Row {line}: wrong number of columns.")
                continue
            transaction_id = row["transaction_id"].strip()
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", transaction_id) or transaction_id in seen:
                errors.append(f"Row {line}: transaction_id must be unique and contain only letters, numbers, _ or -.")
                continue
            seen.add(transaction_id)
            try:
                clean = validate({key: (np.nan if key in optional and value.strip() == ""
                                        else value.strip()) for key, value in row.items() if key in required})
            except ValueError as error:
                errors.append(f"Row {line}: {error}")
                continue
            ids.append(transaction_id)
            rows.append(clean)
    except csv.Error as error:
        raise ValueError(f"Malformed CSV near row {reader.line_num}: {error}") from None
    if errors:
        return {"valid": False, "error": f"Found {len(errors)} invalid row(s). Fix them and upload again.",
                "details": errors[:20]}, 400
    if not rows:
        raise ValueError("The CSV has no transaction rows.")
    frame = pd.DataFrame(rows)
    probabilities = model.predict_proba(features(frame))[:, 1]
    predictions = [{"transaction_id": transaction_id, "fraud": int(probability >= threshold),
                    "risk": round(float(probability), 4)} for transaction_id, probability in zip(ids, probabilities)]
    return {"valid": True, "total": len(predictions),
            "flagged": sum(row["fraud"] for row in predictions), "predictions": predictions}, 200


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, data):
        body = json.dumps(data, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/summary":
            with db() as connection:
                reviewed = connection.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]
            return self.respond(200, {"total": len(cases), "flagged": sum(c["fraud"] for c in cases),
                                      "threshold": threshold, "validation_f1": report["validation"][model_name]["f1"],
                                      "model": model_name, "reviewed": reviewed})
        if url.path == "/api/transactions":
            params = parse_qs(url.query)
            query = params.get("q", [""])[0].strip().lower()[:50]
            status = params.get("status", ["all"])[0]
            if status not in {"all", "flagged", "clear"}:
                return self.respond(400, {"error": "Invalid status filter."})
            filtered = [c for c in cases if query in c["transaction_id"].lower()
                        and (status == "all" or bool(c["fraud"]) == (status == "flagged"))]
            filtered.sort(key=lambda c: c["risk"], reverse=True)
            return self.respond(200, {"total": len(filtered), "items": filtered[:200]})
        if url.path.startswith("/api/transactions/"):
            transaction_id = url.path.rsplit("/", 1)[-1]
            if transaction_id not in case_index:
                return self.respond(404, {"error": "Transaction not found."})
            i = case_index[transaction_id]
            return self.respond(200, {**cases[i], "signals": explain(test.iloc[[i]]), "review": review_for(transaction_id)})
        if url.path in {"/", "/terms", "/privacy", "/how-it-works", "/batch"}:
            asset = WEB / "index.html"
        elif url.path.startswith("/assets/"):
            asset = (WEB / url.path.lstrip("/")).resolve()
            if not asset.is_relative_to(WEB.resolve()):
                return self.respond(404, {"error": "Not found."})
        else:
            return self.respond(404, {"error": "Not found."})
        if not asset.is_file():
            return self.respond(503, {"error": "React build missing. Run npm run build in frontend/."})
        body = asset.read_bytes()
        content_type = mimetypes.guess_type(asset.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        review_id = self.path.removeprefix("/api/reviews/") if self.path.startswith("/api/reviews/") else None
        if self.path not in {"/api/predict", "/api/batch"} and review_id is None:
            return self.respond(404, {"error": "Not found."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            limit = 2_000_000 if self.path == "/api/batch" else 16_384
            if not 0 < length <= limit:
                raise ValueError("Request body is empty or too large.")
            if self.path == "/api/batch":
                result, status = score_csv(self.rfile.read(length))
                return self.respond(status, result)
            payload = json.loads(self.rfile.read(length))
            if review_id is not None:
                return self.respond(200, save_review(review_id, payload))
            row = validate(payload)
            return self.respond(200, score(pd.DataFrame([row])))
        except (ValueError, json.JSONDecodeError) as error:
            return self.respond(400, {"error": str(error)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 8000), Handler)
    print("Fraud Radar running at http://127.0.0.1:8000")
    server.serve_forever()
