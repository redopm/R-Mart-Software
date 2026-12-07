import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WeighingScaleProvider } from './hooks/useWeighingScale';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <WeighingScaleProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </WeighingScaleProvider>
    </AuthProvider>
  </React.StrictMode>,
);
