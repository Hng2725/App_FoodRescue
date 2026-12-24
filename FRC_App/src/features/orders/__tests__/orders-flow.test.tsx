import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import type {CartView} from '../../cart/api/cart-api';
import type {OrderDetail} from '../api/orders-api';
import {useCheckoutAttempt} from '../checkout-attempt';
import {CheckoutScreen} from '../screens/CheckoutScreen';
import {OrderDetailScreen} from '../screens/OrderDetailScreen';
import {OrderListScreen} from '../screens/OrderListScreen';
import {StoreOrderDetailScreen} from '../screens/StoreOrderDetailScreen';
import {StoreOrdersScreen} from '../screens/StoreOrdersScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);

const buyerUser: AuthUser = {
  id: 'buyer-1',
  email: 'buyer@example.com',
  displayName: 'Người mua',
  roles: ['BUYER'],
  status: 'ACTIVE',
  emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};

const merchantUser: AuthUser = {
  id: 'merchant-1',
  email: 'staff@foodrescue.local',
  displayName: 'Nhân viên chi nhánh',
  roles: ['MERCHANT', 'BUYER'],
  status: 'ACTIVE',
  emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};

const sampleCart: CartView = {
  id: 'cart-100',
  storeId: 'store-1',
  storeName: 'Canteen Xanh',
  items: [
    {
      offerId: 'offer-1',
      title: 'Cơm cứu hộ',
      quantity: 1,
      unitPriceVnd: 20000,
      lineTotalVnd: 20000,
      availableQuantity: 4,
      imageFileId: null,
      warnings: [],
    },
  ],
  previewTotalVnd: 20000,
  authoritative: false,
};

const sampleOrder: OrderDetail = {
  id: 'order-1',
  orderNumber: 'FRC-2026-0001',
  buyerId: 'buyer-1',
  buyerCancellationDeadlineAt: null,
  storeId: 'store-1',
  subtotalVnd: 45000,
  discountVnd: 25000,
  totalVnd: 20000,
  status: 'READY_FOR_PICKUP',
  pickupCodeLast4: '4321',
  pickupWindowStartAt: '2026-12-17T10:00:00.000Z',
  pickupWindowEndAt: '2026-12-17T12:00:00.000Z',
  expiresAt: '2026-12-17T12:00:00.000Z',
  cancellationReason: null,
  cancelledAt: null,
  completedAt: null,
  createdAt: '2026-12-17T08:00:00.000Z',
  updatedAt: '2026-12-17T08:30:00.000Z',
  store: {id: 'store-1', name: 'Canteen Xanh', addressLine: '1 Campus Road'},
  items: [
    {
      id: 'item-1',
      orderId: 'order-1',
      offerId: 'offer-1',
      offerTitleSnapshot: 'Cơm cứu hộ',
      unitPriceVnd: 20000,
      originalPriceVnd: 45000,
      quantity: 1,
      lineTotalVnd: 20000,
      createdAt: '2026-12-17T08:00:00.000Z',
    },
  ],
  statusHistory: [
    {id: 'h-1', orderId: 'order-1', fromStatus: null, toStatus: 'PENDING', changedByUserId: 'buyer-1', reason: null, createdAt: '2026-12-17T08:00:00.000Z'},
  ],
  review: null,
};

let client: QueryClient;

beforeEach(() => {
  api.mockReset();
  useCheckoutAttempt.getState().reset();
  useSession.setState({phase: 'ready', user: buyerUser});
  client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}}});
});

afterEach(() => {
  client.clear();
  useCheckoutAttempt.getState().reset();
  useSession.setState({phase: 'guest', user: null});
});

test('reuses the same Idempotency-Key on retry after network failure and rotates key when cart changes', async () => {
  const keyA = useCheckoutAttempt.getState().resolveKey('buyer-1', 'cart-1|store-1|offer-1:1');
  const keyARetry = useCheckoutAttempt.getState().resolveKey('buyer-1', 'cart-1|store-1|offer-1:1');
  const keyB = useCheckoutAttempt.getState().resolveKey('buyer-1', 'cart-1|store-1|offer-1:2');
  expect(keyA).toBe(keyARetry);
  expect(keyB).not.toBe(keyA);
  useCheckoutAttempt.getState().reset();

  let postAttempts = 0;
  const sentKeys: string[] = [];
  api.mockImplementation(async (path, options) => {
    if (path === '/me/cart') return sampleCart as never;
    if (path === '/orders' && options?.method === 'POST') {
      postAttempts += 1;
      sentKeys.push(options.headers?.['Idempotency-Key'] ?? '');
      if (postAttempts === 1) throw new ApiError(0, 'NETWORK_ERROR', 'Timeout');
      return {...sampleOrder, status: 'PENDING', pickupCode: '654321'} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const navigation = {navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <CheckoutScreen navigation={navigation as never} route={{key: 'Checkout', name: 'Checkout'} as never} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Cơm cứu hộ')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận đặt đơn'}));
  expect(await screen.findByText('Không thể kết nối. Kiểm tra mạng rồi thử lại.')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', {name: 'Thử đặt đơn lại'}));
  expect(await screen.findByText('Đặt đơn thành công')).toBeOnTheScreen();
  expect(screen.getByText('654321')).toBeOnTheScreen();
  expect(sentKeys).toHaveLength(2);
  expect(sentKeys[0]).toBeTruthy();
  expect(sentKeys[1]).toBe(sentKeys[0]);
}, 15000);

test('regenerates pickup code on active order and opens ReviewEditor on completed order', async () => {
  api.mockImplementation(async (path, options) => {
    if (path === '/orders/order-1' && (!options?.method || options.method === 'GET')) {
      return sampleOrder as never;
    }
    if (path === '/orders/order-1/pickup-code/regenerate' && options?.method === 'POST') {
      return {pickupCode: '987654', pickupCodeLast4: '7654'} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const navigation = {navigate: jest.fn(), goBack: jest.fn()};
  const view = render(
    <QueryClientProvider client={client}>
      <OrderDetailScreen
        navigation={navigation as never}
        route={{key: 'OrderDetail', name: 'OrderDetail', params: {orderId: 'order-1'}} as never}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('•••• 4321')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tạo mã nhận mới'}));
  expect(await screen.findByText('987654')).toBeOnTheScreen();
  view.unmount();

  // Render completed order and verify ReviewEditor navigation
  client.clear();
  api.mockResolvedValueOnce({...sampleOrder, status: 'COMPLETED', review: null} as never);
  render(
    <QueryClientProvider client={client}>
      <OrderDetailScreen
        navigation={navigation as never}
        route={{key: 'OrderDetail', name: 'OrderDetail', params: {orderId: 'order-1'}} as never}
      />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByRole('button', {name: 'Đánh giá đơn hàng'}));
  expect(navigation.navigate).toHaveBeenCalledWith('ReviewEditor', {
    orderId: 'order-1',
    storeId: 'store-1',
    reviewId: undefined,
    initialRating: undefined,
    initialComment: undefined,
  });
});

test('validates store cancellation reason, reports wrong pickup code and completes order with valid code', async () => {
  useSession.setState({phase: 'ready', user: merchantUser});
  let completed = false;
  api.mockImplementation(async (path, options) => {
    if (path === '/stores/store-1/orders/order-1' && (!options?.method || options.method === 'GET')) {
      return (completed ? {...sampleOrder, status: 'COMPLETED'} : sampleOrder) as never;
    }
    if (path === '/stores/store-1/orders/order-1/status' && options?.method === 'POST') {
      const body = options.body as {action: string; pickupCode?: string};
      if (body.action === 'COMPLETE' && body.pickupCode !== '654321') {
        throw new ApiError(403, 'FORBIDDEN', 'Pickup code is invalid');
      }
      completed = true;
      return {...sampleOrder, status: 'COMPLETED'} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const navigation = {navigate: jest.fn(), goBack: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <StoreOrderDetailScreen
        navigation={navigation as never}
        route={{key: 'StoreOrderDetail', name: 'StoreOrderDetail', params: {storeId: 'store-1', orderId: 'order-1'}} as never}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('FRC-2026-0001')).toBeOnTheScreen();

  // Require cancellation reason before calling server
  fireEvent.press(screen.getByRole('button', {name: 'Hủy đơn phía cửa hàng'}));
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận hủy'}));
  expect(screen.getByText('Nhập lý do hủy đơn trước khi xác nhận.')).toBeOnTheScreen();
  expect(api.mock.calls.some(([p]) => p.endsWith('/status'))).toBe(false);

  // Wrong pickup code -> 403 message
  fireEvent.changeText(screen.getByLabelText('Mã nhận món'), '000000');
  fireEvent.press(screen.getByRole('button', {name: 'Hoàn tất giao món'}));
  expect(await screen.findByText('Mã nhận món không đúng. Kiểm tra lại với khách hàng.')).toBeOnTheScreen();

  // Valid pickup code -> COMPLETED
  fireEvent.changeText(screen.getByLabelText('Mã nhận món'), '654321');
  fireEvent.press(screen.getByRole('button', {name: 'Hoàn tất giao món'}));
  await waitFor(() => expect(screen.getByText('Đã hoàn tất')).toBeOnTheScreen());
});

test('handles buyer cancellation cutoff errors and updates order state on valid cancellation', async () => {
  let cancelled = false;
  let attempt = 0;
  api.mockImplementation(async (path, options) => {
    if (path === '/orders/order-1' && (!options?.method || options.method === 'GET')) {
      return (cancelled ? {...sampleOrder, status: 'CANCELLED', cancellationReason: 'Bận đột xuất'} : sampleOrder) as never;
    }
    if (path === '/orders/order-1/cancel' && options?.method === 'POST') {
      attempt += 1;
      if (attempt === 1) throw new ApiError(403, 'FORBIDDEN', 'The cancellation cutoff has passed');
      cancelled = true;
      return {...sampleOrder, status: 'CANCELLED', cancellationReason: 'Bận đột xuất'} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const navigation = {navigate: jest.fn(), goBack: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <OrderDetailScreen
        navigation={navigation as never}
        route={{key: 'OrderDetail', name: 'OrderDetail', params: {orderId: 'order-1'}} as never}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('FRC-2026-0001')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Hủy đơn hàng'}));
  fireEvent.changeText(screen.getByLabelText('Lý do hủy (không bắt buộc)'), 'Bận đột xuất');
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận hủy đơn'}));
  expect(await screen.findByText('Đã quá thời hạn hủy đơn theo quy định của cửa hàng.')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận hủy đơn'}));
  expect(await screen.findByText('Đã hủy đơn hàng.')).toBeOnTheScreen();
  expect(screen.getByText('Đã hủy')).toBeOnTheScreen();
  expect(api).toHaveBeenLastCalledWith('/orders/order-1/cancel', {method: 'POST', body: {reason: 'Bận đột xuất'}});
});

test('paginates buyer orders and store orders via server cursor and opens detail screens', async () => {
  const secondOrder: OrderDetail = {...sampleOrder, id: 'order-2', orderNumber: 'FRC-2026-0002', status: 'PENDING'};
  api.mockImplementation(async path => {
    if (path === '/orders?limit=20') return {items: [sampleOrder], nextCursor: 'order-1'} as never;
    if (path === '/orders?limit=20&cursor=order-1') return {items: [secondOrder], nextCursor: null} as never;
    if (path === '/stores/store-1/orders?limit=20') return {items: [sampleOrder], nextCursor: 'order-1'} as never;
    if (path === '/stores/store-1/orders?limit=20&cursor=order-1') return {items: [secondOrder], nextCursor: null} as never;
    throw new Error(`Unexpected call: ${path}`);
  });

  const buyerNav = {navigate: jest.fn()};
  const buyerView = render(
    <QueryClientProvider client={client}>
      <OrderListScreen navigation={buyerNav as never} route={{key: 'Orders', name: 'Orders'} as never} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('FRC-2026-0001')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
  expect(await screen.findByText('FRC-2026-0002')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Đơn FRC-2026-0002'}));
  expect(buyerNav.navigate).toHaveBeenCalledWith('OrderDetail', {orderId: 'order-2'});
  buyerView.unmount();

  useSession.setState({phase: 'ready', user: merchantUser});
  const merchantNav = {navigate: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <StoreOrdersScreen
        navigation={merchantNav as never}
        route={{key: 'StoreOrders', name: 'StoreOrders', params: {storeId: 'store-1'}} as never}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('FRC-2026-0001')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
  expect(await screen.findByText('FRC-2026-0002')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Xử lý đơn FRC-2026-0002'}));
  expect(merchantNav.navigate).toHaveBeenCalledWith('StoreOrderDetail', {storeId: 'store-1', orderId: 'order-2'});
});

test('rotates Idempotency-Key after IDEMPOTENCY_CONFLICT and filters orders server-side', async () => {
  const sentKeys: string[] = [];
  api.mockImplementation(async (path, options) => {
    if (path === '/me/cart') return sampleCart as never;
    if (path === '/orders' && options?.method === 'POST') {
      sentKeys.push(options.headers?.['Idempotency-Key'] ?? '');
      if (sentKeys.length === 1) {
        throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Key used for another request');
      }
      return {...sampleOrder, status: 'PENDING', pickupCode: '123456'} as never;
    }
    if (path === '/orders?limit=20') {
      return {items: [{...sampleOrder, status: 'PENDING'}], nextCursor: null} as never;
    }
    if (path === '/orders?limit=20&status=READY_FOR_PICKUP') {
      return {items: [sampleOrder], nextCursor: null} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const checkoutNav = {navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn()};
  const checkoutView = render(
    <QueryClientProvider client={client}>
      <CheckoutScreen navigation={checkoutNav as never} route={{key: 'Checkout', name: 'Checkout'} as never} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Cơm cứu hộ')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận đặt đơn'}));
  expect(await screen.findByText('Yêu cầu đặt đơn không khớp với giỏ hiện tại. Vui lòng kiểm tra lại.')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', {name: 'Thử đặt đơn lại'}));
  expect(await screen.findByText('Đặt đơn thành công')).toBeOnTheScreen();
  expect(sentKeys).toHaveLength(2);
  expect(sentKeys[1]).not.toBe(sentKeys[0]);
  checkoutView.unmount();

  const listNav = {navigate: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <OrderListScreen navigation={listNav as never} route={{key: 'Orders', name: 'Orders'} as never} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText('FRC-2026-0001')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Sẵn sàng nhận'}));
  await waitFor(() => {
    expect(api).toHaveBeenCalledWith('/orders?limit=20&status=READY_FOR_PICKUP', expect.anything());
  });
});
