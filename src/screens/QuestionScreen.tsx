import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { spellUnits, words } from '../exam/akshara';
import { pick } from '../exam/parse';
import type { Answer, Exam } from '../exam/types';
import { strings } from '../i18n';
import { questionSpeech, timeLeftText } from '../spoken';
import { C, FONT, Heading, Row, Screen, VoiceButton, useFocusOnMount } from '../ui/kit';
import { RATES, getSettings, say, setSettings, speak, stopSpeaking, useSettings } from '../voice';
import { ChoiceArea, NumberArea, SpokenArea, TrueFalseArea } from './answers';

interface Props {
  exam: Exam;
  lang: string;
  index: number;
  answer: Answer | undefined;
  msLeft: number;
  onAnswer: (a: Answer | undefined) => void;
  onGo: (index: number) => void;
  onReview: () => void;
}

type Panel = 'answer' | 'tools' | 'spell';

/**
 * One question. The middle shows the question and its answer area (or the tools, or the speller);
 * the bar at the bottom is always: Read again, More / Back to the answer, Previous, Next.
 */
export function QuestionScreen({ exam, lang, index, answer, msLeft, onAnswer, onGo, onReview }: Props) {
  const t = strings(lang);
  const settings = useSettings();
  const q = exam.questions[index];
  const n = exam.questions.length;
  const last = index === n - 1;
  const text = pick(q.text, lang, exam.languages);
  const headingRef = useFocusOnMount(index);
  const [panel, setPanel] = useState<Panel>('answer');
  const [wordIndex, setWordIndex] = useState(0);
  const wordList = useMemo(() => words(text), [text]);

  const readAll = () => speak(questionSpeech(exam, index, answer, lang), lang);

  // A new question: read it aloud (unless the student turned that off or a screen reader is reading).
  useEffect(() => {
    setPanel('answer');
    setWordIndex(0);
    if (getSettings().autoRead) readAll();
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const changeRate = (d: number) => {
    const i = Math.min(RATES.length - 1, Math.max(0, settings.rateIndex + d));
    setSettings({ rateIndex: i });
    // Said at the new speed, so the student hears the difference.
    speak(t.speedNow(i + 1, RATES.length), lang, { rate: RATES[i] });
  };

  const sayWord = (i: number) => {
    const w = wordList[i];
    if (w) speak(w, lang);
  };

  const spellWord = () => {
    const w = wordList[wordIndex];
    if (!w) return;
    // Slowly, one letter (or akshara) at a time, then the word again.
    speak(`${w}. ${spellUnits(w).join(', ')}. ${w}.`, lang, { rate: RATES[0] });
  };

  let middle;
  if (panel === 'spell') {
    middle = (
      <View style={{ gap: 10 }}>
        <View accessible accessibilityLiveRegion="polite" accessibilityLanguage={lang}>
          <Text style={{ color: C.accent, fontSize: 36, fontWeight: '700', textAlign: 'center' }}>{wordList[wordIndex] ?? ''}</Text>
        </View>
        <Row>
          <VoiceButton
            lang={lang}
            immediate
            label={t.prevWord}
            onPress={() => {
              const i = Math.max(0, wordIndex - 1);
              setWordIndex(i);
              sayWord(i);
            }}
          />
          <VoiceButton
            lang={lang}
            immediate
            label={t.nextWord}
            onPress={() => {
              const i = Math.min(wordList.length - 1, wordIndex + 1);
              setWordIndex(i);
              sayWord(i);
            }}
          />
        </Row>
        <VoiceButton lang={lang} primary immediate label={t.spellIt} onPress={spellWord} />
      </View>
    );
  } else if (panel === 'tools') {
    middle = (
      <View style={{ gap: 10 }}>
        <Row>
          <VoiceButton lang={lang} label={t.slower} disabled={settings.rateIndex === 0} onPress={() => changeRate(-1)} />
          <VoiceButton lang={lang} label={t.faster} disabled={settings.rateIndex === RATES.length - 1} onPress={() => changeRate(1)} />
        </Row>
        <VoiceButton
          lang={lang}
          label={t.spell}
          onPress={() => {
            setPanel('spell');
            setWordIndex(0);
            sayWord(0);
          }}
        />
        <VoiceButton lang={lang} label={t.timeLeft} onPress={() => say(timeLeftText(msLeft, lang), lang)} />
        <VoiceButton lang={lang} label={t.review} onPress={onReview} />
      </View>
    );
  } else if (q.type === 'mcq') {
    middle = <ChoiceArea exam={exam} q={q} lang={lang} answer={answer} onAnswer={onAnswer} />;
  } else if (q.type === 'truefalse') {
    middle = <TrueFalseArea exam={exam} q={q} lang={lang} answer={answer} onAnswer={onAnswer} />;
  } else if (q.type === 'number') {
    middle = <NumberArea exam={exam} q={q} lang={lang} answer={answer} onAnswer={onAnswer} />;
  } else {
    middle = <SpokenArea key={q.id} exam={exam} q={q} lang={lang} answer={answer} onAnswer={onAnswer} />;
  }

  const footer = (
    <>
      <Row>
        <VoiceButton lang={lang} label={t.readAgain} onPress={readAll} />
        {panel === 'answer' ? (
          <VoiceButton lang={lang} label={t.tools} onPress={() => setPanel('tools')} />
        ) : (
          // Spoken in full, shown short, so the bar never grows and its buttons never move.
          <VoiceButton lang={lang} label={t.doneSpelling} onPress={() => setPanel('answer')}>
            {t.back}
          </VoiceButton>
        )}
      </Row>
      <Row>
        <VoiceButton lang={lang} label={t.previous} disabled={index === 0} onPress={() => onGo(index - 1)} />
        {last ? (
          <VoiceButton lang={lang} primary label={t.review} onPress={onReview} />
        ) : (
          <VoiceButton lang={lang} primary label={t.next} onPress={() => onGo(index + 1)} />
        )}
      </Row>
    </>
  );

  return (
    <Screen footer={footer}>
      <Heading ref={headingRef} lang={lang} size={22}>
        {t.questionOf(index + 1, n, q.marks)}
      </Heading>
      <Text style={{ color: C.text, fontSize: FONT.big, lineHeight: FONT.big * 1.4 }} accessibilityLanguage={lang}>
        {text}
      </Text>
      {middle}
    </Screen>
  );
}
