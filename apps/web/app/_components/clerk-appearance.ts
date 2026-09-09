/**
 * Clerk <SignIn> / <SignUp> restyled for the Variorum world: square corners,
 * no shadow, stone-and-ink palette, Archivo for the form chrome, rubric only
 * on interaction. The world's own heading is rendered by AuthShell, so Clerk's
 * header is hidden here.
 *
 * `variables` carry the broad strokes (corners, palette, face); `elements`
 * override the few things variables don't reach. Element keys Clerk no longer
 * recognises are ignored, and the variables still hold the look.
 */
export const authAppearance = {
  variables: {
    colorPrimary: '#1a1a17',
    colorText: '#1a1a17',
    colorTextSecondary: '#56564d',
    colorBackground: '#efefea',
    colorInputBackground: '#e7e7e2',
    colorInputText: '#1a1a17',
    colorDanger: '#9e2b25',
    colorNeutral: '#1a1a17',
    borderRadius: '0',
    fontFamily: 'var(--font-archivo), ui-sans-serif, system-ui, -apple-system, sans-serif',
    fontFamilyButtons:
      'var(--font-archivo), ui-sans-serif, system-ui, -apple-system, sans-serif',
    fontSize: '0.875rem',
  },
  elements: {
    cardBox: { boxShadow: 'none' },
    card: 'rounded-none border border-rule bg-paper-raised shadow-none',
    headerTitle: { display: 'none' },
    headerSubtitle: { display: 'none' },
    logoBox: { display: 'none' },
    dividerLine: 'bg-rule',
    dividerText: 'font-chrome uppercase tracking-label text-ink-faint',
    formFieldLabel: 'font-chrome text-ink-soft',
    formFieldInput:
      'rounded-none border-rule bg-paper text-ink shadow-none focus:border-ink',
    formButtonPrimary:
      'rounded-none bg-ink text-paper font-chrome font-medium tracking-wide normal-case shadow-none hover:bg-rubric focus:bg-rubric',
    socialButtonsBlockButton:
      'rounded-none border-rule bg-paper text-ink shadow-none hover:bg-paper-raised',
    footerActionLink:
      'font-chrome text-ink underline decoration-rule underline-offset-4 hover:text-rubric',
    footer: { background: 'transparent' },
  },
  layout: {
    socialButtonsPlacement: 'bottom',
    logoPlacement: 'none',
    showOptionalFields: true,
  },
} as const;

/**
 * Applied at <ClerkProvider> so every Clerk component inherits the world —
 * chiefly <UserButton> in the authenticated app header, whose popover
 * otherwise renders as a rounded, drop-shadowed card in Clerk's stock theme.
 * The `variables` carry palette / square corners / chrome face; the element
 * keys strip the shadow and round the few parts variables don't reach.
 * <SignIn>/<SignUp> layer authAppearance on top of this.
 */
export const baseAppearance = {
  variables: authAppearance.variables,
  elements: {
    userButtonPopoverCard: 'rounded-none border border-rule bg-paper-raised shadow-none',
    userButtonPopoverActionButton:
      'rounded-none font-chrome text-ink-soft hover:bg-paper-sunk hover:text-ink',
    userButtonPopoverFooter: { background: 'transparent' },
    userButtonAvatarBox: 'rounded-none',
    userButtonTrigger: 'rounded-none focus:shadow-none',
  },
} as const;
