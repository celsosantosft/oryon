import { useSyncExternalStore } from 'react';

const system = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const snapshot = () => root.classList.contains('dark') ? 'dark' : 'light';
const listeners = new Set();

function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function preference() {
    try { return localStorage.getItem('theme'); } catch { return null; }
}

let saved = preference();
function apply() {
    root.classList.toggle('dark', saved === 'dark' || (saved !== 'light' && system.matches));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', snapshot() === 'dark' ? '#020617' : '#ffffff');
    listeners.forEach(listener => listener());
}

system.addEventListener('change', apply);
window.addEventListener('storage', event => {
    if (event.key === 'theme' || event.key === null) {
        saved = preference();
        apply();
    }
});
apply();

function toggleTheme() {
    saved = snapshot() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', saved); } catch { /* Preferência só nesta sessão. */ }
    apply();
}

export function useTheme() {
    return { theme: useSyncExternalStore(subscribe, snapshot), toggleTheme };
}
