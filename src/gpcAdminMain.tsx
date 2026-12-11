import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { GpcAdminPage } from './pages/GpcAdminPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GpcAdminPage />
  </StrictMode>
);
