/**
 * @format
 */

import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import App from '../App';
import {queryClient} from '../src/shared/api/query-client';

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
