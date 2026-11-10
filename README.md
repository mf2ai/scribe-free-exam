# Scribe-free Exam

An open, offline phone app with which a blind or low-vision school student takes an exam **alone**,
in any subject, in Telugu, Hindi or English. A working prototype (version 0.1, November 2026).

## The problem

In India a blind student sits a school or board exam through a **scribe**: another person reads each
question aloud and writes down the student's answers. The student's marks then depend on someone else: on
whether the scribe reads clearly, understands the subject, writes exactly what was said and is free on the
day. Finding a suitable scribe for every exam is hard for schools, and it is hard to think freely, change
your mind, or go back over every answer while someone waits to write for you.
A sighted student reads, thinks, changes an answer and reads the paper again, alone. A blind student
should be able to do the same.

## What the app does

1. **Opens an exam file** in one simple open format (a spreadsheet saved as CSV, or JSON): questions,
   choices, marks, the time limit, and the languages. See [docs/FORMAT.md](docs/FORMAT.md).
2. **Reads each question aloud** with the phone's own offline voice, in Telugu, Hindi or English. The student
   can hear it again, make the voice slower or faster, and step through the words to have any word
   spelled out (letter by letter in English; akshara by akshara in Telugu and Hindi).
3. **The student answers alone**: multiple choice, true/false and numbers by large buttons (numbers on a
   phone-style keypad, which students already know by position); longer answers are **spoken and recorded**
   on the phone.
4. **Review**: hear every answer back, go to any question and change it, then submit (asked twice). The
   time left is spoken on request, and by itself at the minutes the teacher sets; when time runs out the
   answers so far are submitted.
5. **Saves an answer sheet** the teacher opens on a laptop in any browser: choices are marked automatically,
   spoken answers are there to play and mark, and the total adds itself up.

The exam in progress is saved after every answer, so a phone call or a closed app loses nothing
("Continue the exam in progress"). The screen stays on during the exam.

### Built for students who cannot see the screen

- **With TalkBack (Android) or VoiceOver (iPhone) on**, every control has a spoken label, a role (button,
  radio choice, heading), and a state ("selected"); each new screen moves focus to its heading; answers,
  the timer and the recording state are announced; the order of controls is the reading order.
- **Without a screen reader** the app speaks for itself: **touch a button once to hear it, touch it again to
  press it**, so nothing is pressed by accident and every part of the screen can be explored by touch.
  The number keys are the exception: each key types and speaks its digit at once, like a talking keypad.
  A teacher or a low-vision student can switch "touch twice" off on the first screen.
- Large buttons (at least 72 points high), yellow and white on black for low vision, text that grows with
  the phone's font size, and vibration on every press. Nothing depends on seeing colour or position alone.

### Private by design

No accounts, no network calls, no analytics, no advertising. Questions are spoken by the phone's own
offline voices; recordings and answer sheets stay on the phone until the teacher shares them with the
phone's own Share menu. The only permission the app asks for is the microphone, for spoken answers.

## Try it on your phone (Expo Go)

You need a computer with [Node.js](https://nodejs.org) 22.13 or newer (Expo SDK 58 needs it), and the phone and
computer on the same Wi-Fi.

1. On the phone, install **Expo Go** from the Play Store or the App Store.
2. On the computer, in this folder:
   ```bash
   npm install
   npx expo start
   ```
3. A QR code appears. **Android**: open Expo Go and tap *Scan QR code*. **iPhone**: point the Camera app
   at the QR code and tap the banner.
4. The app opens on its first screen. Choose **తెలుగు** or English, then **Start the sample paper**.

If the phone cannot reach the computer (office or school Wi-Fi often blocks it), run
`npx expo start --tunnel` instead.

When **Start the exam** is pressed, Expo Go asks once to allow the microphone (for spoken answers). This is
asked before the exam begins, so the teacher can answer it before handing the phone over. An installed build
of the app asks the same through Android or iOS.

What the teacher receives: see [docs/example-answer-sheet.html](docs/example-answer-sheet.html), an answer
sheet made by the app's own code from the sample paper (download it and open it in a browser).

**Voices.** Android phones usually have the Google English and Hindi voices; for Telugu open
*Settings → Accessibility → Text-to-speech output → Google speech services → Install voice data → Telugu*.
The app says so if a voice is missing. Telugu voices on iPhone are limited; Android is the first target.

## For developers

```bash
npm test             # unit tests: exam files, CSV, marking, the answer sheet, spelling
npm run typecheck    # TypeScript
npx expo start       # run in Expo Go or an emulator (press a for Android)
```

React Native with [Expo](https://expo.dev) (SDK 58) and TypeScript: one codebase for Android and iOS.
Speech: `expo-speech`. Recording and playback: `expo-audio`. Files: `expo-file-system`,
`expo-document-picker`, `expo-sharing`.

```
App.tsx                 screens and the exam clock
src/exam/               the exam format: types, JSON and CSV reading, marking, the answer sheet, spelling
src/screens/            the screens and answer areas (choices, true/false, keypad, recorder)
src/ui/kit.tsx          the self-voicing button and the colours
src/voice.ts            speech, the screen-reader state, settings
src/i18n.ts             the app's own words in English, Telugu and Hindi
exams/                  the sample paper (CC BY 4.0)
docs/FORMAT.md          the exam file format
scripts/exam-to-csv.mjs turn a JSON paper into a spreadsheet
```

## Not built yet

This prototype does only the five steps above. Still to do:

- **Printed papers to exams**: a teacher photographs a printed paper and it becomes an exam file. This
  needs text recognition (OCR) that reads Telugu, Hindi and other Indian scripts well.
- **Spoken answers turned into text** on the phone, so the student can hear back and correct what was
  understood, and the teacher reads instead of listening.
- **Maths and diagrams**: equations read aloud properly and entered by voice or keypad; diagrams, graphs
  and maps described or made tactile.
- **More languages** (Tamil, Kannada, Marathi, Bengali and others) and better offline voices for them.
- **Exam-board rules**: extra time, invigilator controls, locking the phone to the app during an exam,
  and the way boards accept answer sheets.
- A trial with blind students at a school, with written consent, and changes from what they find.

## Licence

Code: [Apache License 2.0](LICENSE). Sample papers in `exams/`: [CC BY 4.0](exams/LICENSE.md).
New code written for this project; see [NOTICE](NOTICE).
