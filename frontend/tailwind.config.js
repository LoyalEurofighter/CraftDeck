/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
      },
      colors: {
        claude: {
          bg: 'rgb(var(--bg-main) / <alpha-value>)',
          sidebar: 'rgb(var(--bg-sidebar) / <alpha-value>)',
          card: 'rgb(var(--bg-card) / <alpha-value>)',
          elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
          input: 'rgb(var(--bg-input) / <alpha-value>)',
          border: 'rgb(var(--border-subtle) / <alpha-value>)',
          borderStrong: 'rgb(var(--border-strong) / <alpha-value>)',
          text: 'rgb(var(--text-primary) / <alpha-value>)',
          muted: 'rgb(var(--text-secondary) / <alpha-value>)',
          faint: 'rgb(var(--text-faint) / <alpha-value>)',
          accent: 'rgb(var(--accent) / <alpha-value>)',
          accentHover: 'rgb(var(--accent-hover) / <alpha-value>)',
          accentFg: 'rgb(var(--accent-fg) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
};
