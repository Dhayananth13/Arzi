import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { SelfTestRunner } from './components/SelfTestRunner.tsx';
import './index.css';

const isSelfTest =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('selftest') === '1';

createRoot(document.getElementById('root')!).render(
  isSelfTest ? <SelfTestRunner /> : <App />
);
