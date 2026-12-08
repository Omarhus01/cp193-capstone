/**
 * Links to Shamela, the online library of Islamic books the source chips open (ADR 0021): the
 * book's id and the id of the page, as in the content files' links.
 */
export function shamelaUrl(bookId: number, pageId: number): string {
  return `https://shamela.ws/book/${bookId}/${pageId}`;
}

/**
 * The link for a search result, or null when either id is missing or not a positive whole
 * number. A result without one is cited without a link, as on the surah page.
 */
export function shamelaUrlOrNull(bookId: number | null, pageId: number | null): string | null {
  const valid = (id: number | null): id is number => Number.isSafeInteger(id) && (id as number) > 0;
  return valid(bookId) && valid(pageId) ? shamelaUrl(bookId, pageId) : null;
}
