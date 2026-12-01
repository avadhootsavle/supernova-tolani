"""Build a self-contained fraud investigation dashboard for the test set."""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from train import features, make_models


ROOT = Path(__file__).resolve().parent
train = pd.read_csv(ROOT / "train.csv")
test = pd.read_csv(ROOT / "test.csv")
report = json.loads((ROOT / "validation_results.json").read_text())
name = report["selected_model"]
threshold = report["validation"][name]["threshold"]
model = make_models(features(train))[name].fit(features(train), train.fraud)
probability = model.predict_proba(features(test))[:, 1]
transformed = model.steps[0][1].transform(features(test))
coefficients = model.steps[-1][1].coef_[0]
feature_names = model.steps[0][1].get_feature_names_out()


def readable(name):
    name = name.split("__", 1)[-1]
    for prefix in ("device_type_", "transaction_type_"):
        if name.startswith(prefix):
            return prefix[:-1].replace("_", " ").title() + ": " + name[len(prefix):]
    return name.replace("_", " ").title()


rows = []
for index, row in test.iterrows():
    contributions = transformed[index] * coefficients
    positive = np.argsort(contributions)[::-1]
    signals = [readable(feature_names[i]) for i in positive if contributions[i] > 0][:3]
    rows.append({
        "id": row.transaction_id,
        "risk": round(float(probability[index]), 4),
        "flagged": bool(probability[index] >= threshold),
        "amount": float(row.amount),
        "type": row.transaction_type,
        "device": "Unknown" if pd.isna(row.device_type) else row.device_type,
        "hour": int(row.transaction_hour),
        "newDevice": bool(row.new_device),
        "failed": int(row.failed_attempts),
        "signals": signals,
    })

payload = json.dumps(rows, separators=(",", ":")).replace("</", "<\\/")
html = r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fraud Radar — investigation desk</title>
<style>
:root{font-family:Inter,ui-sans-serif,system-ui,sans-serif;color:#e7edf5;background:#0a1020}*{box-sizing:border-box}body{margin:0;padding:32px;max-width:1440px;margin:auto}header{display:flex;justify-content:space-between;align-items:end;gap:20px;border-bottom:1px solid #273247;padding-bottom:22px}h1{font-size:clamp(32px,5vw,60px);letter-spacing:-.06em;margin:6px 0}h2{font-size:18px;margin:0 0 16px}.eyebrow{color:#4de0bb;text-transform:uppercase;letter-spacing:.2em;font-size:11px;font-weight:800}.muted{color:#98a6bd}header p{margin:0}.badge{background:#173f3c;color:#7df8d6;border:1px solid #2b7b70;padding:10px 14px;border-radius:999px;font-size:12px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:24px 0}.metric,.panel{background:#111b2e;border:1px solid #25334a;border-radius:18px;padding:22px}.metric strong{font-size:30px;display:block;margin-top:10px}.metric span{color:#9dadc4;font-size:13px}.accent{color:#4de0bb}.warn{color:#ffb46a}.layout{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(320px,1fr);gap:16px}.controls{display:flex;gap:10px;margin-bottom:16px}input,select{background:#0b1425;color:#eef4fa;border:1px solid #33445e;border-radius:10px;padding:12px;font:inherit}input{flex:1;min-width:0}.list{height:550px;overflow:auto}.item{width:100%;display:grid;grid-template-columns:1.2fr 1fr 1fr .7fr;gap:10px;text-align:left;align-items:center;background:transparent;color:#e7edf5;border:0;border-bottom:1px solid #273247;padding:15px 8px;cursor:pointer;font:inherit}.item:hover,.item.active{background:#1b2b40}.pill{padding:6px 9px;border-radius:8px;font-size:12px;font-weight:700;width:max-content}.pill.yes{background:#4a292c;color:#ff9d9d}.pill.no{background:#1d3d39;color:#8ce9c8}.bar{height:7px;background:#2c3c50;border-radius:8px;overflow:hidden;margin-top:7px}.bar i{display:block;height:100%;background:linear-gradient(90deg,#4de0bb,#ffb46a);border-radius:8px}#details{min-height:250px}.detailid{font-size:30px;font-weight:800;letter-spacing:-.04em}.facts{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:20px 0}.fact{background:#0b1425;border-radius:10px;padding:12px}.fact small{color:#9dadc4;display:block;margin-bottom:5px}.signals{padding-left:20px;line-height:1.9;color:#b8ffe8}.foot{font-size:12px;color:#93a2b8;line-height:1.5;margin-top:20px}@media(max-width:850px){body{padding:16px}.metrics{grid-template-columns:repeat(2,1fr)}.layout{grid-template-columns:1fr}.item{grid-template-columns:1fr 1fr .7fr}.item .type{display:none}}
</style></head><body>
<header><div><div class="eyebrow">Supernova / Hackathon 2026</div><h1>Fraud Radar<span class="accent">.</span></h1><p class="muted">A live investigation desk for 2,000 hidden-label transactions.</p></div><div class="badge">OFFLINE DEMO · NO SERVER</div></header>
<section class="metrics"><div class="metric"><span>Transactions screened</span><strong id="total"></strong></div><div class="metric"><span>Flagged for review</span><strong class="warn" id="flagged"></strong></div><div class="metric"><span>Decision threshold</span><strong id="cutoff"></strong></div><div class="metric"><span>Validation F1</span><strong class="accent" id="f1"></strong></div></section>
<div class="layout"><section class="panel"><h2>Transaction queue</h2><div class="controls"><input id="search" placeholder="Search transaction ID"><select id="filter"><option value="all">All transactions</option><option value="flagged">Flagged only</option><option value="clear">Not flagged</option></select></div><div class="list" id="list"></div></section><aside class="panel"><h2>Investigation card</h2><div id="details"></div></aside></div>
<p class="foot">Risk scores come from the selected logistic regression model. “Signals” show the largest positive feature contributions for this model; they are associations, not proof of fraud. Hidden test labels are unavailable. The CSV submission remains the official competition output.</p>
<script>
const rows=__ROWS__, threshold=__THRESHOLD__, f1=__F1__;
document.getElementById('total').textContent=rows.length.toLocaleString();document.getElementById('flagged').textContent=rows.filter(r=>r.flagged).length;document.getElementById('cutoff').textContent=(threshold*100).toFixed(0)+'%';document.getElementById('f1').textContent=f1.toFixed(4);
let selected=rows.slice().sort((a,b)=>b.risk-a.risk)[0];
function detail(r){selected=r;document.getElementById('details').innerHTML=`<div class="detailid">${r.id}</div><p class="muted">${r.flagged?'Flagged for review':'Below review threshold'}</p><div class="bar"><i style="width:${r.risk*100}%"></i></div><p><strong>${(r.risk*100).toFixed(1)}% risk score</strong></p><div class="facts"><div class="fact"><small>Amount</small>${r.amount.toFixed(2)}</div><div class="fact"><small>Type</small>${r.type}</div><div class="fact"><small>Device</small>${r.device}</div><div class="fact"><small>Transaction hour</small>${r.hour}:00</div><div class="fact"><small>New device</small>${r.newDevice?'Yes':'No'}</div><div class="fact"><small>Failed attempts</small>${r.failed}</div></div><h2>Top risk signals</h2><ol class="signals">${r.signals.map(s=>`<li>${s}</li>`).join('')}</ol>`;render()}
function render(){let query=document.getElementById('search').value.trim().toLowerCase(), filter=document.getElementById('filter').value;let found=rows.filter(r=>r.id.toLowerCase().includes(query)&&(filter==='all'||(filter==='flagged')===r.flagged)).sort((a,b)=>b.risk-a.risk);document.getElementById('list').innerHTML=found.slice(0,200).map(r=>`<button class="item ${selected&&selected.id===r.id?'active':''}" data-id="${r.id}"><strong>${r.id}</strong><span class="type muted">${r.type}</span><span class="pill ${r.flagged?'yes':'no'}">${r.flagged?'FLAGGED':'CLEAR'}</span><span>${(r.risk*100).toFixed(1)}%<div class="bar"><i style="width:${r.risk*100}%"></i></div></span></button>`).join('')||'<p class="muted">No transactions found.</p>';document.querySelectorAll('.item').forEach(b=>b.onclick=()=>detail(rows.find(r=>r.id===b.dataset.id)))}
document.getElementById('search').oninput=render;document.getElementById('filter').onchange=render;detail(selected);
</script></body></html>'''
html = html.replace("__ROWS__", payload).replace("__THRESHOLD__", str(threshold)).replace("__F1__", str(report["validation"][name]["f1"]))
(ROOT / "fraud_radar.html").write_text(html)
print(f"Wrote fraud_radar.html with {len(rows)} transactions and {sum(r['flagged'] for r in rows)} flags")
