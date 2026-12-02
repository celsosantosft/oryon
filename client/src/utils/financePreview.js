import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';

const prefix = '/finance/preview';
export const FINANCE_PREVIEW_NOTICE = 'oryon:finance-preview-readonly';
export const financePreviewLabels = {
    dashboard: 'Visão geral e DRE',
    transactions: 'Contas a pagar e receber',
    expenses: 'Relatório de despesas',
    settings: 'Plano de contas',
    marketing: 'Marketing e tráfego',
    goals: 'Metas e objetivos'
};

export const isFinancePreviewPath = (path) => path === prefix || path.startsWith(prefix + '/');
export const financePreviewPath = (path) => isFinancePreviewPath(path) ? path : path.replace(/^\/finance(?=\/|$)/, prefix);

export function notifyFinancePreview() {
    window.dispatchEvent(new Event(FINANCE_PREVIEW_NOTICE));
}

function blockWrite() {
    const message = 'Esta prévia é somente leitura. Nenhum registro foi alterado.';
    notifyFinancePreview();
    return Promise.reject(Object.assign(new Error(message), { response: { data: { error: message } } }));
}

export const financePreviewApi = {
    get: (...args) => axios.get(...args),
    post: blockWrite,
    put: blockWrite,
    delete: blockWrite
};

export function useFinancePreview() {
    return isFinancePreviewPath(useLocation().pathname);
}

export function useFinanceApi() {
    return useFinancePreview() ? financePreviewApi : axios;
}

export function useFinanceNavigate() {
    const preview = useFinancePreview();
    const navigate = useNavigate();
    return (path) => navigate(preview ? financePreviewPath(path) : path);
}
