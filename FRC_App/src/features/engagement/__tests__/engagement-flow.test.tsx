import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {request} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import type {AuthUser} from '../../auth/api/auth-api';
import type {AdminReport} from '../api/engagement-api';
import {MyReportsScreen} from '../screens/MyReportsScreen';
import {ReportFormScreen} from '../screens/ReportFormScreen';
import {ReportQueueScreen} from '../screens/ReportQueueScreen';
import {ReviewEditorScreen} from '../screens/ReviewEditorScreen';
import {StoreReviewsScreen} from '../screens/StoreReviewsScreen';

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

const adminUser: AuthUser = {
  id: 'admin-1',
  email: 'admin@foodrescue.local',
  displayName: 'Quản trị viên',
  roles: ['ADMIN', 'BUYER'],
  status: 'ACTIVE',
  emailVerifiedAt: '2026-12-10T00:00:00.000Z',
};

const sampleReport: AdminReport = {
  id: 'report-1',
  reporterId: 'buyer-1',
  reportedUserId: null,
  storeId: 'store-1',
  offerId: null,
  orderId: null,
  reviewId: 'review-1',
  category: 'CONTENT',
  description: 'Đánh giá chứa nội dung spam',
  status: 'OPEN',
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-17T08:00:00.000Z',
  updatedAt: '2026-12-17T08:00:00.000Z',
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

test('submits a new review and supports editing an existing review by reviewId', async () => {
  api.mockResolvedValueOnce({
    id: 'review-1',
    orderId: 'order-1',
    authorId: 'buyer-1',
    storeId: 'store-1',
    rating: 4,
    comment: 'Món ăn còn nóng',
    isHidden: false,
    createdAt: '2026-12-17T09:00:00.000Z',
    updatedAt: '2026-12-17T09:00:00.000Z',
  } as never);

  const nav = {navigate: jest.fn(), goBack: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <ReviewEditorScreen
        navigation={nav as never}
        route={{key: 'ReviewEditor', name: 'ReviewEditor', params: {orderId: 'order-1', storeId: 'store-1'}} as never}
      />
    </QueryClientProvider>,
  );

  fireEvent.press(screen.getByRole('radio', {name: '4 sao'}));
  fireEvent.changeText(screen.getByLabelText('Nhận xét (không bắt buộc)'), 'Món ăn còn nóng');
  fireEvent.press(screen.getByRole('button', {name: 'Gửi đánh giá'}));

  expect(await screen.findByText('Đã gửi đánh giá thành công.')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/orders/order-1/review', {
    method: 'POST',
    body: {rating: 4, comment: 'Món ăn còn nóng'},
  });

  // Edit mode uses PATCH /reviews/:reviewId
  api.mockResolvedValueOnce({
    id: 'review-1',
    orderId: 'order-1',
    authorId: 'buyer-1',
    storeId: 'store-1',
    rating: 5,
    comment: 'Cập nhật lại rất ngon',
    isHidden: false,
    createdAt: '2026-12-17T09:00:00.000Z',
    updatedAt: '2026-12-17T09:05:00.000Z',
  } as never);

  render(
    <QueryClientProvider client={client}>
      <ReviewEditorScreen
        navigation={nav as never}
        route={{
          key: 'ReviewEditor',
          name: 'ReviewEditor',
          params: {orderId: 'order-1', storeId: 'store-1', reviewId: 'review-1', initialRating: 4, initialComment: 'Món ăn còn nóng'},
        } as never}
      />
    </QueryClientProvider>,
  );
  fireEvent.press(screen.getByRole('radio', {name: '5 sao'}));
  fireEvent.changeText(screen.getByLabelText('Nhận xét (không bắt buộc)'), 'Cập nhật lại rất ngon');
  fireEvent.press(screen.getByRole('button', {name: 'Lưu đánh giá'}));

  expect(await screen.findByText('Đã cập nhật đánh giá.')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledWith('/reviews/review-1', {
    method: 'PATCH',
    body: {rating: 5, comment: 'Cập nhật lại rất ngon'},
  });
});

test('keeps report form inputs on network failure so the user can retry cleanly', async () => {
  api.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Offline'))
    .mockResolvedValueOnce(sampleReport as never);

  const nav = {navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn()};
  render(
    <QueryClientProvider client={client}>
      <ReportFormScreen
        navigation={nav as never}
        route={{key: 'ReportForm', name: 'ReportForm', params: {orderId: 'order-1', targetLabel: 'Đơn FRC-1'}} as never}
      />
    </QueryClientProvider>,
  );

  fireEvent.press(screen.getByRole('button', {name: 'Gửi báo cáo'}));
  expect(screen.getByText('Nhập mô tả chi tiết sự việc.')).toBeOnTheScreen();
  expect(api).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText('Mô tả chi tiết'), 'Thiếu một hộp cơm khi nhận');
  fireEvent.press(screen.getByRole('button', {name: 'Gửi báo cáo'}));
  expect(await screen.findByText('Không thể kết nối. Kiểm tra mạng rồi thử lại.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mô tả chi tiết').props.value).toBe('Thiếu một hộp cơm khi nhận');

  fireEvent.press(screen.getByRole('button', {name: 'Thử gửi lại'}));
  expect(await screen.findByText('Đã gửi báo cáo. Quản trị viên sẽ xem xét và phản hồi.')).toBeOnTheScreen();
  expect(api).toHaveBeenLastCalledWith('/reports', {
    method: 'POST',
    body: {orderId: 'order-1', category: 'QUALITY', description: 'Thiếu một hộp cơm khi nhận'},
  });
});

test('admin moderates reports with required note and hideTarget option and handles 409 conflicts', async () => {
  useSession.setState({phase: 'ready', user: adminUser});
  let moderated = false;
  api.mockImplementation(async (path, options) => {
    if (path.startsWith('/admin/reports') && (!options?.method || options.method === 'GET')) {
      return {items: moderated ? [] : [sampleReport], nextCursor: null} as never;
    }
    if (path === '/admin/reports/report-1/moderate' && options?.method === 'POST') {
      if (moderated) throw new ApiError(409, 'VALIDATION_ERROR', 'Report was already moderated');
      moderated = true;
      return {...sampleReport, status: 'RESOLVED', resolutionNote: 'Đã ẩn đánh giá spam'} as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  render(
    <QueryClientProvider client={client}>
      <ReportQueueScreen userId={adminUser.id} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Đánh giá chứa nội dung spam')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Xử lý báo cáo'}));
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận quyết định'}));
  expect(screen.getByText('Nhập lý do xử lý trước khi xác nhận.')).toBeOnTheScreen();
  expect(api.mock.calls.some(([p]) => p.endsWith('/moderate'))).toBe(false);

  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.changeText(screen.getByLabelText('Lý do quyết định'), 'Đã ẩn đánh giá spam');
  fireEvent.press(screen.getByRole('button', {name: 'Xác nhận quyết định'}));

  await waitFor(() => expect(screen.getByText('Đã xử lý báo cáo (Đã xử lý).')).toBeOnTheScreen());
  expect(api).toHaveBeenCalledWith('/admin/reports/report-1/moderate', {
    method: 'POST',
    body: {decision: 'RESOLVED', resolutionNote: 'Đã ẩn đánh giá spam', hideTarget: true},
  });
});

test('paginates store reviews and buyer report history via server cursor', async () => {
  api.mockImplementation(async path => {
    if (path === '/stores/store-1/reviews?limit=20') {
      return {
        items: [
          {
            id: 'rev-1',
            orderId: 'ord-1',
            authorId: 'u-1',
            storeId: 'store-1',
            rating: 5,
            comment: 'Rất tươi ngon',
            isHidden: false,
            createdAt: '2026-12-17T08:00:00.000Z',
            updatedAt: '2026-12-17T08:00:00.000Z',
            author: {id: 'u-1', displayName: 'Lan Anh', avatarFileId: null},
          },
        ],
        nextCursor: 'rev-1',
      } as never;
    }
    if (path === '/stores/store-1/reviews?limit=20&cursor=rev-1') {
      return {
        items: [
          {
            id: 'rev-2',
            orderId: 'ord-2',
            authorId: 'u-2',
            storeId: 'store-1',
            rating: 4,
            comment: 'Giá hợp lý',
            isHidden: false,
            createdAt: '2026-12-16T08:00:00.000Z',
            updatedAt: '2026-12-16T08:00:00.000Z',
            author: {id: 'u-2', displayName: 'Minh Khôi', avatarFileId: null},
          },
        ],
        nextCursor: null,
      } as never;
    }
    if (path === '/me/reports?limit=20') {
      return {
        items: [{...sampleReport, status: 'RESOLVED', resolutionNote: 'Đã xác minh và ẩn nội dung'}],
        nextCursor: 'report-1',
      } as never;
    }
    if (path === '/me/reports?limit=20&cursor=report-1') {
      return {
        items: [{...sampleReport, id: 'report-2', description: 'Báo cáo trang hai', status: 'OPEN', resolutionNote: null}],
        nextCursor: null,
      } as never;
    }
    throw new Error(`Unexpected call: ${path}`);
  });

  const nav = {navigate: jest.fn()};
  const reviewsView = render(
    <QueryClientProvider client={client}>
      <StoreReviewsScreen
        navigation={nav as never}
        route={{key: 'StoreReviews', name: 'StoreReviews', params: {storeId: 'store-1'}} as never}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Rất tươi ngon')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
  expect(await screen.findByText('Giá hợp lý')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Báo cáo đánh giá của Minh Khôi'}));
  expect(nav.navigate).toHaveBeenCalledWith('ReportForm', {
    reviewId: 'rev-2',
    targetLabel: 'Đánh giá của Minh Khôi',
  });
  reviewsView.unmount();

  render(
    <QueryClientProvider client={client}>
      <MyReportsScreen navigation={nav as never} route={{key: 'MyReports', name: 'MyReports'} as never} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Kết quả xử lý: Đã xác minh và ẩn nội dung')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
  expect(await screen.findByText('Báo cáo trang hai')).toBeOnTheScreen();
});
