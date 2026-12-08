/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          50:  '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
        },
        surface: {
          0: '#ffffff',
          1: '#fffbf7',
          2: '#f8fafc',
          3: '#f1f5f9',
        },
        ink: {
          primary:   '#0f172a',
          secondary: '#334155',
          tertiary:  '#64748b',
          disabled:  '#94a3b8',
          inverse:   '#ffffff',
        },
        status: {
          success: '#16a34a',
          warning: '#d97706',
          danger:  '#dc2626',
          info:    '#ea580c',
        }
      },
      boxShadow: {
        card:   '0 1px 3px 0 rgba(15,23,42,0.06), 0 1px 2px -1px rgba(15,23,42,0.04)',
        elevated:'0 8px 24px -4px rgba(15,23,42,0.08), 0 2px 6px -1px rgba(15,23,42,0.04)',
        focus:  '0 0 0 3px rgba(234,88,12,0.22)',
      },
      borderRadius: {
        xl2: '1rem',
        xl3: '1.25rem',
      }
    },
  },
  plugins: [],
}
