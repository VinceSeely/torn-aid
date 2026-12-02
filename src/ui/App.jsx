import { useCallback, useState } from 'react';
import { Alert, Button, Paper, Snackbar, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import ChainPanel from './ChainPanel.jsx';
import FlightPanel from './FlightPanel.jsx';
import SettingsPanel from './SettingsPanel.jsx';
import WarBar from './WarBar.jsx';
import WarPanel from './WarPanel.jsx';
import { alertUser } from '../core/notify.js';
import { getSetting, setSetting } from '../core/settings.js';
import { formatClock } from '../war/chain.js';
import { useChain } from '../war/useChain.js';
import { useWarData } from '../war/useWarData.js';
import ChainTimer from './ChainTimer.jsx';
import { stripSx } from './layout.js';

export default function App() {
  const [view, setView] = useState(() => getSetting('view'));
  const [version, setVersion] = useState(0); // bumps when settings are saved
  const [toast, setToast] = useState(null);
  const [collapsed, setCollapsed] = useState(() => getSetting('collapsed'));

  // options: severity ('success' | 'warning' | 'error'), sticky (stays until dismissed)
  const onAlert = useCallback((message, { severity = 'success', sticky = false } = {}) => {
    alertUser();
    setToast({ message, severity, sticky, key: Date.now() });
  }, []);
  const war = useWarData(version, onAlert);
  const chain = useChain(version, war.now, onAlert);

  function choose(_, next) {
    const value = next ?? 'hidden'; // clicking the active button hides the panel
    setView(value);
    setSetting('view', value);
  }

  function toggleCollapsed() {
    setCollapsed((c) => {
      setSetting('collapsed', !c);
      return !c;
    });
  }

  // The key prompt reports whether its check worked; panels reload only when a key was actually saved.
  const keySaved = (result, saved = true) => {
    if (result) setToast({ message: result.text, severity: result.severity, sticky: false, key: Date.now() });
    if (saved) setVersion((v) => v + 1);
  };
  const panel = {
    flights: <FlightPanel key={version} onKeySaved={keySaved} />,
    war: <WarPanel war={war} onKeySaved={keySaved} />,
    chain: <ChainPanel war={war} chain={chain} key={version} onKeySaved={keySaved} />,
    settings: <SettingsPanel onSaved={() => { setVersion((v) => v + 1); choose(null, 'war'); }} />,
  }[view];

  const chainRunning = chain.phase !== 'none';
  const chainLabel = chain.phase === 'running' ? formatClock(chain.secondsLeft) : `cooldown ${formatClock(chain.cooldownLeft)}`;

  return (
    <Stack spacing={1} alignItems="flex-start" sx={{ maxWidth: '100%' }}>
      {collapsed ? (
        // Folded down: alerts and polling carry on, since they live in the hooks above.
        <Button size="small" variant="contained" color={chainRunning ? 'success' : 'inherit'} onClick={toggleCollapsed} sx={{ bgcolor: chainRunning ? undefined : 'background.paper' }}>
          ▸ Torn Aid{chainRunning ? ` · ⛓ ${chain.count.toLocaleString()} · ${chainLabel}` : ''}
        </Button>
      ) : (
        <>
          {panel}
          <WarBar war={war.war} now={war.now} />
          {chainRunning && view !== 'chain' && (
            <Paper elevation={3} sx={stripSx}><ChainTimer chain={chain} /></Paper>
          )}
          <Stack direction="row" spacing={1} sx={{ maxWidth: '100%' }}>
            <Button size="small" onClick={toggleCollapsed} title="Collapse" sx={{ bgcolor: 'background.paper', minWidth: 0 }}>▾</Button>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={choose} color="primary" sx={{ bgcolor: 'background.paper', flexWrap: 'wrap' }}>
              <ToggleButton value="flights">Flights</ToggleButton>
              <ToggleButton value="war">War</ToggleButton>
              <ToggleButton value="chain">Chain</ToggleButton>
              <ToggleButton value="settings">Settings</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
        </>
      )}
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        autoHideDuration={toast?.sticky ? null : 8000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
      >
        <Alert severity={toast?.severity ?? 'success'} variant="filled" onClose={() => setToast(null)}>{toast?.message}</Alert>
      </Snackbar>
    </Stack>
  );
}
