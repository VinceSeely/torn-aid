import { useMemo, useState } from 'react';
import { Alert, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { getSetting } from '../core/settings.js';
import { PLANES } from '../data/flights.js';
import { categoryOf, CATEGORIES } from '../planner/categories.js';
import { departureOptions } from '../stock/forecast.js';
import { formatDuration, stockStatus } from '../stock/status.js';
import { bringAdvice, itemOptions } from '../stock/trip.js';
import ItemImage from './ItemImage.jsx';
import { tableSx } from './layout.js';

const fmt = (n) => (n == null ? '—' : Math.round(n).toLocaleString());
const money = (n) => (n == null ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString()}`);
const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const minutes = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`);

// Medical items we point out for the "should I bring supplies" question, found by name in Torn's item list.
const SUPPLY = /ipecac|first aid|morphine|med\s?kit/i;

/**
 * One item: which country to fly to for it, when to leave, what the history says about its refills, and whether to
 * bring medical supplies. Everything here is worked out from YATA's current stock, the history this browser has
 * recorded, Torn's market value and the plane the player uses.
 */
export default function ItemDetail({ itemId, countries, prices, types, meds, history, plane, capacity, cash, onBack, onIgnore }) {
  const nowS = Math.floor(Date.now() / 1000);
  const name = useMemo(() => {
    for (const c of Object.values(countries ?? {})) {
      const s = c.stocks?.find((x) => x.id === itemId);
      if (s) return s.name;
    }
    return `Item ${itemId}`;
  }, [countries, itemId]);
  const category = CATEGORIES.find((c) => c.key === categoryOf(types?.[itemId]))?.label ?? 'Other';

  const options = useMemo(
    () => itemOptions({ itemId, countries, prices, history, plane, capacity, money: cash > 0 ? cash : Infinity, nowS }),
    [itemId, countries, prices, history, plane, capacity, cash, nowS],
  );
  const [chosen, setChosen] = useState(null); // a country picked from the table; the best one otherwise
  const best = options[0];
  const focus = options.find((o) => o.key === chosen) ?? best;
  // The same flight leaving at different times, over the next six hours: the stock expected on landing and the profit.
  const departures = useMemo(() => (focus ? departureOptions({ option: focus, nowS, horizonS: 6 * 3600, stepS: 30 * 60 }) : null), [focus, nowS]);
  const limit = Number(getSetting('wait_limit_min')) || 15;

  // Advice follows the best option: leave now (and wait only if stock is short), leave later to land after a restock,
  // or unknown. The wait that counts is the time spent standing in the country.
  const waitMin = !best ? null : best.leave.action === 'now' || best.leave.action === 'later' ? 0 : best.leave.waitIfNowMin;
  const advice = bringAdvice(waitMin, limit);
  const supplies = Object.entries(meds ?? {}).filter(([, m]) => SUPPLY.test(m.name));

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" onClick={onBack}>← Back</Button>
        <Button size="small" color="inherit" onClick={() => onIgnore?.(itemId, name)} title="Hide this item and leave it out of plans">🚫 Ignore</Button>
        <ItemImage id={itemId} name={name} size={36} />
        <Stack sx={{ minWidth: 0 }}>
          <Typography variant="h6" noWrap>{name}</Typography>
          <Typography variant="caption" color="text.secondary">{category} · market {money(prices?.[itemId])}</Typography>
        </Stack>
      </Stack>

      {options.length === 0 && <Alert severity="info">No country is selling this item right now.</Alert>}

      {best && (
        <>
          <Alert severity={best.profit > 0 ? 'success' : 'warning'} icon={false}>
            <b>Best: {best.country}</b> by {PLANES[plane].label.toLowerCase()}: {minutes(best.oneWay)} each way ({minutes(best.roundTrip)} round trip).
            {' '}{best.units > 0
              ? <>Buy about <b>{best.units}</b> for about <b>{money(best.profit)}</b> profit after the {money(best.ticket)} ticket ({money(best.perMinute * 60)} an hour).</>
              : <>Not enough stock is expected by the time you land.</>}
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              <b>When:</b> {leaveText(best)}
            </Typography>
          </Alert>

          <Paper variant="outlined" sx={{ p: 1.25 }}>
            <Typography variant="subtitle2">Bring medical supplies? {advice.bring == null ? 'Maybe' : advice.bring ? 'Yes' : 'No'}</Typography>
            <Typography variant="body2" color="text.secondary">{advice.reason}</Typography>
            {supplies.length > 0 && (
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                {supplies.map(([id, m]) => `${m.name}${m.effect ? `: ${m.effect}` : ''}`).join(' · ')}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
              The rule is only about time spent abroad (flying itself is safe). Change the limit in Settings.
            </Typography>
          </Paper>
        </>
      )}

      {options.length > 0 && (
        <Table size="small" sx={tableSx}>
          <TableHead>
            <TableRow>
              <TableCell>Country</TableCell>
              <TableCell align="right">Flight</TableCell>
              <TableCell align="right">Cost</TableCell>
              <TableCell align="right">Stock</TableCell>
              <TableCell align="right">Net profit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {options.map((o, i) => (
              <TableRow key={o.key} selected={focus ? o.key === focus.key : i === 0} hover onClick={() => setChosen(o.key)} sx={{ cursor: 'pointer' }} title="Show departure times for this country">
                <TableCell>
                  {o.country}
                  <Typography variant="caption" display="block" color="text.secondary">{stockStatus(o.analysis, nowS).text}</Typography>
                </TableCell>
                <TableCell align="right">{minutes(o.oneWay)}</TableCell>
                <TableCell align="right">
                  {fmt(o.cost)}
                  <Typography variant="caption" display="block" color="text.secondary" title={`${capacity} × ${fmt(o.cost)} plus the ${money(o.ticket)} ticket`}>full: {money(o.fullCost)}</Typography>
                </TableCell>
                <TableCell align="right">
                  {fmt(o.quantity)}
                  {o.expected !== o.quantity && <Typography variant="caption" display="block" color="text.secondary">~{fmt(o.expected)} on arrival</Typography>}
                </TableCell>
                <TableCell align="right">
                  {money(o.profit)}
                  {o.units < o.wanted && o.profitFull != null && (
                    <Typography variant="caption" display="block" color="text.secondary">full shelf: {money(o.profitFull)}</Typography>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {departures && (
        <>
          <Typography variant="subtitle2">When to leave for {focus.country}</Typography>
          <Table size="small" sx={tableSx}>
            <TableHead>
              <TableRow>
                <TableCell>Leave</TableCell>
                <TableCell>Land</TableCell>
                <TableCell align="right">Stock on landing</TableCell>
                <TableCell align="right">Net profit</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {departures.rows.map((r, i) => (
                <TableRow key={r.departAt} selected={i === departures.best}>
                  <TableCell>
                    {i === 0 ? 'Now' : clock(r.departAt)}
                    {i === departures.best && <Chip size="small" color="success" label="best" sx={{ ml: 0.75 }} />}
                  </TableCell>
                  <TableCell>{clock(r.landAt)}</TableCell>
                  <TableCell align="right">
                    {fmt(r.expected)}{r.uncertain ? ' ~' : ''}
                    {r.units < focus.wanted && <Typography variant="caption" display="block" color="text.secondary">buy {r.units} of {focus.wanted}</Typography>}
                  </TableCell>
                  <TableCell align="right">{money(r.profit)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary">
            Stock on landing is predicted from how fast this item has been selling and when it has restocked
            {focus.analysis.cycles ? ` (from ${focus.analysis.cycles} ${focus.analysis.cycles === 1 ? 'cycle' : 'cycles'} seen)` : ', but no restock cycle has been seen yet, so no refill is assumed'}.
            A ~ means a restock is predicted close to that landing, which could fall either side because YATA updates about hourly.
          </Typography>
        </>
      )}
      <Typography variant="caption" color="text.secondary">
        Refill estimates come from the stock history this browser has recorded since it started watching, so they are rough
        at first and need a few restock cycles to settle. YATA updates about hourly, which is as precise as they get.
      </Typography>
    </Stack>
  );
}

function leaveText(o) {
  const a = o.analysis;
  const cycles = a.cycles ? ` (from ${a.cycles} ${a.cycles === 1 ? 'cycle' : 'cycles'} seen)` : '';
  switch (o.leave.action) {
    case 'now':
      return o.expected >= o.wanted ? 'Leave now. There should be enough stock when you land.' : `Leave now. A restock should land before you do${cycles}.`;
    case 'later':
      return `Stock will be short on arrival. Leave in about ${formatDuration(o.leave.leaveInMin * 60)} to land just after the expected restock${cycles}.`;
    case 'overdue':
      return 'Stock will be short on arrival, and the restock looks overdue, so it could come at any time. Going now means waiting abroad.';
    default:
      return 'Stock may be short on arrival and no restock cycle has been seen yet, so the timing cannot be worked out.';
  }
}

