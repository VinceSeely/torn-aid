import { useCallback, useState } from 'react';
import { Alert, Button, Paper, Snackbar, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import AddictionPanel from './AddictionPanel.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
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
import { TabIcon, useIconsOnly } from './icons.jsx';
import { useDraggable } from './useDraggable.js';

const TABS = [['flights', 'Flights'], ['war', 'War'], ['chain', 'Chain'], ['addiction', 'Addiction'], ['settings', 'Settings']];

export default function App({ host }) {
  const [view, setView] = useState(() => getSetting('view'));
  const [version, setVersion] = useState(0); // bumps when settings are saved
  const [toast, setToast] = useState(null);
  const [collapsed, setCollapsed] = useState(() => getSetting('collapsed'));

  // options: severity ('success' | 'warning' | 'error'), sticky (stays until dismissed)
  const onAlert = useCallback((message, { severity = 'success', sticky = false } = {}) => {
    alertUser();
    setToast({ message, severity, sticky, key: Date.now() });
  }, []);
  const drag = useDraggable(host);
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
  // Forget the saved layout (open tab, collapsed state, position), for when a saved value is what broke a tab.
  function resetLayout() {
    setSetting('view', 'flights');
    setSetting('collapsed', false);
    drag.reset();
    setView('flights');
    setCollapsed(false);
  }

  const keySaved = (result, saved = true) => {
    if (result) setToast({ message: result.text, severity: result.severity, sticky: false, key: Date.now() });
    if (saved) setVersion((v) => v + 1);
  };
  const panel = {
    flights: <FlightPanel key={version} onKeySaved={keySaved} />,
    war: <WarPanel war={war} onKeySaved={keySaved} />,
    chain: <ChainPanel war={war} chain={chain} key={version} onKeySaved={keySaved} />,
    addiction: <AddictionPanel key={version} onKeySaved={keySaved} />,
    settings: <SettingsPanel onResetPosition={drag.reset} onSaved={() => { setVersion((v) => v + 1); choose(null, 'war'); }} />,
  }[view];

  const chainRunning = chain.phase !== 'none';
  // On a phone or in Torn PDA the tabs are icons only (a plane, a fist, a chain, a pill, sliders); the player can force either.
  const iconsOnly = useIconsOnly(getSetting('tab_style'));
  const chainLabel = chain.phase === 'running' ? formatClock(chain.secondsLeft) : `cooldown ${formatClock(chain.cooldownLeft)}`;

  return (
    <Stack spacing={1} alignItems="flex-start" sx={{ maxWidth: '100%' }}>
      {collapsed ? (
        // Folded down: alerts and polling carry on, since they live in the hooks above.
        <Button size="small" variant="contained" color={chainRunning ? 'success' : 'inherit'} onClick={() => !drag.wasDragged() && toggleCollapsed()} {...drag.handlers} title="Click to open, drag to move" sx={{ bgcolor: chainRunning ? undefined : 'background.paper', touchAction: 'none', cursor: 'grab' }}>
          ▸ Torn Aid{chainRunning ? ` · ⛓ ${chain.count.toLocaleString()} · ${chainLabel}` : ''}
        </Button>
      ) : (
        <>
          {/* A crash while a tab draws stays inside that tab: the buttons below keep working, and the message shows what failed. */}
          <ErrorBoundary key={view} label={'The ' + view + ' tab'} onSwitch={view === 'flights' ? undefined : () => choose(null, 'flights')} onReset={resetLayout}>
            {panel}
          </ErrorBoundary>
          <WarBar war={war.war} now={war.now} />
          {chainRunning && view !== 'chain' && (
            <Paper elevation={3} sx={stripSx}><ChainTimer chain={chain} /></Paper>
          )}
          <Stack direction="row" spacing={1} sx={{ maxWidth: '100%' }}>
            <Button size="small" onClick={toggleCollapsed} title="Collapse" sx={{ bgcolor: 'background.paper', minWidth: 0 }}>▾</Button>
            <Button size="small" {...drag.handlers} title="Drag to move" aria-label="Drag to move" sx={{ bgcolor: 'background.paper', minWidth: 0, touchAction: 'none', cursor: 'grab', '&:active': { cursor: 'grabbing' } }}>⠿</Button>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={choose} color="primary" sx={{ bgcolor: 'background.paper', flexWrap: 'wrap' }}>
              {TABS.map(([value, label]) => (
                <ToggleButton key={value} value={value} aria-label={label} title={label} sx={iconsOnly ? { px: 1.25 } : undefined}>
                  <TabIcon name={value} />
                  {!iconsOnly && <span style={{ marginLeft: 6 }}>{label}</span>}
                </ToggleButton>
              ))}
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
