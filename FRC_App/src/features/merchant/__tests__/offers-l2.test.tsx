import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {EditOfferScreen} from '../screens/EditOfferScreen';
import {MerchantOffersScreen} from '../screens/MerchantOffersScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

jest.mock('../../../shared/ui/UploadField', () => ({
  UploadField: ({label}: {label: string}) => {
    const {Text} = require('react-native');
    return <Text>{label}</Text>;
  },
}));

const api = jest.mocked(request);

const merchantUser = {
  id: 'user-1',
  email: 'owner@campus.edu.vn',
  displayName: 'Owner One',
  phone: null,
  avatarFileId: null,
  roles: ['BUYER', 'MERCHANT'] as Array<'BUYER' | 'MERCHANT' | 'ADMIN'>,
  status: 'ACTIVE' as const,
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
};

let client: QueryClient;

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

describe('L2 Merchant offers', () => {
  beforeEach(() => {
    api.mockReset();
    useSession.setState({phase: 'ready', user: merchantUser});
    client = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}},
    });
  });

  afterEach(() => {
    client.clear();
  });

  it('validates rescue price < original price and creates draft offer', async () => {
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/offers/allergens') return {items: [{id: 'alg-1', name: 'Đậu phộng'}]};
      if (path === '/merchants/m-1/stores/s-1/offers' && options?.method === 'POST') {
        return {id: 'o-1', title: 'Cơm gà'};
      }
      throw new Error(`Unexpected call: ${path}`);
    });
    const navigation = {goBack: jest.fn(), navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <EditOfferScreen
          navigation={navigation}
          route={{key: '1', name: 'EditOffer', params: {merchantId: 'm-1', storeId: 's-1'}}}
        />,
      ),
    );

    expect(await screen.findByText('Đậu phộng')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Tên suất ăn'), 'Cơm gà');
    fireEvent.changeText(screen.getByLabelText('Giá gốc (VND)'), '40000');
    fireEvent.changeText(screen.getByLabelText('Giá cứu hộ (VND)'), '50000');
    fireEvent.press(screen.getByRole('button', {name: 'Lưu bản nháp'}));

    expect(await screen.findByText('Giá cứu hộ phải nhỏ hơn giá gốc.')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Giá cứu hộ (VND)'), '20000');
    fireEvent.press(screen.getByRole('button', {name: 'Lưu bản nháp'}));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/merchants/m-1/stores/s-1/offers',
        expect.objectContaining({method: 'POST'}),
      ),
    );
    expect(api).not.toHaveBeenCalledWith(
      '/merchants/m-1/stores/s-1/offers/o-1/publish',
      expect.anything(),
    );
    expect((navigation as {goBack: jest.Mock}).goBack).toHaveBeenCalledTimes(1);
  }, 15000);

  it('creates and publishes an offer immediately when pressing Đăng bán ngay without duplicating on retry', async () => {
    let publishCalls = 0;
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/offers/allergens') return {items: [{id: 'alg-1', name: 'Đậu phộng'}]};
      if (path === '/merchants/m-1/stores/s-1/offers' && options?.method === 'POST') {
        return {id: 'o-new', title: 'Cơm tấm'};
      }
      if (path === '/merchants/m-1/stores/s-1/offers/o-new' && options?.method === 'PATCH') {
        return {id: 'o-new', title: 'Cơm tấm'};
      }
      if (path === '/merchants/m-1/stores/s-1/offers/o-new/publish' && options?.method === 'POST') {
        publishCalls += 1;
        if (publishCalls === 1) {
          throw new ApiError(409, 'STORE_NOT_ACTIVE', 'Store must be approved');
        }
        return {id: 'o-new', status: 'PUBLISHED'};
      }
      throw new Error(`Unexpected call: ${path}`);
    });
    const navigation = {goBack: jest.fn(), navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <EditOfferScreen
          navigation={navigation}
          route={{key: '3', name: 'EditOffer', params: {merchantId: 'm-1', storeId: 's-1'}}}
        />,
      ),
    );

    expect(await screen.findByText('Đậu phộng')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Tên suất ăn'), 'Cơm tấm');
    fireEvent.changeText(screen.getByLabelText('Giá gốc (VND)'), '45000');
    fireEvent.changeText(screen.getByLabelText('Giá cứu hộ (VND)'), '25000');
    fireEvent.press(screen.getByRole('button', {name: 'Đăng bán ngay'}));

    expect(
      await screen.findByText(
        /Đã lưu bản nháp nhưng chưa thể đăng bán: Chi nhánh chưa được duyệt hoạt động/,
      ),
    ).toBeTruthy();
    expect((navigation as {goBack: jest.Mock}).goBack).not.toHaveBeenCalled();

    // Retry publishes the same saved draft via PATCH + publish (no duplicate POST)
    fireEvent.press(screen.getByRole('button', {name: 'Đăng bán ngay'}));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/merchants/m-1/stores/s-1/offers/o-new',
        expect.objectContaining({method: 'PATCH'}),
      ),
    );
    expect(api).toHaveBeenCalledWith(
      '/merchants/m-1/stores/s-1/offers/o-new/publish',
      {method: 'POST'},
    );
    expect((navigation as {goBack: jest.Mock}).goBack).toHaveBeenCalledTimes(1);
  }, 15000);

  it('lists branch offers, handles unapproved store error on publish, and cancels offer', async () => {
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path.startsWith('/merchants/m-1/stores/s-1/offers?')) {
        return {
          items: [
            {
              id: 'o-1',
              storeId: 's-1',
              title: 'Bánh mì chảo',
              description: null,
              originalPriceVnd: 45000,
              rescuePriceVnd: 22000,
              initialQuantity: 5,
              availableQuantity: 5,
              status: 'DRAFT',
              publishAt: null,
              pickupStartAt: '2026-12-16T10:00:00.000Z',
              pickupEndAt: '2026-12-16T12:00:00.000Z',
              createdAt: '2026-12-15T10:00:00.000Z',
              updatedAt: '2026-12-15T10:00:00.000Z',
              images: [],
              allergens: [],
            },
          ],
          nextCursor: null,
        };
      }
      if (path === '/merchants/m-1/stores/s-1/offers/o-1/publish' && options?.method === 'POST') {
        throw new ApiError(409, 'STORE_NOT_ACTIVE', 'Store must be approved');
      }
      if (path === '/merchants/m-1/stores/s-1/offers/o-1' && options?.method === 'DELETE') {
        return {id: 'o-1', status: 'CANCELLED'};
      }
      throw new Error(`Unexpected call: ${path}`);
    });
    const navigation = {navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <MerchantOffersScreen
          navigation={navigation}
          route={{
            key: '2',
            name: 'MerchantOffers',
            params: {merchantId: 'm-1', storeId: 's-1', storeName: 'Cơ sở 1'},
          }}
        />,
      ),
    );

    expect(await screen.findByText('Bánh mì chảo')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Đăng bán'}));
    expect(
      await screen.findByText('Chi nhánh chưa được duyệt hoạt động nên chưa thể đăng bán suất ăn.'),
    ).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Hủy suất ăn'}));
    expect(await screen.findByText('Đã hủy suất ăn.')).toBeTruthy();
  }, 15000);
});
