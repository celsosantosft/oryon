const fields = require('../../shared/theme-colors.json');
module.exports = function validateThemeColors(colors) {
    if (!colors || typeof colors !== 'object' || Array.isArray(colors)) throw new Error('Paleta de cores inválida.');
    const keys = new Set(fields.map(field => field.key));
    const result = {};
    for (const [key, value] of Object.entries(colors)) {
        if (!keys.has(key) || typeof value !== 'string' || !/^#[a-f0-9]{6}$/i.test(value)) throw new Error('Informe uma cor válida no formato #RRGGBB.');
        result[key] = value;
    }
    return result;
};
