import { useEffect, useState } from 'react';
import { SvgIcon } from '@mui/material';

// The tab icons, drawn here as plain SVG so nothing has to be loaded and they take the text colour of whatever theme
// is in use. All are 24 x 24.

const FIST = (
  <g fill="currentColor">
    <rect x="4" y="5.5" width="3.8" height="8" rx="1.9" />
    <rect x="8.2" y="4" width="3.8" height="9.5" rx="1.9" />
    <rect x="12.4" y="4" width="3.8" height="9.5" rx="1.9" />
    <rect x="16.6" y="5.5" width="3.4" height="8" rx="1.7" />
    <path d="M4.2 12h15.6v3.2a5.8 5.8 0 0 1-5.8 5.8h-4a5.8 5.8 0 0 1-5.8-5.8z" />
    <rect x="1.8" y="13" width="9" height="3.6" rx="1.8" transform="rotate(-28 6.3 14.8)" />
  </g>
);

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

const ICONS = {
  // A plane seen from above, pointing up: a body, swept wings and a small tail.
  flights: <path fill="currentColor" d="M12 2c.83 0 1.5.67 1.5 1.5V8l8 5v2.2l-8-2.2v4.3l2.5 1.7V21l-4-1-4 1v-1.8l2.5-1.7V13l-8 2.2V13l8-5V3.5C10.5 2.67 11.17 2 12 2z" />,
  war: FIST,
  chain: (
    <g {...stroke}>
      <rect x="3.2" y="6.7" width="11.5" height="5.2" rx="2.6" transform="rotate(45 9 9.3)" />
      <rect x="9.3" y="12.1" width="11.5" height="5.2" rx="2.6" transform="rotate(45 15 14.7)" />
    </g>
  ),
  addiction: (
    <g transform="rotate(-45 12 12)">
      <rect x="2.5" y="8" width="19" height="8" rx="4" {...stroke} />
      <path d="M12 8v8" {...stroke} />
      <path d="M12 8h5.5a4 4 0 0 1 0 8H12z" fill="currentColor" stroke="none" />
    </g>
  ),
  settings: (
    <g {...stroke}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
      <circle cx="9" cy="12" r="2" />
    </g>
  ),
};

export function TabIcon({ name, size = 'small' }) {
  return (
    <SvgIcon fontSize={size} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </SvgIcon>
  );
}

const NARROW = '(max-width: 560px)';
// Torn PDA injects this bridge into its web view.
const inPda = () => typeof window !== 'undefined' && typeof window.flutter_inappwebview !== 'undefined';

/**
 * Whether the tab buttons should be icons only. `style` is the player's choice: 'icons', 'text', or 'auto', which means
 * icons on a narrow window (a phone) or inside Torn PDA, and labels with icons otherwise.
 */
export function useIconsOnly(style) {
  const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW) : null;
  const [narrow, setNarrow] = useState(() => (query ? query.matches : false));
  useEffect(() => {
    if (!query) return undefined;
    const on = () => setNarrow(query.matches);
    query.addEventListener?.('change', on);
    return () => query.removeEventListener?.('change', on);
  }, [query]);
  if (style === 'icons') return true;
  if (style === 'text') return false;
  return narrow || inPda();
}
