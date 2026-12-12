import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {OfflineIndicator} from './components/PWAInstallButton.tsx';
import {AdaptiveDisplayProvider} from './context/AdaptiveDisplayContext.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <AdaptiveDisplayProvider>
    <App />
    <OfflineIndicator />
  </AdaptiveDisplayProvider>,
);
