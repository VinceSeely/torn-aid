import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material';
import App from './ui/App.jsx';

// No CssBaseline here: it would restyle Torn's own page globally.
const theme = createTheme({ palette: { mode: 'dark' } });

const host = document.createElement('div');
host.id = 'torn-aid-root';
// bottom: 56px keeps clear of Torn's own bottom bar; max sizes keep the widget inside any window.
Object.assign(host.style, {
  position: 'fixed',
  left: '16px',
  bottom: '56px',
  maxWidth: 'calc(100vw - 32px)',
  maxHeight: 'calc(100dvh - 72px)',
  zIndex: '99999',
});
document.body.appendChild(host);

createRoot(host).render(
  <ThemeProvider theme={theme}>
    <App host={host} />
  </ThemeProvider>,
);
