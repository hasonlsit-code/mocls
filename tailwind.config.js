/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#142331',
        'midnight-deep': '#0c1620',
        forest: '#263C31',
        wood: '#79593F',
        'wood-dark': '#523A28',
        campfire: '#F6A34B',
        'campfire-glow': '#FFB86C',
        ivory: '#EDE2CB',
        'ivory-muted': '#C8BCA4',
        sage: '#879A82',
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        hearth: '0 12px 40px -8px rgba(10, 18, 26, 0.72), 0 0 24px -6px rgba(246, 163, 75, 0.16)',
        ember: '0 0 20px rgba(246, 163, 75, 0.35)',
      },
    },
  },
  plugins: [],
};
