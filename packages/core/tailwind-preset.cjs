/**
 * Shared Tailwind preset. Brand colours are CSS variables written at runtime by
 * <BrandProvider> from the branding configuration (src/config/brand.ts), so a
 * rebrand never requires touching component code.
 */
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: v('--brand-primary'),
          primary: v('--brand-primary'),
          accent: v('--brand-accent'),
          teal: v('--brand-teal'),
          navy: v('--brand-navy'),
          soft: v('--brand-soft'),
        },
        ink: {
          DEFAULT: v('--brand-navy'),
          muted: '#5b6b84',
          faint: '#8a97ab',
        },
        surface: {
          DEFAULT: '#ffffff',
          muted: '#f5f7fb',
          line: '#e4e9f2',
        },
      },
      fontFamily: {
        sans: ['var(--brand-font)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 32, 64, 0.04), 0 4px 16px rgba(16, 32, 64, 0.06)',
        lift: '0 8px 32px rgba(16, 32, 64, 0.14)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
    },
  },
  plugins: [],
};
