import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Chip, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { getTargets } from '../api/ffscouter.js';
import { getSetting } from '../core/settings.js';
import { ffColor, filterByFF, rankForChain } from '../war/ff.js';
import { formatCountdown } from '../war/targets.js';
import { warIsLive } from '../war/war.js';
import { attackUrl } from '../war/targets.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import ChainTimer from './ChainTimer.jsx';
import FfFilter, { numericRange, readRange } from './FfFilter.jsx';
import { panelSx } from './layout.js';

const wrap = { wordBreak: 'break-word' };

/**
 * Chain targets. Once a ranked war has started these are the war enemy's members who can be hit right now, best first,
 * so the chain and the war push the same way. Before it starts (or with no war), FFScouter's target search is used.
 * Your fair fight range (min and max) applies to both. Searching with no limits uses FF 1 to 3.
 */
export default function ChainPanel({ war, chain, onKeySaved }) {
  const atWar = war.enemy?.source === 'war' && warIsLive(war.war, war.now);
  const upcoming = war.war && !warIsLive(war.war, war.now) ? war.war : null;
  const ffKey = getSetting('ff_key');
  const [range, setRange] = useState(() => readRange(getSetting));
  const [found, setFound] = useState({ list: [], error: null });
  const limits = numericRange(range);

  async function search() {
    try {
      setFound({ list: await getTargets({ minff: limits.min || 1, maxff: limits.max || 3 }, ffKey), error: null });
    } catch (err) {
      setFound({ list: [], error: err.message });
    }
  }

  useEffect(() => {
    if (!atWar && ffKey) search();
  }, [atWar]); // switches back to the search if a war ends, and to the enemy list once one starts

  const warRows = useMemo(
    () => rankForChain(filterByFF(war.rows.filter((r) => r.attackable), limits)),
    [war.rows, limits.min, limits.max],
  );
  const rows = atWar ? warRows : found.list;

  return (
    <Paper elevation={3} sx={panelSx}>
      <Typography variant="h6" mb={1}>Chain targets</Typography>
      {!getSetting('api_key') && <ApiKeyPrompt onSaved={onKeySaved} />}
      {chain.phase !== 'none' && <Stack mb={1}><ChainTimer chain={chain} large /></Stack>}
      {chain.error && chain.phase === 'none' && <Alert severity="warning" sx={{ mb: 1 }}>Chain timer: {chain.error}</Alert>}

      {atWar ? (
        <>
          <Chip size="small" color="primary" sx={{ mb: 1 }} label={`Ranked war: only ${war.enemy.name} members who are Okay`} />
          <FfFilter range={range} onChange={setRange} />
        </>
      ) : (
        <>
          {upcoming && (
            <Alert severity="info" sx={{ mb: 1 }}>
              War against {upcoming.enemy.name} starts in {formatCountdown(upcoming.start - war.now)}. Chain targets switch to their members when it starts.
            </Alert>
          )}
          {!ffKey && <Alert severity="info" sx={{ mb: 1 }}>Add your FFScouter key in Settings to search for chain targets outside a war.</Alert>}
          <FfFilter range={range} onChange={setRange}>
            <Button variant="contained" size="small" onClick={search} disabled={!ffKey}>Search</Button>
          </FfFilter>
          {found.error && <Alert severity="error" sx={{ mb: 1 }}>{found.error}</Alert>}
        </>
      )}

      {atWar && !ffKey && (
        <Alert severity="info" sx={{ mb: 1 }}>Without an FFScouter key these are sorted by level, lowest first. Add one in Settings to rank by respect and filter by FF.</Alert>
      )}
      {rows.length === 0 && <Typography variant="body2" color="text.secondary">No targets right now{(limits.min || limits.max) ? ' in that fair fight range' : ''}.</Typography>}

      {rows.length > 0 && (
        <Table size="small" sx={{ tableLayout: 'fixed', width: '100%' }}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell align="right" sx={{ width: 40 }}>Lvl</TableCell>
              <TableCell align="right" sx={{ width: 60 }}>FF</TableCell>
              <TableCell sx={{ width: 64 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell sx={wrap}>{r.name}</TableCell>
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
