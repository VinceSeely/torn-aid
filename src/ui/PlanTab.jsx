import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Checkbox, Chip, FormControlLabel, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import { getTravelDiagnostics } from '../api/travelSetup.js';
import { readPageMoney } from '../core/page.js';
import { getSetting, setSetting } from '../core/settings.js';
import { PLANES, roundTripMinutes } from '../data/flights.js';
import { groupTrips, planRoute, sellFee } from '../planner/plan.js';
import { rehabPlan } from '../addiction/model.js';
import { makeForecast } from '../stock/forecast.js';
import { bonusAlreadyCounted, DEFAULT_HOURS, planOverrides } from '../planner/overrides.js';
import ItemImage from './ItemImage.jsx';
import { tableSx } from './layout.js';

const fmt = (n) => Math.round(n).toLocaleString();
// A loss reads -$260,000, not $-260,000.
const money = (n) => (n < 0 ? '-' : '') + '$' + fmt(Math.abs(n));

// "Your perks: 15 + 2" for the carry helper under the Carry field.
function perkNote(cap) {
  return cap ? `From your perks: ${cap.base} + ${cap.extra}` : 'From your perks';
}

const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const inMinutes = (s, nowS) => {
  const m = Math.round((s - nowS) / 60);
  return m <= 0 ? 'now' : m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};

function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/**
 * Plan flights from the cash and time you have: which countries, in which order, and what to buy.
 * `plane` is the plane actually used (the detected one when the setting is Auto); `planeSetting` is what the player chose.
 */
export default function PlanTab({ countries, allCountries, types, travelStatus, prices, plane, planeSetting, onPlaneSetting, setup, capacity, onCapacity, capacitySource, bonus, onBonus, useBonus, onUseBonus, onSelectItem, cash, onCash, pageCapacity, autoCapacity, onResetCapacity, onRefreshSetup, history }) {
  const pageMoney = useMemo(() => readPageMoney(), []);
  const [hours, setHours] = useState(() => String(getSetting('plan_hours')));
  const [restock, setRestock] = useState(() => getSetting('plan_restock'));
  const [tickets, setTickets] = useState(() => getSetting('plan_tickets'));
  const [full, setFull] = useState(() => getSetting('plan_full'));
  const [predict, setPredict] = useState(() => getSetting('plan_forecast'));
  const [feeMarket, setFeeMarket] = useState(() => getSetting('plan_fee_market'));
  const [feeAnon, setFeeAnon] = useState(() => getSetting('plan_fee_anon'));
  const fee = sellFee({ market: feeMarket, anon: feeAnon });
  const [fallback, setFallback] = useState(() => getSetting('plan_fallback'));
  const [needRehab, setNeedRehab] = useState(() => getSetting('plan_rehab'));
  const [rehabCost, setRehabCost] = useState(() => String(getSetting('plan_rehab_cost') || ''));
  const rehabCostN = Math.max(0, Number(String(rehabCost).replace(/[^\d.]/g, '')) || 0);
  // The plan's times are from "now", so now has to keep moving.
  const [nowS, setNowS] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNowS(Math.floor(Date.now() / 1000)), 60000);
    return () => clearInterval(timer);
  }, []);
  // The Addiction tab leaves its latest reading behind; if there is one above your target, offer the estimated rehab cost.
  // (This has to come after nowS, which it reads.)
  const rehabHint = useMemo(() => {
    const snap = getSetting('addiction_snapshot');
    if (!snap || snap.pct == null) return null;
    const target = Number(getSetting('addiction_target'));
    const plan = rehabPlan({ pct: snap.pct, rehabsDone: snap.rehabs ?? 0, targetPct: target, cost: Number(getSetting('rehab_cost_each')), learnedDrop: getSetting('addiction_learned_drop') });
    if (plan.rehabsNeeded === 0) return null;
    const mins = Math.max(0, Math.round((nowS - snap.at) / 60));
    return { pct: (Math.round(snap.pct * 10) / 10).toFixed(1), target, rehabs: plan.rehabsNeeded, cost: plan.totalCost, age: mins < 2 ? 'just now' : mins < 120 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago' };
  }, [nowS]);
  function applyRehabHint() {
    setNeedRehab(true);
    setSetting('plan_rehab', true);
    setRehabCost(String(rehabHint.cost));
    setSetting('plan_rehab_cost', rehabHint.cost);
  }

  const [diagnostics, setDiagnostics] = useState(null);
  const effective = capacity + (useBonus ? bonus : 0); // what the plan is built for
  const cashN = Math.max(0, Number(String(cash).replace(/[^\d.]/g, '')) || 0);
  const minutes = Math.max(0, Math.round((Number(hours) || 0) * 60));

  // Predicted stock at any landing time, from the recorded history (needs a cycle or a pace to say anything).
  const forecast = useMemo(() => (predict && countries ? makeForecast(countries, history ?? {}, nowS) : null), [predict, countries, history, nowS]);
  const filtered = Boolean(allCountries && countries && allCountries !== countries); // a category filter is on
  // A trip already under way, read from Torn: the plan starts from where you are.
  const start = useMemo(
    () => (travelStatus && travelStatus.phase !== 'home' ? { phase: travelStatus.phase, key: travelStatus.key, arriveAt: travelStatus.arriveAt } : null),
    [travelStatus],
  );
  const plan = useMemo(
    () => (countries && cashN > 0 && minutes > 0
      ? planRoute({ countries, prices, capacity: effective, money: cashN, minutes, plane, restock, tickets, full, forecast, nowS, start, types: types ?? {}, fee, fallback: filtered && fallback ? allCountries : null, rehab: needRehab ? { key: 'swi', cost: rehabCostN } : null })
      : null),
    [countries, allCountries, types, prices, effective, cashN, minutes, plane, restock, tickets, full, forecast, nowS, start, fee, filtered, fallback, needRehab, rehabCostN],
  );
  const rows = useMemo(() => (plan ? groupTrips(plan.trips) : []), [plan]);

  function remember(name, value, setter) {
    setter(value);
    setSetting(name, value);
  }

  // Values typed over what the app works out itself, each with a one-click way back.
  const overrides = planOverrides({ cash, pageMoney, hours, capacitySource, autoCapacity, bonus, useBonus, planeSetting });
  const resetters = {
    cash: () => onCash(String(pageMoney ?? '')),
    hours: () => { setHours(String(DEFAULT_HOURS)); setSetting('plan_hours', DEFAULT_HOURS); },
    capacity: () => onResetCapacity(),
    bonus: () => { onBonus(0); onUseBonus(false); },
    plane: () => onPlaneSetting('auto'),
  };
  const resetAll = () => overrides.forEach((o) => resetters[o.key]());

  const detected = setup?.setup;
  const perkTotal = setup?.setup?.capacity?.total ?? null; // base + every travel-item perk, from your key
  const autoLabel = `Auto (${PLANES[detected?.best ?? 'standard'].label.split(' (')[0]})`;

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1}>
        <TextField size="small" fullWidth label="Cash to spend" value={cash} onChange={(e) => onCash(e.target.value)}
          helperText={pageMoney ? 'Filled from the page' : 'Type your cash on hand'} />
        <TextField size="small" label="Hours" type="number" value={hours} sx={{ width: 110 }}
          onChange={(e) => { setHours(e.target.value); setSetting('plan_hours', Number(e.target.value) || 0); }}
          inputProps={{ min: 0, step: 0.5 }} helperText="Time to spend" />
      </Stack>
      <Stack direction="row" spacing={1}>
        <TextField size="small" select fullWidth label="Plane" value={planeSetting} onChange={(e) => onPlaneSetting(e.target.value)}
          helperText={planeSetting === 'auto' ? `Using ${PLANES[plane].label}` : undefined}>
          <MenuItem value="auto">{autoLabel}</MenuItem>
          {Object.entries(PLANES).map(([key, p]) => <MenuItem key={key} value={key}>{p.label}</MenuItem>)}
        </TextField>
        <TextField size="small" type="number" label="Carry now" value={capacity} sx={{ width: 110 }}
          onChange={(e) => onCapacity(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
          helperText={{ page: 'From the travel page', perks: perkNote(setup?.setup?.capacity), 'page-last': 'Travel page, last seen', you: 'Set by you', assumed: 'Assumed base: set yours' }[capacitySource]}
          error={capacitySource === 'assumed'} />
      </Stack>
      {perkTotal != null && capacitySource !== 'perks' && perkTotal !== capacity && (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => onCapacity(perkTotal)}>Use {perkTotal}</Button>}>
          Your perks add up to {perkTotal}, but {capacity} is being used ({capacitySource === 'you' ? 'set by you' : 'from the travel page'}).
        </Alert>
      )}
      {capacitySource === 'you' && pageCapacity && pageCapacity !== capacity && (
        <Typography variant="caption" color="text.secondary">
          The travel page says {pageCapacity}; your {capacity} is being used. <Button size="small" onClick={onResetCapacity} sx={{ textTransform: 'none' }}>Use {pageCapacity}</Button>
        </Typography>
      )}
      {useBonus && bonusAlreadyCounted(bonus, setup?.setup?.capacity?.lines) && (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => { onBonus(0); onUseBonus(false); }}>Clear it</Button>}>
          Your perks already add +{bonus} ({bonusAlreadyCounted(bonus, setup.setup.capacity.lines).source}), so Extra later counts it twice.
        </Alert>
      )}
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField size="small" type="number" label="Extra later" value={bonus || ''} sx={{ width: 110 }}
          onChange={(e) => onBonus(Math.max(0, Math.floor(Number(e.target.value)) || 0))} helperText="e.g. +9 faction perk" />
        <FormControlLabel
          control={<Checkbox size="small" checked={useBonus} disabled={!bonus} onChange={(e) => onUseBonus(e.target.checked)} />}
          label={`Plan with it${bonus && useBonus ? ` (${effective} items)` : ''}`} sx={{ mt: 0.25 }}
        />
      </Stack>
      {detected && (
        <Typography variant="caption" color="text.secondary">
          Detected from your account: private jet {detected.privateJet == null ? 'unknown' : detected.privateJet ? 'yes' : 'no'}
          {detected.jetNote ? ` (${detected.jetNote})` : ''}; airstrip {detected.airstrip == null ? 'unknown' : detected.airstrip ? 'yes' : 'no'}.
        </Typography>
      )}
      {setup?.problems?.length > 0 && (
        <Typography variant="caption" color="warning.main">
          Could not read all of your account ({setup.problems[0]}). Pick your plane by hand if Auto is wrong.
        </Typography>
      )}
      {overrides.length > 0 && (
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.75} alignItems="center">
          <Typography variant="caption" color="text.secondary">You changed:</Typography>
          {overrides.map((o) => (
            <Button key={o.key} size="small" variant="outlined" onClick={resetters[o.key]} title="Put this back" sx={{ textTransform: 'none' }}>
              ↺ {o.label}
            </Button>
          ))}
          {overrides.length > 1 && <Button size="small" onClick={resetAll}>Reset all</Button>}
        </Stack>
      )}
      <Button size="small" onClick={async () => {
        setDiagnostics(['Checking…']);
        try { onRefreshSetup?.().catch(() => {}); setDiagnostics(await getTravelDiagnostics(getSetting('api_key'))); } catch (err) { setDiagnostics([err.message]); }
      }}>Check my travel data</Button>
      {diagnostics && (
        <Paper variant="outlined" sx={{ p: 1 }}>
          <Typography variant="caption" color="text.secondary" display="block">What Torn tells this script about your travel setup (no key shown):</Typography>
          {diagnostics.map((line, i) => <Typography key={i} variant="caption" display="block" sx={{ wordBreak: 'break-word' }}>{line}</Typography>)}
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
            Wrong or missing? Pick your plane by hand above, and send these lines so the detection can be fixed.
          </Typography>
        </Paper>
      )}
      <Stack direction="row" useFlexGap flexWrap="wrap">
        <FormControlLabel
          control={<Checkbox size="small" checked={tickets} onChange={(e) => remember('plan_tickets', e.target.checked, setTickets)} />}
          label="Count ticket costs"
        />
        <FormControlLabel
          control={<Checkbox size="small" checked={needRehab} onChange={(e) => remember('plan_rehab', e.target.checked, setNeedRehab)} />}
          label="Need rehab (Switzerland)"
        />
        {filtered && (
          <FormControlLabel
            control={<Checkbox size="small" checked={fallback} onChange={(e) => remember('plan_fallback', e.target.checked, setFallback)} />}
            label="Suggest other items if my categories run short"
          />
        )}
        <FormControlLabel
          control={<Checkbox size="small" checked={predict} onChange={(e) => remember('plan_forecast', e.target.checked, setPredict)} />}
          label="Predict stock at landing"
        />
        <FormControlLabel
          control={<Checkbox size="small" checked={full} onChange={(e) => remember('plan_full', e.target.checked, setFull)} />}
          label="Assume stock is full"
        />
        <FormControlLabel
          control={<Checkbox size="small" checked={restock} onChange={(e) => remember('plan_restock', e.target.checked, setRestock)} />}
          label="Assume stock refills between trips"
        />
      </Stack>

      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center">
        <Typography variant="caption" color="text.secondary" sx={{ mr: 1 }}>Selling fees (not flowers or plushies):</Typography>
        <FormControlLabel
          control={<Checkbox size="small" checked={feeMarket} onChange={(e) => remember('plan_fee_market', e.target.checked, setFeeMarket)} />}
          label="5% market"
        />
        <FormControlLabel
          control={<Checkbox size="small" checked={feeAnon} onChange={(e) => remember('plan_fee_anon', e.target.checked, setFeeAnon)} />}
          label="10% anonymous"
        />
      </Stack>
      {needRehab && (
        <TextField size="small" label="Rehab cost" value={rehabCost} sx={{ maxWidth: 220 }}
          onChange={(e) => { setRehabCost(e.target.value); setSetting('plan_rehab_cost', Math.max(0, Number(String(e.target.value).replace(/[^\d.]/g, '')) || 0)); }}
          helperText="If you know it. Counted as spend on that trip." />
      )}
      {rehabHint && (
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
          <Typography variant="caption" color="text.secondary">
            Addiction tab: {rehabHint.pct}% {rehabHint.age}, about {rehabHint.rehabs} {rehabHint.rehabs === 1 ? 'rehab' : 'rehabs'} to reach {rehabHint.target}%, {money(rehabHint.cost)}.
          </Typography>
          <Button size="small" variant="outlined" onClick={applyRehabHint} sx={{ textTransform: 'none' }}>
            Use {money(rehabHint.cost)}{needRehab ? '' : ' and tick rehab'}
          </Button>
        </Stack>
      )}

      {!countries && <Alert severity="info">Stock has not loaded yet.</Alert>}
      {countries && Object.keys(prices).length === 0 && <Alert severity="info">Market prices are needed to plan. Check your Torn API key.</Alert>}
      {countries && cashN === 0 && <Alert severity="info">Enter the cash you have.</Alert>}
      {plan?.rehab.unmet === 'time' && (
        <Alert severity="warning">
          Not enough time for rehab: the Switzerland round trip takes {duration(roundTripMinutes('swi', plane))} by {PLANES[plane].label.toLowerCase()}, and you set aside {duration(minutes)}. The plan below leaves rehab out.
        </Alert>
      )}
      {plan?.rehab.unmet === 'cash' && (
        <Alert severity="warning">Not enough cash for the Switzerland ticket{rehabCostN ? ' and the rehab cost' : ''}. The plan below leaves rehab out.</Alert>
      )}
      {plan?.start && (
        <Alert severity="info">
          {{
            outbound: `You are flying to ${plan.start.country}, landing in ${duration(plan.start.minutesToLand)}. The plan starts there, then you fly home.`,
            abroad: `You are in ${plan.start.country} now. The plan starts with shopping here, then you fly home.`,
            return: `You are flying home, back in ${duration(plan.start.minutesToLand)}. The plan starts when you land.`,
          }[plan.start.phase]}
          {plan.overrun > 0 ? ` That runs ${duration(plan.overrun)} past the time you set aside.` : ''}
        </Alert>
      )}
      {plan && plan.trips.length === 0 && (
        <Alert severity="warning">Nothing profitable fits in that time and cash{tickets ? ' once tickets are paid' : ''}. Try more time or cash, or a faster plane.</Alert>
      )}

      {plan && plan.trips.length > 0 && (
        <>
          <Alert severity="success" icon={false}>
            <b>{plan.trips.length} {plan.trips.length === 1 ? 'trip' : 'trips'}</b> in {duration(plan.minutesUsed)}
            {plan.minutesLeft > 0 ? ` (${duration(plan.minutesLeft)} spare)` : ''}, back by {clock(nowS + plan.minutesUsed * 60)}: about <b>{money(plan.totalProfit)}</b> profit{tickets ? ' after tickets' : ''}.
            {' '}Cash {money(plan.startMoney)} to {money(plan.endMoney)}.
          </Alert>
          <Table size="small" sx={tableSx}>
            <TableHead>
              <TableRow>
                <TableCell>Go to</TableCell>
                <TableCell align="right">Flying</TableCell>
                <TableCell align="right">Spend</TableCell>
                <TableCell align="right">Profit</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={i}>
                  <TableCell>
                    {r.count > 1 ? `${r.count} × ` : ''}{r.country}
                    {r.rehab && <Chip size="small" color="info" label="Rehab" sx={{ ml: 0.75 }} />}
                    <Typography variant="caption" display="block" color="primary.main">
                      {r.inFlight
                        ? (r.landAt > nowS ? `In flight · land ${clock(r.landAt)} (${inMinutes(r.landAt, nowS)})` : 'There now · shop first')
                        : <>Leave {clock(r.departAt)} ({inMinutes(r.departAt, nowS)}) · land {clock(r.landAt)}</>}
                      {r.waitMinutes > 0 ? ` · after waiting ${duration(r.waitMinutes)}` : ''}
                    </Typography>
                    <Typography variant="caption" display="block" color="text.secondary">
                      {r.rehab && r.rehabCost > 0 ? `Rehab ${money(r.rehabCost)}. ` : ''}{r.count > 1 ? 'First trip:' : r.picks.length ? 'Buy:' : r.rehab ? 'Nothing worth buying here.' : 'Buy:'}
                    </Typography>
                    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mt: 0.25 }}>
                      {r.picks.map((p) => (
                        <Stack key={p.id} direction="row" spacing={0.5} alignItems="center" onClick={() => onSelectItem?.(p.id)}
                          sx={{ cursor: onSelectItem ? 'pointer' : 'default' }} title="Open this item">
                          <ItemImage id={p.id} name={p.name} size={22} />
                          <Typography variant="caption" color="text.secondary">{p.name} ×{p.count}{p.expected != null ? ` (~${p.expected.toLocaleString()} expected)` : ''}{p.fallback ? ' · other category' : ''}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">
                    {duration(r.minutes)}
                    {r.count > 1 && <Typography variant="caption" display="block" color="text.secondary">{r.count} × {duration(r.minutes / r.count)}</Typography>}
                  </TableCell>
                  <TableCell align="right">{money(r.spend)}</TableCell>
                  <TableCell align="right">{money(r.profit)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary">
            An estimate. It sells at Torn's market value,{fee ? ` less the ${Math.round(fee * 100)}% selling fee on everything but flowers and plushies,` : ' with no selling fees counted,'} ignores delays, and uses YATA's stock as it is now
            (updated about hourly).{forecast && !full ? ' Each trip is planned against the stock predicted for when it lands, from the history this browser has recorded, so trips may wait at home for a restock; with little history the prediction is cautious.' : ''}{full ? ' Every shelf is taken to be full, so this is the most the route could earn, not what today\'s stock allows.' : restock ? '' : ' Stock bought on one trip is not counted again on the next.'}
            {tickets ? ' Spend includes the ticket there; the way home is taken to be free.' : ''}
          </Typography>
        </>
      )}
    </Stack>
  );
}
