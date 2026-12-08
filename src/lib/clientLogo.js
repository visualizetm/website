import { safeHref } from './safeUrl';

/* A client's logo for the CRM (Less Clutter): the showcase's logo, then the brand kit's dark logo, then its light one, each
 * through safeHref so a stored javascript: or data: link never reaches an img. '' when there is none. */
export const logoOf = (lead) => {
  const sh = lead?.showcase || {};
  return safeHref(sh.logoUrl) || safeHref(sh.brand?.logo?.dark) || safeHref(sh.brand?.logo?.light) || '';
};
