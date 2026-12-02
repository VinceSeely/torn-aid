import { useMemo, useState } from 'react';
import { Alert, Button, Chip, CircularProgress, IconButton, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { getSetting } from '../core/settings.js';
import { ffColor, filterByFF } from '../war/ff.js';
import { attackUrl, formatCountdown, statusLabel } from '../war/targets.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import FfFilter, { numericRange, readRange } from './FfFilter.jsx';
import { panelSx } from './layout.js';

// Fixed column widths keep the table inside the panel however long a name or status is.
const COLS = { lvl: 36, ff: 54, status: 100, action: 62 };
// Under 400 px wide the level column goes, so names keep some room.
const lvlSx = { width: COLS.lvl, '@media (max-width: 400px)': { display: 'none' } };
// Names wrap rather than being cut off; long ones break onto a second line.
const wrap = { wordBreak: 'break-word' };

function Status({ row }) {
  if (row.attackable) return <Chip size="small" color="success" label="Okay" />;
  if (row.secondsLeft != null) return <Chip size="small" color="warning" label={`Out in ${formatCountdown(row.secondsLeft)}`} />;
  return (
    <Tooltip title={row.description || row.state}>
      <Chip size="small" variant="outlined" label={statusLabel(row)} sx={{ maxWidth: '100%' }} />
    </Tooltip>
  );
}

export default function WarPanel({ war, onKeySaved }) {
  const { enemy, rows, loading, error, ffError, stale, watched, toggleWatch, watchAllHeld, refresh } = war;
  const [range, setRange] = useState(() => readRange(getSetting));
  const shown = useMemo(() => filterByFF(rows, numericRange(range)), [rows, range]);
  const ready = shown.filter((r) => r.attackable).length;
  const held = shown.some((r) => r.secondsLeft != null);
  const noEstimates = rows.length > 0 && rows.every((r) => r.ff == null);

  return (
    <Paper elevation={3} sx={panelSx}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} mb={1}>
        <Typography variant="h6" noWrap sx={{ minWidth: 0 }}>War targets{enemy ? `: ${enemy.name}` : ''}</Typography>
        <Stack direction="row" sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
          {held && <Button size="small" onClick={watchAllHeld} sx={{ whiteSpace: 'nowrap' }}>Alert all</Button>}
          <Button size="small" onClick={refresh} disabled={loading}>{loading ? <CircularProgress size={16} /> : 'Refresh'}</Button>
        </Stack>
      </Stack>

      {!getSetting('api_key') && <ApiKeyPrompt onSaved={onKeySaved} />}
      {getSetting('api_key') && !enemy && !error && (
        <Alert severity="info" sx={{ mb: 1 }}>
          No ranked war found. Add your Torn API key and a faction to target in Settings.
        </Alert>
      )}
      {enemy?.source === 'war' && <Chip size="small" color="primary" sx={{ mb: 1 }} label="Ranked war enemy" />}
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {stale && <Alert severity="warning" sx={{ mb: 1 }}>Showing cached members.</Alert>}
      {ffError && <Alert severity="info" sx={{ mb: 1 }}>FFScouter: {ffError}</Alert>}

      {rows.length > 0 && (
        <>
          <FfFilter range={range} onChange={setRange}>
            <Chip size="small" label={`${ready} of ${shown.length} can be hit now`} />
          </FfFilter>
          {shown.length < rows.length && (
            <Typography variant="caption" color="text.secondary" display="block" mb={1}>
              Showing {shown.length} of {rows.length}. Players with no FF estimate are always shown.
            </Typography>
          )}
          {noEstimates && !getSetting('ff_key') && (
            <Typography variant="caption" color="text.secondary" display="block" mb={1}>
              Add an FFScouter key in Settings to see FF and to filter by it.
            </Typography>
          )}
          <Table size="small" sx={{ tableLayout: 'fixed', width: '100%' }}>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="right" sx={lvlSx}>Lvl</TableCell>
                <TableCell align="right" sx={{ width: COLS.ff }}>FF</TableCell>
                <TableCell sx={{ width: COLS.status }}>Status</TableCell>
                <TableCell sx={{ width: COLS.action }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((row) => (
                <TableRow key={row.id}>
                  <TableCell sx={wrap}>{row.name}</TableCell>
                  <TableCell align="right" sx={lvlSx}>{row.level ?? '—'}</TableCell>
                  <TableCell align="right">
                    {row.ff != null ? (
                      <Tooltip title={row.bsHuman ? `Est. stats ${row.bsHuman}` : ''}>
                        <Chip size="small" color={ffColor(row.ff)} label={row.ff.toFixed(2)} />
                      </Tooltip>
                    ) : '—'}
                  </TableCell>
                  <TableCell><Status row={row} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {row.attackable && <Link href={attackUrl(row.id)}>Attack</Link>}
                    {row.secondsLeft != null && (
                      <Tooltip title={watched.includes(row.id) ? 'Cancel alert' : 'Alert when out of hospital'}>
                        <IconButton size="small" onClick={() => toggleWatch(row.id)}>
                          {watched.includes(row.id) ? '🔔' : '🔕'}
                        </IconButton>
                      </Tooltip>
                    )}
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
