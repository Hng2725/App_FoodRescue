import {useEffect, type PropsWithChildren} from 'react';
import {AppState, StatusBar} from 'react-native';
import {focusManager, QueryClientProvider} from '@tanstack/react-query';
import {initialWindowMetrics, SafeAreaProvider} from 'react-native-safe-area-context';
import {queryClient} from '../../shared/api/query-client';
import {ThemeProvider} from '../../shared/theme/ThemeProvider';

export function AppProviders({children}: PropsWithChildren) {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider><StatusBar barStyle="dark-content" />{children}</ThemeProvider>
    </QueryClientProvider>
  </SafeAreaProvider>;
}
