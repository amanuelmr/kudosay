import { boundsQuery } from '../viewport';

describe('boundsQuery', () => {
  it('passes a city-sized region through, rounded', () => {
    expect(boundsQuery([38.70001, 8.98, 38.8, 9.08])).toEqual({
      query: { min_lat: 8.98, min_lng: 38.7, max_lat: 9.08, max_lng: 38.8 },
      clamped: false,
    });
  });

  it('keeps the centre of a region wider than the server allows', () => {
    expect(boundsQuery([30, 5, 46, 13])).toEqual({
      query: { min_lat: 8, min_lng: 37, max_lat: 10, max_lng: 39 },
      clamped: true,
    });
  });
});
