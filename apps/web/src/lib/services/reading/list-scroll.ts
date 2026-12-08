/**
 * An item in a list that scrolls on its own: where it sits (its top measured from the top of the
 * list's content, not from what is in view) and how tall it is, and how far the list is scrolled
 * and how tall its visible part is.
 */
export type ListScroll = {
  itemTop: number;
  itemHeight: number;
  listScrollTop: number;
  listHeight: number;
};

/**
 * How far to scroll the list so the item is in view, moving as little as possible: the list's
 * current scroll when the item is already in view, else just enough to bring it in at the nearer
 * edge. An item taller than the list shows from its top.
 */
export function scrollTopToShow({
  itemTop,
  itemHeight,
  listScrollTop,
  listHeight,
}: ListScroll): number {
  const itemBottom = itemTop + itemHeight;
  if (itemTop < listScrollTop || itemHeight > listHeight) {
    return itemTop;
  }
  if (itemBottom > listScrollTop + listHeight) {
    return itemBottom - listHeight;
  }
  return listScrollTop;
}
