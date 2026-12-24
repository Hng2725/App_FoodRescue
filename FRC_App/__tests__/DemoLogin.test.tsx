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

test.each([
  ['Người mua', 'buyer@example.com'],
  ['Cửa hàng', 'merchant@foodrescue.local'],
  ['Quản trị viên', 'admin@foodrescue.local'],
])('signs in directly with the %s demo account', async (label, email) => {
  render(<AuthScreen mode="login" navigation={navigation} />);
  fireEvent.press(screen.getByRole('button', {name: label}));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
  expect(signIn).toHaveBeenCalledWith({email, password: 'Demo@123'});
});

test('hides demo account shortcuts from release sign-in', () => {
  jest.replaceProperty(globalThis as typeof globalThis & {__DEV__: boolean}, '__DEV__', false);
  render(<AuthScreen mode="login" navigation={navigation} />);
  expect(screen.queryByText('Tài khoản demo')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', {name: 'Đăng nhập'})).toBeOnTheScreen();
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
  fireEvent.press(screen.getByRole('button', {name: 'Người mua'}));
  await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith('Main', {screen: 'Explore'}));
  expect(nav.goBack).not.toHaveBeenCalled();
});
