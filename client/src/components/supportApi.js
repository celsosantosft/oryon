import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function useTenantRequest() {
    const { API_BASE_URL, token } = useAuth();
    return useCallback(async (path, options = {}) => {
        const response = await fetch(API_BASE_URL + path, {
            ...options, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Não foi possível concluir a operação.');
        return data;
    }, [API_BASE_URL, token]);
}

export const post = (request, path, body) => request('/support' + path, { method: 'POST', body: JSON.stringify(body) });
export const timestamp = value => new Date(value.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Fortaleza',
});

export function useSupportQuery(request, path) {
    const [result, setResult] = useState({});
    const [version, setVersion] = useState(0);
    const refresh = useCallback(() => setVersion(n => n + 1), []);
    useEffect(() => {
        if (!path) return;
        let controller;
        const load = async () => {
            if (document.hidden) return;
            controller?.abort();
            const current = controller = new AbortController();
            try {
                const data = await request('/support' + path, { signal: current.signal });
                if (!current.signal.aborted) setResult({ path, data });
            } catch {
                if (!current.signal.aborted) setResult({ path, error: true });
            }
        };
        load();
        const timer = setInterval(load, 30000);
        document.addEventListener('visibilitychange', load);
        return () => {
            controller?.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', load);
        };
    }, [request, path, version]);
    return { ...(result.path === path && path ? result : {}), refresh };
}
