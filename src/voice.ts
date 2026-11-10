// Speech, settings and the screen-reader state, shared by every screen.
// All speech uses the phone's own offline text-to-speech voices; nothing goes over the network.
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Vibration } from 'react-native';
import * as Speech from 'expo-speech';
import { SPEECH_LOCALE } from './i18n';

/** Speech speeds the student can step through with Slower and Faster. */
// 1.0 is the voice's normal speed on both Android and iOS (expo-speech scales it on iOS).
export const RATES = [0.6, 0.8, 1.0, 1.25];

export interface Settings {
  /** A screen reader (TalkBack or VoiceOver) is on: it speaks the buttons; the app only adds announcements. */
  screenReader: boolean;
  /** Without a screen reader: the first touch speaks a button, the second presses it. */
  touchTwice: boolean;
  /** Read each question aloud when it opens. */
  autoRead: boolean;
  rateIndex: number;
  /** A language whose voice failed to speak on this phone (so the teacher can be told). */
  voiceFailed: string | null;
}

let state: Settings = { screenReader: false, touchTwice: true, autoRead: true, rateIndex: 2, voiceFailed: null };
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return state;
}

export function setSettings(patch: Partial<Settings>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Starts following the screen reader. Call once when the app opens. */
export function watchScreenReader(): () => void {
  AccessibilityInfo.isScreenReaderEnabled().then((on) =>
    setSettings({ screenReader: on, autoRead: !on }),
  );
  const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (on: boolean) =>
    setSettings({ screenReader: on, autoRead: !on }),
  );
  return () => sub.remove();
}

export function locale(lang: string): string {
  return SPEECH_LOCALE[lang.split('-')[0]] ?? lang;
}

interface SpeakOptions {
  /** Add to what is already being said instead of interrupting it. */
  queue?: boolean;
  /** Override the student's speed (for spelling). */
  rate?: number;
  onDone?: () => void;
}

/** Speaks text in the exam language with the phone's own voice. */
export function speak(text: string, lang: string, opts: SpeakOptions = {}) {
  if (!opts.queue) Speech.stop();
  if (!text.trim()) {
    opts.onDone?.();
    return;
  }
  Speech.speak(text, {
    language: locale(lang),
    rate: opts.rate ?? RATES[state.rateIndex],
    onDone: opts.onDone,
    onError: () => {
      // Android lists voices that are not downloaded, so a failed utterance is the reliable sign.
      if (state.voiceFailed !== lang) setSettings({ voiceFailed: lang });
      opts.onDone?.();
    },
  });
}

export function stopSpeaking() {
  Speech.stop();
}

/**
 * Tells the student about something that just happened (an answer chosen, time left).
 * With a screen reader on, it goes through the screen reader so the two never talk over each other.
 */
export function say(text: string, lang: string) {
  if (state.screenReader) {
    Speech.stop();
    AccessibilityInfo.announceForAccessibility(text);
  } else speak(text, lang);
}

export function buzz(ms = 40) {
  Vibration.vibrate(ms);
}

/** True if the phone has an installed voice for this language. */
export async function hasVoice(lang: string): Promise<boolean> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    // Some Android phones report no list at all; then we cannot tell, so assume yes.
    if (voices.length === 0) return true;
    const base = lang.split('-')[0].toLowerCase();
    return voices.some((v) => v.language.toLowerCase().replace('_', '-').startsWith(base));
  } catch {
    return true;
  }
}
