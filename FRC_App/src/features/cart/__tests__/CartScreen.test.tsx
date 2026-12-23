import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import type {CartView} from '../api/cart-api';
import {CartScreen} from '../screens/CartScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);

const buyerUser: AuthUser = {
  id: 'buyer-1',
  email: 'external.buyer@example.com',
  displayName: 'Người mua ngoài trường',
  roles: ['BUYER'],
  status: 'ACTIVE',
  emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};

const cartWithItem: CartView = {
  id: 'cart-1',
  storeId: 'store-a',
  storeName: 'Tiệm Bánh A',
  items: [
    {
      offerId: 'offer-a',
      title: 'Hộp bánh mì cuối ngày',
      quantity: 1,
      unitPriceVnd: 20000,
      lineTotalVnd: 20000,
      availableQuantity: 5,
      imageFileId: null,
      warnings: [],
    },
  ],
  previewTotalVnd: 20000,
  authoritative: false,
};

let client: QueryClient;

beforeEach(() => {
  api.mockReset();
  useSession.setState({phase: 'ready', user: buyerUser});
  client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}}});
});

afterEach(() => {
  client.clear();
  useSession.setState({phase: 'guest', user: null});
});

function renderCart(offerId?: string) {
  const navigation = {
    navigate: jest.fn(),
    setParams: jest.fn(),
  };
  const route = {key: 'Cart', name: 'Cart' as const, params: offerId ? {offerId} : undefined};
  render(
    <QueryClientProvider client={client}>
      <CartScreen navigation={navigation as never} route={route as never} />
    </QueryClientProvider>,
  );
  return navigation;
}

test('prompts guests to sign in without calling cart API', () => {
  useSession.setState({phase: 'guest', user: null});
  const nav = renderCart();
  fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập'}));
  expect(nav.navigate).toHaveBeenCalledWith('Login');
  expect(api).not.toHaveBeenCalled();
});

test('denies non-BUYER roles without calling cart API', () => {
  useSession.setState({phase: 'ready', user: {...buyerUser, roles: ['MERCHANT']}});
  renderCart();
  expect(screen.getByText('Chưa đủ quyền mua hàng')).toBeOnTheScreen();
  expect(api).not.toHaveBeenCalled();
});

test('allows an external-email BUYER to increase item quantity and navigate to Checkout', async () => {
  const updatedCart: CartView = {
    ...cartWithItem,
    items: [{...cartWithItem.items[0], quantity: 2, lineTotalVnd: 40000}],
    previewTotalVnd: 40000,
  };
  api.mockImplementation(async (path, options) => {
    if (path === '/me/cart' && (!options?.method || options.method === 'GET')) {
      const mutated = api.mock.calls.some(([, opt]) => opt?.method === 'PUT');
      return (mutated ? updatedCart : cartWithItem) as never;
    }
    if (path === '/me/cart/items/offer-a' && options?.method === 'PUT') {
      return updatedCart as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const nav = renderCart();
  expect(await screen.findByText('Hộp bánh mì cuối ngày')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tăng số lượng Hộp bánh mì cuối ngày'}));

  await waitFor(() => {
    expect(api).toHaveBeenCalledWith('/me/cart/items/offer-a', {method: 'PUT', body: {quantity: 2}});
  });
  expect(await screen.findByText('2')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Đặt món'}));
  expect(nav.navigate).toHaveBeenCalledWith('Checkout');
});

test('handles CART_STORE_CONFLICT 409 by keeping the cart when cancelled and switching on confirm', async () => {
  const switchedCart: CartView = {
    id: 'cart-1',
    storeId: 'store-b',
    storeName: 'Quán Cơm B',
    items: [
      {
        offerId: 'offer-b',
        title: 'Suất cơm trưa B',
        quantity: 1,
        unitPriceVnd: 25000,
        lineTotalVnd: 25000,
        availableQuantity: 3,
        imageFileId: null,
        warnings: [],
      },
    ],
    previewTotalVnd: 25000,
    authoritative: false,
  };

  let cleared = false;
  api.mockImplementation(async (path, options) => {
    if (path === '/me/cart' && (!options?.method || options.method === 'GET')) {
      return (cleared ? switchedCart : cartWithItem) as never;
    }
    if (path === '/me/cart/items/offer-b' && options?.method === 'PUT') {
      if (!cleared) throw new ApiError(409, 'CART_STORE_CONFLICT', 'Clear the cart before choosing another store');
      return switchedCart as never;
    }
    if (path === '/me/cart' && options?.method === 'DELETE') {
      cleared = true;
      return {id: 'cart-1', storeId: null, storeName: null, items: [], previewTotalVnd: 0, authoritative: false} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  renderCart('offer-b');
  expect(await screen.findByText('Đổi cửa hàng trong giỏ?')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', {name: 'Giữ giỏ hiện tại'}));
  await waitFor(() => expect(screen.queryByText('Đổi cửa hàng trong giỏ?')).not.toBeOnTheScreen());
  expect(api.mock.calls.some(([p, opt]) => p === '/me/cart' && opt?.method === 'DELETE')).toBe(false);
  expect(screen.getByText('Hộp bánh mì cuối ngày')).toBeOnTheScreen();

  // Trigger again and confirm clearing to switch store
  renderCart('offer-b');
  expect(await screen.findByText('Đổi cửa hàng trong giỏ?')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Xóa giỏ và thêm mới'}));
  expect(await screen.findByText('Suất cơm trưa B')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/me/cart', {method: 'DELETE'});
});

test('does not overwrite cart quantity via incomingOfferId when initial cart fetch fails', async () => {
  api.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Offline'));
  renderCart('offer-a');
  expect(await screen.findByText('Không tải được giỏ hàng')).toBeOnTheScreen();
  expect(api.mock.calls.some(([, opt]) => opt?.method === 'PUT')).toBe(false);
});
