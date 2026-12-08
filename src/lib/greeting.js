/* Home's greeting (Less Clutter): the top bar's title on the first tab. Morning before noon, Afternoon until five, Evening after. */
export const greetingOf = (h, name = 'Rob') => (h < 12 ? `Morning, ${name}` : h < 17 ? `Afternoon, ${name}` : `Evening, ${name}`);
