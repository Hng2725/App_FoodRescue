import {fireEvent, render, screen} from '@testing-library/react-native';
import App from '../../../../App';
import {ApiError} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {pickAndUpload} from '../../../shared/files/upload-file';
import {useSession} from '../../../shared/session/session-store';
import type {Profile} from '../api/account-api';

jest.mock('../../../shared/files/upload-file', () => ({pickAndUpload: jest.fn()}));

const defaultProfile: Profile = {
  id: 'profile-user', email: 'buyer@example.test', displayName: 'Nguyễn Minh', phone: null, avatarFileId: null,
  roles: ['BUYER'], status: 'ACTIVE', emailVerifiedAt: '2026-12-01T00:00:00Z',
};
const signedUrl = 'https://storage.example.test/avatar.png';
const originalFetch = globalThis.fetch;
const fetchApi = jest.fn();

beforeEach(() => {
  let profile = {...defaultProfile};
  useSession.setState({phase: 'ready', user: profile});
  globalThis.fetch = fetchApi.mockImplementation(async (url: string, options: RequestInit) => {
    let data: unknown = {items: [], nextCursor: null, unreadCount: 0};
    if (url.endsWith('/users/me')) {
      if (options.method === 'PATCH') profile = {...profile, ...JSON.parse(String(options.body))};
      data = {user: profile};
    }
    if (url.endsWith('/files/new-avatar/download')) data = {url: signedUrl, expiresAt: '2026-12-20T00:00:00Z'};
    return {ok: true, status: 200, json: async () => ({data, meta: {requestId: 'profile'}})};
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  useSession.setState({phase: 'guest', user: null});
  queryClient.clear();
  fetchApi.mockReset();
  jest.mocked(pickAndUpload).mockReset();
});

async function openAccount() {
  render(<App />);
  fireEvent.press(screen.getByLabelText('Mở tài khoản'));
  await screen.findByRole('header', {name: 'Nguyễn Minh'});
}

test('opens a separate editor and shows the updated name and phone after saving', async () => {
  await openAccount();
  expect(screen.getByText('Chưa cập nhật')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Tên hiển thị')).toBeNull();
  fireEvent.press(screen.getByRole('button', {name: 'Chỉnh sửa hồ sơ'}));
  const name = await screen.findByLabelText('Tên hiển thị');
  expect(screen.getByRole('button', {name: 'Lưu thay đổi'})).toBeDisabled();
  fireEvent.changeText(name, 'N');
  fireEvent.press(screen.getByRole('button', {name: 'Lưu thay đổi'}));
  expect(screen.getByText('Tên hiển thị cần từ 2 đến 120 ký tự.')).toBeOnTheScreen();
  fireEvent.changeText(name, 'Nguyễn Minh Anh');
  fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0901234567');
  fireEvent.press(screen.getByRole('button', {name: 'Lưu thay đổi'}));
  expect(await screen.findByRole('header', {name: 'Nguyễn Minh Anh'})).toBeOnTheScreen();
  expect(screen.getByText('0901234567')).toBeOnTheScreen();
});

test('saves only the new avatar and displays the image from its signed URL', async () => {
  jest.mocked(pickAndUpload).mockResolvedValue({
    id: 'new-avatar', category: 'AVATAR', originalName: 'avatar.png', mimeType: 'image/png', sizeBytes: 300,
    storageProvider: 'SUPABASE', bucket: 'public-assets', objectKey: 'users/profile-user/avatar/test.png',
    checksum: null, visibility: 'PUBLIC', createdAt: '2026-12-16T00:00:00Z',
  });
  await openAccount();
  fireEvent.press(screen.getByRole('button', {name: 'Đổi ảnh đại diện'}));
  expect(await screen.findByText('Đã đổi ảnh đại diện.')).toBeOnTheScreen();
  expect(await screen.findByLabelText('Ảnh đại diện')).toHaveProp('source', {uri: signedUrl});
  expect(pickAndUpload).toHaveBeenCalledWith('AVATAR');
  expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining('/users/me'), expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({avatarFileId: 'new-avatar'}),
  }));
});

test('keeps the current avatar when the storage service is unavailable', async () => {
  jest.mocked(pickAndUpload).mockRejectedValue(new ApiError(503, 'STORAGE_NOT_CONFIGURED', 'Storage unavailable'));
  await openAccount();
  fireEvent.press(screen.getByRole('button', {name: 'Đổi ảnh đại diện'}));
  expect(await screen.findByText('Máy chủ chưa cấu hình lưu trữ tệp.')).toBeOnTheScreen();
  expect(screen.getByText('NM')).toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Đổi ảnh đại diện'})).toBeEnabled();
  expect(fetchApi).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({method: 'PATCH'}));
});
