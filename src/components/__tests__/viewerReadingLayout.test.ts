import { describe, expect, it } from 'vitest';
import { resolveBookSpreadPair } from '../ViewerReadingHelpers';

describe('resolveBookSpreadPair (Two-Page Book Spread Math)', () => {
  it('handles 1-page PDF gracefully as solo left page', () => {
    expect(resolveBookSpreadPair(0, 1, true)).toEqual({
      leftPageIndex: 0,
      rightPageIndex: null,
      prevSpreadPage: null,
      nextSpreadPage: null,
    });
    expect(resolveBookSpreadPair(0, 1, false)).toEqual({
      leftPageIndex: 0,
      rightPageIndex: null,
      prevSpreadPage: null,
      nextSpreadPage: null,
    });
  });

  it('shows Page 1 as standalone Cover when coverStandalone=true, then pairs [1,2], [3,4], [5,null]', () => {
    // Cover Page 1 (index 0)
    expect(resolveBookSpreadPair(0, 6, true)).toEqual({
      leftPageIndex: null,
      rightPageIndex: 0,
      prevSpreadPage: null,
      nextSpreadPage: 1,
    });

    // Spread [1, 2] whether active page is left (1) or right (2)
    expect(resolveBookSpreadPair(1, 6, true)).toEqual({
      leftPageIndex: 1,
      rightPageIndex: 2,
      prevSpreadPage: 0,
      nextSpreadPage: 3,
    });
    expect(resolveBookSpreadPair(2, 6, true)).toEqual({
      leftPageIndex: 1,
      rightPageIndex: 2,
      prevSpreadPage: 0,
      nextSpreadPage: 3,
    });

    // Spread [3, 4]
    expect(resolveBookSpreadPair(3, 6, true)).toEqual({
      leftPageIndex: 3,
      rightPageIndex: 4,
      prevSpreadPage: 1,
      nextSpreadPage: 5,
    });

    // Final solo back cover (index 5 of 6 pages)
    expect(resolveBookSpreadPair(5, 6, true)).toEqual({
      leftPageIndex: 5,
      rightPageIndex: null,
      prevSpreadPage: 3,
      nextSpreadPage: null,
    });
  });

  it('pairs [0,1], [2,3], [4,null] when coverStandalone=false', () => {
    expect(resolveBookSpreadPair(0, 5, false)).toEqual({
      leftPageIndex: 0,
      rightPageIndex: 1,
      prevSpreadPage: null,
      nextSpreadPage: 2,
    });
    expect(resolveBookSpreadPair(1, 5, false)).toEqual({
      leftPageIndex: 0,
      rightPageIndex: 1,
      prevSpreadPage: null,
      nextSpreadPage: 2,
    });
    expect(resolveBookSpreadPair(2, 5, false)).toEqual({
      leftPageIndex: 2,
      rightPageIndex: 3,
      prevSpreadPage: 0,
      nextSpreadPage: 4,
    });
    expect(resolveBookSpreadPair(4, 5, false)).toEqual({
      leftPageIndex: 4,
      rightPageIndex: null,
      prevSpreadPage: 2,
      nextSpreadPage: null,
    });
  });
});
