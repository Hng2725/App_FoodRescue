import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {request} from '../../../shared/api/client';
import {useSession} from '../../../shared/session/session-store';
import {FavoritesScreen} from '../FavoritesScreen';
import {OfferDetailScreen} from '../OfferDetailScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);
let client: QueryClient;

const sampleOffer = {
  id: 'offer-1',
  title: 'Demo Rescue Rice Box',
  description: 'Cơm gà xối mỡ còn mới',
  originalPriceVnd: 45000,
  rescuePriceVnd: 20000,
  availableQuantity: 5,
  pickupStartAt: '2026-12-23T11:00:00.000Z',
  pickupEndAt: '2026-12-23T14:00:00.000Z',
  store: {id: 'store-1', name: 'Green Campus Canteen', addressLine: '1 Campus Road', city: 'HCM'},
  images: [],
  allergens: [],
};

const buyerUser = {
  id: 'buyer-1',
  email: 'buyer@example.com',
  displayName: 'Demo Buyer',
  roles: ['BUYER'] as Array<'BUYER' | 'MERCHANT' | 'ADMIN'>,
  status: 'ACTIVE' as const,
  emailVerifiedAt: '2026-12-01T00:00:00.000Z',
};

function wrap(node: React.ReactElement) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: {x: 0, y: 0, width: 390, height: 844},
        insets: {top: 0, left: 0, right: 0, bottom: 0},
      }}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('H7 Offer detail and favorites', () => {
  beforeEach(() => {
    api.mockReset();
    client = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}},
    });
  });

  afterEach(() => {
    cleanup();
    client.clear();
    useSession.setState({phase: 'guest', user: null});
  });

  it('lets a guest view offer detail and redirects order and favorite actions to Login', async () => {
    useSession.setState({phase: 'guest', user: null});
    api.mockResolvedValueOnce(sampleOffer);
    const navigation = {navigate: jest.fn(), goBack: jest.fn()} as never;

    render(
      wrap(
        <OfferDetailScreen
          navigation={navigation}
          route={{key: 'OfferDetail', name: 'OfferDetail', params: {offerId: 'offer-1'}} as never}
        />,
      ),
    );

    expect(await screen.findByText('Demo Rescue Rice Box')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập để đặt suất'}));
    fireEvent.press(screen.getByLabelText('Thêm vào yêu thích'));
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledWith('Login');
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledTimes(2);
  });

  it('allows an active verified buyer to add to cart and open ReportForm for an offer', async () => {
    useSession.setState({phase: 'ready', user: buyerUser});
    api.mockImplementation(async (path: string) => {
      if (path === '/offers/offer-1') return sampleOffer;
      if (path === '/me/favorites') return {items: []};
      throw new Error(`Unexpected path: ${path}`);
    });
    const navigation = {navigate: jest.fn(), goBack: jest.fn()} as never;

    render(
      wrap(
        <OfferDetailScreen
          navigation={navigation}
          route={{key: 'OfferDetail', name: 'OfferDetail', params: {offerId: 'offer-1'}} as never}
        />,
      ),
    );

    expect(await screen.findByText('Demo Rescue Rice Box')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', {name: 'Thêm vào giỏ'}));
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledWith('Main', {
      screen: 'Cart',
      params: {offerId: 'offer-1'},
    });

    fireEvent.press(screen.getByRole('button', {name: 'Báo cáo phần ăn'}));
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledWith('ReportForm', {
      offerId: 'offer-1',
      targetLabel: 'Demo Rescue Rice Box',
    });
  });

  it('lists buyer favorites and removes an item via DELETE /me/favorites/:id', async () => {
    useSession.setState({phase: 'ready', user: buyerUser});
    let removed = false;
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/me/favorites' && (!options?.method || options.method === 'GET')) {
        return {
          items: removed
            ? []
            : [{id: 'fav-1', offerId: 'offer-1', storeId: null, offer: sampleOffer, store: null}],
        };
      }
      if (path === '/me/favorites/fav-1' && options?.method === 'DELETE') {
        removed = true;
        return {deleted: true};
      }
      throw new Error(`Unexpected path: ${path}`);
    });
    const navigation = {navigate: jest.fn()} as never;

    render(
      wrap(
        <FavoritesScreen
          navigation={navigation}
          route={{key: 'Favorites', name: 'Favorites', params: undefined} as never}
        />,
      ),
    );

    expect(await screen.findByText('Demo Rescue Rice Box')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Bỏ yêu thích'));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/me/favorites/fav-1', {method: 'DELETE'}),
    );
  });
});
