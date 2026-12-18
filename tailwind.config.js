/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        hope: {
          primary: '#7629D9',
          deep: '#4B168C',
          violet: '#A855F7',
          lavender: '#EBD5FF',
          bg: '#FBF7FF',
          pink: '#F5B8F4',
          text: '#191322',
          muted: '#645A75',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        hope: '0 20px 50px -12px rgba(118, 41, 217, 0.14)',
        'hope-sm': '0 8px 24px -6px rgba(118, 41, 217, 0.10)',
        'hope-glow': '0 10px 30px -5px rgba(118, 41, 217, 0.35)',
      },
    },
  },
  plugins: [],
};
