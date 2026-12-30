import { safeHref } from './safeUrl';

/* A client's logo for the CRM (Less Clutter): the showcase's logo, then the brand kit's dark logo, then its light one, then the
 * link saved on the record's brand, each through safeHref so a stored javascript: or data: link never reaches an img. '' when
 * there is none. */
export const logoOf = (lead) => {
  const sh = lead?.showcase || {};
  return safeHref(sh.logoUrl) || safeHref(sh.brand?.logo?.dark) || safeHref(sh.brand?.logo?.light) || safeHref(lead?.brand?.logoLink) || '';
};

/* The file a logo tile asks for: on Cloudinary with the empty space round the mark trimmed off, 480px wide at most, in the
 * browser's best format (an SVG as a PNG, since a trimmed one is a picture). A link that already asks for a change, and any
 * other host, come back as they are. */
const UPLOADED = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?![a-z]{1,3}_[^/]+\/)(.+)$/i;
export const logoSrc = (url) => String(url || '').replace(UPLOADED, (_, head, file) => `${head}e_trim/c_limit,w_480/${/\.svg($|[?#])/i.test(file) ? 'f_png' : 'f_auto,q_auto'}/${file}`);

/* How big a logo is drawn in its tile, as shares of the tile's width and height, so a wide wordmark and a round badge carry the
 * same weight: every logo gets the area of a square 60% of the tile's height, at its own proportions, never over 76% of the
 * width or 66% of the height. A file that gives no size gets the square's box. */
export const logoFit = (naturalWidth, naturalHeight, tileRatio = 1) => {
  const shape = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
  const width = 0.6 * Math.sqrt(shape) / tileRatio;
  const height = 0.6 / Math.sqrt(shape);
  const k = Math.min(1, 0.76 / width, 0.66 / height);
  return { width: width * k, height: height * k };
};
