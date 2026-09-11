import type { Appearance, StripeElementsOptionsClientSecret } from '@stripe/stripe-js';

/**
 * Stripe's Payment Element restyled for the Variorum world — same palette
 * and philosophy as clerk-appearance.ts (square corners, no shadow, stone-
 * and-ink palette, Archivo for the form chrome, rubric only on interaction).
 * Elements render inside a cross-origin iframe, so unlike Clerk's theme this
 * can't reach `var(--font-archivo)` — the actual font has to be handed to
 * Stripe via `fonts` below.
 */
const appearance: Appearance = {
  theme: 'flat',
  variables: {
    colorPrimary: '#1a1a17', // ink
    colorBackground: '#e7e7e2', // paper — input fill, matches Clerk's colorInputBackground
    colorText: '#1a1a17', // ink
    colorTextSecondary: '#56564d', // ink-soft
    colorTextPlaceholder: '#63635a', // ink-faint
    colorDanger: '#9e2b25', // rubric
    fontFamily: '"Archivo", ui-sans-serif, system-ui, sans-serif',
    fontSizeBase: '0.9375rem',
    borderRadius: '0px',
    spacingUnit: '4px',
  },
  rules: {
    '.Input': { border: '1px solid #c3c3b8', boxShadow: 'none' }, // rule
    '.Input:focus': { border: '1px solid #1a1a17', outline: '2px solid #9e2b25', outlineOffset: '2px', boxShadow: 'none' },
    '.Label': { color: '#56564d' },
    '.Tab': { border: '1px solid #c3c3b8', boxShadow: 'none' },
    '.Tab:hover': { border: '1px solid #1a1a17' },
    '.Tab--selected': { border: '1px solid #1a1a17', boxShadow: 'none' },
  },
};

export const stripeElementsOptions: Pick<StripeElementsOptionsClientSecret, 'appearance' | 'fonts'> = {
  appearance,
  fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600&display=swap' }],
};
