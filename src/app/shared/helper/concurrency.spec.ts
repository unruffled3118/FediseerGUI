import {mapWithConcurrency} from "./concurrency";

describe('mapWithConcurrency', () => {
  it('preserves the input order', async () => {
    const result = await mapWithConcurrency([3, 1, 2], 2, async value => value * 2);

    expect(result).toEqual([6, 2, 4]);
  });

  it('never runs more than the limit at once', async () => {
    let active = 0;
    let maximum = 0;

    await mapWithConcurrency(Array.from({length: 12}, (_, index) => index), 3, async () => {
      active++;
      maximum = Math.max(maximum, active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
    });

    expect(maximum).toBeLessThanOrEqual(3);
  });

  it('handles an empty list', async () => {
    expect(await mapWithConcurrency([], 5, async value => value)).toEqual([]);
  });
});
