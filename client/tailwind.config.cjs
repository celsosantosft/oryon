/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx}'
  ],
  theme: {
    extend: {
      colors: {
        brand: 'var(--oryon-primary)',
        brandInk: 'var(--oryon-primary-text)',
        brandLink: 'var(--oryon-accent)',
        brandSoft: 'var(--oryon-accent-bg)',
      },
    }
  },
  safelist: ['bg-[#000000]'],
  plugins: []
};
