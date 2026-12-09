import './layers.css';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {HashRouter} from 'react-router-dom';
import App from './App';
import {ConfirmProvider, ToastProvider} from './themes/LiquidGlassPrimitives';
import './style.css';
import './MobileShell.css';
import './WorkspacePolish.css';
import './Theme.css';
import './themes/ios26.css';
import './themes/ios26-workspace.css';
import './MobileInstallBanner.css';
import './Theme';
import {initMobileInstallCapture} from './MobileInstallBanner';
import {initServiceWorker} from './serviceWorker';

initMobileInstallCapture();
initServiceWorker();

const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
client.setQueryDefaults(['discover-view'],{gcTime:60*60*1000});
client.setQueryDefaults(['discover-last-location'],{gcTime:60*60*1000});
createRoot(document.getElementById('root')!).render(<React.StrictMode><QueryClientProvider client={client}><HashRouter><ToastProvider><ConfirmProvider><App/></ConfirmProvider></ToastProvider></HashRouter></QueryClientProvider></React.StrictMode>);
