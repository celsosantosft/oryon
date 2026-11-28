const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { encodeAsset, validateBranding } = require('../platform/branding');

test('logos SVG são rasterizadas e favicons recebem canvas de 32 pixels', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" fill="#047857"/></svg>');
    const logo = await encodeAsset(svg, 'logo');
    assert.equal(logo.extension, 'png');
    assert.equal((await sharp(logo.bytes).metadata()).width, 240);
    const favicon = await encodeAsset(svg, 'favicon');
    const metadata = await sharp(favicon.bytes).metadata();
    assert.equal(metadata.width, 32); assert.equal(metadata.height, 32);
    for (const content of ['<svg><script>alert(1)</script></svg>', '<svg><image href="file:///etc/passwd"/></svg>', '<svg><foreignObject/></svg>']) await assert.rejects(encodeAsset(Buffer.from(content), 'logo'));
    assert.throws(() => validateBranding({ primaryColor: 'red', secondaryColor: '#000000', themeMode: 'dark', systemName: 'ERP' }));
});
