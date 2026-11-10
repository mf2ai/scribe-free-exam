// The answer areas: choices, true/false, the number pad, and the spoken-answer recorder.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { pick } from '../exam/parse';
import type { Answer, Exam, McqQuestion, NumberQuestion, SpokenQuestion } from '../exam/types';
import { strings } from '../i18n';
import { choiceLabel, numberSpeech } from '../spoken';
import { Body, C, Row, VoiceButton, styles } from '../ui/kit';
import { buzz, say, speak, stopSpeaking } from '../voice';
import { keepRecording } from '../storage';

interface AreaProps<Q> {
  exam: Exam;
  q: Q;
  lang: string;
  answer: Answer | undefined;
  onAnswer: (a: Answer | undefined) => void;
}

export function ChoiceArea({ exam, q, lang, answer, onAnswer }: AreaProps<McqQuestion>) {
  const t = strings(lang);
  const chosen = answer?.type === 'mcq' ? answer.choice : null;
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
      {q.choices.map((c, i) => {
        const label = `${choiceLabel(lang, i)}. ${pick(c.text, lang, exam.languages)}`;
        return (
          <VoiceButton
            key={c.id}
            lang={lang}
            role="radio"
            label={label}
            selected={chosen === c.id}
            onPress={() => {
              onAnswer({ type: 'mcq', choice: c.id });
              say(t.yourAnswer(label), lang);
            }}
          />
        );
      })}
    </View>
  );
}

export function TrueFalseArea({ lang, answer, onAnswer }: AreaProps<unknown>) {
  const t = strings(lang);
  const v = answer?.type === 'truefalse' ? answer.value : null;
  const pickV = (value: boolean) => {
    onAnswer({ type: 'truefalse', value });
    say(t.yourAnswer(value ? t.true : t.false), lang);
  };
  return (
    <Row>
      <VoiceButton lang={lang} role="radio" label={t.true} selected={v === true} onPress={() => pickV(true)} style={{ minHeight: 110 }} />
      <VoiceButton lang={lang} role="radio" label={t.false} selected={v === false} onPress={() => pickV(false)} style={{ minHeight: 110 }} />
    </Row>
  );
}

/** A phone-style keypad (1 2 3 on top), which blind students already know by position. */
export function NumberPad({
  value,
  onChange,
  lang,
  allowDecimal = true,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  allowDecimal?: boolean;
  label: string;
}) {
  const t = strings(lang);
  const type = (k: string) => {
    let next = value;
    if (k === '.') {
      if (value.includes('.')) return say(numberSpeech(value, lang), lang);
      next = value + '.';
    } else if (k === '-') {
      next = value.startsWith('-') ? value.slice(1) : '-' + value;
    } else next = value + k;
    if (next.replace(/[-.]/g, '').length > 12) return;
    onChange(next);
    speak(k === '.' ? t.point : k === '-' ? numberSpeech(next, lang) : k, lang);
  };
  const del = () => {
    const next = value.slice(0, -1);
    onChange(next);
    speak(`${t.deleted}. ${numberSpeech(next, lang)}`, lang);
  };
  const clear = () => {
    onChange('');
    say(t.cleared, lang);
  };
  const readBack = () => speak(numberSpeech(value, lang), lang);
  // Digits keep their phone-keypad places; the fourth column holds Delete, Read and Clear.
  const keys: string[][] = [
    ['1', '2', '3', 'del'],
    ['4', '5', '6', 'read'],
    ['7', '8', '9', 'clear'],
    [allowDecimal ? '.' : '', '0', allowDecimal ? '-' : '', ''],
  ];
  const key = (k: string, i: number) => {
    if (!k) return <View key={`blank${i}`} style={{ flex: 1, borderWidth: 3, borderColor: 'transparent', paddingHorizontal: 4 }} />;
    const action = k === 'del' ? del : k === 'read' ? readBack : k === 'clear' ? clear : () => type(k);
    const label =
      k === 'del' ? t.delete : k === 'read' ? t.readMyAnswer : k === 'clear' ? t.clear : k === '.' ? t.point : k === '-' ? t.minus : k;
    const shown = k === 'del' ? '⌫' : k === 'read' ? '🔊' : k === 'clear' ? '✕' : k === '-' ? '−' : k;
    return (
      <VoiceButton
        key={k}
        // Typing and reading back are instant; clearing everything needs the second touch.
        immediate={k !== 'clear'}
        lang={lang}
        label={label}
        onPress={action}
        style={{ minHeight: 64, paddingVertical: 4, paddingHorizontal: 4 }}
      >
        <Text style={[styles.buttonText, { fontSize: 30 }]}>{shown}</Text>
      </VoiceButton>
    );
  };
  return (
    <View style={{ gap: 8 }}>
      <View
        accessible
        accessibilityLabel={`${label}: ${numberSpeech(value, lang)}`}
        accessibilityLiveRegion="polite"
        accessibilityLanguage={lang}
        style={{ borderWidth: 3, borderColor: C.accent, borderRadius: 12, padding: 8, minHeight: 64, justifyContent: 'center' }}
      >
        <Text style={{ color: C.text, fontSize: 36, fontWeight: '700', textAlign: 'center' }}>{value || ' '}</Text>
      </View>
      {keys.map((row, r) => (
        <Row key={r} style={{ gap: 8 }}>
          {row.map(key)}
        </Row>
      ))}
    </View>
  );
}

export function NumberArea({ exam, q, lang, answer, onAnswer }: AreaProps<NumberQuestion>) {
  const t = strings(lang);
  const value = answer?.type === 'number' ? answer.text : '';
  const unit = pick(q.unit, lang, exam.languages);
  return (
    <View style={{ gap: 10 }}>
      {unit ? <Body lang={lang}>{t.answerIn(unit)}</Body> : null}
      <NumberPad
        lang={lang}
        label={t.yourAnswer('')}
        value={value}
        onChange={(v) => onAnswer(v ? { type: 'number', text: v } : undefined)}
      />
    </View>
  );
}

// Mono, 64 kbit/s AAC: clear speech at about half a megabyte a minute.
const RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
};

export function SpokenArea({ q, lang, answer, onAnswer }: AreaProps<SpokenQuestion>) {
  const t = strings(lang);
  const recorder = useAudioRecorder(RECORDING);
  const rec = useAudioRecorderState(recorder, 500);
  const player = useAudioPlayer(null);
  const [busy, setBusy] = useState(false);
  const stopping = useRef(false);
  const seconds = Math.floor(rec.durationMillis / 1000);
  const have = answer?.type === 'spoken' ? answer : null;

  const stop = async (reason?: string) => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const secs = recorder.currentTime || rec.durationMillis / 1000;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      buzz(80);
      const uri = recorder.uri;
      if (uri) {
        const kept = keepRecording(uri, q.id);
        onAnswer({ type: 'spoken', recordingUri: kept, seconds: secs });
        say(`${reason ? reason + ' ' : ''}${t.recordingSaved(Math.round(secs))}`, lang);
      }
    } finally {
      stopping.current = false;
    }
  };

  // Stop by itself at the longest time the teacher allowed.
  useEffect(() => {
    if (rec.isRecording && rec.durationMillis / 1000 >= q.maxSeconds) void stop(t.maxReached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.isRecording, rec.durationMillis]);

  // Never leave the microphone on when the student moves to another question.
  useEffect(
    () => () => {
      if (recorder.isRecording) void stop();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const start = async () => {
    setBusy(true);
    try {
      player.pause();
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        say(t.noMic, lang);
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      // Say the cue first, then vibrate and record, so the app's own voice is not in the recording.
      speak(t.speakAfterVibration, lang, {
        onDone: () => {
          buzz(250);
          recorder.record();
        },
      });
    } finally {
      setBusy(false);
    }
  };

  const play = async () => {
    if (!have) return;
    stopSpeaking();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    player.replace({ uri: have.recordingUri });
    player.play();
  };

  return (
    <View style={{ gap: 12 }}>
      <Body lang={lang} live>
        {rec.isRecording ? t.recording(seconds) : have ? t.recordedAnswer(Math.round(have.seconds)) : t.spokenHint(Math.max(1, Math.round(q.maxSeconds / 60)))}
      </Body>
      {rec.isRecording ? (
        <VoiceButton lang={lang} primary label={t.stopRecording} onPress={() => void stop()} immediate style={{ minHeight: 140 }} />
      ) : (
        <VoiceButton
          lang={lang}
          primary
          disabled={busy}
          label={have ? t.recordAgain : t.startRecording}
          onPress={() => void start()}
          style={{ minHeight: 120 }}
        />
      )}
      {have && !rec.isRecording ? <VoiceButton lang={lang} label={t.playRecording} onPress={() => void play()} /> : null}
    </View>
  );
}

