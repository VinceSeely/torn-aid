import { LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { stripSx } from './layout.js';
import { warSummary } from '../war/war.js';
import { formatCountdown } from '../war/targets.js';

const fmt = (n) => Math.round(n).toLocaleString();

/** One compact strip for the ranked war: scores, lead, how close the leader is to the target, chains. */
export default function WarBar({ war, now }) {
  if (!war) return null;
  const s = warSummary(war, now);
  return (
    <Paper elevation={3} sx={stripSx}>
      {s.phase === 'upcoming' ? (
        <Typography variant="body2">War against <b>{war.enemy.name}</b> starts in {formatCountdown(s.startsIn)}</Typography>
      ) : (
        <>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="body2"><b>{war.ours.name}</b> {fmt(war.ours.score)}</Typography>
            <Typography variant="body2">{fmt(war.enemy.score)} <b>{war.enemy.name}</b></Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={s.share}
            color={s.behind ? 'error' : 'success'}
            sx={{ my: 0.5, height: 6, borderRadius: 3 }}
          />
          <Typography variant="caption" color="text.secondary">
            {s.behind ? 'Behind by' : 'Lead'} {fmt(Math.abs(s.lead))} of {fmt(war.target)} ({Math.round(s.share)}%)
            {' · '}chains {fmt(war.ours.chain)} and {fmt(war.enemy.chain)}
            {' · '}started {formatCountdown(s.elapsed)} ago
          </Typography>
        </>
      )}
    </Paper>
  );
}
