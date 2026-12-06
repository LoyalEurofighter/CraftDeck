/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#090d16',
          900: '#0f1624',
          850: '#141d2e',
          800: '#1a253a',
          700: '#24324d',
        },
      },
    },
  },
  plugins: [],
};
