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

function ModelCharts({ result, previous, cutoff }) {
  const extent = Math.max(8, Math.abs(result.log_odds) + 1);
  const x = score => 54 + (score + extent) / (2 * extent) * 500;
  const y = probability => 230 - probability * 180;
  const path = Array.from({ length: 101 }, (_, index) => {
    const score = -extent + index * 2 * extent / 100;
    return `${index ? 'L' : 'M'}${x(score)},${y(1 / (1 + Math.exp(-score)))}`;
  }).join(' ');
  return <div className="model-charts">
    <figure><figcaption><h2>From score to probability</h2><p>The curve converts the model's weighted score into a probability.</p></figcaption>
      <svg viewBox="0 0 610 280" role="img" aria-label={`Logistic curve: model score ${result.log_odds.toFixed(2)} gives ${percent(result.risk)} risk. Demo threshold ${cutoff} percent.`}>
        <line x1="54" x2="554" y1="230" y2="230" className="chart-axis" /><line x1="54" x2="54" y1="50" y2="230" className="chart-axis" />
        {[0, .5, 1].map(value => <g key={value}><text x="42" y={y(value) + 4} textAnchor="end">{value * 100}%</text></g>)}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="3" />
        <line x1="54" x2="554" y1={y(cutoff / 100)} y2={y(cutoff / 100)} stroke="var(--alert)" strokeDasharray="6 4" />
        <text x="554" y={y(cutoff / 100) - 8} textAnchor="end">Demo cutoff {cutoff}%</text>
        <line x1={x(result.log_odds)} x2={x(result.log_odds)} y1={y(result.risk)} y2="230" stroke="var(--muted)" />
        <circle cx={x(result.log_odds)} cy={y(result.risk)} r="6" fill="var(--alert)" />
        <text x={x(result.log_odds)} y="250" textAnchor="middle">Score {result.log_odds.toFixed(2)}</text><text x="304" y="273" textAnchor="middle">Weighted model score (log-odds)</text>
      </svg>
    </figure>
    <figure><figcaption><h2>Compare your experiments</h2><p>Change an input and analyze again to compare probabilities.</p></figcaption>
      <svg viewBox="0 0 610 190" role="img" aria-label={`Current risk ${percent(result.risk)}${previous ? ', previous risk ' + percent(previous.risk) : ', no previous run yet'}`}>
        {[{label:'Previous',risk:previous?.risk},{label:'Current',risk:result.risk}].map((row, index) => <g key={row.label}><text x="15" y={58 + index * 65}>{row.label}</text><rect x="100" y={35 + index * 65} width="380" height="32" fill="var(--line)" />{row.risk != null && <rect x="100" y={35 + index * 65} width={380 * row.risk} height="32" fill={index ? 'var(--accent)' : 'var(--muted)'} />}<text x="495" y={58 + index * 65}>{row.risk == null ? 'No run yet' : percent(row.risk)}</text></g>)}
        <text x="100" y="165">0%</text><text x="480" y="165" textAnchor="end">100%</text>
      </svg>
    </figure>
  </div>;
}

function ModelStory({ result, previous }) {
  const [step, setStep] = useState(0);
  const [cutoff, setCutoff] = useState(14.5);
  const steps = [
    ['Learn', 'We learn from 8,000 labeled transactions, including 778 fraud cases. Seven model settings were compared using five validation folds repeated with three random splits.'],
    ['Prepare', 'Missing numeric values use training medians. Categories such as UPI and Android are encoded as numbers. Some candidate models also tried derived spending and time features. The selected model uses the original fields. Preprocessing is learned inside each training fold.'],
    ['Score', 'The selected logistic regression multiplies each prepared feature by a learned weight, adds a starting score, and converts the total into a probability. The contributions below are the actual terms in that calculation.'],
    ['Decide', 'The official cutoff is 14.5%, selected to optimize validation F1. A score at or above it is flagged. F1 balances precision and recall. These validation results were also used to choose the model, so they are not an independent hidden-test score.'],
  ];
  const largest = result ? Math.max(...result.contributions.map(item => Math.abs(item.contribution)), 0.001) : 1;
  return <section id="model-story" className="model-story">
    <div className="eyebrow">THE THINKING BEHIND THE SCORE</div><h2>Follow the model's journey</h2>
    <div className="journey" role="group" aria-label="Model walkthrough">{steps.map(([title], index) => <button type="button" key={title} aria-pressed={step === index} onClick={() => setStep(index)}><small>0{index + 1}</small>{title}</button>)}</div>
    <p className="journey-copy" aria-live="polite">{steps[step][1]}</p>
    {result ? <>
      <ModelCharts result={result} previous={previous} cutoff={cutoff} /><div className="explanation-heading"><div><h2>Why this score?</h2><p>Positive contributions raise the score. Negative contributions lower it.</p></div><strong className="explain-score">{percent(result.risk)}</strong></div>
      {previous && <p className="comparison">Previous run: {percent(previous.risk)}. This run changed by {((result.risk - previous.risk) * 100).toFixed(1)} percentage points.</p>}
      <div className="contribution-list">{result.contributions.slice(0, 8).map(item => <div className="contribution" key={item.feature}><span>{item.feature}</span><div className="contribution-track"><i className={item.contribution >= 0 ? 'raising' : 'lowering'} style={{width: `${Math.abs(item.contribution) / largest * 100}%`}} /></div><strong>{item.contribution >= 0 ? '+' : ''}{item.contribution.toFixed(3)}</strong></div>)}</div>
      <p className="explain-note">Largest eight contributions, measured in log-odds, not percentage points. These describe this fitted model's associations.</p>
      <details><summary>See the exact calculation</summary><p>Starting score {result.intercept.toFixed(4)} + all feature contributions = {result.log_odds.toFixed(4)}.</p><p>Probability = 1 / (1 + exp(−score)) = {percent(result.risk)}.</p><table><thead><tr><th>Prepared feature</th><th>Contribution</th></tr></thead><tbody>{result.contributions.map(item => <tr key={item.feature}><td>{item.feature}</td><td>{item.contribution.toFixed(4)}</td></tr>)}</tbody></table></details>
      <div className="threshold-lab"><h2>Where would you draw the line?</h2><p>A higher cutoff flags fewer transactions; a lower cutoff flags more. Move it to explore this transaction.</p><label>Demo cutoff: {cutoff}%<input type="range" min="1" max="99" step="0.5" value={cutoff} onChange={event => setCutoff(Number(event.target.value))} /></label><p aria-live="polite"><strong>{result.risk >= cutoff / 100 ? 'Flagged at this demo cutoff' : 'Below this demo cutoff'}</strong> · Official model cutoff: {percent(result.threshold)}</p><small>This slider only changes the demonstration. The submission and backend cutoff stay at {percent(result.threshold)}.</small></div>
    </> : <p className="empty">Analyze a transaction above to reveal its actual calculation. Then change an input and analyze again to compare the scores.</p>}
  </section>;
}

function Predictor({ explain = false }) {
  const [result, setResult] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    try { const next = await api('/api/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); setPrevious(result); setResult(next); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section id="sandbox" className="card sandbox">
    <div className="section-head"><div><div className="eyebrow">03 / EXPLORE</div><h2>Try a transaction</h2><p>A small change can tell a different story. Explore the model below.</p></div></div>
    <form onSubmit={submit}><div className="form-grid">{fields.map(field => <label key={field.name}>{field.label}
      {field.options ? <select name={field.name} defaultValue={Array.isArray(field.options[0]) ? field.options[0][0] : field.options[0]}>{field.options.map(option => { const [value, label] = Array.isArray(option) ? option : [option, option]; return <option key={value} value={value}>{label}</option>; })}</select>
        : <input name={field.name} type="number" min="0" max={field.max} step={field.step || '1'} defaultValue={field.value} required />}
    </label>)}</div><div className="form-actions"><button type="submit" disabled={busy}>{busy ? 'Analyzing...' : 'Analyze transaction'}</button>
      <div role="status" aria-live="polite">{error && <span>{error}</span>}{result && <><strong>{result.fraud ? 'Flagged for review' : 'Below review threshold'}</strong> · {percent(result.risk)} risk<br /><small>Top signals: {result.signals.join(', ')}</small></>}</div>
    </div></form>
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
