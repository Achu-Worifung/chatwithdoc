import type { Config } from 'tailwindcss';

/**
 * The Variorum world — a critical-edition apparatus.
 * Tokens are defined as CSS custom properties in app/globals.css; this file
 * only maps them onto Tailwind's scale so utilities stay in the design system.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: 'var(--paper)',
          sunk: 'var(--paper-sunk)',
          raised: 'var(--paper-raised)',
        },
        ink: {
          DEFAULT: 'var(--ink)',
          soft: 'var(--ink-soft)',
          faint: 'var(--ink-faint)',
        },
        rubric: {
          DEFAULT: 'var(--rubric)',
          wash: 'var(--rubric-wash)',
        },
        rule: 'var(--rule)',
      },
      fontFamily: {
        reading: 'var(--font-reading)',
        chrome: 'var(--font-chrome)',
      },
      letterSpacing: {
        label: '0.14em',
        siglum: '0.06em',
      },
      maxWidth: {
        measure: '68ch',
        reading: '38rem',
      },
      transitionTimingFunction: {
        apparatus: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
