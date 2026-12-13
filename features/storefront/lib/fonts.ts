import { Fraunces, Young_Serif } from 'next/font/google';

/**
 * Brand display face for customer surfaces only (wordmark and headings); the dashboard keeps Geist.
 * Young Serif is the Housekind wordmark face (owner pick A, card #181): a sturdy, warm serif with a
 * single regular weight and no italic, so the storefront CSS turns off synthetic bold and italic.
 */
const display = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-stay-display',
  display: 'swap',
});

/** A signed guest name still reads as a signature: Fraunces italic, only on agreement and trip pages. */
const signature = Fraunces({
  subsets: ['latin'],
  style: ['italic'],
  variable: '--font-stay-signature',
  display: 'swap',
  preload: false,
});

export const storefrontFontClass = `${display.variable} ${signature.variable}`;
