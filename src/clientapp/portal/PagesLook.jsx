import { pagesStyles } from './pages.styles';

/** The look of every page but Home, in a file of its own: the first open is Home, and it waits for none of this. */
export default function PagesLook() { return <style>{pagesStyles}</style>; }
