import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { App } from './app';

createRoot(document.getElementById('app') as HTMLElement).render(<App />);
