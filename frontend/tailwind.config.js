/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        abyss: {
          bg: '#030B12',
          deep: '#071722',
          surface: '#0C202D',
          border: '#1B3543',
          accent: '#36E5D0',
          blue: '#4DA8FF',
          text: '#F1F7FA',
          muted: '#ABC0CD',
          healthy: '#42D6A4',
          moderate: '#F5B94C',
          critical: '#FF626D',
        },
      },
      fontFamily: {
        heading: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
