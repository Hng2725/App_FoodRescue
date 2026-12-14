import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import {notificationsApi, type NotificationItem} from '../api/notifications-api';
import {NotificationInboxScreen} from '../screens/NotificationInboxScreen';

jest.mock('../api/notifications-api', () => ({notificationsApi: {
  list: jest.fn(), unreadCount: jest.fn(), markRead: jest.fn(), markAllRead: jest.fn(),
}}));
jest.mock('../firebase-messaging', () => ({configuredMessaging: () => undefined}));

const api = jest.mocked(notificationsApi);
const buyer = {
  id: 'first-buyer', roles: ['BUYER'], displayName: 'Buyer', email: 'buyer@example.test',
  status: 'ACTIVE', emailVerifiedAt: '2026-12-01T13:00:00.000Z',
} satisfies AuthUser;
const orderId = '520ae923-fc98-4400-9ba7-7b298e79cc1d';
const item = {
  id: 'notification', title: 'Đơn đã sẵn sàng', body: 'Đến nhận phần ăn.', type: 'order.status.updated',
  readAt: null, createdAt: '2026-12-13T11:00:00Z', data: {orderId},
} satisfies NotificationItem;
let client: QueryClient;

beforeEach(() => {
  jest.resetAllMocks();
  useSession.setState({phase: 'ready', user: buyer});
  client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  api.list.mockResolvedValue({items: [item], nextCursor: null, unreadCount: 1});
  api.unreadCount.mockResolvedValue({unreadCount: 1});
});

afterEach(() => client.clear());

function openInbox(onOpenOrder?: (id: string) => void) {
  return render(<QueryClientProvider client={client}><NotificationInboxScreen onOpenOrder={onOpenOrder} /></QueryClientProvider>);
}

it('marks an unread order before opening it', async () => {
  const onOpenOrder = jest.fn();
  api.markRead.mockResolvedValue({count: 1});
  openInbox(onOpenOrder);
  fireEvent.press(await screen.findByRole('button', {name: /Đơn đã sẵn sàng/}));
  await waitFor(() => expect(onOpenOrder).toHaveBeenCalledWith(orderId));
  expect(api.markRead).toHaveBeenCalledWith(expect.any(Number), item.id);
});

it('reads all notifications and refreshes the unread count', async () => {
  api.markAllRead.mockImplementation(async () => {
    api.list.mockResolvedValue({items: [{...item, readAt: item.createdAt}], nextCursor: null, unreadCount: 0});
    api.unreadCount.mockResolvedValue({unreadCount: 0});
    return {count: 1};
  });
  openInbox();
  fireEvent.press(await screen.findByRole('button', {name: 'Đọc tất cả'}));
  expect(await screen.findByText('0 chưa đọc')).toBeOnTheScreen();
  expect(api.markAllRead).toHaveBeenCalledWith(expect.any(Number));
  await waitFor(() => expect(screen.queryByText('Chưa đọc')).not.toBeOnTheScreen());
});

it('loads the next page through the server cursor', async () => {
  api.list.mockResolvedValueOnce({items: [item], nextCursor: 'server-cursor', unreadCount: 1});
  api.list.mockResolvedValueOnce({items: [{...item, id: 'second', title: 'Thông báo cũ'}], nextCursor: null, unreadCount: 1});
  openInbox();
  fireEvent.press(await screen.findByRole('button', {name: 'Tải thêm thông báo'}));
  expect(await screen.findByText('Thông báo cũ')).toBeOnTheScreen();
  expect(api.list).toHaveBeenLastCalledWith(expect.any(Number), 'server-cursor', expect.anything());
});

it('shows a recoverable error and retries the inbox query', async () => {
  api.list.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Offline'));
  openInbox();
  expect(await screen.findByText('Không tải được thông báo')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Thử lại'}));
  expect(await screen.findByText(item.title)).toBeOnTheScreen();
});

it('keeps a previous account inbox out of the next account view', async () => {
  openInbox();
  expect(await screen.findByText(item.title)).toBeOnTheScreen();
  api.list.mockResolvedValue({items: [], nextCursor: null, unreadCount: 0});
  api.unreadCount.mockResolvedValue({unreadCount: 0});
  act(() => useSession.setState({user: {...buyer, id: 'next-buyer'}}));
  expect(screen.queryByText(item.title)).not.toBeOnTheScreen();
  expect(await screen.findByText('Chưa có thông báo')).toBeOnTheScreen();
});

it('lets a merchant without BUYER read a notification without navigating to the order', async () => {
  useSession.setState({user: {...buyer, roles: ['MERCHANT']}});
  api.markRead.mockResolvedValue({count: 1});
  const onOpenOrder = jest.fn();
  openInbox(onOpenOrder);
  fireEvent.press(await screen.findByRole('button', {name: /Đơn đã sẵn sàng/}));
  await waitFor(() => expect(api.markRead).toHaveBeenCalled());
  expect(onOpenOrder).not.toHaveBeenCalled();
});
