import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_SESSION_KEY, readPlatformSession, savePlatformSession } from './platformSession.js';

test('sessão da plataforma sobrevive ao refresh e expira após 4h sem atividade', () => {
    const items = new Map();
    const storage = { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
    const now = 100000;
    savePlatformSession({ token: 'owner-token', email: 'owner@example.com', lastActivity: now }, storage);
    assert.equal(readPlatformSession(storage, now + 1).token, 'owner-token');
    assert.ok(readPlatformSession(storage, now + 4 * 3600000 - 1));
    savePlatformSession({ ...readPlatformSession(storage, now), lastActivity: now + 3600000 }, storage);
    assert.ok(readPlatformSession(storage, now + 4 * 3600000));
    assert.equal(readPlatformSession(storage, now + 5 * 3600000), null);
    assert.equal(items.has(PLATFORM_SESSION_KEY), false);
    storage.setItem(PLATFORM_SESSION_KEY, '{broken');
    assert.equal(readPlatformSession(storage, now), null);
});
