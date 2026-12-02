import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Chip, CircularProgress, Link, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { getFactionMembers } from '../api/torn.js';
import { getStored, setStored } from '../core/gm.js';
import { attackUrl, formatCountdown, normalizeMembers, rankTargets } from '../war/targets.js';

const REFRESH_MS = 30 * 1000;

function Status({ row }) {
  if (row.attackable) return <Chip size="small" color="success" label="Okay" />;
  if (row.secondsLeft != null) return <Chip size="small" color="warning" label={`Out in ${formatCountdown(row.secondsLeft)}`} />;
  return <Chip size="small" variant="outlined" label={row.state === 'Traveling' || row.state === 'Abroad' ? row.description || row.state : row.state} />;
}

export default function WarPanel() {
  const apiKey = getStored('api_key', '');
  const [factionId, setFactionId] = useState(() => getStored('enemy_faction', ''));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  async function load(id = factionId) {
    if (!String(id).trim()) return;
    setLoading(true);
    setError(null);
    try {
      setData(await getFactionMembers(id, getStored('api_key', '')));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const refresh = setInterval(() => load(), REFRESH_MS);
    return () => clearInterval(refresh);
  }, []);

  // One-second tick so hospital countdowns move without refetching.
  useEffect(() => {
    const tick = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(tick);
  }, []);

  const rows = useMemo(() => {
    try {
      return data?.members ? rankTargets(normalizeMembers(data.members), now) : [];
    } catch {
      return [];
    }
  }, [data, now]);

  function save() {
    const id = factionId.replace(/\D/g, '');
    setFactionId(id);
    setStored('enemy_faction', id);
    load(id);
  }

  const ready = rows.filter((r) => r.attackable).length;

  return (
    <Paper elevation={3} sx={{ p: 2, width: 480, maxHeight: '80vh', overflow: 'auto' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">War targets</Typography>
        <Button size="small" onClick={() => load()} disabled={loading || !factionId}>
          {loading ? <CircularProgress size={16} /> : 'Refresh'}
        </Button>
      </Stack>

      {!apiKey && (
        <Alert severity="info" sx={{ mb: 1 }}>Add your Torn API key under Flights, Settings first.</Alert>
      )}

      <Stack direction="row" spacing={1} mb={1}>
        <TextField size="small" label="Enemy faction ID" value={factionId} onChange={(e) => setFactionId(e.target.value)} />
        <Button variant="contained" size="small" onClick={save}>Load</Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {data?.stale && <Alert severity="warning" sx={{ mb: 1 }}>Showing cached members: {data.error}</Alert>}

      {rows.length > 0 && (
        <>
          <Chip size="small" sx={{ mb: 1 }} label={`${ready} of ${rows.length} can be hit now`} />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="right">Lvl</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell align="right">{row.level ?? '—'}</TableCell>
                  <TableCell><Status row={row} /></TableCell>
                  <TableCell align="right">
                    {row.attackable && <Link href={attackUrl(row.id)}>Attack</Link>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </Paper>
  );
}
