/**
 * @format
 */

import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import App from '../App';
import {queryClient} from '../src/shared/api/query-client';
import {useSession} from '../src/shared/session/session-store';
import type {AuthUser} from '../src/features/auth/api/auth-api';

test('opens the public catalog and lets a guest enter the sign-in form', async () => {
  const fetchBeforeTest = globalThis.fetch;
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({data: {items: [], nextCursor: null}, meta: {requestId: 'offers'}}),
  });
  try {
    render(<App />);
    expect(await screen.findByText('Phần ăn hôm nay')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Mở tài khoản'));
    expect(await screen.findByRole('header', {name: 'Đăng nhập'})).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập'}));
    expect(screen.getByText('Nhập địa chỉ email hợp lệ.')).toBeOnTheScreen();
  } finally {
    queryClient.clear();
    globalThis.fetch = fetchBeforeTest;
  }
});

test('the price filter requests matching offers from the catalog API', async () => {
  const fetchBeforeTest = globalThis.fetch;
  const fetchOffers = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({data: {items: [], nextCursor: null}, meta: {requestId: 'offers'}}),
  });
  globalThis.fetch = fetchOffers;
  const view = render(<App />);
  try {
    await screen.findByText('Chưa có phần ăn phù hợp');
    fireEvent.press(await screen.findByRole('button', {name: 'Dưới 25.000 đ'}));
    await waitFor(() => expect(fetchOffers).toHaveBeenCalledWith(
      expect.stringContaining('maxPriceVnd=24999'), expect.anything(),
    ));
    await screen.findByText('Chưa có phần ăn phù hợp');
    expect(screen.getByRole('button', {name: 'Dưới 25.000 đ'})).toBeSelected();
  } finally {
    view.unmount();
    queryClient.clear();
    globalThis.fetch = fetchBeforeTest;
  }
});

test.each([
  ['quản trị viên', ['BUYER', 'ADMIN'], 'Mở quản trị'],
  ['chủ cửa hàng', ['BUYER', 'MERCHANT'], 'Quản lý cửa hàng'],
  ['người mua', ['BUYER'], 'Đăng ký cửa hàng'],
] as [string, AuthUser['roles'], string][])('opens the separate settings tab as %s', async (_role, roles, managementLink) => {
  const fetchBeforeTest = globalThis.fetch;
  const user: AuthUser = {
    id: 'settings-user', email: 'settings@example.com', displayName: 'Người thử cài đặt',
    roles, status: 'ACTIVE', emailVerifiedAt: '2026-12-01T00:00:00Z',
  };
  useSession.setState({phase: 'ready', user});
  globalThis.fetch = jest.fn().mockImplementation(async (input: RequestInfo) => {
    const url = typeof input === 'string' ? input : input.url;
    const data = url.endsWith('/admin/dashboard')
      ? {users: 1, merchants: 0, stores: 0, orders: 0, openReports: 0}
      : url.endsWith('/merchants')
        ? {items: [{
          id: 'merchant-1', legalName: 'Canteen LLC', displayName: 'Green Campus Canteen',
          contactEmail: 'merchant@foodrescue.local', verification: 'APPROVED',
          membership: {id: 'mem-1', role: 'OWNER', status: 'ACTIVE'},
        }]}
        : url.endsWith('/subscription')
          ? {active: true, subscriptionId: 'sub-1', planCode: 'PRO', startsAt: null, endsAt: null,
            limits: {branches: 3, staff: 5, dailyOffers: 10}, usage: {branches: 1, staff: 0, dailyOffers: 0}}
          : {items: [], nextCursor: null, unreadCount: 0};
    return {ok: true, status: 200, json: async () => ({
      data,
      meta: {requestId: 'settings'},
    })};
  });
  const view = render(<App />);
  try {
    fireEvent.press(screen.getByText('Cài đặt'));
    expect(await screen.findByRole('button', {name: 'Thông báo'})).toBeOnTheScreen();
    expect(screen.getByRole('button', {name: 'Yêu thích'})).toBeOnTheScreen();
    const link = screen.getByRole('button', {name: managementLink});
    if (roles.includes('ADMIN')) {
      fireEvent.press(link);
      expect(await screen.findByText('Tổng quan hoạt động')).toBeOnTheScreen();
      expect(screen.getByRole('tab', {name: 'Tổng quan'})).toBeSelected();
    } else {
      expect(screen.queryByRole('button', {name: 'Mở quản trị'})).not.toBeOnTheScreen();
      if (roles.includes('MERCHANT')) {
        fireEvent.press(link);
        const policyTab = await screen.findByRole('tab', {name: 'Hạn hủy'});
        fireEvent.press(policyTab);
        expect(await screen.findByText('Hạn người mua được hủy đơn')).toBeOnTheScreen();
      }
    }
  } finally {
    view.unmount();
    useSession.setState({phase: 'guest', user: null});
    queryClient.clear();
    globalThis.fetch = fetchBeforeTest;
  }
});
