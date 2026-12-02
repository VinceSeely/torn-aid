import { useMemo, useState } from 'react';
import {
  Alert, Button, Checkbox, FormControlLabel, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import { readPageCapacity, readPageMoney } from '../core/page.js';
import { getSetting, setSetting } from '../core/settings.js';
import { PLANES } from '../data/flights.js';
import { groupTrips, planRoute } from '../planner/plan.js';
import ItemImage from './ItemImage.jsx';
import { tableSx } from './layout.js';

const fmt = (n) => Math.round(n).toLocaleString();
const money = (n) => `$${fmt(n)}`;

function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** Plan flights from the cash and time you have: which countries, in which order, and what to buy. */
export default function PlanTab({ countries, prices }) {
  const pageMoney = useMemo(() => readPageMoney(), []);
  const pageCapacity = useMemo(() => readPageCapacity(), []);
  const [cash, setCash] = useState(() => String(pageMoney ?? ''));
  const [hours, setHours] = useState(() => String(getSetting('plan_hours')));
  const [plane, setPlane] = useState(() => getSetting('plan_plane'));
  const [restock, setRestock] = useState(() => getSetting('plan_restock'));
  const [capacity, setCapacity] = useState(() => Number(getSetting('capacity')));

  const cashN = Math.max(0, Number(cash.replace(/[^\d.]/g, '')) || 0);
  const minutes = Math.max(0, Math.round((Number(hours) || 0) * 60));

  const plan = useMemo(
    () => (countries && cashN > 0 && minutes > 0 ? planRoute({ countries, prices, capacity, money: cashN, minutes, plane, restock }) : null),
    [countries, prices, capacity, cashN, minutes, plane, restock],
  );
  const rows = useMemo(() => (plan ? groupTrips(plan.trips) : []), [plan]);

  function remember(name, value, setter) {
    setter(value);
    setSetting(name, value);
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1}>
        <TextField size="small" fullWidth label="Cash to spend" value={cash} onChange={(e) => setCash(e.target.value)}
          helperText={pageMoney ? 'Filled from the page' : 'Type your cash on hand'} />
        <TextField size="small" label="Hours" type="number" value={hours} sx={{ width: 110 }}
          onChange={(e) => { setHours(e.target.value); setSetting('plan_hours', Number(e.target.value) || 0); }}
          inputProps={{ min: 0, step: 0.5 }} helperText="Time to spend" />
      </Stack>
      <Stack direction="row" spacing={1}>
        <TextField size="small" select fullWidth label="Plane" value={plane} onChange={(e) => remember('plan_plane', e.target.value, setPlane)}>
          {Object.entries(PLANES).map(([key, p]) => <MenuItem key={key} value={key}>{p.label}</MenuItem>)}
        </TextField>
        <TextField size="small" type="number" label="Carry" value={capacity} sx={{ width: 110 }}
          onChange={(e) => { const v = Math.max(1, Math.floor(Number(e.target.value)) || 1); setCapacity(v); setSetting('capacity', v); }}
          helperText="Items per trip" />
      </Stack>
      {pageCapacity && pageCapacity !== capacity && (
        <Button size="small" onClick={() => { setCapacity(pageCapacity); setSetting('capacity', pageCapacity); }}>
          Use {pageCapacity} from this page
        </Button>
      )}
      <FormControlLabel
        control={<Checkbox size="small" checked={restock} onChange={(e) => remember('plan_restock', e.target.checked, setRestock)} />}
        label="Assume stock refills between trips"
      />

      {!countries && <Alert severity="info">Stock has not loaded yet.</Alert>}
      {countries && Object.keys(prices).length === 0 && <Alert severity="info">Market prices are needed to plan. Check your Torn API key.</Alert>}
      {countries && cashN === 0 && <Alert severity="info">Enter the cash you have.</Alert>}
      {plan && plan.trips.length === 0 && (
        <Alert severity="warning">Nothing profitable fits in that time and cash. Try more time or cash, or a faster plane.</Alert>
      )}

      {plan && plan.trips.length > 0 && (
        <>
          <Alert severity="success" icon={false}>
            <b>{plan.trips.length} {plan.trips.length === 1 ? 'trip' : 'trips'}</b> in {duration(plan.minutesUsed)}
            {plan.minutesLeft > 0 ? ` (${duration(plan.minutesLeft)} spare)` : ''}: about <b>{money(plan.totalProfit)}</b> profit.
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
                    <Typography variant="caption" display="block" color="text.secondary">
                      {r.count > 1 ? 'First trip:' : 'Buy:'}
                    </Typography>
                    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mt: 0.25 }}>
                      {r.picks.map((p) => (
                        <Stack key={p.id} direction="row" spacing={0.5} alignItems="center">
                          <ItemImage id={p.id} name={p.name} size={22} />
                          <Typography variant="caption" color="text.secondary">{p.name} ×{p.count}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">{duration(r.minutes)}</TableCell>
                  <TableCell align="right">{money(r.spend)}</TableCell>
                  <TableCell align="right">{money(r.profit)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary">
            An estimate. It sells at Torn's market value, ignores fees and flight delays, and uses YATA's stock as it is now
            (updated about hourly).{restock ? '' : ' Stock bought on one trip is not counted again on the next.'}
          </Typography>
        </>
      )}
    </Stack>
  );
}
