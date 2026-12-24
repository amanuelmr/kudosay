/* eslint-disable @typescript-eslint/no-require-imports -- ApiError must come from the same module registry as the code under test */
jest.mock('@/api/env', () => ({ apiBaseUrl: 'http://api.test' }));
jest.mock('@/lib/query-client', () => ({ queryClient: { invalidateQueries: jest.fn() } }));
const mockMissing = new Set<string>();
jest.mock('expo-file-system', () => ({
  File: class {
    mockUri: string;
    constructor(mockUri: string) {
      this.mockUri = mockUri;
    }
    get exists() {
      return !mockMissing.has(this.mockUri);
    }
  },
}));
const mockDeleted: string[] = [];
jest.mock('../photos', () => ({ deletePersistedPhoto: (uri: string) => mockDeleted.push(uri) }));

const { ApiError, apiClient } = require('@/api/client') as typeof import('@/api/client');
const { uploadPhotos } = require('../queries') as typeof import('../queries');

const presign = jest.spyOn(apiClient, 'POST');

beforeEach(() => {
  presign.mockReset();
  mockDeleted.length = 0;
  mockMissing.clear();
});

it('sorts failures: refused photos are deleted and counted, network failures kept for retry', async () => {
  presign
    .mockRejectedValueOnce(new ApiError(409, { error: { code: 'conflict', message: 'at most 5 photos per review' } } as never))
    .mockRejectedValueOnce(new TypeError('Network request failed'));

  const result = await uploadPhotos('review-1', ['file:///refused.jpg', 'file:///offline.jpg']);

  expect(result).toEqual({ retryable: ['file:///offline.jpg'], rejected: 1 });
  expect(mockDeleted).toEqual(['file:///refused.jpg']);
});

it('skips photo files that no longer exist instead of retrying them forever', async () => {
  mockMissing.add('file:///gone.jpg');
  const result = await uploadPhotos('review-1', ['file:///gone.jpg']);
  expect(result).toEqual({ retryable: [], rejected: 0 });
  expect(presign).not.toHaveBeenCalled();
});

it('sends the photo as a File, which Expo fetch can read, not a { uri } part it rejects', async () => {
  presign
    .mockResolvedValueOnce({
      data: { data: { upload_id: 'up-1', upload: { url: 'http://upload.test', fields: { key: 'k' } } } },
      response: new Response(),
    } as never)
    .mockResolvedValueOnce({ data: { data: {} }, response: new Response() } as never);
  const parts: [string, unknown][] = [];
  const append = jest.spyOn(FormData.prototype, 'append').mockImplementation((name: string, value: unknown) => {
    parts.push([name, value]);
  });
  const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));

  const result = await uploadPhotos('review-1', ['file:///photo.jpg']);
  append.mockRestore();
  fetchSpy.mockRestore();

  expect(result).toEqual({ retryable: [], rejected: 0 });
  const { File } = jest.requireMock('expo-file-system') as { File: new (uri: string) => object };
  expect(parts[0]).toEqual(['key', 'k']);
  expect(parts[1][0]).toBe('file');
  expect(parts[1][1]).toBeInstanceOf(File);
  expect(parts[1][1]).toMatchObject({ mockUri: 'file:///photo.jpg' });
});
