import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { CarrierPortal } from './pages/CarrierPortal';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CarrierPortal />
  </StrictMode>
);
