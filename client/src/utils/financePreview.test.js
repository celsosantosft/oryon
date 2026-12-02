import { test } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { financePreviewApi, financePreviewPath, isFinancePreviewPath, FINANCE_PREVIEW_NOTICE } from './financePreview.js';

test('preserves the preview when following financial links and does not capture unrelated routes', () => {
    assert.equal(financePreviewPath('/finance/transactions?sem_data=1'), '/finance/preview/transactions?sem_data=1');
    assert.equal(financePreviewPath('/finance/preview/dashboard'), '/finance/preview/dashboard');
    assert.equal(financePreviewPath('/orders'), '/orders');
    assert.equal(isFinancePreviewPath('/finance/preview'), true);
    assert.equal(isFinancePreviewPath('/finance/preview-other'), false);
});

test('sends reads through the regular client and blocks every mutation before transport', async () => {
    const priorAdapter = axios.defaults.adapter;
    const priorWindow = globalThis.window;
    const calls = [];
    const fakeWindow = new EventTarget();
    globalThis.window = fakeWindow;
    let notices = 0;
    fakeWindow.addEventListener(FINANCE_PREVIEW_NOTICE, () => notices++);
    axios.defaults.adapter = async (request) => {
        calls.push(request.method);
        return { data: [42], status: 200 };
    };
    try {
        assert.deepEqual((await financePreviewApi.get('/api/finance/transactions')).data, [42]);
        for (const method of ['post', 'put', 'delete']) {
            await assert.rejects(financePreviewApi[method]('/api/finance/transactions'), /somente leitura/);
        }
        assert.deepEqual(calls, ['get']);
        assert.equal(notices, 3);
    } finally {
        axios.defaults.adapter = priorAdapter;
        if (priorWindow === undefined) delete globalThis.window;
        else globalThis.window = priorWindow;
    }
});
