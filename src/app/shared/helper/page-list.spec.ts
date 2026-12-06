import {updatePageList} from "./page-list";

describe('updatePageList', () => {
  it('adds the next page when the current page was full', () => {
    expect(updatePageList([1], 1, true)).toEqual([1, 2]);
  });

  it('keeps the list non-empty when a filter resets it', () => {
    expect(updatePageList([], 1, false)).toEqual([1]);
    expect(Math.max(...updatePageList([], 1, false))).toBe(1);
  });

  it('adds a visited page only once', () => {
    expect(updatePageList([1, 2], 2, true)).toEqual([1, 2, 3]);
    expect(updatePageList([1, 2, 3], 2, false)).toEqual([1, 2, 3]);
  });
});
