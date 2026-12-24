import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AuthScreen} from '../src/features/auth/screens/AuthScreen';
import {useSession} from '../src/shared/session/session-store';

const originalSignIn = useSession.getState().signIn;
const signIn = jest.fn().mockResolvedValue(undefined);
const navigation = {navigate: jest.fn(), goBack: jest.fn()};

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({signIn});
});

afterEach(() => {
  useSession.setState({signIn: originalSignIn});
  jest.restoreAllMocks();
});

test('does not render demo shortcut buttons on the sign-in screen', () => {
  render(<AuthScreen mode="login" navigation={navigation} />);
  expect(screen.queryByText('Tài khoản demo')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Người mua'})).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Cửa hàng'})).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', {name: 'Quản trị viên'})).not.toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Đăng nhập'})).toBeOnTheScreen();
});

test.each([
  ['buyer@example.com'],
  ['merchant@foodrescue.local'],
  ['admin@foodrescue.local'],
])('signs in with email and password for %s', async email => {
  render(<AuthScreen mode="login" navigation={navigation} />);
  fireEvent.changeText(screen.getByLabelText('Email'), email);
  fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Demo@123');
  fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập'}));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
  expect(signIn).toHaveBeenCalledWith({email, password: 'Demo@123'});
});

test('replaces auth screen when switching between Register and Login and falls back to Main if stack cannot goBack (HIGH-17)', async () => {
  const replace = jest.fn();
  const canGoBack = jest.fn().mockReturnValue(false);
  const nav = {navigate: jest.fn(), goBack: jest.fn(), replace, canGoBack};

  const {rerender} = render(<AuthScreen mode="register" navigation={nav} />);
  fireEvent.press(screen.getByRole('tab', {name: 'Đăng nhập'}));
  expect(replace).toHaveBeenCalledWith('Login');
  expect(nav.navigate).not.toHaveBeenCalled();

  rerender(<AuthScreen mode="login" navigation={nav} />);
  fireEvent.changeText(screen.getByLabelText('Email'), 'buyer@example.com');
  fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Demo@123');
  fireEvent.press(screen.getByRole('button', {name: 'Đăng nhập'}));
  await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith('Main', {screen: 'Explore'}));
  expect(nav.goBack).not.toHaveBeenCalled();
});
