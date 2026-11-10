# The exam file format (version 1)

One exam is one file. A teacher can write it two ways, and the app opens both:

- **A spreadsheet** (Excel, LibreOffice Calc, Google Sheets) saved as **CSV, UTF-8**. This is the easy way.
- **JSON**, for people who generate papers with a program.

Both hold the same things: the title, the time limit, the languages, and the questions with their marks
and answers. The sample paper is in both forms: [`exams/class8-science-sample.csv`](../exams/class8-science-sample.csv)
and [`exams/class8-science-sample.json`](../exams/class8-science-sample.json). The easiest start is to open the CSV
in a spreadsheet, change the questions, and save it as CSV (UTF-8).

Four kinds of question:

| Type | The student answers by | Marked by |
|---|---|---|
| `mcq` | choosing one of 2 to 6 choices | the app |
| `truefalse` | choosing True or False | the app |
| `number` | typing a number on a phone-style keypad | the app (with an optional tolerance) |
| `spoken` | speaking; the phone records it | the teacher, listening to the recording |

## The spreadsheet (CSV)

The first row is the header. Each row after it is one line of the paper. The `row` column says what the line is.

| Column | Meaning |
|---|---|
| `row` | `title`, `instructions`, `time`, `announce`, `mcq`, `choice`, `truefalse`, `number`, `unit` or `spoken` |
| `id` | A short name for the question (`q1`) or the choice (`a`). Optional for questions; choices default to a, b, c... On the `title` row it is the exam's id. |
| `marks` | Marks for the question. Default 1. |
| `answer` | `mcq`: the id of the right choice. `truefalse`: `true` or `false`. `number`: the right number. `time`: the time limit in minutes. `announce`: the minutes left at which the time is spoken, separated by `;` (e.g. `15;5;1`). |
| `tolerance` | `number` only: how far from the answer still counts as right (e.g. `0.5`). Default 0. |
| `seconds` | `spoken` only: the longest recording allowed, in seconds. Default 180. |
| `en`, `te`, `hi`, ... | One column per language, headed with its code. The text of that line in that language. |

Rules:

- `choice` rows come straight after their `mcq` row.
- A `unit` row (e.g. "pascals") may come straight after a `number` row; it is read after the question.
- Every language column must be filled in for every question and choice (the app says which are missing).
- Spreadsheets add a hidden "byte-order mark" when saving as UTF-8; the app accepts it.

Example:

```csv
row,id,marks,answer,tolerance,seconds,en,te
title,science-8-unit-3,,,,,Class 8 Science: Unit 3,8వ తరగతి సైన్స్: 3వ పాఠం
time,,,30,,,,
announce,,,15;5;1,,,,
mcq,q1,1,b,,,Which gas do plants take in?,మొక్కలు ఏ వాయువును తీసుకుంటాయి?
choice,a,,,,,Oxygen,ఆక్సిజన్
choice,b,,,,,Carbon dioxide,కార్బన్ డయాక్సైడ్
truefalse,q2,1,false,,,The Moon gives out its own light.,చంద్రుడు స్వయంగా కాంతిని ఇస్తాడు.
number,q3,2,5,0,,20 newtons on 4 square metres: the pressure in pascals?,4 చదరపు మీటర్లపై 20 న్యూటన్లు: పీడనం ఎన్ని పాస్కల్‌లు?
unit,,,,,,pascals,పాస్కల్‌లు
spoken,q4,3,,,120,Why should we not touch switches with wet hands?,తడి చేతులతో స్విచ్‌లను ఎందుకు తాకకూడదు?
```

To turn a JSON paper into a spreadsheet to edit: `node scripts/exam-to-csv.mjs paper.json > paper.csv`.

## JSON

```json
{
  "format": "scribe-free-exam/1",
  "id": "science-8-unit-3",
  "title": { "en": "Class 8 Science: Unit 3", "te": "8వ తరగతి సైన్స్: 3వ పాఠం" },
  "instructions": { "en": "...", "te": "..." },
  "languages": ["en", "te"],
  "timeLimitMinutes": 30,
  "announceAtMinutes": [15, 5, 1],
  "questions": [
    {
      "id": "q1", "type": "mcq", "marks": 1,
      "text": { "en": "Which gas do plants take in?", "te": "..." },
      "choices": [
        { "id": "a", "text": { "en": "Oxygen", "te": "..." } },
        { "id": "b", "text": { "en": "Carbon dioxide", "te": "..." } }
      ],
      "answer": "b"
    },
    { "id": "q2", "type": "truefalse", "marks": 1, "text": { "en": "...", "te": "..." }, "answer": false },
    { "id": "q3", "type": "number", "marks": 2, "text": { "en": "...", "te": "..." },
      "answer": 5, "tolerance": 0, "unit": { "en": "pascals", "te": "..." } },
    { "id": "q4", "type": "spoken", "marks": 3, "text": { "en": "...", "te": "..." }, "maxSeconds": 120 }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `format` | no | `"scribe-free-exam/1"`. |
| `id` | no | A short name; used in the answer sheet's file name. |
| `title` | yes | Text (see below). |
| `instructions` | no | Text, read on the exam's front page. |
| `languages` | yes | Language codes (BCP-47: `en`, `te`, `hi`, ...), in order of preference. The student's language is used if the paper has it, otherwise the first. |
| `timeLimitMinutes` | yes | More than 0. When it runs out the paper is submitted with the answers given so far. |
| `announceAtMinutes` | no | Minutes left at which the time is spoken without asking. Default: 30, 15, 10, 5 and 1, those under the limit. |
| `questions` | yes | At least one. |

**Text** is either `{ "en": "...", "te": "..." }` with one entry per language in `languages`, or a plain string
(taken as the first language).

**Questions**: `id` (unique; default `q1`, `q2`...), `type`, `marks` (default 1), `text`, and by type:
`mcq` needs `choices` (2 to 6, each `{ "id", "text" }`) and `answer` (a choice id); `truefalse` needs
`answer` (`true`/`false`); `number` needs `answer` and may have `tolerance` and `unit`; `spoken` may have
`maxSeconds` (5 to 1800, default 180).

When a file has mistakes, the app lists all of them at once in plain words (for example *"Question 3: the
answer "e" is not one of the choices (a, b, c, d)"*), so the teacher can fix the file in one go.

## The answer sheet

When the student submits (or the time runs out), the app writes two files on the phone, in its
`answer-sheets` folder, named `<exam id>-roll<roll number>-<time>`:

- **`.html`**: open it in any web browser on a laptop, with no internet needed. It shows each question, the
  student's answer, the right answer, the marks the app gave, the spoken answers to play, and a box for
  the teacher's marks for each spoken answer (the total adds itself up). It prints cleanly.
- **`.json`**: the same results for a program (format `scribe-free-exam-answers/1`).

The teacher sends them from the finished screen with the phone's own Share menu (to a laptop by
USB, Bluetooth, Nearby Share or e-mail). The app itself never sends anything anywhere.
