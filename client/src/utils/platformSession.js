import { INACTIVITY_TIMEOUT_MS } from '../context/authSession.js';

export const PLATFORM_SESSION_KEY = 'oryon.platform.session';
export function readPlatformSession(storage = localStorage, now = Date.now()) {
    try {
        const session = JSON.parse(storage.getItem(PLATFORM_SESSION_KEY));
        if (typeof session?.token === 'string' && session.token && Number.isFinite(session.lastActivity)
            && session.lastActivity <= now && now - session.lastActivity < INACTIVITY_TIMEOUT_MS) return session;
    } catch { /* Invalid or unavailable browser storage requires a fresh login. */ }
    storage.removeItem(PLATFORM_SESSION_KEY);
    return null;
}
export function savePlatformSession(session, storage = localStorage) {
    storage.setItem(PLATFORM_SESSION_KEY, JSON.stringify(session));
}
