import { useState } from 'react';
import { Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import FlightPanel from './FlightPanel.jsx';
import WarPanel from './WarPanel.jsx';
import { getStored, setStored } from '../core/gm.js';

const PANELS = { flights: FlightPanel, war: WarPanel };

export default function App() {
  const [view, setView] = useState(() => getStored('view', 'flights'));

  function choose(_, next) {
    const value = next ?? 'hidden'; // clicking the active button hides the panel
    setView(value);
    setStored('view', value);
  }

  const Panel = PANELS[view];
  return (
    <Stack spacing={1} alignItems="flex-end">
      {Panel && <Panel />}
      <ToggleButtonGroup size="small" exclusive value={view} onChange={choose} color="primary" sx={{ bgcolor: 'background.paper' }}>
        <ToggleButton value="flights">Flights</ToggleButton>
        <ToggleButton value="war">War</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}
