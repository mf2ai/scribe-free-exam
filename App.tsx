import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StatusBar as RNStatusBar, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { getLocales } from 'expo-localization';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { ExamFileError, parseExam } from './src/exam/parse';
import { markExam } from './src/exam/marking';
import type { Answer, Answers, Exam } from './src/exam/types';
import { asUiLang, strings, type UiLang } from './src/i18n';
import { ConfirmScreen, DoneScreen, HomeScreen, IntroScreen, ReviewScreen } from './src/screens/flow';
import { QuestionScreen } from './src/screens/QuestionScreen';
import { timeLeftText } from './src/spoken';
import {
  clearProgress,
  loadProgress,
  pickExamFile,
  saveProgress,
  shareFile,
  writeAnswerSheet,
  type SavedSheet,
} from './src/storage';
import { C } from './src/ui/kit';
import { hasVoice, say, speak, stopSpeaking, watchScreenReader } from './src/voice';
import sampleJson from './exams/class8-science-sample.json';

const APP_VERSION = '0.1.0';

type Phase = 'home' | 'intro' | 'question' | 'review' | 'confirm' | 'done';

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function App() {
  const [uiLang, setUiLang] = useState<UiLang>(() => asUiLang(getLocales()[0]?.languageCode ?? 'en'));
  const [phase, setPhase] = useState<Phase>('home');
  const [exam, setExam] = useState<Exam | null>(null);
  const [lang, setLang] = useState<string>('en');
  const [notice, setNotice] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[] | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [rollNumber, setRollNumber] = useState('');
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sheet, setSheet] = useState<SavedSheet | null>(null);
  const [endedByTime, setEndedByTime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(() => loadProgress());
  const announced = useRef(new Set<number>());

  useEffect(() => watchScreenReader(), []);

  const deadline = exam && startedAt ? Date.parse(startedAt) + exam.timeLimitMinutes * 60_000 : null;
  const msLeft = deadline ? deadline - now : 0;
  const inExam = phase === 'question' || phase === 'review' || phase === 'confirm';

  // Keep the exam in progress on the phone after every change, so a call or a closed app loses nothing.
  useEffect(() => {
    if (exam && startedAt && inExam) saveProgress({ exam, lang, answers, rollNumber, startedAt, index });
  }, [exam, lang, answers, rollNumber, startedAt, index, inExam]);

  const openExam = useCallback(
    async (e: Exam) => {
      setProblems(null);
      const t = strings(uiLang);
      const match = e.languages.find((x) => x.split('-')[0] === uiLang);
      const l = match ?? e.languages[0];
      const notes: string[] = [];
      if (!match) notes.push(t.notInLang(t.langName[uiLang] ?? uiLang, t.langName[l.split('-')[0]] ?? l));
      if (!(await hasVoice(l))) {
        const tl = strings(l);
        notes.push(tl.noVoice(tl.langName[l.split('-')[0]] ?? l));
      }
      setExam(e);
      setLang(l);
      setNotice(notes.length ? notes.join(' ') : null);
      setAnswers({});
      setRollNumber('');
      setIndex(0);
      setStartedAt(null);
      setPhase('intro');
    },
    [uiLang],
  );

  const submit = useCallback(
    async (byTime: boolean) => {
      if (!exam || !startedAt || busy) return;
      setBusy(true);
      try {
        const s = await writeAnswerSheet(exam, answers, {
          lang,
          rollNumber,
          startedAt,
          submittedAt: new Date().toISOString(),
          endedBy: byTime ? 'time' : 'student',
          appVersion: APP_VERSION,
        });
        clearProgress();
        setSaved(null);
        setSheet(s);
        setEndedByTime(byTime);
        setPhase('done');
      } catch (err) {
        console.warn(err);
        say(strings(lang).saveFailed, lang);
      } finally {
        setBusy(false);
      }
    },
    [exam, startedAt, answers, lang, rollNumber, busy],
  );

  // The clock: spoken at the teacher's set points, and the paper is submitted when time runs out.
  useEffect(() => {
    if (!inExam || !deadline || !exam) return;
    const h = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const left = deadline - t;
      if (left <= 0) {
        clearInterval(h);
        stopSpeaking();
        void submit(true);
        return;
      }
      for (const m of exam.announceAtMinutes) {
        if (!announced.current.has(m) && left <= m * 60_000) {
          announced.current.add(m);
          say(timeLeftText(left, lang), lang);
        }
      }
    }, 1000);
    return () => clearInterval(h);
  }, [inExam, deadline, exam, lang, submit]);

  const setAnswer = (qid: string, a: Answer | undefined) => setAnswers((prev) => ({ ...prev, [qid]: a }));

  const start = async () => {
    if (!exam) return;
    // Ask for the microphone now, while the teacher still holds the phone, not in the middle of the exam.
    if (exam.questions.some((q) => q.type === 'spoken')) {
      try {
        await requestRecordingPermissionsAsync();
      } catch {
        /* the recorder says so later if it is still not allowed */
      }
    }
    announced.current = new Set(exam.announceAtMinutes.filter((m) => m >= exam.timeLimitMinutes));
    setStartedAt(new Date().toISOString());
    setNow(Date.now());
    setIndex(0);
    setPhase('question');
    speak(strings(lang).examStarted(exam.timeLimitMinutes), lang);
  };

  const resume = () => {
    if (!saved) return;
    const left = Date.parse(saved.startedAt) + saved.exam.timeLimitMinutes * 60_000 - Date.now();
    // Points already passed while the app was closed are not read out one after another.
    announced.current = new Set(saved.exam.announceAtMinutes.filter((m) => left <= m * 60_000));
    setExam(saved.exam);
    setLang(saved.lang);
    setAnswers(saved.answers);
    setRollNumber(saved.rollNumber);
    setStartedAt(saved.startedAt);
    setIndex(saved.index);
    setNow(Date.now());
    setNotice(null);
    setPhase('question');
  };

  const restart = () => {
    stopSpeaking();
    setExam(null);
    setSheet(null);
    setStartedAt(null);
    setAnswers({});
    setPhase('home');
  };

  let screen: ReactNode = null;
  if (phase === 'home' || !exam) {
    screen = (
      <HomeScreen
        lang={uiLang}
        onLang={setUiLang}
        canContinue={!!saved}
        problems={problems}
        onContinue={resume}
        onSample={() => void openExam(parseExam(sampleJson))}
        onOpen={async () => {
          try {
            const e = await pickExamFile();
            if (e) await openExam(e);
          } catch (err) {
            const t = strings(uiLang);
            const list = err instanceof ExamFileError ? err.problems : [t.fileUnreadable, String(err)];
            setProblems(list);
            say(`${t.fileProblems} ${list.slice(0, 3).join(' ')}`, uiLang);
          }
        }}
      />
    );
  } else if (phase === 'intro') {
    screen = (
      <IntroScreen
        exam={exam}
        lang={lang}
        notice={notice}
        rollNumber={rollNumber}
        onRoll={setRollNumber}
        onStart={() => void start()}
        onBack={restart}
      />
    );
  } else if (phase === 'question') {
    const q = exam.questions[index];
    screen = (
      <QuestionScreen
        exam={exam}
        lang={lang}
        index={index}
        answer={answers[q.id]}
        msLeft={msLeft}
        onAnswer={(a) => setAnswer(q.id, a)}
        onGo={(i) => setIndex(Math.max(0, Math.min(exam.questions.length - 1, i)))}
        onReview={() => setPhase('review')}
      />
    );
  } else if (phase === 'review') {
    screen = (
      <ReviewScreen
        exam={exam}
        lang={lang}
        answers={answers}
        onGo={(i) => {
          setIndex(i);
          setPhase('question');
        }}
        onBack={() => setPhase('question')}
        onSubmit={() => setPhase('confirm')}
      />
    );
  } else if (phase === 'confirm') {
    const r = markExam(exam, answers);
    screen = (
      <ConfirmScreen
        lang={lang}
        answered={r.answered}
        total={exam.questions.length}
        busy={busy}
        onNo={() => setPhase('review')}
        onYes={() => void submit(false)}
      />
    );
  } else if (phase === 'done' && sheet) {
    screen = (
      <DoneScreen
        exam={exam}
        lang={lang}
        answers={answers}
        sheet={sheet}
        timeUp={endedByTime}
        onRestart={restart}
        onShare={async (which) => {
          const ok = await shareFile(
            which === 'html' ? sheet.html : sheet.json,
            which === 'html' ? 'text/html' : 'application/json',
          );
          if (!ok) say(strings(lang).cannotShare, lang);
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: (RNStatusBar.currentHeight ?? 0) + 8 }}>
      <StatusBar style="light" />
      {inExam ? <KeepAwake /> : null}
      {screen}
    </View>
  );
}
