import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { FirebaseAuthProvider } from './contexts/FirebaseAuthContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FirestoreErrorBoundary>
      <FirebaseAuthProvider>
        <App />
      </FirebaseAuthProvider>
    </FirestoreErrorBoundary>
  </StrictMode>,
);
