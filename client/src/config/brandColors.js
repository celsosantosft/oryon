const channels = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));

export function luminance(hex) {
    const [r, g, b] = channels(hex).map(channel => channel / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

// Reserve contrast for the 18% active tint on top of slate-800.
export function darkAccent(hex) {
    const rgb = channels(hex);
    const background = [30, 41, 59];
    const toHex = values => '#' + values.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
    for (let step = 0; step <= 100; step++) {
        const candidate = rgb.map(n => n + (255 - n) * step / 100);
        const tint = background.map((n, i) => n * 0.82 + candidate[i] * 0.18);
        if ((luminance(toHex(candidate)) + 0.05) / (luminance(toHex(tint)) + 0.05) >= 4.5) {
            return toHex(candidate);
        }
    }
    return '#ffffff';
}
