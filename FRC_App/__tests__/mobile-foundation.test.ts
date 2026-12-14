import {createApiClient} from '../src/shared/api/client';
import {catalogShareLink, parseAppLink} from '../src/app/navigation/linking';
import {validateAuthForm} from '../src/features/auth/validation';
import {uploadFile} from '../src/shared/files/upload-file';

const ok = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => ({data, meta: {requestId: 'r-1'}}),
});
const unauthorized = {
  ok: false,
  status: 401,
  json: async () => ({
    error: {code: 'UNAUTHORIZED', message: 'Expired'},
    meta: {requestId: 'r-1'},
  }),
};

test('retries a protected request with its original idempotency key', async () => {
  const transport = jest.fn().mockResolvedValueOnce(unauthorized).mockResolvedValueOnce(ok({id: 'order-1'}));
  const refresh = jest.fn().mockResolvedValue('new-token');
  const client = createApiClient('https://api.example.test', transport, {
    accessToken: () => 'old-token',
    refresh,
  });
  await expect(client('/orders', {
    method: 'POST', body: {cartId: 'cart-1'}, headers: {'Idempotency-Key': 'key-1'},
  })).resolves.toEqual({id: 'order-1'});
  expect(refresh).toHaveBeenCalledWith('old-token');
  expect(transport.mock.calls[1][1].headers).toMatchObject({
    Authorization: 'Bearer new-token', 'Idempotency-Key': 'key-1',
  });
});

test('refuses absolute paths so a bearer token cannot leave the API origin', async () => {
  const transport = jest.fn();
  const client = createApiClient('https://api.example.test', transport);
  await expect(client('//elsewhere.test/file')).rejects.toThrow();
  expect(transport).not.toHaveBeenCalled();
});

test('passes a public auth failure through without attempting session recovery', async () => {
  const refresh = jest.fn();
  const client = createApiClient('https://api.example.test', jest.fn().mockResolvedValue(unauthorized), {
    accessToken: () => 'existing-token', refresh,
  });
  await expect(client('/auth/login', {auth: false})).rejects.toMatchObject({
    status: 401, code: 'UNAUTHORIZED', requestId: 'r-1',
  });
  expect(refresh).not.toHaveBeenCalled();
});

test('rejects a successful response from before an account change', async () => {
  let generation = 1;
  const deferred: {resolve?: (response: ReturnType<typeof ok>) => void} = {};
  const transport = jest.fn().mockImplementation(() => new Promise(resolve => {deferred.resolve = resolve;}));
  const client = createApiClient('https://api.example.test', transport, {
    accessToken: () => 'token', generation: () => generation, refresh: jest.fn(),
  });
  const pending = client('/users/me');
  generation++;
  deferred.resolve?.(ok({user: 'old account'}));
  await expect(pending).rejects.toMatchObject({code: 'SESSION_CHANGED'});
});

test('allows a regular email address and validates registration credentials', () => {
  expect(validateAuthForm('register', {email: 'buyer@example.com', password: 'Example@123', displayName: 'Lan Phạm'})).toEqual({});
  expect(validateAuthForm('register', {email: 'invalid', password: 'short', displayName: 'A'})).toHaveProperty('email');
});

test('handles recovery links and rejects untrusted hosts and duplicate tokens', () => {
  expect(parseAppLink('foodrescue://verify-email?token=signed-token', 'https://go.example.test')).toEqual({
    screen: 'Verification', params: {token: 'signed-token'},
  });
  expect(parseAppLink('https://other.example.test/reset-password?token=signed-token', 'https://go.example.test')).toBeNull();
  expect(parseAppLink('https://go.example.test/reset-password?token=first&token=second', 'https://go.example.test')).toBeNull();
  expect(parseAppLink('https://go.example.test/reset-password?token=signed-token?trailing', 'https://go.example.test')).toBeNull();
});

test('checks avatar size and MIME before handing the file to native storage', async () => {
  const image = {uri: 'file:///tmp/photo', category: 'AVATAR' as const, originalName: 'photo.jpg'};
  await expect(uploadFile({...image, mimeType: 'image/jpeg', sizeBytes: 2 * 1024 ** 2 + 1}))
    .rejects.toMatchObject({code: 'FILE_TOO_LARGE'});
  await expect(uploadFile({...image, mimeType: 'application/pdf', sizeBytes: 100}))
    .rejects.toMatchObject({code: 'FILE_TYPE_NOT_ALLOWED'});
});

test('shared catalog links restore public filters and exclude device location', () => {
  expect(parseAppLink('foodrescue://link/offers?q=rice&city=Hue&maxPriceVnd=24999&latitude=10&longitude=106', '')).toEqual({
    screen: 'Explore', params: {query: 'rice', city: 'Hue', maxPriceVnd: 24999},
  });
  expect(parseAppLink('foodrescue://link/offers?minPriceVnd=5&maxPriceVnd=-5', '')).toEqual({
    screen: 'Explore', params: {minPriceVnd: 5},
  });
  const filters = {query: 'bánh mì', city: 'Hà Nội', maxPriceVnd: 25000, latitude: 10, longitude: 106};
  const link = catalogShareLink('https://go.example.test', filters);
  expect(link).not.toMatch(/latitude|longitude/);
  expect(parseAppLink(link, 'https://go.example.test')).toEqual({
    screen: 'Explore', params: {query: filters.query, city: filters.city, maxPriceVnd: filters.maxPriceVnd},
  });
});
