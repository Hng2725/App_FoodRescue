import {Component, useEffect, type PropsWithChildren} from 'react';
import {StyleSheet} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {RootNavigator} from './navigation/RootNavigator';
import {AppProviders} from './providers/AppProviders';
import {useSession} from '../shared/session/session-store';
import {colors} from '../shared/theme/tokens';
import {ErrorState, LoadingState, Screen} from '../shared/ui/components';

class AppErrorBoundary extends Component<PropsWithChildren, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() {return {failed: true};}
  render() {
    if (!this.state.failed) return this.props.children;
    return <SafeAreaView style={styles.background}><Screen><ErrorState
      title="Không mở được màn hình"
      message="Mở lại ứng dụng từ màn Khám phá."
      actionLabel="Thử lại"
      onAction={() => this.setState({failed: false})}
    /></Screen></SafeAreaView>;
  }
}

function Bootstrap() {
  const phase = useSession(state => state.phase);
  const restore = useSession(state => state.restore);
  useEffect(() => {restore();}, [restore]);

  if (phase === 'booting' || phase === 'retry') {
    return <SafeAreaView style={styles.background}><Screen>
      {phase === 'booting' ? <LoadingState label="Đang mở FoodRescue…" />
        : <ErrorState title="Chưa khôi phục được phiên" message="Kiểm tra kết nối rồi thử lại."
          actionLabel="Thử lại" onAction={restore} />}
    </Screen></SafeAreaView>;
  }
  return <RootNavigator />;
}

export function AppRoot() {
  return <AppProviders><AppErrorBoundary><Bootstrap /></AppErrorBoundary></AppProviders>;
}

const styles = StyleSheet.create({
  background: {flex: 1, backgroundColor: colors.background},
});
