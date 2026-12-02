import { Alert, Button, Chip, CircularProgress, IconButton, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { getSetting } from '../core/settings.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import { ffColor } from '../war/ff.js';
import { attackUrl, formatCountdown } from '../war/targets.js';

function Status({ row }) {
  if (row.attackable) return <Chip size="small" color="success" label="Okay" />;
  if (row.secondsLeft != null) return <Chip size="small" color="warning" label={`Out in ${formatCountdown(row.secondsLeft)}`} />;
  return <Chip size="small" variant="outlined" label={row.state === 'Traveling' || row.state === 'Abroad' ? row.description || row.state : row.state} />;
}

export default function WarPanel({ war, onKeySaved }) {
  const { enemy, rows, loading, error, ffError, stale, watched, toggleWatch, watchAllHeld, refresh } = war;
  const ready = rows.filter((r) => r.attackable).length;
  const held = rows.some((r) => r.secondsLeft != null);

  return (
    <Paper elevation={3} sx={{ p: 2, width: 480, maxHeight: '80vh', overflow: 'auto' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">War targets{enemy ? `: ${enemy.name}` : ''}</Typography>
        <Stack direction="row" spacing={1}>
          {held && <Button size="small" onClick={watchAllHeld}>Alert all</Button>}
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
          <Chip size="small" sx={{ mb: 1, ml: enemy?.source === 'war' ? 1 : 0 }} label={`${ready} of ${rows.length} can be hit now`} />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="right">Lvl</TableCell>
                <TableCell align="right">FF</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell align="right">{row.level ?? '—'}</TableCell>
                  <TableCell align="right">
                    {row.ff != null ? (
                      <Tooltip title={row.bsHuman ? `Est. stats ${row.bsHuman}` : ''}>
                        <Chip size="small" color={ffColor(row.ff)} label={row.ff.toFixed(2)} />
                      </Tooltip>
                    ) : '—'}
                  </TableCell>
                  <TableCell><Status row={row} /></TableCell>
                  <TableCell align="right">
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
