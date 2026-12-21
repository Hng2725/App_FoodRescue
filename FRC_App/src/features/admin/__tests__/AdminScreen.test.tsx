import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import type {AdminAuditLog, AdminSetting, AdminUser} from '../api/admin-api';
import {AdminScreen} from '../screens/AdminScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);
const admin: AuthUser = {
  id: 'admin-id', email: 'admin@example.com', displayName: 'Quản trị viên',
  roles: ['ADMIN'], status: 'ACTIVE', emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};
const buyer: AdminUser = {
  id: 'buyer-id', email: 'buyer@example.com', displayName: 'Minh Trần',
  roles: [{userId: 'buyer-id', role: 'BUYER', assignedAt: '2026-12-10T00:00:00.000Z'}],
  status: 'ACTIVE', createdAt: '2026-12-10T00:00:00.000Z',
};
const setting: AdminSetting = {
  key: 'private_file.retention_days', value: 365, minimum: 1, maximum: 3650, description: null, updatedAt: null,
};
const log: AdminAuditLog = {
  id: '42', action: 'user.status.changed', entityType: 'User', entityId: buyer.id,
  before: {status: 'ACTIVE'}, after: {status: 'SUSPENDED', reason: 'Vi phạm quy định'},
  actorUserId: admin.id, merchantId: null, storeId: null, createdAt: '2026-12-10T00:00:00.000Z',
};

let client: QueryClient;

beforeEach(() => {
  api.mockReset();
  useSession.setState({phase: 'ready', user: admin});
  client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}}});
});

afterEach(() => {
  client.clear();
  useSession.setState({phase: 'guest', user: null});
});

function showAdmin(onLogin?: () => void) {
  return render(<QueryClientProvider client={client}><AdminScreen onLogin={onLogin} /></QueryClientProvider>);
}

function openSection(label: string) {
  fireEvent.press(screen.getByRole('tab', {name: label}));
}

test('prompts guests to log in and avoids administrative requests', () => {
  useSession.setState({phase: 'guest', user: null});
  const onLogin = jest.fn();
  showAdmin(onLogin);
  fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập'}));
  expect(onLogin).toHaveBeenCalledTimes(1);
  expect(api).not.toHaveBeenCalled();
});

test('denies access to a signed-in buyer', () => {
  useSession.setState({user: {...admin, roles: ['BUYER']}});
  showAdmin();
  expect(screen.getByText('Bạn không có quyền quản trị')).toBeOnTheScreen();
  expect(api).not.toHaveBeenCalled();
});

test('loads the dashboard and mounts management sections on demand', async () => {
  api.mockResolvedValueOnce({users: 12, merchants: 3, stores: 4, orders: 65, openReports: 5});
  showAdmin();
  expect(await screen.findByText('65')).toBeOnTheScreen();
  expect(screen.getByText('Báo cáo chờ xử lý')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledWith('/admin/dashboard', expect.objectContaining({signal: expect.anything()}));
});

test('requires a reason and confirmation before suspending an account', async () => {
  api.mockImplementation(async (path, options) => {
    if (path === '/admin/users/buyer-id/status' && options?.method === 'PATCH') {
      return {...buyer, status: 'SUSPENDED'} as never;
    }
    if (path === '/admin/users') {
      const changed = api.mock.calls.some(([calledPath]) => calledPath.endsWith('/status'));
      return {items: [{...buyer, status: changed ? 'SUSPENDED' : 'ACTIVE'}], nextCursor: null} as never;
    }
    return {users: 1, merchants: 0, stores: 0, orders: 0, openReports: 0} as never;
  });
  showAdmin();
  openSection('Tài khoản');
  fireEvent.press(await screen.findByRole('button', {name: 'Đình chỉ'}));
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận đình chỉ'}));
  expect(screen.getByText('Nhập lý do trước khi xác nhận.')).toBeOnTheScreen();
  expect(api.mock.calls.some(([path]) => path.endsWith('/status'))).toBe(false);
  fireEvent.changeText(screen.getByLabelText('Lý do thay đổi'), ' Vi phạm quy định ');
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận đình chỉ'}));
  expect(await screen.findByText('Đã cập nhật trạng thái của Minh Trần.')).toBeOnTheScreen();
  expect(screen.getByText('Đã đình chỉ')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/admin/users/buyer-id/status', {
    method: 'PATCH', body: {action: 'SUSPEND', reason: 'Vi phạm quy định'},
  });
});

test('only edits file retention and validates its bounds before saving', async () => {
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'PUT') return {...setting, value: 45} as never;
    if (path === '/admin/settings') return {
      items: [{...setting, key: 'order.cancellation_cutoff_minutes', value: 30, minimum: 0, maximum: 1440}, setting],
    } as never;
    return {users: 1, merchants: 0, stores: 0, orders: 0, openReports: 0} as never;
  });
  showAdmin();
  openSection('Cấu hình');
  fireEvent.changeText(await screen.findByLabelText('Số ngày'), '3651');
  expect(screen.queryByLabelText('Số phút')).not.toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Lưu thay đổi'}));
  expect(screen.getByText('Nhập số nguyên từ 1 đến 3650.')).toBeOnTheScreen();
  expect(api.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false);
  fireEvent.changeText(screen.getByLabelText('Số ngày'), '45');
  fireEvent.press(screen.getByRole('button', {name: 'Lưu thay đổi'}));
  expect(await screen.findByText('Đã lưu cấu hình.')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/admin/settings/private_file.retention_days', {method: 'PUT', body: {value: 45}});
});

test('shows the audit reason and follows the server cursor for the next page', async () => {
  api.mockImplementation(async path => {
    if (path === '/admin/audit-logs') return {items: [log], nextCursor: '42'} as never;
    if (path === '/admin/audit-logs?cursor=42') return {
      items: [{...log, id: '41', action: 'student.verification.reviewed', before: null, after: null}],
      nextCursor: null,
    } as never;
    return {users: 1, merchants: 0, stores: 0, orders: 0, openReports: 0} as never;
  });
  showAdmin();
  openSection('Nhật ký');
  fireEvent.press(await screen.findByText('Đổi trạng thái tài khoản'));
  expect(screen.getByText('Lý do · Vi phạm quy định')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
  expect(await screen.findByText('Duyệt hồ sơ sinh viên')).toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Tải thêm'})).not.toBeOnTheScreen();
});

test('retries a failed dashboard request without leaving the section', async () => {
  api.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Network unavailable'))
    .mockResolvedValueOnce({users: 1, merchants: 0, stores: 0, orders: 0, openReports: 0});
  showAdmin();
  expect(await screen.findByText('Chưa tải được số liệu')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Thử lại'}));
  await waitFor(() => expect(screen.queryByText('Chưa tải được số liệu')).not.toBeOnTheScreen());
  expect(await screen.findByText('Báo cáo chờ xử lý')).toBeOnTheScreen();
});
