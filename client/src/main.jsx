import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import SuspendedAccess from './components/SuspendedAccess';
import './index.css';
import './styles/oryon-tokens.css';
import './styles/theme.css';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext'; // Importação do Provedor de Auth
import { appConfig, loadCompanyConfig } from './config/appConfig';

document.title = appConfig.brandName;
document.documentElement.dataset.oryonTheme = appConfig.theme === 'monochrome' ? 'pd' : 'atos';

loadCompanyConfig().then(() => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      {/* O AuthProvider envolve o App, dando acesso ao contexto */}
      <AuthProvider> 
        {appConfig.accessStatus === 'suspended' && window.location.pathname !== '/platform' ? <SuspendedAccess /> : <App />}
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)).catch(() => {
  const root = document.getElementById('root');
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = 'Não foi possível carregar esta empresa. Verifique sua conexão e tente novamente.';
  const retry = document.createElement('button');
  retry.textContent = 'Tentar novamente';
  retry.onclick = () => window.location.reload();
  root.replaceChildren(message, retry);
});
