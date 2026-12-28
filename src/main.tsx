import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {AdaptiveDisplayProvider} from './context/AdaptiveDisplayContext.tsx';
import {MediaProvider} from './context/MediaContext.tsx';
import './index.css';

if (import.meta.env.PROD) {
  registerSW({immediate: true});
}

createRoot(document.getElementById('root')!).render(
  <AdaptiveDisplayProvider>
    <MediaProvider>
      <App />
    </MediaProvider>
  </AdaptiveDisplayProvider>,
);
