import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Chip, CircularProgress, IconButton, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { getAddiction } from '../api/addiction.js';
import { getWork, partLabel } from '../api/work.js';
import { toNumber, toText } from '../core/text.js';
import { COMPANY, forecast as companyForecast, newTrack, nextBoundary, observe as observeWork } from '../addiction/company.js';
import { getSetting, setSetting, defaultOf } from '../core/settings.js';
import {
  advice, apFromPct, effectiveTarget, learnDrop, level, MODEL, pctFromAp, pushReading, rehabPlan, waitPlan, workTargetPct,
} from '../addiction/model.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import { panelSx } from './layout.js';

const REFRESH_MS = 60 * 1000;
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n)).toLocaleString();
const pct1 = (n) => (n == null ? '—' : `${(Math.round(n * 10) / 10).toFixed(1)}%`);

function clock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${String(m).padStart(2, '0')}m`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

const SEVERITY = { ok: 'success', wait: 'info', rehab: 'warning', unknown: 'info' };
const LEVEL_COLOR = { ok: 'success', warn: 'warning', danger: 'error', critical: 'error', unknown: 'default' };

/** A small line chart of the penalty over the readings this browser has kept. */
function Sparkline({ history }) {
  if (history.length < 2) return <Typography variant="caption" color="text.secondary">The chart appears after a couple of readings.</Typography>;
  const w = 300;
  const h = 56;
  const xs = history.map((r) => r.t);
  const ys = history.map((r) => r.pct);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [lo, hi] = [Math.min(...ys, 0), Math.max(...ys) || 1];
  const px = (t) => 4 + ((t - x0) / (x1 - x0 || 1)) * (w - 8);
  const py = (v) => h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8);
  const points = history.map((r) => `${px(r.t).toFixed(1)},${py(r.pct).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={`Addiction penalty over the last ${history.length} readings, from ${pct1(ys[0])} to ${pct1(ys[ys.length - 1])}`}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {history.map((r) => <circle key={r.t} cx={px(r.t)} cy={py(r.pct)} r="2" fill="currentColor"><title>{`${pct1(r.pct)} at ${new Date(r.t * 1000).toLocaleString()}`}</title></circle>)}
    </svg>
  );
}

const DRUG_LABEL = { lsd: 'LSD', pcp: 'PCP' };
const drugLabel = (d) => DRUG_LABEL[d] ?? d.charAt(0).toUpperCase() + d.slice(1);
const signed = (n) => (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(n).toLocaleString();

/**
 * Work performance: how addiction (and everything else) adds up to your effectiveness at work, and what the addiction
 * part should be at the next company update. The parts are listed as Torn sends them.
 */
function WorkCard({ work, cf, now }) {
  const raw = work?.employee;
  // Check again at draw time: a record that was saved by an older version, or that has an odd shape, must never reach the
  // screen as an object (that makes React throw, and the widget vanishes).
  const e = raw ? {
    position: toText(raw.position),
    days: toNumber(raw.days),
    total: toNumber(raw.total),
    effectiveness: Object.fromEntries(Object.entries(raw.effectiveness ?? {}).map(([k, v]) => [k, toNumber(v)]).filter(([, v]) => v !== null)),
  } : null;
  const untilUpdate = nextBoundary(now) - now; // the company update is at 16:00 TCT every day
  return (
    <Paper variant="outlined" sx={{ p: 1.25 }}>
      <Typography variant="subtitle2" gutterBottom>Work performance</Typography>
      {!work && <Typography variant="body2" color="text.secondary">Loading your company record…</Typography>}
      {work && !e && (
        <Typography variant="body2" color="text.secondary">
          {work.reason === 'denied' ? 'Your key cannot read your company (it needs Limited access).'
            : work.reason === 'none' ? 'No company record found for you. You may not work in a company, or your key may not see it.'
              : `Your company record could not be read${toText(work.message) ? ` (${toText(work.message)})` : ''}.`}
        </Typography>
      )}
      {e && (
        <>
          <Typography variant="body2">
            {e.position ?? 'Employee'}{e.days != null ? `, ${e.days} days in the company` : ''}.
            {e.total != null && <> Effectiveness <b>{e.total}</b>.</>}
          </Typography>
          {Object.keys(e.effectiveness).length > 0 && (
            <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ my: 0.75 }}>
              {Object.entries(e.effectiveness).filter(([k]) => k !== 'total').map(([k, v]) => (
                <Chip key={k} size="small" variant={k === 'addiction' ? 'filled' : 'outlined'} color={k === 'addiction' && v < 0 ? 'warning' : 'default'} label={`${partLabel(k)} ${signed(v)}`} />
              ))}
            </Stack>
          )}
          <Typography variant="body2" color="text.secondary">
            The company figures refresh once a day, at 16:00 TCT (in {clock(untilUpdate)}).
            {' '}Addiction costs you about one point for every {COMPANY.apPerPoint} addiction points.
          </Typography>
          {cf ? (
            <Alert severity={cf.predicted < cf.official ? 'warning' : 'success'} icon={false} sx={{ mt: 1 }}>
              At the next update your addiction penalty should be about <b>{cf.approx ? '≈ ' : ''}{cf.predicted}</b> (now {cf.official}).
              <Typography variant="caption" display="block">
                Since then: {Object.keys(cf.drugs).length
                  ? Object.entries(cf.drugs).map(([d, n]) => `${n} ${drugLabel(d)}`).join(', ') + ` (+${Math.round(cf.ap)} points)`
                  : 'no drugs seen'}
                {cf.rehabs ? `, ${cf.rehabs} rehab (-${Math.round(cf.rehabAP)})` : ''}, and the daily decay (-{cf.decayAP}).
                {cf.approx ? ' Approximate: it only counts drugs taken while this was watching, or some could not be placed either side of an update.' : ''}
              </Typography>
            </Alert>
          ) : (
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
              The forecast starts once an official figure has been seen after a company update.
            </Typography>
          )}
        </>
      )}
    </Paper>
  );
}

/** A number setting with a ↺ that appears only when it differs from its default. */
function NumberSetting({ label, value, name, onChange, help, step = 1 }) {
  const def = defaultOf(name);
  return (
    <TextField
      size="small" type="number" label={label} value={value} helperText={help} sx={{ width: 170 }}
      inputProps={{ min: 0, step }}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      InputProps={Number(value) !== Number(def) ? { endAdornment: (
        <InputAdornment position="end">
          <IconButton size="small" edge="end" title={`Reset to ${def.toLocaleString()}`} aria-label={`Reset ${label}`} onClick={() => onChange(def)}>↺</IconButton>
        </InputAdornment>
      ) } : undefined}
    />
  );
}

export default function AddictionPanel({ onKeySaved }) {
  const apiKey = getSetting('api_key');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [fetchedAt, setFetchedAt] = useState(null);
  const [history, setHistory] = useState(() => getSetting('addiction_history'));
  const [learned, setLearned] = useState(() => getSetting('addiction_learned_drop'));
  const [target, setTarget] = useState(() => Number(getSetting('addiction_target')));
  const [workTarget, setWorkTarget] = useState(() => Number(getSetting('addiction_work_target')) || 0);
  const [cost, setCost] = useState(() => Number(getSetting('rehab_cost_each')));
  const [sent, setSent] = useState(false); // the plan's rehab box was filled from here
  const [work, setWork] = useState(null); // your company record, or why there is none
  const [track, setTrack] = useState(() => getSetting('work_track') ?? newTrack());

  const load = useCallback(async () => {
    if (!getSetting('api_key')) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getAddiction(getSetting('api_key'));
      setData(res);
      setFetchedAt(res.fetchedAt ?? Date.now());
      if (res.pct != null) {
        const reading = { t: Math.floor(Date.now() / 1000), pct: res.pct, rehabs: res.rehabs };
        const prev = getSetting('addiction_history');
        const next = pushReading(prev, reading);
        const nextLearned = learnDrop(prev[prev.length - 1], reading, getSetting('addiction_learned_drop'));
        setHistory(next);
        setSetting('addiction_history', next);
        if (nextLearned !== getSetting('addiction_learned_drop')) {
          setLearned(nextLearned);
          setSetting('addiction_learned_drop', nextLearned);
        }
        // The route planner reads this to suggest a rehab cost.
        setSetting('addiction_snapshot', { pct: res.pct, rehabs: res.rehabs, at: reading.t });
      }
      // Work performance: your company record, then the forecast tracker, which wants this reading's drug counts too.
      try {
        const w = await getWork(getSetting('api_key'));
        setWork(w);
        const points = w.employee?.effectiveness?.addiction;
        const nowMs = Date.now();
        const next = observeWork(
          getSetting('work_track') ?? newTrack(),
          { t: nowMs, counts: res.counts, rehabs: res.rehabs },
          points == null ? null : { points, at: nowMs },
          Number(getSetting('rehab_cost_each')),
        );
        setTrack(next);
        setSetting('work_track', next);
      } catch (err) {
        setWork({ employee: null, reason: 'error', message: err.message });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const pct = data?.pct ?? null;
  const rehabsDone = data?.rehabs ?? 0;
  const workPoints = work?.employee?.effectiveness?.addiction ?? null;
  const workPct = workTargetPct(workTarget, pct, workPoints);
  const goal = effectiveTarget(target, workPct); // the % the plans below aim for
  const rehab = useMemo(() => rehabPlan({ pct, rehabsDone, targetPct: goal, cost, learnedDrop: learned }), [pct, rehabsDone, goal, cost, learned]);
  const wait = useMemo(() => (pct == null ? null : waitPlan({ pct, targetPct: goal, nowMs: now })), [pct, goal, now]);
  const adv = advice({ pct, targetPct: goal, wait: wait ?? { decays: 0 }, rehab });
  const band = level(pct);
  const sinceFetch = fetchedAt ? Math.max(0, (now - fetchedAt) / 1000) : 0;
  const cf = useMemo(() => companyForecast(track, now), [track, now]);
  const decayDropPct = pct == null ? null : pct - pctFromAp(apFromPct(pct) - MODEL.naturalDecayPerDay);

  function saveTarget(v) {
    setTarget(v);
    setSetting('addiction_target', v);
  }
  function saveWorkTarget(v) {
    setWorkTarget(v);
    setSetting('addiction_work_target', v);
  }
  function saveCost(v) {
    setCost(v);
    setSetting('rehab_cost_each', v);
  }
  function sendToPlan() {
    setSetting('plan_rehab', true);
    setSetting('plan_rehab_cost', rehab.totalCost);
    setSent(true);
  }

  return (
    <Paper elevation={3} sx={panelSx}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">Addiction</Typography>
        <Button size="small" onClick={load} disabled={loading}>{loading ? <CircularProgress size={16} /> : 'Refresh'}</Button>
      </Stack>

      {!apiKey && <ApiKeyPrompt onSaved={onKeySaved} />}
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

      {apiKey && data && (
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Typography variant="h3" component="div" sx={{ lineHeight: 1 }}>{pct == null ? '—' : pct1(pct)}</Typography>
            <Stack>
              <Chip size="small" color={LEVEL_COLOR[band]} label={{ ok: 'Fine', warn: 'Watch it', danger: 'High', critical: 'Critical', unknown: 'No reading' }[band]} />
              {pct != null && <Typography variant="caption" color="text.secondary">about {Math.round(apFromPct(pct))} addiction points</Typography>}
            </Stack>
          </Stack>
          {pct == null && (
            <Alert severity="info">No addiction penalty is showing on your status icons right now. If you have none, that is the answer; if you do, Torn's wording may differ from what this reads.</Alert>
          )}

          <Sparkline history={history} />

          <Alert severity={SEVERITY[adv.kind]}>{adv.text}</Alert>

          <Paper variant="outlined" sx={{ p: 1.25 }}>
            <Typography variant="subtitle2" gutterBottom>Rehab</Typography>
            <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.5} sx={{ mb: 1 }}>
              <NumberSetting label="Target (%)" name="addiction_target" value={target} onChange={saveTarget} step={0.5} help="Get down to this" />
              <NumberSetting label="Work penalty target (pts)" name="addiction_work_target" value={workTarget} onChange={saveWorkTarget} step={0.5} help="0 = off" />
              <NumberSetting label="Cost per rehab" name="rehab_cost_each" value={cost} onChange={saveCost} step={50000} help="What you spend each time" />
            </Stack>
            {workTarget > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                {workPct == null
                  ? 'Your working-stat penalty could not be read yet, so only the % target is used.'
                  : <>Working-stat penalty now {Math.round(Math.abs(workPoints) * 10) / 10} pts; {workTarget} pts is about <b>{pct1(workPct)}</b> addiction{workPct < target ? ', so that is what the plan aims for' : `, higher than your ${target}% target, which is used instead`}.</>}
              </Typography>
            )}
            <Typography variant="body2">
              Rehabs done: <b>{data.rehabs ?? '—'}</b>
              {rehab.firstDrop != null && <> · next one should take off about <b>{pct1(rehab.firstDrop)}</b></>}
            </Typography>
            <Typography variant="body2">
              {rehab.rehabsNeeded === 0
                ? 'No rehab needed to reach your target.'
                : <>To reach {pct1(goal)}: about <b>{rehab.rehabsNeeded}</b> {rehab.rehabsNeeded === 1 ? 'rehab' : 'rehabs'}, <b>{money(rehab.totalCost)}</b> in all.</>}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
              {learned != null
                ? <Chip size="small" variant="outlined" label={`Learned drop ${learned} pts per rehab`} onDelete={() => { setLearned(null); setSetting('addiction_learned_drop', null); }} title="Learned from your own rehabs; remove to use the formula instead" />
                : <Typography variant="caption" color="text.secondary">Uses a formula until it sees one of your rehabs, then learns the real drop.</Typography>}
            </Stack>
            {rehab.rehabsNeeded > 0 && (
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                <Button size="small" variant="outlined" onClick={sendToPlan}>Use in the flight plan</Button>
                {sent && <Typography variant="caption" color="text.secondary">The Plan tab's rehab box is ticked with {money(rehab.totalCost)}.</Typography>}
              </Stack>
            )}
          </Paper>

          {wait && (
            <Paper variant="outlined" sx={{ p: 1.25 }}>
              <Typography variant="subtitle2" gutterBottom>Natural decay</Typography>
              <Typography variant="body2">
                {wait.decayActive ? 'The daily decay window is open now (03:30 to 03:35 TCT).' : <>Next decay in <b>{clock(wait.nextDecayMs)}</b> (03:30 TCT).</>}
                {' '}Each takes off about {MODEL.naturalDecayPerDay} points{decayDropPct != null ? `, roughly ${pct1(decayDropPct)} at your level` : ''}.
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {wait.decays === 0 ? 'You are already at your target.' : `Waiting alone: ${wait.decays} ${wait.decays === 1 ? 'decay' : 'decays'}, about ${clock(wait.waitMs)} to reach ${pct1(goal)}.`}
              </Typography>
            </Paper>
          )}

          <WorkCard work={work} cf={cf} now={now} />

          <Paper variant="outlined" sx={{ p: 1.25 }}>
            <Typography variant="subtitle2" gutterBottom>Cooldowns</Typography>
            {data.cooldowns ? (
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                {[['Drug', 'drug'], ['Booster', 'booster'], ['Medical', 'medical']].map(([label, k]) => {
                  const left = data.cooldowns[k] == null ? null : Math.max(0, data.cooldowns[k] - sinceFetch);
                  return <Chip key={k} size="small" color={left > 0 ? 'warning' : 'success'} variant={left > 0 ? 'filled' : 'outlined'} label={`${label}: ${left == null ? '—' : left > 0 ? clock(left * 1000) : 'ready'}`} />;
                })}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {data.cooldownsDenied ? 'Your key cannot read cooldowns (it needs Limited access).' : 'Cooldowns could not be read.'}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
              Xanax taken: {data.xanax ?? '—'} · overdoses: {data.overdoses ?? '—'} · drugs used: {data.total ?? '—'}
            </Typography>
          </Paper>

          <Typography variant="caption" color="text.secondary">
            These are estimates. The penalty comes from your status icons; the rehab and decay figures use community
            numbers (a log curve, 20 points of natural decay a day, a rehab cost per point) that Torn does not publish, so
            treat them as a guide and let the learned drop correct them. Readings refresh every minute while this tab is open.
          </Typography>
        </Stack>
      )}
    </Paper>
  );
}
