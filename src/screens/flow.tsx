// The screens around the questions: start, the exam's front page, review, confirm, and finished.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { markExam } from '../exam/marking';
import { pick, totalMarks } from '../exam/parse';
import type { Answers, Exam } from '../exam/types';
import { NATIVE_NAME, UI_LANGS, strings, type UiLang } from '../i18n';
import { answerWords } from '../spoken';
import { Body, C, FONT, Heading, Row, Screen, VoiceButton, styles, useFocusOnMount } from '../ui/kit';
import { getSettings, say, setSettings, speak, stopSpeaking, useSettings } from '../voice';
import { NumberPad } from './answers';
import type { SavedSheet } from '../storage';

export function HomeScreen(p: {
  lang: UiLang;
  onLang: (l: UiLang) => void;
  canContinue: boolean;
  problems: string[] | null;
  onSample: () => void;
  onOpen: () => void;
  onContinue: () => void;
}) {
  const t = strings(p.lang);
  const s = useSettings();
  const ref = useFocusOnMount(p.lang);
  useEffect(() => {
    if (!getSettings().screenReader) speak(`${t.appName}. ${t.welcomeSelfVoicing}`, p.lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.lang]);
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Heading ref={ref} lang={p.lang}>{t.appName}</Heading>
        <Body lang={p.lang}>{t.language}</Body>
        <Row>
          {UI_LANGS.map((l) => (
            <VoiceButton
              key={l}
              lang={l}
              role="radio"
              label={NATIVE_NAME[l]}
              selected={p.lang === l}
              onPress={() => p.onLang(l)}
            />
          ))}
        </Row>
        {p.canContinue ? <VoiceButton lang={p.lang} primary label={t.continueExam} onPress={p.onContinue} style={{ minHeight: 100 }} /> : null}
        <VoiceButton lang={p.lang} primary={!p.canContinue} label={t.startSample} onPress={p.onSample} style={{ minHeight: 100 }} />
        <VoiceButton lang={p.lang} label={t.openFile} onPress={p.onOpen} />
        {p.problems ? (
          <View accessible accessibilityLiveRegion="assertive" style={{ borderWidth: 3, borderColor: C.danger, borderRadius: 12, padding: 12, gap: 6 }}>
            <Text style={{ color: C.danger, fontSize: FONT.body, fontWeight: '700' }}>{t.fileProblems}</Text>
            {p.problems.map((x, i) => (
              <Text key={i} style={{ color: C.text, fontSize: 18 }}>
                • {x}
              </Text>
            ))}
          </View>
        ) : null}
        <VoiceButton
          lang={p.lang}
          label={t.touchTwice(s.touchTwice)}
          onPress={() => {
            setSettings({ touchTwice: !s.touchTwice });
            say(t.touchTwice(!s.touchTwice), p.lang);
          }}
        />
        <VoiceButton
          lang={p.lang}
          label={t.autoRead(s.autoRead)}
          onPress={() => {
            setSettings({ autoRead: !s.autoRead });
            say(t.autoRead(!s.autoRead), p.lang);
          }}
        />
      </ScrollView>
    </View>
  );
}

export function IntroScreen(p: {
  exam: Exam;
  lang: string;
  notice: string | null;
  rollNumber: string;
  onRoll: (r: string) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const t = strings(p.lang);
  const ref = useFocusOnMount();
  const s = useSettings();
  const title = pick(p.exam.title, p.lang, p.exam.languages);
  const noVoice = s.voiceFailed === p.lang ? t.noVoice(t.langName[p.lang.split('-')[0]] ?? p.lang) : null;
  const summary = t.examSummary(p.exam.questions.length, totalMarks(p.exam), p.exam.timeLimitMinutes);
  const instructions = pick(p.exam.instructions, p.lang, p.exam.languages);
  useEffect(() => {
    if (getSettings().autoRead) speak([p.notice, title, summary].filter(Boolean).join(' '), p.lang);
    else if (p.notice) say(p.notice, p.lang);
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen
      footer={
        <Row>
          <VoiceButton lang={p.lang} label={t.back} onPress={p.onBack} />
          <VoiceButton lang={p.lang} primary label={t.startExam} onPress={p.onStart} style={{ flex: 2 }} />
        </Row>
      }
    >
        <Heading ref={ref} lang={p.lang}>{title}</Heading>
        {p.notice ? <Body lang={p.lang}>{p.notice}</Body> : null}
        {noVoice && !p.notice?.includes(noVoice) ? (
          <View accessible accessibilityLiveRegion="assertive" style={{ borderWidth: 3, borderColor: C.danger, borderRadius: 12, padding: 12 }}>
            <Text style={{ color: C.danger, fontSize: FONT.body, fontWeight: '700' }}>{noVoice}</Text>
          </View>
        ) : null}
        <Body lang={p.lang}>{summary}</Body>
        {instructions ? <Body lang={p.lang}>{instructions}</Body> : null}
        {instructions ? (
          <VoiceButton lang={p.lang} label={t.readInstructions} onPress={() => speak(`${summary} ${instructions}`, p.lang)} />
        ) : null}
        <Body lang={p.lang}>
          {t.rollNumber}. {t.rollHint}
        </Body>
        <NumberPad lang={p.lang} label={t.rollNumber} value={p.rollNumber} onChange={p.onRoll} allowDecimal={false} />
    </Screen>
  );
}

export function ReviewScreen(p: {
  exam: Exam;
  lang: string;
  answers: Answers;
  onGo: (i: number) => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const t = strings(p.lang);
  const ref = useFocusOnMount();
  const [reading, setReading] = useState(false);
  const cancelled = useRef(false);
  const r = markExam(p.exam, p.answers);
  const n = p.exam.questions.length;
  const lines = p.exam.questions.map((q, i) => {
    const w = answerWords(q, p.answers[q.id], p.exam, p.lang);
    return `${t.questionShort(i + 1)}: ${w ?? t.noAnswerYet}`;
  });

  useEffect(() => {
    say(`${t.reviewTitle}. ${t.answeredCount(r.answered, n)}`, p.lang);
    return () => {
      cancelled.current = true;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hearAll = () => {
    cancelled.current = false;
    setReading(true);
    const next = (i: number) => {
      if (cancelled.current || i >= lines.length) {
        setReading(false);
        return;
      }
      speak(lines[i], p.lang, { queue: i > 0, onDone: () => next(i + 1) });
    };
    next(0);
  };

  return (
    <Screen
      footer={
        <Row>
          <VoiceButton lang={p.lang} label={t.backToQuestions} onPress={p.onBack} />
          <VoiceButton lang={p.lang} primary label={t.submit} onPress={p.onSubmit} />
        </Row>
      }
    >
        <Heading ref={ref} lang={p.lang}>{t.reviewTitle}</Heading>
        <Body lang={p.lang}>{t.answeredCount(r.answered, n)}</Body>
        {reading ? (
          <VoiceButton
            lang={p.lang}
            immediate
            primary
            label={t.stopReading}
            onPress={() => {
              cancelled.current = true;
              setReading(false);
              stopSpeaking();
            }}
          />
        ) : (
          <VoiceButton lang={p.lang} primary label={t.hearAll} onPress={hearAll} />
        )}
        {lines.map((line, i) => (
          <VoiceButton
            key={p.exam.questions[i].id}
            lang={p.lang}
            label={line}
            hint={t.tapAgain}
            onPress={() => p.onGo(i)}
            style={{ alignItems: 'flex-start', minHeight: 64 }}
          >
            <Text style={[styles.buttonText, { textAlign: 'left', color: r.marks[p.exam.questions[i].id].status === 'unanswered' ? C.accent : C.text }]}>
              {line}
            </Text>
          </VoiceButton>
        ))}
    </Screen>
  );
}

export function ConfirmScreen(p: { lang: string; answered: number; total: number; onYes: () => void; onNo: () => void; busy: boolean }) {
  const t = strings(p.lang);
  const ref = useFocusOnMount();
  const q = t.confirmSubmit(p.answered, p.total);
  useEffect(() => {
    say(q, p.lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Heading ref={ref} lang={p.lang}>{t.submit}</Heading>
        <Body lang={p.lang}>{q}</Body>
        {/* "No" first and at the top, so a stray touch cannot submit. */}
        <VoiceButton lang={p.lang} label={t.noGoBack} onPress={p.onNo} style={{ minHeight: 110 }} />
        <VoiceButton lang={p.lang} primary disabled={p.busy} label={t.yesSubmit} onPress={p.onYes} style={{ minHeight: 110 }} />
      </ScrollView>
    </View>
  );
}

export function DoneScreen(p: {
  exam: Exam;
  lang: string;
  answers: Answers;
  sheet: SavedSheet;
  timeUp: boolean;
  onShare: (which: 'html' | 'json') => void;
  onRestart: () => void;
}) {
  const t = strings(p.lang);
  const ref = useFocusOnMount();
  const r = markExam(p.exam, p.answers);
  useEffect(() => {
    say(`${p.timeUp ? t.timeUp + ' ' : ''}${t.doneTitle}. ${t.doneBody}`, p.lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Heading ref={ref} lang={p.lang}>{t.doneTitle}</Heading>
        {p.timeUp ? <Body lang={p.lang}>{t.timeUp}</Body> : null}
        <Body lang={p.lang}>{t.doneBody}</Body>
        <View style={{ height: 24 }} />
        <Heading lang={p.lang} size={FONT.big}>{t.forTeacher}</Heading>
        <Body lang={p.lang}>{t.autoMarks(r.autoAwarded, r.autoMax, r.teacherMax)}</Body>
        <Body lang={p.lang}>{t.savedAs(p.sheet.html.name)}</Body>
        <VoiceButton lang={p.lang} primary label={t.shareSheet} onPress={() => p.onShare('html')} />
        <VoiceButton lang={p.lang} label={t.shareData} onPress={() => p.onShare('json')} />
        <VoiceButton lang={p.lang} label={t.newExam} onPress={p.onRestart} />
      </ScrollView>
    </View>
  );
}
