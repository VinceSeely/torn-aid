import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Chip, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { getTargets } from '../api/ffscouter.js';
import { getSetting, setSetting } from '../core/settings.js';
import { ffColor, rankForChain } from '../war/ff.js';
import { attackUrl } from '../war/targets.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import ChainTimer from './ChainTimer.jsx';

/**
 * Chain targets. During a ranked war these are the war enemy's members who can be hit right now, best first,
 * so the chain and the war push the same way. With no war, FFScouter's target search is used instead.
 */
export default function ChainPanel({ war, chain, onKeySaved }) {
  const atWar = war.enemy?.source === 'war';
  const ffKey = getSetting('ff_key');
  const [range, setRange] = useState({ min: String(getSetting('min_ff')), max: String(getSetting('max_ff')) });
  const [found, setFound] = useState({ list: [], error: null });

  async function search() {
    const minff = Number(range.min) || 2;
    const maxff = Number(range.max) || 3;
    setSetting('min_ff', minff);
    setSetting('max_ff', maxff);
    try {
      setFound({ list: await getTargets({ minff, maxff }, ffKey), error: null });
    } catch (err) {
      setFound({ list: [], error: err.message });
    }
  }

  useEffect(() => {
    if (!atWar && ffKey) search();
  }, [atWar]);

  const warRows = useMemo(() => rankForChain(war.rows.filter((r) => r.attackable)), [war.rows]);
  const rows = atWar ? warRows : found.list;

  return (
    <Paper elevation={3} sx={{ p: 2, width: 480, maxHeight: '80vh', overflow: 'auto' }}>
      <Typography variant="h6" mb={1}>Chain targets</Typography>
      {!getSetting('api_key') && <ApiKeyPrompt onSaved={onKeySaved} />}
      {chain.phase !== 'none' && <Stack mb={1}><ChainTimer chain={chain} large /></Stack>}
      {chain.error && chain.phase === 'none' && <Alert severity="warning" sx={{ mb: 1 }}>Chain timer: {chain.error}</Alert>}

      {atWar ? (
        <Chip size="small" color="primary" sx={{ mb: 1 }} label={`Ranked war: only ${war.enemy.name} members who are Okay`} />
      ) : (
        <>
          {!ffKey && <Alert severity="info" sx={{ mb: 1 }}>Add your FFScouter key in Settings to search for chain targets outside a war.</Alert>}
          <Stack direction="row" spacing={1} mb={1}>
            <TextField size="small" label="Min FF" value={range.min} onChange={(e) => setRange((r) => ({ ...r, min: e.target.value }))} sx={{ width: 90 }} />
            <TextField size="small" label="Max FF" value={range.max} onChange={(e) => setRange((r) => ({ ...r, max: e.target.value }))} sx={{ width: 90 }} />
            <Button variant="contained" size="small" onClick={search} disabled={!ffKey}>Search</Button>
          </Stack>
          {found.error && <Alert severity="error" sx={{ mb: 1 }}>{found.error}</Alert>}
        </>
      )}

      {atWar && !ffKey && (
        <Alert severity="info" sx={{ mb: 1 }}>Without an FFScouter key these are sorted by level, lowest first. Add one in Settings to rank by respect.</Alert>
      )}
      {rows.length === 0 && <Typography variant="body2" color="text.secondary">No targets right now.</Typography>}

      {rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell align="right">Lvl</TableCell>
              <TableCell align="right">FF</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.name}</TableCell>
                <TableCell align="right">{r.level ?? '—'}</TableCell>
                <TableCell align="right">
                  {r.ff != null ? (
                    <Tooltip title={r.bsHuman ? `Est. stats ${r.bsHuman}` : ''}>
                      <Chip size="small" color={ffColor(r.ff)} label={r.ff.toFixed(2)} />
                    </Tooltip>
                  ) : '—'}
                </TableCell>
                <TableCell align="right"><Link href={attackUrl(r.id)}>Attack</Link></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
}
