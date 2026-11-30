/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        surface2: v('surface2'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        accent: v('accent'),
        accent2: v('accent2'),
        brand: v('brand'),
        onaccent: v('on-accent'),
        s1: '#2FBF71',
        s2: '#F5A524',
        s3: '#EF4444',
        s4: '#3B82F6',
        rlow: '#2FBF71',
        rmed: '#EAB308',
        rhigh: '#EF4444',
        rcrit: '#A855F7',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
