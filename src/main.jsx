import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material';
import { setSetting } from './core/settings.js';
import App from './ui/App.jsx';
import ErrorBoundary from './ui/ErrorBoundary.jsx';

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

// The outer guard is the last resort: if the whole app fails to draw, a plain message with the version is shown instead
// of nothing at all, and the saved layout can be cleared.
createRoot(host).render(
  <ErrorBoundary plain onReset={() => { setSetting('view', 'flights'); setSetting('collapsed', false); setSetting('position', null); }}>
    <ThemeProvider theme={theme}>
      <App host={host} />
    </ThemeProvider>
  </ErrorBoundary>,
);
