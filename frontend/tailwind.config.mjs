// Existing views use slate and zinc for surfaces, text, and rules. Keep their
// hierarchy when applying the light palette by resolving each role separately.
const neutral = (scale) => ({ slate: scale, zinc: scale, gray: scale, neutral: scale });
const surfaces = neutral({
  600: '#bdcce5',
  700: '#e2ebf9',
  800: '#edf3fc',
  900: '#f6f9ff',
  950: '#ffffff',
});
const ink = neutral({
  100: '#142653',
  200: '#203965',
  300: '#2d4671',
  400: '#435982',
  500: '#52678d',
  600: '#4c6288',
});
const rules = neutral({
  600: '#8da7d0',
  700: '#abbfe0',
  800: '#c0d0e9',
  900: '#d0dcef',
  950: '#dbe5f5',
});

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx,js,jsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['IBM Plex Mono', 'Consolas', 'monospace'],
      },
      colors: {
        cyber: {
          bg: '#f6f9ff',
          sidebar: '#ffffff',
          card: '#ffffff',
          elevated: '#edf3fc',
          primary: '#174bb5',
          secondary: '#286699',
          text: '#132d60',
          muted: '#4c6288',
          border: '#b3c5e3',
          danger: '#ae2b42',
          warning: '#825008',
        },
        // The existing accent utilities supply navigation, links, and actions.
        emerald: {
          100: '#e7efff',
          200: '#c7d9fa',
          300: '#8aace9',
          400: '#245cc1',
          500: '#174bb5',
          600: '#103d9b',
          700: '#12327b',
          800: '#668bc9',
          900: '#a5bde7',
          950: '#e4edff',
        },
        success: {
          pale: '#e2f4ee',
          border: '#9acdbd',
          ink: '#126448',
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      backgroundColor: {
        ...surfaces,
        cyan: { 900: '#e4f3f9', 950: '#eaf6fb', 600: '#176a91' },
        sky: { 900: '#e5f0fe', 950: '#edf5ff' },
        indigo: { 900: '#e7ebfc', 950: '#eff0ff' },
        purple: { 900: '#f1e8fa', 950: '#f6effc' },
        amber: { 900: '#fff0d7', 950: '#fff5e4' },
        orange: { 950: '#fff3e7' },
        rose: { 900: '#f9e3ea', 950: '#fdf0f3' },
        red: { 950: '#fcecf0' },
      },
      gradientColorStops: {
        ...surfaces,
        cyan: { 950: '#ecf6fc' },
        amber: { 950: '#fff4df' },
      },
      borderColor: rules,
      divideColor: rules,
      placeholderColor: ink,
      textColor: {
        ...ink,
        emerald: { 200: '#153a83', 300: '#19489f' },
        cyan: { 200: '#155771', 300: '#155d78', 400: '#1b617e' },
        sky: { 300: '#195586', 400: '#215f91' },
        blue: { 400: '#1a53a7' },
        indigo: { 300: '#414c9e' },
        purple: { 200: '#62348a', 300: '#673d8c', 400: '#6b4094' },
        violet: { 300: '#634297', 400: '#643c9c' },
        amber: { 200: '#784a0a', 300: '#7a4806', 400: '#825008', 500: '#815008', 600: '#74470b' },
        yellow: { 400: '#795300' },
        orange: { 400: '#8c440e' },
        rose: { 200: '#892e4e', 300: '#962e51', 400: '#a42f54' },
        red: { 300: '#962838', 400: '#a22d41' },
      },
      boxShadow: {
        sm: '0 1px 2px rgb(26 56 113 / 0.08)',
        DEFAULT: '0 1px 3px rgb(26 56 113 / 0.10)',
        md: '0 2px 5px rgb(26 56 113 / 0.10)',
        lg: '0 4px 10px rgb(26 56 113 / 0.11)',
        xl: '0 6px 16px rgb(26 56 113 / 0.11)',
        '2xl': '0 12px 30px rgb(26 56 113 / 0.14)',
      },
      borderRadius: {
        '2xl': '8px',
        xl: '6px',
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
};
