import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import type {StoreCancellationPolicy} from '../api/cancellation-policy-api';
import {MerchantCancellationPoliciesScreen} from '../screens/MerchantCancellationPoliciesScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);
const merchant: AuthUser = {
  id: 'owner-one', email: 'owner@example.com', displayName: 'Chủ cửa hàng',
  roles: ['MERCHANT', 'BUYER'], status: 'ACTIVE', emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};
const downtown: StoreCancellationPolicy = {
  storeId: 'downtown', storeName: 'Chi nhánh trung tâm', merchantName: 'Bếp nhỏ', cutoffMinutes: 30,
};
const campus: StoreCancellationPolicy = {
  storeId: 'campus', storeName: 'Chi nhánh trường học', merchantName: 'Bếp nhỏ', cutoffMinutes: 60,
};

let client: QueryClient;
beforeEach(() => {
  api.mockReset();
  useSession.setState({phase: 'ready', user: merchant});
  client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}}});
});

afterEach(() => {
  client.clear();
  useSession.setState({phase: 'guest', user: null});
});

function showPolicies(onLogin = jest.fn()) {
  render(<QueryClientProvider client={client}><MerchantCancellationPoliciesScreen onLogin={onLogin} /></QueryClientProvider>);
}

test('only saves a valid number to the selected branch and keeps the other branch unchanged', async () => {
  api.mockResolvedValueOnce({items: [downtown, campus]}).mockResolvedValueOnce({...campus, cutoffMinutes: 0});
  showPolicies();
  expect(await screen.findByText('30 phút trước giờ nhận')).toBeOnTheScreen();
  expect(screen.getByText('60 phút trước giờ nhận')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/me/store-cancellation-policies', expect.objectContaining({signal: expect.anything()}));

  fireEvent.press(screen.getAllByRole('button', {name: 'Chỉnh sửa'})[1]);
  const input = screen.getByLabelText('Số phút trước giờ nhận');
  expect(input).toHaveDisplayValue('60');
  const save = screen.getByRole('button', {name: 'Lưu thay đổi'});
  fireEvent.changeText(input, '1441');
  fireEvent.press(save);
  expect(screen.getByText('Nhập số nguyên từ 0 đến 1440.')).toBeOnTheScreen();
  fireEvent.changeText(input, '1.5');
  fireEvent.press(save);
  expect(screen.getByText('Nhập số nguyên từ 0 đến 1440.')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(1);

  fireEvent.changeText(input, '0');
  fireEvent.press(save);
  expect(await screen.findByText('Đã lưu hạn hủy đơn cho Chi nhánh trường học.')).toBeOnTheScreen();
  expect(screen.getByText('0 phút trước giờ nhận')).toBeOnTheScreen();
  expect(screen.getByText('30 phút trước giờ nhận')).toBeOnTheScreen();
  expect(api).toHaveBeenLastCalledWith('/stores/campus/cancellation-policy', expect.objectContaining({
    method: 'PUT', body: {cutoffMinutes: 0},
  }));
});

test('a regular admin cannot load branch policies', () => {
  useSession.setState({user: {...merchant, roles: ['ADMIN']}});
  showPolicies();
  expect(screen.getByText('Bạn chưa có quyền chỉnh hạn hủy đơn')).toBeOnTheScreen();
  expect(api).not.toHaveBeenCalled();
});

test('shows the server permission denial for a merchant without active ownership', async () => {
  api.mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'Owner role is required'));
  showPolicies();
  expect(await screen.findByText('Chỉ chủ sở hữu cửa hàng mới có thể chỉnh hạn hủy đơn.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Chỉnh sửa'})).not.toBeOnTheScreen();
});

test('loads the new account’s branches after a session changes', async () => {
  api.mockResolvedValueOnce({items: [downtown]}).mockResolvedValueOnce({items: [campus]});
  showPolicies();
  expect(await screen.findByText(downtown.storeName)).toBeOnTheScreen();
  act(() => useSession.setState({user: {...merchant, id: 'owner-two'}}));
  expect(await screen.findByText(campus.storeName)).toBeOnTheScreen();
  expect(screen.queryByText(downtown.storeName)).not.toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(2);
});
