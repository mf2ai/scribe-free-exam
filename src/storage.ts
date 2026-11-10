// Everything the app keeps is on the phone: the exam in progress (so a phone call or a closed app
// loses nothing), the recordings, and the finished answer sheets. Nothing is uploaded; the teacher
// chooses where a sheet goes with the phone's own Share menu.
import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { loadExamText } from './exam/csv';
import { buildSheetHtml, buildSheetJson, type EmbeddedAudio, type SheetMeta } from './exam/sheet';
import type { Answers, Exam } from './exam/types';

export interface Progress {
  exam: Exam;
  lang: string;
  answers: Answers;
  rollNumber: string;
  startedAt: string;
  index: number;
}

const progressFile = () => new File(Paths.document, 'progress.json');

export function recordingsDir(): Directory {
  const d = new Directory(Paths.document, 'recordings');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

function sheetsDir(): Directory {
  const d = new Directory(Paths.document, 'answer-sheets');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export function saveProgress(p: Progress) {
  try {
    progressFile().writeSync(JSON.stringify(p));
  } catch (e) {
    console.warn('saveProgress failed', e);
  }
}

export function loadProgress(): Progress | null {
  try {
    const f = progressFile();
    if (!f.exists) return null;
    return JSON.parse(f.textSync()) as Progress;
  } catch {
    return null;
  }
}

export function clearProgress() {
  try {
    const f = progressFile();
    if (f.exists) f.delete();
  } catch {
    /* nothing to clear */
  }
}

/** Moves a finished recording out of the cache into the app's own documents, named by question. */
export function keepRecording(tempUri: string, questionId: string): string {
  const src = new File(tempUri);
  const ext = src.extension || '.m4a';
  const dest = new File(recordingsDir(), `${questionId}-${Date.now()}${ext}`);
  src.copySync(dest);
  try {
    src.delete();
  } catch {
    /* the cache is cleaned by the system anyway */
  }
  return dest.uri;
}

/** Lets the teacher pick a .json or .csv exam file from the phone (Files, Downloads, a USB stick, Drive offline). */
export async function pickExamFile(): Promise<Exam | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const text = await new File(asset.uri).text();
  return loadExamText(text, asset.name);
}

function mimeFor(uri: string): string {
  if (uri.endsWith('.3gp')) return 'audio/3gpp';
  if (uri.endsWith('.wav')) return 'audio/wav';
  if (uri.endsWith('.webm')) return 'audio/webm';
  return 'audio/mp4';
}

export interface SavedSheet {
  html: File;
  json: File;
}

/** Writes the answer sheet (HTML with recordings inside, and JSON) and returns the files. */
export async function writeAnswerSheet(exam: Exam, answers: Answers, meta: SheetMeta): Promise<SavedSheet> {
  const audio: Record<string, EmbeddedAudio> = {};
  const names: Record<string, string> = {};
  for (const q of exam.questions) {
    const a = answers[q.id];
    if (a?.type !== 'spoken') continue;
    const f = new File(a.recordingUri);
    if (!f.exists) continue;
    audio[q.id] = { base64: await f.base64(), mime: mimeFor(a.recordingUri) };
    names[q.id] = f.name;
  }
  const stamp = meta.submittedAt.replace(/[:.]/g, '-');
  const roll = meta.rollNumber ? `-roll${meta.rollNumber}` : '';
  const base = `${exam.id}${roll}-${stamp}`.replace(/[^A-Za-z0-9_-]+/g, '-');
  const dir = sheetsDir();
  const html = new File(dir, `${base}.html`);
  await html.write(buildSheetHtml(exam, answers, meta, audio));
  const json = new File(dir, `${base}.json`);
  await json.write(JSON.stringify(buildSheetJson(exam, answers, meta, names), null, 2));
  return { html, json };
}

export async function shareFile(f: File, mimeType: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: f.name });
  return true;
}
