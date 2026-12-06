import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { hydrate } from './ui/store';
import { FOCUS_GROUP } from './feedback/config';
import { FeedbackLayer } from './feedback/FeedbackLayer';
import './ui/styles.css';

registerSW({ immediate: true });

hydrate().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
      {FOCUS_GROUP ? <FeedbackLayer /> : null}
    </StrictMode>,
  );
});
