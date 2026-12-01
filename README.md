# Fraud transaction detection

The challenge asks for binary fraud predictions for 2,000 transactions. The ranking metric is F1; recall and precision break ties.

## Run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python train.py
.venv/bin/python make_demo.py
```

`train.py` compares seven candidates: standard, regularized, interaction, and class-balanced logistic regression; extra trees; and two histogram gradient boosting settings. Each candidate is evaluated using five stratified folds with three random splits. The three held-out probability estimates per row are averaged before choosing the model and probability threshold with the highest validation F1. The script then fits that model on all 8,000 labeled rows and writes `predictions.csv`. It checks the submission columns, row order, and binary predictions against the provided sample.

The model uses the transaction fields except `transaction_id`, plus amount relative to the account's average and a night transaction flag. Missing values are filled within each training fold, so validation does not use information from its held-out fold.

See `validation_results.json` for the current cross-validation scores. Those scores estimate performance; the organizers' hidden test score may differ.

## Fraud Radar demo

Open `fraud_radar.html` in any browser. It runs offline and lets judges search all 2,000 transactions, filter the review queue, inspect risk scores, and see each transaction's top positive model contributions. `make_demo.py` rebuilds it from the same selected model and threshold used for `predictions.csv`, so the demo and submission stay aligned. The dashboard is an explanation layer; the competition evaluates the CSV predictions.

## Frontend and backend app

Start the local web app with:

```sh
OPENBLAS_NUM_THREADS=1 .venv/bin/python app.py
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The frontend is a React app in `frontend/`; `app.py` serves its committed production build and provides the JSON API. The investigation queue, transaction details, and live predictor all request model scores from the backend. The server listens on your computer only. Press Ctrl+C to stop it.

To edit the React frontend, use Node.js 20 or 22 and run:

```sh
cd frontend
npm ci
npm run build
```

Then restart `app.py` to serve the new build. During development, `npm run dev` starts Vite at `http://127.0.0.1:5173` and proxies `/api` to the Python backend on port 8000.

API routes: `GET /api/summary`, `GET /api/transactions`, `GET /api/transactions/<id>`, `POST /api/predict`, and `POST /api/batch`. The prediction endpoints validate fields before scoring. The existing `train.py` still creates the official `predictions.csv` submission.

The [CSV upload page](http://127.0.0.1:8000/batch) accepts a UTF-8 CSV with the same fields as `test.csv`, up to 2 MB and 10,000 rows. It reports missing columns, malformed rows, invalid values, and duplicate transaction IDs. A valid file returns risk scores and decisions in the original row order and offers a downloadable CSV. Uploads are handled in memory by the local server and do not replace the competition submission.

The investigation queue now supports human case reviews. Select a transaction, record Needs review, Confirmed fraud, or Cleared with a reviewer name and reason, and inspect its change history. Reviews are stored in the local `.data/reviews.sqlite3` database. That directory is excluded from Git. Model predictions and human decisions are shown separately; changing a review does not alter the competition submission.

## Before a public deployment

This is a local hackathon prototype, not a production fraud decision system. A public service would need authenticated reviewers and roles, protected storage and backups, retention and deletion rules, encryption, monitoring, rate limiting, a deployment environment, model calibration and drift checks, and an independent evaluation on representative transaction data. The current reviewer name is self-entered, so its history is not a tamper-resistant audit log. Human decisions should remain reviewable and should not be used as new training labels without verification.

## How to explain the model

The selected regularized logistic regression assigns each transaction a fraud probability from its original transaction and account fields. Regularization keeps its learned weights from becoming too extreme. In the model fit on all training rows, higher location risk, merchant risk, amount, recent transaction count, failed attempts, and a new device raise that probability. Older accounts tend to lower it. These are associations in this dataset, not proof that any field causes fraud. The final 0.145 cutoff was chosen for F1 on held-out predictions; it is lower than the default 0.50 because fraud is uncommon (778 of 8,000 training rows).

The latest model comparison raised repeated-validation F1 from 0.3407 to 0.3426 and recall from 0.3689 to 0.4987. In five additional 25% holdout splits, the new model averaged 0.3454 F1 versus 0.3384 for the previous model. These are estimates, not the hidden organizer score.
