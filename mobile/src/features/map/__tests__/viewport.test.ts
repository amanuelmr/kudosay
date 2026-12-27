import { boundsQuery } from '../viewport';

describe('boundsQuery', () => {
  it('passes a city-sized region through, rounded', () => {
    expect(boundsQuery([38.70001, 8.98, 38.8, 9.08])).toEqual({
      query: { min_lat: 8.98, min_lng: 38.7, max_lat: 9.08, max_lng: 38.8 },
      clamped: false,
    });
  });

  it('never collapses or shrinks a tiny region', () => {
    const { query } = boundsQuery([38.74001, 9.03001, 38.74002, 9.03002]);
    expect(query).toEqual({ min_lat: 9.03, min_lng: 38.74, max_lat: 9.031, max_lng: 38.741 });
  });

  it('stays within the cap after rounding outwards', () => {
    const { query } = boundsQuery([30.00005, 5.00005, 46.0001, 13.0001]);
    expect(query.max_lat - query.min_lat).toBeLessThanOrEqual(2 + 1e-9);
    expect(query.max_lng - query.min_lng).toBeLessThanOrEqual(2 + 1e-9);
  });

  it('keeps the centre of a region wider than the server allows', () => {
    expect(boundsQuery([30, 5, 46, 13])).toEqual({
      query: { min_lat: 8, min_lng: 37, max_lat: 10, max_lng: 39 },
      clamped: true,
    });
  });
});
