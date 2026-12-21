import type Stripe from 'stripe';

/**
 * NotaPF look for the Stripe Checkout page, sent with every session so it does not
 * depend on the account's dashboard branding (olive green by default).
 * Colors follow the product: white background and blue accent.
 */
const BRAND_LOGO_URL =
  'https://emissa.kodenk.com.br/brand/notapf/notapf-azul.png';

export const CHECKOUT_BRANDING: Stripe.Checkout.SessionCreateParams.BrandingSettings =
  {
    display_name: 'NotaPF',
    background_color: '#ffffff',
    button_color: '#0c50c5',
    border_style: 'rounded',
    font_family: 'inter',
    logo: { type: 'url', url: BRAND_LOGO_URL },
    icon: { type: 'url', url: 'https://emissa.kodenk.com.br/icon-192.png' },
  };
