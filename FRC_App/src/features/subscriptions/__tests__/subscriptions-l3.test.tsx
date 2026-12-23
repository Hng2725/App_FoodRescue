import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {SubmitSubscriptionPaymentScreen} from '../screens/SubmitSubscriptionPaymentScreen';
import {SubscriptionPaymentsScreen} from '../screens/SubscriptionPaymentsScreen';
import {SubscriptionScreen} from '../screens/SubscriptionScreen';

jest.mock('../../../shared/api/client', () => ({
  ...jest.requireActual('../../../shared/api/client'),
  request: jest.fn(),
}));

jest.mock('../../../shared/ui/UploadField', () => ({
  UploadField: ({label, onUploaded}: {label: string; onUploaded(file: {id: string; originalName: string}): void}) => {
    const {Pressable, Text} = require('react-native');
    return (
      <Pressable accessibilityRole="button" onPress={() => onUploaded({id: 'proof-1', originalName: 'receipt.png'})}>
        <Text>{label}</Text>
      </Pressable>
    );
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
const samplePlan = {
  id: 'plan-1',
  code: 'STARTER',
  name: 'Gói Cơ Bản',
  description: null,
  priceVnd: 100000,
  durationDays: 30,
  branchLimit: 2,
  staffLimit: 3,
  offerLimitPerDay: 10,
  isActive: true,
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

describe('L3 Subscriptions and payments', () => {
  beforeEach(() => {
    api.mockReset();
    client = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: Infinity, gcTime: Infinity}},
    });
  });

  afterEach(() => {
    client.clear();
  });

  it('shows merchant subscription plans and navigates to submit payment', async () => {
    useSession.setState({phase: 'ready', user: merchantUser});
    api.mockImplementation(async (path: string) => {
      if (path === '/merchants/m-1/subscription') {
        return {
          active: false,
          subscriptionId: null,
          planCode: null,
          startsAt: null,
          endsAt: null,
          limits: {branches: 0, staff: 0, dailyOffers: 0},
          usage: {branches: 0, staff: 0, dailyOffers: 0},
        };
      }
      if (path === '/merchants/m-1/subscription-payments') {
        return {
          items: [
            {
              id: 'pay-rej-1',
              merchantId: 'm-1',
              planId: 'plan-1',
              subscriptionId: null,
              amountVnd: 100000,
              provider: 'BANK_TRANSFER',
              transactionRef: 'FT999',
              proofFileId: 'proof-1',
              status: 'REJECTED',
              rejectionReason: 'Ảnh chuyển khoản bị mờ',
              createdAt: '2026-12-15T09:00:00.000Z',
              reviewedAt: '2026-12-15T10:00:00.000Z',
              plan: samplePlan,
            },
          ],
        };
      }
      if (path === '/subscription-plans') return {items: [samplePlan]};
      throw new Error(`Unexpected path: ${path}`);
    });
    const navigation = {navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <SubscriptionScreen
          navigation={navigation}
          route={{key: '1', name: 'Subscription', params: {merchantId: 'm-1', merchantName: 'Bếp Xanh'}}}
        />,
      ),
    );

    expect(await screen.findByText('Gói Cơ Bản')).toBeTruthy();
    expect(await screen.findByText('Lịch sử thanh toán gói')).toBeTruthy();
    expect(await screen.findByText('Lý do từ chối: Ảnh chuyển khoản bị mờ')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', {name: 'Chọn gói & nộp minh chứng'}));
    expect((navigation as {navigate: jest.Mock}).navigate).toHaveBeenCalledWith(
      'SubmitSubscriptionPayment',
      {merchantId: 'm-1', plan: samplePlan},
    );
  });

  it('requires proof upload and submits manual payment', async () => {
    useSession.setState({phase: 'ready', user: merchantUser});
    api.mockResolvedValueOnce({id: 'pay-1', status: 'PENDING'});
    const navigation = {goBack: jest.fn(), navigate: jest.fn()} as never;

    const screen = render(
      wrap(
        <SubmitSubscriptionPaymentScreen
          navigation={navigation}
          route={{key: '2', name: 'SubmitSubscriptionPayment', params: {merchantId: 'm-1', plan: samplePlan}}}
        />,
      ),
    );

    fireEvent.press(screen.getByRole('button', {name: 'Gửi yêu cầu duyệt thanh toán'}));
    expect(await screen.findByText(/tải lên tệp minh chứng/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: /Tải minh chứng thanh toán/}));
    fireEvent.press(screen.getByRole('button', {name: 'Gửi yêu cầu duyệt thanh toán'}));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/merchants/m-1/subscription-payments', {
        method: 'POST',
        body: {
          planId: 'plan-1',
          amountVnd: 100000,
          provider: 'BANK_TRANSFER',
          proofFileId: 'proof-1',
        },
      }),
    );
    expect(await screen.findByText('Trạng thái: PENDING')).toBeTruthy();
  });

  it('allows admin to review payment and handles 409 already reviewed', async () => {
    api.mockImplementation(async (path: string, options?: {method?: string}) => {
      if (path === '/admin/subscription-payments') {
        return {
          items: [
            {
              id: 'pay-1',
              merchantId: 'm-1',
              planId: 'plan-1',
              subscriptionId: null,
              amountVnd: 100000,
              provider: 'BANK_TRANSFER',
              transactionRef: 'FT001',
              proofFileId: null,
              status: 'PENDING',
              rejectionReason: null,
              createdAt: '2026-12-15T10:00:00.000Z',
              reviewedAt: null,
              merchant: {id: 'm-1', displayName: 'Bếp Xanh', legalName: 'Bếp Xanh Co'},
              plan: samplePlan,
            },
          ],
        };
      }
      if (path === '/admin/subscription-payments/pay-1/review' && options?.method === 'POST') {
        throw new ApiError(409, 'PAYMENT_ALREADY_REVIEWED', 'Already reviewed');
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const screen = render(wrap(<SubscriptionPaymentsScreen userId="admin-1" />));
    expect(await screen.findByText('Bếp Xanh')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', {name: 'Duyệt & kích hoạt gói'}));
    expect(await screen.findByText('Yêu cầu thanh toán này đã được xử lý trước đó.')).toBeTruthy();
  });
});

