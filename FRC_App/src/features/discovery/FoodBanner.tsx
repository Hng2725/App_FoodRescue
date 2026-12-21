import {useCallback, useEffect, useRef, useState, type ComponentRef} from 'react';
import {
  AccessibilityInfo, AppState, Image, Pressable, ScrollView, StyleSheet, View,
} from 'react-native';
import {colors} from '../../shared/theme/tokens';

const slides = [
  {label: 'Cơm gà', image: require('./assets/demo-rice.jpg')},
  {label: 'Bánh mì', image: require('./assets/banner-banh-mi.jpg')},
  {label: 'Croissant', image: require('./assets/demo-bakery.jpg')},
];
const slideDurationMs = 5_000;

export function FoodBanner({active}: {active: boolean}) {
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (mounted) setReduceMotion(enabled);
    }).catch(() => undefined);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => {
      mounted = false;
      motion.remove();
      app.remove();
    };
  }, []);

  const showSlide = useCallback((next: number, animated: boolean) => {
    pager.current?.scrollTo({x: next * width, y: 0, animated});
    setIndex(next);
  }, [width]);

  useEffect(() => {
    if (!active || !foreground || reduceMotion || dragging || width === 0) return;
    const timer = setTimeout(() => {
      const next = (index + 1) % slides.length;
      showSlide(next, next !== 0);
    }, slideDurationMs);
    return () => clearTimeout(timer);
  }, [active, dragging, foreground, index, reduceMotion, showSlide, width]);

  const height = width ? Math.min(184, Math.round(width * 0.46)) : 160;
  return <View>
    <View testID="food-banner" onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[styles.frame, {height}]}>
      {width > 0 ? <ScrollView horizontal pagingEnabled directionalLockEnabled ref={pager}
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => pager.current?.scrollTo({x: index * width, y: 0, animated: false})}
        onScrollBeginDrag={() => setDragging(true)}
        onScrollEndDrag={() => setDragging(false)}
        onMomentumScrollEnd={event => {
          const page = Math.round(event.nativeEvent.contentOffset.x / width);
          setIndex(Math.max(0, Math.min(page, slides.length - 1)));
        }}>
        {slides.map((slide, page) => <Image key={slide.label} source={slide.image}
          style={[styles.photo, {width}]} resizeMode="cover" accessibilityLabel={slide.label}
          accessible={page === index} importantForAccessibility={page === index ? 'yes' : 'no'} />)}
      </ScrollView> : null}
    </View>
    <View style={styles.indicators}>
      {slides.map((slide, page) => <Pressable key={slide.label} accessibilityRole="button" accessibilityLabel={slide.label}
        accessibilityState={{selected: page === index}} hitSlop={{top: 5, bottom: 5, left: 4, right: 4}}
        onPress={() => showSlide(page, !reduceMotion)} style={styles.control}>
        <View style={[styles.marker, page === index && styles.activeMarker]} />
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  frame: {borderRadius: 12, overflow: 'hidden', backgroundColor: colors.tint},
  photo: {height: '100%'},
  indicators: {flexDirection: 'row', justifyContent: 'center', paddingTop: 2},
  control: {width: 28, height: 22, justifyContent: 'center', alignItems: 'center'},
  marker: {width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border},
  activeMarker: {width: 16, backgroundColor: colors.primary},
});
