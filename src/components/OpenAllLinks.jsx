import { Button, useToast } from '../ui';
import { socialLinks, openLinks, openAllMessage } from '../lib/socials';

/* Open all: every link on file for a lead (website, Instagram, Facebook,
 * Maps and the rest) in its own tab from one tap, so the research before a
 * call is one click. Drawn only when there are two or more links; with one,
 * its own chip is the tap. A blocked pop up is named in the toast. */
export default function OpenAllLinks({ lead, variant = 'ghost', size = 'md', className }) {
  const toast = useToast();
  const links = socialLinks(lead);
  if (links.length < 2) return null;
  const go = () => {
    const res = openLinks(links.map(l => l.url));
    if (res.blocked) toast.error(openAllMessage(res)); else toast.success(openAllMessage(res));
  };
  return (
    <Button variant={variant} size={size} icon="LinkExternal01" onClick={go} className={className} aria-label={`Open all ${links.length} links in new tabs`}>
      Open all {links.length}
    </Button>
  );
}
