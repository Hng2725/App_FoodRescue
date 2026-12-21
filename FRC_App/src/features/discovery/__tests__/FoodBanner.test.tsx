import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AccessibilityInfo, AppState} from 'react-native';
import {FoodBanner} from '../FoodBanner';

const originalAppState = AppState.currentState;

beforeEach(() => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
});

afterEach(() => {
  AppState.currentState = originalAppState;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('automatically cycles through the three bundled food banners', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  render(<FoodBanner active />);
  await act(async () => {});
  fireEvent(screen.getByTestId('food-banner'), 'layout', {nativeEvent: {layout: {width: 360}}});

  expect(screen.getByRole('button', {name: 'Cơm gà'})).toBeSelected();
  for (const name of ['Bánh mì', 'Croissant', 'Cơm gà']) {
    act(() => {jest.advanceTimersByTime(5000);});
    expect(screen.getByRole('button', {name})).toBeSelected();
  }
});

test('keeps the selected image when Reduce Motion is enabled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  render(<FoodBanner active />);
  await act(async () => {});
  fireEvent(screen.getByTestId('food-banner'), 'layout', {nativeEvent: {layout: {width: 360}}});
  fireEvent.press(screen.getByRole('button', {name: 'Croissant'}));
  act(() => {jest.advanceTimersByTime(5000);});
  expect(screen.getByRole('button', {name: 'Croissant'})).toBeSelected();
});
