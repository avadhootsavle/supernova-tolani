# Fraud transaction detection

The challenge asks for binary fraud predictions for 2,000 transactions. The ranking metric is F1; recall and precision break ties.

## Run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python train.py
```

`train.py` compares logistic regression, extra trees, and histogram gradient boosting using five stratified folds. It chooses the model and probability threshold with the highest validation F1, then fits that model on all 8,000 labeled rows and writes `predictions.csv`. The script checks the submission columns, row order, and binary predictions against the provided sample.

The model uses the transaction fields except `transaction_id`, plus amount relative to the account's average and a night transaction flag. Missing values are filled within each training fold, so validation does not use information from its held-out fold.

See `validation_results.json` for the current cross-validation scores. Those scores estimate performance; the organizers' hidden test score may differ.
