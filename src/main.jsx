import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { SiteDataProvider } from './context/SiteDataContext.jsx';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <SiteDataProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </SiteDataProvider>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  </StrictMode>
);
