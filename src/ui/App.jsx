import { useCallback, useState } from 'react';
import { Alert, Paper, Snackbar, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import ChainPanel from './ChainPanel.jsx';
import FlightPanel from './FlightPanel.jsx';
import SettingsPanel from './SettingsPanel.jsx';
import WarBar from './WarBar.jsx';
import WarPanel from './WarPanel.jsx';
import { alertUser } from '../core/notify.js';
import { getSetting, setSetting } from '../core/settings.js';
import { useChain } from '../war/useChain.js';
import { useWarData } from '../war/useWarData.js';
import ChainTimer from './ChainTimer.jsx';

export default function App() {
  const [view, setView] = useState(() => getSetting('view'));
  const [version, setVersion] = useState(0); // bumps when settings are saved
  const [toast, setToast] = useState(null);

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

  const panel = {
    flights: <FlightPanel key={version} />,
    war: <WarPanel war={war} />,
    chain: <ChainPanel war={war} chain={chain} key={version} />,
    settings: <SettingsPanel onSaved={() => { setVersion((v) => v + 1); choose(null, 'war'); }} />,
  }[view];

  return (
    <Stack spacing={1} alignItems="flex-end">
      {panel}
      <WarBar war={war.war} now={war.now} />
      {chain.phase !== 'none' && view !== 'chain' && (
        <Paper elevation={3} sx={{ p: 1, width: 480 }}><ChainTimer chain={chain} /></Paper>
      )}
      <ToggleButtonGroup size="small" exclusive value={view} onChange={choose} color="primary" sx={{ bgcolor: 'background.paper' }}>
        <ToggleButton value="flights">Flights</ToggleButton>
        <ToggleButton value="war">War</ToggleButton>
        <ToggleButton value="chain">Chain</ToggleButton>
        <ToggleButton value="settings">Settings</ToggleButton>
      </ToggleButtonGroup>
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        autoHideDuration={toast?.sticky ? null : 8000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert severity={toast?.severity ?? 'success'} variant="filled" onClose={() => setToast(null)}>{toast?.message}</Alert>
      </Snackbar>
    </Stack>
  );
}
