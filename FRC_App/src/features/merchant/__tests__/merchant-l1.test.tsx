import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {MerchantDashboardScreen} from '../screens/MerchantDashboardScreen';
import {MerchantOnboardingScreen} from '../screens/MerchantOnboardingScreen';
import {StaffInvitationScreen} from '../screens/StaffInvitationScreen';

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

const baseUser = {
  id: 'user-1',
  email: 'buyer@campus.edu.vn',
  displayName: 'Buyer One',
  phone: null,
  avatarFileId: null,
  roles: ['BUYER'] as Array<'BUYER' | 'MERCHANT' | 'ADMIN'>,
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

describe('L1 Merchant, stores and staff', () => {
  beforeEach(() => {
    api.mockReset();
    client = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}},
    });
  });

  afterEach(() => {
    client.clear();
  });

  it('creates a merchant, reloads user roles and navigates to Merchant', async () => {
    const reloadUser = jest.fn().mockResolvedValue({...baseUser, roles: ['BUYER', 'MERCHANT']});
    useSession.setState({phase: 'ready', user: baseUser, reloadUser});
    api.mockResolvedValueOnce({
      id: 'm-1',
      legalName: 'Bep Xanh Co',
      displayName: 'Bep Xanh',
      taxCode: null,
      contactEmail: 'buyer@campus.edu.vn',
      contactPhone: null,
      logoFileId: null,
      verification: 'PENDING',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const navigation = {replace: jest.fn(), navigate: jest.fn()} as never;

    const screen = render(
      wrap(<MerchantOnboardingScreen navigation={navigation} route={{key: '1', name: 'MerchantOnboarding'}} />),
    );

    fireEvent.changeText(screen.getByLabelText('Tên pháp lý'), 'Bep Xanh Co');
    fireEvent.changeText(screen.getByLabelText('Tên hiển thị'), 'Bep Xanh');
    fireEvent.press(screen.getByRole('button', {name: 'Tạo đơn vị kinh doanh'}));

    await waitFor(() => expect(api).toHaveBeenCalledWith('/merchants', expect.objectContaining({method: 'POST'})));
    await waitFor(() => expect(reloadUser).toHaveBeenCalledTimes(1));
    expect((navigation as {replace: jest.Mock}).replace).toHaveBeenCalledWith('Merchant');
  }, 15000);

  it('renders merchant stores, server rejection reason, and navigates to StoreOrders', async () => {
    useSession.setState({
      phase: 'ready',
      user: {...baseUser, roles: ['BUYER', 'MERCHANT']},
    });
    api.mockImplementation(async (path: string) => {
      if (path === '/merchants') {
        return {
          items: [
            {
              id: 'm-1',
              legalName: 'Bep Xanh Co',
              displayName: 'Bep Xanh',
              taxCode: null,
              contactEmail: 'buyer@campus.edu.vn',
              contactPhone: null,
              logoFileId: null,
              verification: 'PENDING',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              membership: {
                id: 'mem-1',
                role: 'OWNER',
                status: 'ACTIVE',
                joinedAt: '2026-01-01T00:00:00.000Z',
                storeIds: [],
              },
            },
          ],
        };
      }
      if (path === '/merchants/m-1/stores') {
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
              status: 'DRAFT',
              businessHours: [],
              verifications: [
                {
                  id: 'v-1',
                  storeId: 's-1',
                  status: 'REJECTED',
                  notes: 'Thiếu ảnh mặt tiền',
                  submittedAt: '2026-01-01T00:00:00.000Z',
                  reviewedAt: '2026-01-02T00:00:00.000Z',
                },
              ],
            },
          ],
        };
      }
      if (path === '/merchants/m-1/subscription') {
        return {
          active: false,
          planCode: null,
          startsAt: null,
          endsAt: null,
          limits: {branches: 0, staff: 0, dailyOffers: 0},
          usage: {branches: 0, staff: 0, dailyOffers: 0},
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    });
    const navigation = {navigate: jest.fn()} as never;

    const screen = render(
      wrap(<MerchantDashboardScreen navigation={navigation} route={{key: '2', name: 'Merchant'}} />),
    );

    expect(await screen.findByText('Cơ sở 1')).toBeTruthy();
    expect(screen.getByText(/Thiếu ảnh mặt tiền/)).toBeTruthy();
    expect(screen.getByText(/Chưa kích hoạt gói/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Mở đơn chi nhánh'}));
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledWith('StoreOrders', {
      storeId: 's-1',
    });
  }, 15000);

  it('accepts staff invitation, reloads user, and surfaces invalid invitation error', async () => {
    const reloadUser = jest.fn().mockResolvedValue({...baseUser, roles: ['BUYER', 'MERCHANT']});
    useSession.setState({phase: 'ready', user: baseUser, reloadUser});
    api
      .mockRejectedValueOnce(new ApiError(400, 'INVITATION_EXPIRED', 'Expired'))
      .mockResolvedValueOnce({id: 'mem-2', merchantId: 'm-1', role: 'STAFF'});
    const navigation = {replace: jest.fn(), navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <StaffInvitationScreen
          navigation={navigation}
          route={{key: '3', name: 'StaffInvitation', params: {token: 'tok-123'}}}
        />,
      ),
    );

    fireEvent.press(screen.getByRole('button', {name: 'Chấp nhận lời mời'}));
    expect(await screen.findByText('Lời mời đã hết hạn.')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Chấp nhận lời mời'}));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/staff-invitations/accept', {
        method: 'POST',
        body: {token: 'tok-123'},
      }),
    );
    expect(await screen.findByText(/Bạn đã tham gia với vai trò STAFF/)).toBeTruthy();
  });
});
