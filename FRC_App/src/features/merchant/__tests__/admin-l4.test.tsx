import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {AdminCatalogModerationScreen} from '../screens/AdminCatalogModerationScreen';
import {StoreVerificationQueueScreen} from '../screens/StoreVerificationQueueScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

const api = jest.mocked(request);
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

describe('L4 Admin verification and moderation', () => {
  beforeEach(() => {
    api.mockReset();
    client = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}},
    });
  });

  afterEach(() => {
    client.clear();
  });

  it('requires reason when rejecting store verification and approves validly', async () => {
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/admin/store-verifications') {
        return {
          items: [
            {
              id: 'ver-1',
              storeId: 's-1',
              status: 'PENDING',
              notes: null,
              submittedAt: '2026-12-15T08:00:00.000Z',
              reviewedAt: null,
              store: {
                id: 's-1',
                merchantId: 'm-1',
                code: 'CN01',
                name: 'Chi nhánh A',
                addressLine: '1 Campus',
                city: 'TP.HCM',
                coverFileId: null,
                status: 'PENDING_APPROVAL',
              },
            },
          ],
        };
      }
      if (path === '/admin/store-verifications/ver-1/review' && options?.method === 'POST') {
        return {id: 'ver-1', status: 'APPROVED'};
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const screen = render(wrap(<StoreVerificationQueueScreen userId="admin-1" />));
    expect(await screen.findByText('Chi nhánh A')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Từ chối chi nhánh'}));
    expect(await screen.findByText('Cần nhập lý do khi từ chối hồ sơ chi nhánh.')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Duyệt chi nhánh'}));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/admin/store-verifications/ver-1/review', {
        method: 'POST',
        body: {decision: 'APPROVED'},
      }),
    );
    expect(await screen.findByText(/Đã duyệt chi nhánh/)).toBeTruthy();
  });

  it('keeps reason input on error when moderating a store', async () => {
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/admin/stores') {
        return {
          items: [
            {
              id: 's-1',
              merchantId: 'm-1',
              code: 'CN01',
              name: 'Cơ sở 1',
              slug: 'co-so-1',
              description: null,
              phone: null,
              addressLine: '1 Campus',
              ward: null,
              district: null,
              city: 'TP.HCM',
              coverFileId: null,
              status: 'ACTIVE',
              merchant: {id: 'm-1', displayName: 'Bếp Xanh'},
            },
          ],
        };
      }
      if (path === '/admin/stores/s-1/status' && options?.method === 'PATCH') {
        throw new ApiError(500, 'HTTP_ERROR', 'Server error');
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const screen = render(wrap(<AdminCatalogModerationScreen userId="admin-1" />));
    expect(await screen.findByText('Cơ sở 1')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Tạm ngưng chi nhánh'}));
    const reasonInput = await screen.findByLabelText('Lý do kiểm duyệt');
    fireEvent.changeText(reasonInput, 'Vi phạm ATTP');
    fireEvent.press(screen.getByRole('button', {name: 'Xác nhận thực hiện'}));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/admin/stores/s-1/status', {
        method: 'PATCH',
        body: {action: 'SUSPEND', reason: 'Vi phạm ATTP'},
      }),
    );
    expect(await screen.findByDisplayValue('Vi phạm ATTP')).toBeTruthy();
  });

  it('filters admin offers using valid CANCELLED status instead of invalid HIDDEN', async () => {
    api.mockImplementation(async (path: string) => {
      if (path === '/admin/stores') return {items: []};
      if (path.startsWith('/admin/offers?')) {
        return {
          items: [
            {
              id: 'o-hidden-1',
              storeId: 's-1',
              title: 'Suất ăn đã ẩn',
              description: null,
              originalPriceVnd: 50000,
              rescuePriceVnd: 20000,
              initialQuantity: 3,
              availableQuantity: 3,
              status: 'CANCELLED',
              publishAt: null,
              pickupStartAt: '2026-12-16T10:00:00.000Z',
              pickupEndAt: '2026-12-16T12:00:00.000Z',
              createdAt: '2026-12-15T10:00:00.000Z',
              updatedAt: '2026-12-15T10:00:00.000Z',
              images: [],
              allergens: [],
              store: {id: 's-1', name: 'Cơ sở 1', merchantId: 'm-1', status: 'ACTIVE'},
            },
          ],
          nextCursor: null,
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const screen = render(wrap(<AdminCatalogModerationScreen userId="admin-1" />));
    fireEvent.press(screen.getByRole('tab', {name: 'Suất ăn'}));
    expect(await screen.findByText('Suất ăn đã ẩn')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Đã ẩn / hủy'}));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/admin/offers?limit=20&status=CANCELLED'),
    );
  });
});

