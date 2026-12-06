/**
 * Returns the list of pages known to the pager after a page has loaded.
 *
 * The current page is always present, and the next page is added when the received page was full.
 * Deriving maxPage from this list means a filter that returns no pages cannot erase the pager.
 */
export function updatePageList(pages: number[], currentPage: number, pageWasFull: boolean): number[] {
  const result = [...pages];
  if (!result.includes(currentPage)) {
    result.push(currentPage);
  }
  if (pageWasFull && !result.includes(currentPage + 1)) {
    result.push(currentPage + 1);
  }

  return result.sort((a, b) => a - b);
}
