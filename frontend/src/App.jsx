import { useEffect, useState } from 'react';

const percent = value => `${(value * 100).toFixed(1)}%`;
async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const fields = [
  { label: 'Amount', name: 'amount', value: 1200, step: '0.01' },
  { label: 'Average amount', name: 'average_transaction_amount', value: 300, step: '0.01' },
  { label: 'Transaction hour', name: 'transaction_hour', value: 2, max: 23 },
  { label: 'Type', name: 'transaction_type', options: ['UPI', 'Card', 'NetBanking', 'Wallet'] },
  { label: 'Device', name: 'device_type', options: ['Android', 'iOS', 'Windows', 'Mac', 'Other'] },
  { label: 'New device', name: 'new_device', options: [['1', 'Yes'], ['0', 'No']] },
  { label: 'Failed attempts', name: 'failed_attempts', value: 2 },
  { label: 'Location risk (0-100)', name: 'location_risk', value: 80, max: 100 },
  { label: 'Merchant risk (0-100)', name: 'merchant_risk', value: 75, max: 100 },
  { label: 'Account age (days)', name: 'account_age_days', value: 120 },
  { label: 'Previous transactions', name: 'previous_transactions', value: 30 },
  { label: 'Transactions last hour', name: 'transactions_last_1h', value: 4 },
  { label: 'International', name: 'international_transaction', options: [['0', 'No'], ['1', 'Yes']] },
];

const batchColumns = ['transaction_id', ...fields.map(field => field.name)];
function downloadCsv(filename, rows) {
  const content = rows.map(row => row.map(cell => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n') + '\n';
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function BatchPage() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [details, setDetails] = useState([]);
  const [busy, setBusy] = useState(false);
  async function upload(event) {
    event.preventDefault(); if (!file) return;
    setBusy(true); setError(''); setDetails([]); setResult(null);
    try {
      const response = await fetch('/api/batch', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: file });
      const data = await response.json();
      if (!response.ok) { setDetails(data.details || []); throw new Error(data.error || 'Upload failed.'); }
      setResult(data);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="batch-page"><a className="back-link" href="/">Back to transaction dashboard</a>
    <header><div><div className="eyebrow">SATARK / BATCH REVIEW</div><h1>Bring your own<br /><em>transactions.</em></h1><p>Upload a CSV to screen transactions together. Fix errors before any predictions are made.</p></div></header>
    <section className="card"><div className="eyebrow">01 / UPLOAD</div><h2>Check a CSV file</h2><p>Use the same columns as test.csv, including transaction_id. Up to 10,000 rows and 2 MB. Blank device type, location risk, merchant risk and average amount are allowed.</p>
      <form onSubmit={upload} className="batch-form"><label htmlFor="batch-file">Choose a CSV file</label><input id="batch-file" type="file" accept=".csv,text/csv" onChange={event => { setFile(event.target.files?.[0] || null); setResult(null); setError(''); setDetails([]); }} required /><button type="submit" disabled={!file || busy}>{busy ? 'Checking and scoring...' : 'Check and score file'}</button></form>
      <button type="button" className="text-button" onClick={() => downloadCsv('fraud_radar_template.csv', [batchColumns, ['EXAMPLE001', ...fields.map(field => field.options ? (Array.isArray(field.options[0]) ? field.options[0][0] : field.options[0]) : field.value)]])}>Download CSV template</button>
      {error && <div className="upload-error" role="alert"><strong>{error}</strong>{details.length > 0 && <ul>{details.map((detail, index) => <li key={index}>{detail}</li>)}</ul>}</div>}
      {result && <div className="upload-success" role="status"><h2>File ready</h2><p>{result.total} transactions screened · {result.flagged} flagged for review</p><button type="button" onClick={() => downloadCsv('fraud_radar_predictions.csv', [['transaction_id','fraud','risk'], ...result.predictions.map(row => [row.transaction_id,row.fraud,row.risk])])}>Download predictions CSV</button><div className="batch-preview"><table><thead><tr><th>Transaction ID</th><th>Decision</th><th>Risk</th></tr></thead><tbody>{result.predictions.slice(0, 10).map(row => <tr key={row.transaction_id}><td>{row.transaction_id}</td><td>{row.fraud ? 'Flagged' : 'Clear'}</td><td>{percent(row.risk)}</td></tr>)}</tbody></table></div></div>}
    </section><p className="batch-note">Files are processed by the local Python server in memory. The upload does not change the official hackathon submission.</p>
  </main>;
}

function Policy({ type }) {
  const privacy = type === 'privacy';
  return <main className="legal">
    <a href="/">Back to Fraud Radar</a><div className="eyebrow">LOCAL DEMO</div>
    <h1>{privacy ? 'Privacy' : 'Terms of use'}</h1>
    {privacy ? <>
      <p>Fraud Radar runs locally at 127.0.0.1. The browser sends searches and live predictor inputs to the Python server on the same computer. The app does not send them to an external service.</p>
      <h2>Storage</h2><p>The supplied CSV files remain in the project folder. Live predictor inputs and batch uploads are scored in memory and are not added to the CSV files. Case review status, reviewer name, notes, and change history are stored locally in .data/reviews.sqlite3. The local server may print request paths in the terminal while it runs.</p>
      <h2>Scope</h2><p>This statement describes the local hackathon app. If it is deployed publicly, review the hosting and privacy practices before using real transaction data.</p>
      <p><a href="/terms">Read terms of use</a></p>
    </> : <>
      <p>Fraud Radar is a hackathon prototype for exploring a supplied transaction dataset. Its scores are estimates for demonstration and competition use. Do not use them as the sole basis for real financial decisions.</p>
      <h2>Data and availability</h2><p>The app runs on your computer and reads the project CSV files. It has no user accounts, uptime guarantee, or transaction monitoring service. The organizer's hidden labels and evaluation remain outside this app.</p>
      <h2>Responsibility</h2><p>Review model flags with human judgment. Feature explanations describe model associations and do not establish that a transaction is fraudulent.</p>
      <p><a href="/privacy">Read privacy information</a></p>
    </>}
  </main>;
}

function Metric({ label, value, note, loading }) {
  return <div className="metric"><span>{label}</span><strong className={loading ? 'loading' : ''}>{loading ? 'Loading' : value}</strong><small>{note}</small></div>;
}

const SCENARIO_PRESETS = [
  {
    id: 'suspicious',
    label: 'High-risk 2 AM transfer',
    tag: 'Likely Fraud',
    values: {
      amount: 3200,
      average_transaction_amount: 240,
      transaction_hour: 2,
      transaction_type: 'NetBanking',
      device_type: 'Windows',
      new_device: '1',
      failed_attempts: 3,
      location_risk: 88,
      merchant_risk: 82,
      account_age_days: 45,
      previous_transactions: 12,
      transactions_last_1h: 5,
      international_transaction: '1',
    },
  },
  {
    id: 'borderline',
    label: 'Velocity spike (borderline)',
    tag: 'Borderline',
    values: {
      amount: 950,
      average_transaction_amount: 320,
      transaction_hour: 19,
      transaction_type: 'Card',
      device_type: 'Android',
      new_device: '1',
      failed_attempts: 1,
      location_risk: 58,
      merchant_risk: 62,
      account_age_days: 410,
      previous_transactions: 85,
      transactions_last_1h: 4,
      international_transaction: '0',
    },
  },
  {
    id: 'safe',
    label: 'Routine morning UPI',
    tag: 'Likely Clear',
    values: {
      amount: 145,
      average_transaction_amount: 210,
      transaction_hour: 10,
      transaction_type: 'UPI',
      device_type: 'Android',
      new_device: '0',
      failed_attempts: 0,
      location_risk: 14,
      merchant_risk: 18,
      account_age_days: 1420,
      previous_transactions: 340,
      transactions_last_1h: 1,
      international_transaction: '0',
    },
  },
];

function RiskGauge({ risk, cutoff }) {
  const clamped = Math.max(0, Math.min(1, risk));
  const cutoffFrac = Math.max(0, Math.min(1, cutoff / 100));
  const radius = 84;
  const cx = 110;
  const cy = 108;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);
  const cutoffAngle = Math.PI * (1 - cutoffFrac);
  const needleX1 = cx + (radius - 12) * Math.cos(cutoffAngle);
  const needleY1 = cy - (radius - 12) * Math.sin(cutoffAngle);
  const needleX2 = cx + (radius + 10) * Math.cos(cutoffAngle);
  const needleY2 = cy - (radius + 10) * Math.sin(cutoffAngle);
  const isFlagged = clamped >= cutoffFrac;

  return (
    <div className="risk-gauge-card">
      <svg viewBox="0 0 220 132" className="risk-gauge-svg" role="img" aria-label={`Estimated risk ${percent(clamped)} against ${cutoff}% cutoff`}>
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="var(--line)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke={isFlagged ? 'var(--alert)' : 'var(--accent)'}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.45s ease, stroke 0.25s ease' }}
        />
        <line
          x1={needleX1}
          y1={needleY1}
          x2={needleX2}
          y2={needleY2}
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <text x={cx} y={cy - 18} textAnchor="middle" className="gauge-value">
          {percent(clamped)}
        </text>
        <text x={cx} y={cy + 2} textAnchor="middle" className="gauge-sub">
          FRAUD PROBABILITY
        </text>
        <text x={cx - radius} y={cy + 20} textAnchor="middle" className="gauge-bound">0%</text>
        <text x={cx + radius} y={cy + 20} textAnchor="middle" className="gauge-bound">100%</text>
      </svg>
      <div className={`gauge-verdict ${isFlagged ? 'flagged' : 'cleared'}`}>
        {isFlagged ? 'Flagged at demo cutoff' : 'Cleared at demo cutoff'}
      </div>
    </div>
  );
}

function ModelCharts({ result, previous, cutoff }) {
  const [hoverScore, setHoverScore] = useState(null);
  const extent = Math.max(8, Math.abs(result.log_odds) + 1);
  const x = score => 54 + (score + extent) / (2 * extent) * 500;
  const y = probability => 230 - probability * 180;
  const cutoffProb = cutoff / 100;
  const cutoffLogOdds = Math.log(cutoffProb / (1 - cutoffProb));
  const path = Array.from({ length: 101 }, (_, index) => {
    const score = -extent + index * 2 * extent / 100;
    return `${index ? 'L' : 'M'}${x(score)},${y(1 / (1 + Math.exp(-score)))}`;
  }).join(' ');

  const clampedCutoffX = Math.max(54, Math.min(554, x(cutoffLogOdds)));
  const activeScore = hoverScore !== null ? hoverScore : result.log_odds;
  const activeProb = 1 / (1 + Math.exp(-activeScore));

  return <div className="model-charts">
    <figure>
      <figcaption>
        <h2>From score to probability</h2>
        <p>Move across the S-curve to inspect how log-odds map to fraud probability. The shaded region marks scores flagged at your {cutoff}% demo cutoff.</p>
      </figcaption>
      <svg
        viewBox="0 0 610 285"
        role="img"
        aria-label={`Logistic curve: model score ${result.log_odds.toFixed(2)} gives ${percent(result.risk)} risk. Demo threshold ${cutoff} percent.`}
        onMouseMove={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * 610;
          if (relX >= 54 && relX <= 554) {
            const score = ((relX - 54) / 500) * (2 * extent) - extent;
            setHoverScore(score);
          } else {
            setHoverScore(null);
          }
        }}
        onMouseLeave={() => setHoverScore(null)}
        className="interactive-svg"
      >
        <rect
          x={clampedCutoffX}
          y="50"
          width={Math.max(0, 554 - clampedCutoffX)}
          height="180"
          fill="var(--alert)"
          opacity="0.08"
        />
        <line x1="54" x2="554" y1="230" y2="230" className="chart-axis" />
        <line x1="54" x2="54" y1="50" y2="230" className="chart-axis" />
        {[0, .5, 1].map(value => (
          <g key={value}>
            <line x1="54" x2="554" y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray="2 4" opacity="0.6" />
            <text x="42" y={y(value) + 4} textAnchor="end">{value * 100}%</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="3" />
        <line x1="54" x2="554" y1={y(cutoffProb)} y2={y(cutoffProb)} stroke="var(--alert)" strokeDasharray="6 4" strokeWidth="1.5" />
        <text x="554" y={y(cutoffProb) - 8} textAnchor="end" fill="var(--alert)">Demo cutoff {cutoff}%</text>
        <line x1={x(result.log_odds)} x2={x(result.log_odds)} y1={y(result.risk)} y2="230" stroke="var(--muted)" strokeDasharray="3 3" />
        <circle cx={x(result.log_odds)} cy={y(result.risk)} r="7" fill="var(--alert)" stroke="var(--panel)" strokeWidth="2" />
        {hoverScore !== null && (
          <g>
            <line x1={x(activeScore)} x2={x(activeScore)} y1="50" y2="230" stroke="var(--ink)" strokeOpacity="0.25" />
            <circle cx={x(activeScore)} cy={y(activeProb)} r="5" fill="var(--ink)" />
            <rect x={Math.min(430, Math.max(60, x(activeScore) - 58))} y="14" width="132" height="28" rx="3" fill="var(--ink)" />
            <text x={Math.min(496, Math.max(126, x(activeScore) + 8))} y="32" textAnchor="middle" style={{ fill: 'var(--panel)', fontSize: '11px' }}>
              {activeScore.toFixed(2)} → {percent(activeProb)}
            </text>
          </g>
        )}
        <text x={x(result.log_odds)} y="250" textAnchor="middle">Score {result.log_odds.toFixed(2)}</text>
        <text x="304" y="274" textAnchor="middle">Weighted model score (log-odds)</text>
      </svg>
    </figure>
    <figure>
      <figcaption>
        <h2>Compare your experiments</h2>
        <p>Switch presets or tweak any input to compare the new probability against your previous run.</p>
      </figcaption>
      <svg viewBox="0 0 610 190" role="img" aria-label={`Current risk ${percent(result.risk)}${previous ? ', previous risk ' + percent(previous.risk) : ', no previous run yet'}`}>
        {[{label:'Previous',risk:previous?.risk},{label:'Current',risk:result.risk}].map((row, index) => (
          <g key={row.label}>
            <text x="15" y={58 + index * 65}>{row.label}</text>
            <rect x="100" y={35 + index * 65} width="380" height="32" rx="2" fill="var(--line)" opacity="0.45" />
            {row.risk != null && (
              <rect
                x="100"
                y={35 + index * 65}
                width={Math.max(2, 380 * row.risk)}
                height="32"
                rx="2"
                fill={index ? (row.risk >= cutoffProb ? 'var(--alert)' : 'var(--accent)') : 'var(--muted)'}
                style={{ transition: 'width 0.35s ease' }}
              />
            )}
            <line x1={100 + 380 * cutoffProb} x2={100 + 380 * cutoffProb} y1="28" y2="145" stroke="var(--alert)" strokeDasharray="4 3" opacity="0.7" />
            <text x="495" y={58 + index * 65}>{row.risk == null ? 'No run yet' : percent(row.risk)}</text>
          </g>
        ))}
        <text x="100" y="168">0%</text>
        <text x={100 + 380 * cutoffProb} y="168" textAnchor="middle" fill="var(--alert)">Cutoff {cutoff}%</text>
        <text x="480" y="168" textAnchor="end">100%</text>
      </svg>
    </figure>
  </div>;
}

function ModelStory({ result, previous }) {
  const [step, setStep] = useState(0);
  const [cutoff, setCutoff] = useState(14.5);
  const [selectedFeature, setSelectedFeature] = useState(null);
  const steps = [
    ['Learn', '8,000 labeled rows · 778 frauds', 'We learn from 8,000 labeled transactions, including 778 fraud cases. Seven model settings were compared using five validation folds repeated with three random splits.'],
    ['Prepare', 'Medians & one-hot encoding', 'Missing numeric values use training medians. Categories such as UPI and Android are encoded as numbers. Preprocessing is learned inside each training fold to prevent leakage.'],
    ['Score', 'Weighted sum → log-odds', 'The selected logistic regression multiplies each prepared feature by a learned weight, adds a starting score, and converts the total into a probability via the S-curve.'],
    ['Decide', '14.5% F1-optimal cutoff', 'The official cutoff is 14.5%, selected to optimize validation F1. A score at or above it is flagged. F1 balances precision and recall on imbalanced fraud data.'],
  ];
  const largest = result ? Math.max(...result.contributions.map(item => Math.abs(item.contribution)), 0.001) : 1;
  const cutoffZone = cutoff < 12 ? 'Aggressive — catches more fraud, raises false alarms' : cutoff <= 25 ? 'Balanced — near the F1-optimal operating zone' : 'Conservative — fewer false alarms, may miss subtle fraud';

  return <section id="model-story" className="model-story">
    <div className="eyebrow">THE THINKING BEHIND THE SCORE</div><h2>Follow the model's journey</h2>
    <div className="journey" role="group" aria-label="Model walkthrough">
      {steps.map(([title, badge], index) => (
        <button type="button" key={title} aria-pressed={step === index} onClick={() => setStep(index)}>
          <small>0{index + 1}</small>
          <strong>{title}</strong>
          <span className="journey-badge">{badge}</span>
        </button>
      ))}
    </div>
    <p className="journey-copy" aria-live="polite">{steps[step][2]}</p>
    {result ? <>
      <div className="score-hero-grid">
        <RiskGauge risk={result.risk} cutoff={cutoff} />
        <div className="score-hero-details">
          <div className="explanation-heading">
            <div>
              <h2>Why this score?</h2>
              <p>Features pull the score left (safer, green) or push it right (riskier, terracotta) from the baseline intercept ({result.intercept.toFixed(3)}).</p>
            </div>
          </div>
          {previous && (
            <p className="comparison">
              Previous run: {percent(previous.risk)} · Change: <strong>{result.risk - previous.risk >= 0 ? '+' : ''}{((result.risk - previous.risk) * 100).toFixed(1)} pp</strong>
            </p>
          )}
          <div className="tug-list">
            {result.contributions.slice(0, 8).map(item => {
              const widthPct = Math.abs(item.contribution) / largest * 100;
              const isRaising = item.contribution >= 0;
              const isSelected = selectedFeature?.feature === item.feature;
              return (
                <button
                  type="button"
                  key={item.feature}
                  className={`tug-row ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedFeature(isSelected ? null : item)}
                >
                  <span className="tug-name">{item.feature}</span>
                  <div className="tug-track">
                    <div className="tug-half left">
                      {!isRaising && <i className="lowering" style={{ width: `${widthPct}%` }} />}
                    </div>
                    <span className="tug-axis" />
                    <div className="tug-half right">
                      {isRaising && <i className="raising" style={{ width: `${widthPct}%` }} />}
                    </div>
                  </div>
                  <strong className={isRaising ? 'val-up' : 'val-down'}>
                    {isRaising ? '+' : ''}{item.contribution.toFixed(3)}
                  </strong>
                </button>
              );
            })}
          </div>
          {selectedFeature && (
            <div className="feature-callout" role="status">
              <strong>{selectedFeature.feature}</strong> shifted the log-odds by{' '}
              <strong>{selectedFeature.contribution >= 0 ? '+' : ''}{selectedFeature.contribution.toFixed(4)}</strong>{' '}
              ({selectedFeature.contribution >= 0 ? 'increases' : 'decreases'} estimated fraud risk).
            </div>
          )}
          <p className="explain-note">Click any bar above to inspect its exact log-odds impact. Showing top 8 contributors.</p>
        </div>
      </div>

      <ModelCharts result={result} previous={previous} cutoff={cutoff} />

      <div className="threshold-lab">
        <div className="threshold-head">
          <div>
            <h2>Where would you draw the line?</h2>
            <p>Drag the demo cutoff to see how the decision boundary shifts on the curve and gauge above.</p>
          </div>
          <div className="cutoff-pill-group">
            <button type="button" className="cutoff-preset" onClick={() => setCutoff(10)}>10% (High Recall)</button>
            <button type="button" className="cutoff-preset" onClick={() => setCutoff(14.5)}>14.5% (Official F1)</button>
            <button type="button" className="cutoff-preset" onClick={() => setCutoff(40)}>40% (High Precision)</button>
          </div>
        </div>
        <label>
          <span>Demo cutoff: <strong>{cutoff}%</strong> · <em>{cutoffZone}</em></span>
          <input type="range" min="1" max="99" step="0.5" value={cutoff} onChange={event => setCutoff(Number(event.target.value))} />
        </label>
        <p aria-live="polite">
          <strong>{result.risk >= cutoff / 100 ? 'Flagged at this demo cutoff' : 'Below this demo cutoff'}</strong> · Official model cutoff: {percent(result.threshold)}
        </p>
        <small>This slider only changes the demonstration. The submission and backend cutoff stay at {percent(result.threshold)}.</small>
      </div>

      <details>
        <summary>See the exact calculation ({result.contributions.length} prepared features)</summary>
        <p>Starting score {result.intercept.toFixed(4)} + all feature contributions = {result.log_odds.toFixed(4)}.</p>
        <p>Probability = 1 / (1 + exp(−score)) = {percent(result.risk)}.</p>
        <table>
          <thead><tr><th>Prepared feature</th><th>Contribution</th></tr></thead>
          <tbody>{result.contributions.map(item => <tr key={item.feature}><td>{item.feature}</td><td>{item.contribution >= 0 ? '+' : ''}{item.contribution.toFixed(4)}</td></tr>)}</tbody>
        </table>
      </details>
    </> : <p className="empty">Loading initial transaction analysis…</p>}
  </section>;
}

function Predictor({ explain = false }) {
  const [values, setValues] = useState(() => {
    const init = {};
    fields.forEach(f => { init[f.name] = f.options ? (Array.isArray(f.options[0]) ? f.options[0][0] : f.options[0]) : f.value; });
    return explain ? SCENARIO_PRESETS[0].values : init;
  });
  const [activePreset, setActivePreset] = useState(explain ? SCENARIO_PRESETS[0].id : null);
  const [result, setResult] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function runPrediction(payload) {
    setBusy(true);
    setError('');
    try {
      const next = await api('/api/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setPrevious(curr => curr ? result : null);
      setResult(prev => {
        if (prev) setPrevious(prev);
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (explain) runPrediction(values);
  }, []);

  function handleFieldChange(name, value) {
    setActivePreset(null);
    setValues(prev => ({ ...prev, [name]: value }));
  }

  function applyPreset(preset) {
    setActivePreset(preset.id);
    setValues(preset.values);
    runPrediction(preset.values);
  }

  function submit(event) {
    event.preventDefault();
    runPrediction(values);
  }

  return <section id="sandbox" className="card sandbox">
    <div className="section-head">
      <div>
        <div className="eyebrow">03 / EXPLORE</div>
        <h2>Try a transaction</h2>
        <p>{explain ? 'Pick a preset scenario or adjust any input below to watch the model recalculate in real time.' : 'A small change can tell a different story. Explore the model below.'}</p>
      </div>
    </div>
    {explain && (
      <div className="preset-bar" role="group" aria-label="Example transaction scenarios">
        <span>Quick scenarios:</span>
        {SCENARIO_PRESETS.map(preset => (
          <button
            key={preset.id}
            type="button"
            className={`preset-chip ${activePreset === preset.id ? 'active' : ''}`}
            onClick={() => applyPreset(preset)}
            disabled={busy}
          >
            <strong>{preset.label}</strong>
            <small>{preset.tag}</small>
          </button>
        ))}
      </div>
    )}
    <form onSubmit={submit}>
      <div className="form-grid">
        {fields.map(field => (
          <label key={field.name}>
            {field.label}
            {field.options ? (
              <select name={field.name} value={values[field.name]} onChange={e => handleFieldChange(field.name, e.target.value)}>
                {field.options.map(option => {
                  const [value, label] = Array.isArray(option) ? option : [option, option];
                  return <option key={value} value={value}>{label}</option>;
                })}
              </select>
            ) : (
              <input
                name={field.name}
                type="number"
                min="0"
                max={field.max}
                step={field.step || '1'}
                value={values[field.name]}
                onChange={e => handleFieldChange(field.name, e.target.value)}
                required
              />
            )}
          </label>
        ))}
      </div>
      <div className="form-actions">
        <button type="submit" disabled={busy}>{busy ? 'Analyzing...' : 'Analyze transaction'}</button>
        <div role="status" aria-live="polite">
          {error && <span>{error}</span>}
          {result && <><strong>{result.fraud ? 'Flagged for review' : 'Below review threshold'}</strong> · {percent(result.risk)} risk<br /><small>Top signals: {result.signals.join(', ')}</small></>}
        </div>
      </div>
    </form>
    {explain ? <ModelStory result={result} previous={previous} /> : <p className="explainer-link"><a href="/how-it-works">Explore the model visually on the How it works page</a></p>}
  </section>;
}

function ReviewPanel({ transactionId, review, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    const form = new FormData(event.currentTarget);
    try {
      const updated = await api(`/api/reviews/${encodeURIComponent(transactionId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form)) });
      onSaved(updated);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <section className="review-panel"><div className="eyebrow">HUMAN DECISION</div><h2>Review this case</h2>
    <p>Record what you found. The model score remains a separate estimate.</p>
    {review?.current && <p className="review-current">Current review: <strong>{review.current.status.replaceAll('_', ' ')}</strong> by {review.current.reviewer}</p>}
    <form onSubmit={submit} key={transactionId + (review?.current?.updated_at || '')}>
      <label>Status<select name="status" defaultValue={review?.current?.status || 'needs_review'}><option value="needs_review">Needs review</option><option value="confirmed_fraud">Confirmed fraud</option><option value="cleared">Cleared</option></select></label>
      <label>Reviewer<input name="reviewer" maxLength="80" minLength="2" defaultValue={review?.current?.reviewer || ''} placeholder="Your name" required /></label>
      <label>Reason for decision<textarea name="note" minLength="5" maxLength="1000" defaultValue={review?.current?.note || ''} placeholder="Record the evidence you checked" required /></label>
      <button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save review'}</button>
    </form>
    {error && <p role="alert" className="review-error">{error}</p>}
    {review?.history?.length > 0 && <details><summary>Review history ({review.history.length})</summary><ol>{review.history.map((event, index) => <li key={index}><strong>{event.status.replaceAll('_',' ')}</strong> · {event.reviewer}<br /><small>{new Date(event.created_at).toLocaleString()}</small><p>{event.note}</p></li>)}</ol></details>}
  </section>;
}

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [list, setList] = useState({ total: 0, items: [] });
  const [listError, setListError] = useState('');
  const [selected, setSelected] = useState(null);
  useEffect(() => { api('/api/summary').then(setSummary).catch(err => setSummaryError(err.message)); }, []);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api(`/api/transactions?${new URLSearchParams({ q: query, status: filter })}`).then(data => {
        if (current) { setList(data); setListError(''); }
      }).catch(err => { if (current) setListError(err.message); });
    }, 180);
    return () => { current = false; clearTimeout(timer); };
  }, [query, filter]);
  useEffect(() => { if (!selected && list.items.length) openCase(list.items[0].transaction_id); }, [list, selected]);
  async function openCase(id) {
    try { setSelected(await api(`/api/transactions/${encodeURIComponent(id)}`)); }
    catch (err) { setListError(err.message); }
  }
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><span className="local-word" lang="hi">सतर्क</span>FRAUD RADAR<small>SUPERNOVA / TRANSACTION INTELLIGENCE</small></div><nav aria-label="Main navigation"><a href="#overview" className="active">Overview</a><a href="#queue">Investigation queue</a><a href="#sandbox">Live predictor</a><a href="/how-it-works">How it works</a><a href="/batch">Upload CSV</a></nav><div className="side-note"><span className="side-caption" lang="hi">हर लेनदेन पर नज़र</span><br /><span>Thoughtful review.<br />Clearer decisions.</span></div></aside>
    <main id="overview"><header><div><div className="eyebrow">YOUR TRANSACTION REVIEW DESK</div><h1>Every transaction.<br /><em>A closer look.</em></h1><p>Understand the signals behind everyday digital payments.<br />Review with context. Decide with care.</p></div><div className="status"><i /> {summary ? "Model connected" : "Connecting model"}</div></header>
      {summaryError && <p role="alert">Backend unavailable: {summaryError}</p>}
      <section className="metrics" aria-label="Model summary"><Metric label="Transactions screened" value={summary?.total.toLocaleString()} note="Hidden test set" loading={!summary} /><Metric label="Flagged for review" value={summary?.flagged} note="Model decisions" loading={!summary} /><Metric label="Decision threshold" value={summary && percent(summary.threshold)} note="Selected on validation" loading={!summary} /><Metric label="Validation F1" value={summary?.validation_f1.toFixed(4)} note="Repeated stratified folds" loading={!summary} /></section>
      <div className="grid"><section id="queue" className="card"><div className="section-head"><div><div className="eyebrow">01 / REVIEW</div><h2>Transactions to review</h2></div><span className="count">{list.total} results · top 200 shown</span></div>
        <div className="controls"><label className="sr-only" htmlFor="search">Search transaction ID</label><input id="search" type="search" placeholder="Search transaction ID" value={query} onChange={e => setQuery(e.target.value)} /><label className="sr-only" htmlFor="filter">Filter transactions</label><select id="filter" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All transactions</option><option value="flagged">Flagged</option><option value="clear">Clear</option></select></div>
        <div className="queue" aria-live="polite">{listError && <p role="alert">{listError}</p>}{list.items.map(row => <button key={row.transaction_id} className={`case-row ${selected?.transaction_id === row.transaction_id ? 'selected' : ''}`} onClick={() => openCase(row.transaction_id)}><span><strong>{row.transaction_id}</strong><small>{row.amount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</small></span><span className="type">{row.transaction_type}</span><span><span className={`pill ${row.fraud ? 'flag' : 'clear'}`}>{row.fraud ? 'FLAGGED' : 'CLEAR'}</span><div className="riskbar"><i style={{ width: percent(row.risk) }} /></div><small>{percent(row.risk)}</small></span></button>)}{!listError && list.items.length === 0 && <p className="empty">No transactions found.</p>}</div>
      </section><section className="card detail"><div className="eyebrow">02 / UNDERSTAND</div><h2>A closer look</h2>{selected ? <><div className="case-id">{selected.transaction_id}</div><span className={`pill ${selected.fraud ? 'flag' : 'clear'}`}>{selected.fraud ? 'FLAGGED FOR REVIEW' : 'BELOW REVIEW THRESHOLD'}</span><div className="score">{percent(selected.risk)}</div><p>Estimated fraud probability</p><div className="riskbar"><i style={{ width: percent(selected.risk) }} /></div><div className="facts"><div className="fact"><small>Amount</small>{selected.amount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div><div className="fact"><small>Type</small>{selected.transaction_type}</div><div className="fact"><small>Device</small>{selected.device_type || 'Unknown'}</div><div className="fact"><small>Hour</small>{selected.transaction_hour}:00</div></div><h2>Top risk signals</h2><ol className="signals">{selected.signals.map(signal => <li key={signal}>{signal}</li>)}</ol><ReviewPanel transactionId={selected.transaction_id} review={selected.review} onSaved={review => { setSelected(current => ({ ...current, review })); api('/api/summary').then(setSummary); }} /></> : <p className="empty">Select a transaction to inspect its score.</p>}</section></div>
      <Predictor /><footer>Scores estimate risk from the supplied data. Model signals are associations, not proof of fraud. The official submission is predictions.csv. <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></footer>
    </main></div>;
}

export default function App() {
  const path = window.location.pathname;
  if (path === '/batch') return <BatchPage />;
  if (path === '/how-it-works') return <main className="explain-page"><a className="back-link" href="/">Back to transaction dashboard</a><header><div><div className="eyebrow">SATARK / MODEL EXPLORER</div><h1>See how a<br /><em>decision takes shape.</em></h1><p>A visual guide to the actual model. Enter a transaction, inspect the curve, and explore the cutoff.</p></div></header><Predictor explain /><footer>Graphs show the fitted model's calculations and associations. The demo cutoff does not change the official submission. <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></footer></main>;
  if (path === '/terms'  || path === '/privacy') return <Policy type={path.slice(1)} />;
  return <Dashboard />;
}
