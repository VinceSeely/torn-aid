import { Chip, Stack, Typography } from '@mui/material';
import { getSetting } from '../core/settings.js';
import { formatClock } from '../war/chain.js';

/** Your faction's chain: hits, time left (red when under the alert threshold) or cooldown. Renders nothing when idle. */
export default function ChainTimer({ chain, large = false }) {
  if (chain.phase === 'none') return null;
  const alertAt = Number(getSetting('chain_alert_at')) || 0;
  const low = chain.phase === 'running' && alertAt > 0 && chain.secondsLeft <= alertAt;
  const text = chain.phase === 'running' ? formatClock(chain.secondsLeft) : `Cooldown ${formatClock(chain.cooldownLeft)}`;
  const color = chain.phase === 'cooldown' ? 'default' : low ? 'error' : 'success';
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Typography variant={large ? 'h6' : 'body2'}>⛓ {chain.count.toLocaleString()}{chain.max ? `/${chain.max.toLocaleString()}` : ''} hits</Typography>
      <Chip size={large ? 'medium' : 'small'} color={color} label={text} />
      {chain.error && <Typography variant="caption" color="warning.main">stale: {chain.error}</Typography>}
    </Stack>
  );
}
