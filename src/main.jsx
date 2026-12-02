import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material';
import App from './ui/App.jsx';

// No CssBaseline here: it would restyle Torn's own page globally.
// The widget sits at z-index 99999 so it floats above Torn's page, so MUI's own layers (menus, tooltips, notices)
// must sit above that, or they open behind the widget and look like they did not open at all. Menus must not lock the
// page's scroll either: that would shift Torn's layout whenever one opens.
const LAYER = 100000;
const theme = createTheme({
  palette: { mode: 'dark' },
  zIndex: { modal: LAYER + 1, snackbar: LAYER + 2, tooltip: LAYER + 3 },
  components: {
    MuiModal: { defaultProps: { disableScrollLock: true } },
    MuiPopover: { defaultProps: { disableScrollLock: true } },
  },
});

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
