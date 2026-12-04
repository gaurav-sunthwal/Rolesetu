import { loadFont } from '@remotion/google-fonts/Inter';

export const { fontFamily } = loadFont('normal', {
  weights: ['500', '600', '700', '800', '900'],
  subsets: ['latin'],
});

// Close to the dashboard's own tokens (globals.css), converted from oklch.
export const C = {
  primary: '#2F5BEA',
  yellow: '#FFD21F',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#E11D48',
  dangerBg: '#FFE4E6',
  ink: '#14161F',
  muted: '#6B7280',
  line: '#E5E7EB',
  soft: '#F4F5F8',
  white: '#FFFFFF',
};
