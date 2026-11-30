import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material';
import FlightPanel from './ui/FlightPanel.jsx';

// No CssBaseline here: it would restyle Torn's own page globally.
const theme = createTheme({ palette: { mode: 'dark' } });

const host = document.createElement('div');
host.id = 'torn-aid-root';
Object.assign(host.style, { position: 'fixed', right: '16px', bottom: '16px', zIndex: '99999' });
document.body.appendChild(host);

createRoot(host).render(
  <ThemeProvider theme={theme}>
    <FlightPanel />
  </ThemeProvider>,
);
