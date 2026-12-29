import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import HostPage from './pages/HostPage.jsx';
import PlayerPage from './pages/PlayerPage.jsx';

const isHost = window.location.pathname.startsWith('/host');

createRoot(document.getElementById('root')).render(
  <StrictMode>{isHost ? <HostPage /> : <PlayerPage />}</StrictMode>
);
