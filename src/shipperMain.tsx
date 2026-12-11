import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ShipperPortal } from './pages/ShipperPortal';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ShipperPortal />
  </StrictMode>
);
