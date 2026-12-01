"""Validate fraud models and create the competition submission."""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, PolynomialFeatures, StandardScaler


ROOT = Path(__file__).resolve().parent


def features(frame):
    x = frame.drop(columns=["transaction_id", "fraud"], errors="ignore").copy()
    x["amount_to_average"] = x["amount"] / x["average_transaction_amount"].clip(lower=1)
    x["amount_difference"] = x["amount"] - x["average_transaction_amount"]
    x["night_transaction"] = ((x["transaction_hour"] <= 5) | (x["transaction_hour"] >= 22)).astype(int)
    return x


def make_models(x):
    categorical = x.select_dtypes(include=["object", "str"]).columns.tolist()
    numeric = x.columns.difference(categorical).tolist()
    preprocessing = ColumnTransformer([
        ("number", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), numeric),
        ("category", make_pipeline(SimpleImputer(strategy="most_frequent"), OneHotEncoder(handle_unknown="ignore", sparse_output=False)), categorical),
    ])
    raw_numeric = [column for column in numeric if column not in {"amount_to_average", "amount_difference", "night_transaction"}]
    raw_preprocessing = ColumnTransformer([
        ("number", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), raw_numeric),
        ("category", make_pipeline(SimpleImputer(strategy="most_frequent"), OneHotEncoder(handle_unknown="ignore", sparse_output=False)), categorical),
    ])
    return {
        "logistic_regression": make_pipeline(preprocessing, LogisticRegression(max_iter=1000)),
        "regularized_logistic": make_pipeline(raw_preprocessing, LogisticRegression(C=0.03, max_iter=1000)),
        "logistic_interactions": make_pipeline(preprocessing, PolynomialFeatures(degree=2, interaction_only=True, include_bias=False), LogisticRegression(C=0.1, max_iter=2000)),
        "logistic_balanced": make_pipeline(preprocessing, LogisticRegression(C=0.1, class_weight="balanced", max_iter=1000)),
        "extra_trees": make_pipeline(preprocessing, ExtraTreesClassifier(n_estimators=300, min_samples_leaf=3, max_features=0.8, n_jobs=-1, random_state=42)),
        "hist_gradient_boosting": make_pipeline(preprocessing, HistGradientBoostingClassifier(max_iter=200, max_leaf_nodes=15, learning_rate=0.05, l2_regularization=1, random_state=42)),
        "shallow_boosting": make_pipeline(preprocessing, HistGradientBoostingClassifier(max_iter=150, max_leaf_nodes=5, learning_rate=0.04, l2_regularization=5, random_state=42)),
    }


def best_threshold(y, probabilities):
    candidates = np.arange(0.05, 0.801, 0.005)
    scores = []
    for threshold in candidates:
        predictions = (probabilities >= threshold).astype(int)
        scores.append((f1_score(y, predictions), recall_score(y, predictions), threshold))
    f1, recall, threshold = max(scores)
    predictions = (probabilities >= threshold).astype(int)
    return {"threshold": round(float(threshold), 3), "f1": round(float(f1), 4),
            "recall": round(float(recall), 4),
            "precision": round(float(precision_score(y, predictions)), 4)}


def main():
    train = pd.read_csv(ROOT / "train.csv")
    test = pd.read_csv(ROOT / "test.csv")
    sample = pd.read_csv(ROOT / "sample_submission.csv")
    x, y = features(train), train["fraud"]
    models = make_models(x)
    results = {}
    for name, model in models.items():
        predictions = []
        for seed in (42, 123, 2026):
            cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
            predictions.append(cross_val_predict(model, x, y, cv=cv, method="predict_proba", n_jobs=-1)[:, 1])
        probabilities = np.mean(predictions, axis=0)
        results[name] = best_threshold(y, probabilities)
        print(name, results[name], flush=True)

    winner = max(results, key=lambda name: (results[name]["f1"], results[name]["recall"]))
    model = clone(models[winner]).fit(x, y)
    test_probabilities = model.predict_proba(features(test))[:, 1]
    submission = pd.DataFrame({"transaction_id": test["transaction_id"],
                               "fraud": (test_probabilities >= results[winner]["threshold"]).astype(int)})
    assert submission.columns.tolist() == sample.columns.tolist()
    assert submission.transaction_id.equals(sample.transaction_id)
    assert len(submission) == len(test) and submission.fraud.isin([0, 1]).all()
    submission.to_csv(ROOT / "predictions.csv", index=False)
    report = {"validation": results, "selected_model": winner,
              "predicted_frauds": int(submission.fraud.sum())}
    (ROOT / "validation_results.json").write_text(json.dumps(report, indent=2) + "\n")
    print("Selected", winner, "and wrote predictions.csv", flush=True)


if __name__ == "__main__":
    main()
