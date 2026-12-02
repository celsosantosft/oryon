import axios from 'axios';
import React, { useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FINANCE_PREVIEW_NOTICE } from '../utils/financePreview';
import { StatusBadge, Toast } from './oryon/ui';
import './finance-preview.css';

const financeRoles = ['admin', 'gerente', 'gerente_operacoes'];

export default function FinancePageLayout() {
    const { user } = useAuth();
    const { pathname, search } = useLocation();
    const [blocked, setBlocked] = useState(false);
    const oldPage = pathname.replace('/finance/preview', '/finance') + search;

    useEffect(() => {
        const reportBlocked = () => setBlocked(true);
        window.addEventListener(FINANCE_PREVIEW_NOTICE, reportBlocked);
        return () => window.removeEventListener(FINANCE_PREVIEW_NOTICE, reportBlocked);
    }, []);

    useEffect(() => {
        const interceptor = axios.interceptors.request.use(config => {
            if (['get', 'head', 'options'].includes((config.method || 'get').toLowerCase())) return config;
            window.dispatchEvent(new Event(FINANCE_PREVIEW_NOTICE));
            return Promise.reject(new Error('Prévia somente leitura'));
        });
        return () => axios.interceptors.request.eject(interceptor);
    }, []);

    if (!financeRoles.includes(user?.role)) return <Navigate to="/" replace />;

    return <div className="finance-preview">
        <div className="finance-preview-utility">
            <StatusBadge tone="neutral">Prévia · somente leitura</StatusBadge>
            <Link to={oldPage} className="ds-button ds-button--ghost">Ver versão atual</Link>
        </div>
        {blocked && (
            <div className="ds-shell-toast">
                <Toast tone="warning" onClose={() => setBlocked(false)}>Ação disponível na versão operacional.</Toast>
            </div>
        )}
        <Outlet />
    </div>;
}
