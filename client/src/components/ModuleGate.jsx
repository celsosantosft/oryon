import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canVisit, availableModules } from '../utils/moduleAccess';
import { EmptyState } from './oryon/ui';

export default function ModuleGate({ children }) {
    const { pathname } = useLocation();
    const { user } = useAuth();
    if (canVisit(pathname)) return children;
    const modules = availableModules(user?.role || '');
    if (pathname === '/' && modules.length) return <Navigate to={modules[0].path} replace />;
    return <section style={{ padding: 24 }}><EmptyState title="Recurso não incluído na sua assinatura" description="Consulte o responsável pela assinatura para alterar os recursos da empresa." />{modules.length > 0 && <nav aria-label="Módulos disponíveis"><h2>Módulos disponíveis</h2><div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>{modules.map(module => <Link className="ds-button ds-button--outline" key={module.id} to={module.path}>{module.name}</Link>)}</div></nav>}</section>;
}
