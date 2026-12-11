// The few building blocks every screen uses: a big self-voicing button, a heading that takes
// screen-reader focus when its screen opens, and the colours (high contrast for low vision).
import { forwardRef, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type AccessibilityRole,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { strings } from '../i18n';
import { buzz, getSettings, speak } from '../voice';

export const C = {
  bg: '#000000',
  text: '#FFFFFF',
  dim: '#D0D0D0',
  button: '#1A1A1A',
  buttonBorder: '#FFFFFF',
  accent: '#FFD400', // yellow on black: the strongest contrast for most low-vision students
  accentText: '#000000',
  armed: '#00B4FF',
  danger: '#FF6B6B',
};

export const FONT = { body: 24, big: 28, title: 32 };

// Which button was touched once and is waiting for the second touch (self-voicing mode).
let armedKey: string | null = null;
let armedAt = 0;
const ARM_MS = 6000;
let keySeq = 0;

export interface VoiceButtonProps {
  /** What the button says and what a screen reader reads. */
  label: string;
  /** Shown on the button; defaults to the label. */
  children?: ReactNode;
  /** Said after the label by a screen reader, e.g. what pressing it does. */
  hint?: string;
  onPress: () => void;
  /** The language the label is spoken in. */
  lang: string;
  role?: AccessibilityRole;
  /** For choices: whether this one is the chosen answer. */
  selected?: boolean;
  disabled?: boolean;
  /** Press on the first touch even in touch-twice mode (number keys: each key speaks itself as it types). */
  immediate?: boolean;
  primary?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * A large button that works three ways:
 * - with TalkBack or VoiceOver: an ordinary labelled button (the screen reader speaks it; double-tap presses);
 * - without a screen reader, "touch twice" on: the first touch speaks the label, the second touch presses;
 * - "touch twice" off (a sighted teacher or a low-vision student): one touch presses.
 */
export function VoiceButton(p: VoiceButtonProps) {
  const key = useRef(`b${keySeq++}`).current;
  const t = strings(p.lang);
  const onPress = () => {
    const s = getSettings();
    if (p.disabled) {
      // Still say what it is, so a student exploring by touch is never met with silence.
      if (!s.screenReader) speak(p.label, p.lang);
      return;
    }
    if (s.screenReader || !s.touchTwice || p.immediate) {
      armedKey = null;
      buzz(30);
      p.onPress();
      return;
    }
    const now = Date.now();
    if (armedKey === key && now - armedAt < ARM_MS) {
      armedKey = null;
      buzz(30);
      p.onPress();
    } else {
      armedKey = key;
      armedAt = now;
      speak(`${p.label}${p.selected ? `, ${t.chosen}` : ''}. ${t.tapAgain}`, p.lang);
    }
  };
  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole={p.role ?? 'button'}
      accessibilityLabel={p.label}
      accessibilityHint={p.hint}
      accessibilityLanguage={p.lang}
      accessibilityState={{
        disabled: !!p.disabled,
        ...(p.role === 'radio' ? { checked: !!p.selected } : p.selected !== undefined ? { selected: p.selected } : {}),
      }}
      style={({ pressed }) => [
        styles.button,
        p.primary && styles.primary,
        p.selected && styles.selected,
        p.disabled && styles.disabled,
        pressed && styles.pressed,
        p.style,
      ]}
    >
      {typeof (p.children ?? p.label) === 'string' ? (
        <Text style={[styles.buttonText, (p.primary || p.selected) && styles.primaryText]}>
          {p.selected ? '✓ ' : ''}
          {p.children ?? p.label}
        </Text>
      ) : (
        p.children
      )}
    </Pressable>
  );
}

/** Moves screen-reader focus to an element shortly after a screen opens, so reading starts at the top. */
export function useFocusOnMount(dep: unknown = null) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const h = setTimeout(() => {
      if (!ref.current) return;
      // The web has no sendAccessibilityEvent: move the browser's focus to the heading instead.
      if (Platform.OS === 'web') (ref.current as unknown as { focus?: () => void }).focus?.();
      else AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
    }, 400);
    return () => clearTimeout(h);
  }, [dep]);
  return ref;
}

export const Heading = forwardRef<ComponentRef<typeof View>, { children: ReactNode; lang: string; size?: number }>(function Heading(
  { children, lang, size },
  ref,
) {
  return (
    <View ref={ref} accessible accessibilityRole="header" accessibilityLanguage={lang}>
      <Text style={[styles.heading, size ? { fontSize: size } : null]}>{children}</Text>
    </View>
  );
});

export function Body({ children, lang, live }: { children: ReactNode; lang: string; live?: boolean }) {
  return (
    <Text
      style={styles.body}
      accessibilityLanguage={lang}
      accessibilityLiveRegion={live ? 'polite' : undefined}
    >
      {children}
    </Text>
  );
}

/**
 * A screen: the content scrolls, and the buttons that move the exam on sit in a bar fixed at the bottom,
 * always in the same place, so a student who cannot see never has to find them by scrolling.
 */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>{children}</ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 16, paddingBottom: 24, gap: 14 },
  footer: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 18, gap: 10, borderTopWidth: 2, borderTopColor: '#555', backgroundColor: C.bg },
  heading: { color: C.text, fontSize: FONT.title, fontWeight: '700' },
  body: { color: C.text, fontSize: FONT.body, lineHeight: FONT.body * 1.4 },
  row: { flexDirection: 'row', gap: 10 },
  button: {
    flex: 1,
    minHeight: 72,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: C.buttonBorder,
    backgroundColor: C.button,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primary: { backgroundColor: C.accent, borderColor: C.accent },
  selected: { backgroundColor: C.accent, borderColor: C.text, borderWidth: 5 },
  disabled: { opacity: 0.4 },
  pressed: { borderColor: C.armed },
  buttonText: { color: C.text, fontSize: FONT.body, fontWeight: '600', textAlign: 'center' },
  primaryText: { color: C.accentText },
});
