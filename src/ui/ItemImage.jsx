import { useState } from 'react';
import { Box } from '@mui/material';

// Torn serves item pictures from its own site, and this script runs on torn.com, so a plain <img> needs no
// extra permission. If one fails to load (an item with no picture, or the page offline), it is dropped
// rather than shown as a broken icon.
export const itemImageUrl = (id) => `https://www.torn.com/images/items/${id}/large.png`;

export default function ItemImage({ id, name = '', size = 28 }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Box component="span" sx={{ display: 'inline-block', width: size, height: size, flexShrink: 0 }} />;
  return (
    <Box
      component="img"
      src={itemImageUrl(id)}
      alt={name}
      title={name}
      loading="lazy"
      onError={() => setFailed(true)}
      sx={{ width: size, height: size, objectFit: 'contain', verticalAlign: 'middle', flexShrink: 0 }}
    />
  );
}
