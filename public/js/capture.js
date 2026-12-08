/* Text, Links, Listen und Mails von außen (Drag & Drop, ⌘V) → neue Aufgaben.
   readTransfer braucht den Browser, der Rest ist ohne DOM testbar. */
import { newTask } from './model.js';
import { parseNotes, mkTask } from './parser.js';
import { htmlToNotes, isPureList, linkText } from './htmlimport.js';

const MAX_TITLE = 120;
const TYPES = ['Files', 'text/plain', 'text/html', 'text/uri-list', 'text/x-moz-url'];
const LINK = /^(https?:\/\/|message:(\/\/)?%3c)\S+$/i;
const isMailLink = u => /^message:/i.test(u);
const isMailFile = f => /\.eml$/i.test(f.name) || f.type === 'message/rfc822';

export const canRead = dt => !!dt && [...dt.types].some(t => TYPES.includes(t));

/**
 * Liest alles Nötige aus Drop bzw. Zwischenablage. Muss sofort im Event passieren, danach ist dt leer.
 * @returns { text, list, links, linkTitle, mails, files }
 */
export function readTransfer(dt){
  const text = dt.getData('text/plain'), html = dt.getData('text/html');
  const [mozUrl, mozTitle] = dt.getData('text/x-moz-url').split('\n');
  const links = dt.getData('text/uri-list').split(/\r?\n/).filter(l => LINK.test(l));
  if (!links.length && mozUrl && LINK.test(mozUrl)) links.push(mozUrl);
  const files = [...dt.files];
  return {
    text, links,
    list: isPureList(html) ? htmlToNotes(html) : '',
    linkTitle: mozTitle || linkText(html),
    mails: files.filter(isMailFile),
    files: files.filter(f => !isMailFile(f)).map(f => f.name),
  };
}

const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();
/** Kürzt an einer Wortgrenze; ein einzelnes langes Wort (z. B. eine Adresse) bleibt ganz */
function shorten(s){
  if (s.length <= MAX_TITLE) return s;
  const i = s.lastIndexOf(' ', MAX_TITLE);
  return i > 0 ? s.slice(0, i) + ' …' : s;
}
function task(title, note = ''){
  const full = oneLine(title), short = shorten(full);
  return { ...newTask(), title: short, note: short === full ? note : [full, note].filter(Boolean).join('\n\n') };
}

/** Besteht der Text nur aus Listenpunkten? Nummern zählen nur ab „1.“, damit „24. Dezember …“ heil bleibt. */
function isList(text){
  const lines = text.split('\n').filter(l => l.trim());
  const num = lines[0]?.trim().match(/^(\d+)[.)]\s/);
  if (num && (num[1] !== '1' || lines.length < 2)) return false;
  return lines.length > 0 && lines.every(l => /^\s*([-*•–—]|\d+[.)])\s+\S/.test(l));
}
const fromList = text => parseNotes(text).flatMap(p => p.raw.map(mkTask)).filter(t => t.title);

/** Liste → mehrere Aufgaben, sonst eine: erste Zeile als Titel, der Rest als Notiz */
export function fromText(text){
  // Einrückung der ersten Zeile behalten: Sie entscheidet, was in einer Liste Unterpunkt ist
  const t = String(text || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/^\s*\n/, '').trimEnd();
  if (!t) return [];
  if (isList(t)) return fromList(t);
  const [first, ...rest] = t.split('\n');
  return [task(first, rest.join('\n').trim())];
}

function fromLinks({ links, linkTitle, text }){
  // Mehrere Links auf einmal: Titel gibt es nur, wenn zu jedem eine Textzeile mitkommt
  const lines = String(text || '').split(/\r?\n/).map(oneLine).filter(Boolean);
  return links.map((url, i) => {
    const title = [links.length === 1 ? oneLine(linkTitle) : '', lines.length === links.length ? lines[i] : ''].find(s => s && !LINK.test(s));
    if (title) return task(title, url);
    return isMailLink(url) ? task('Mail', url) : { ...newTask(), title: url };
  });
}

/** Ergebnis von readTransfer (ohne mails) → Aufgaben. Dateien zählen nur, wenn sonst nichts dabei ist. */
export function toTasks({ text = '', list = '', links = [], linkTitle = '', files = [] }){
  if (links.length) return fromLinks({ links, linkTitle, text });
  const items = list ? fromList(list) : [];
  if (items.length) return items;
  const plain = fromText(text);
  return plain.length ? plain : files.map(name => task(name));
}

/* ---------- Mails (.eml) ---------- */
/** =?utf-8?Q?Gr=C3=BC=C3=9Fe?= → Grüße. Ein Zeichen kann über zwei Teile verteilt sein, deshalb erst Bytes sammeln. */
function decodeWords(s){
  return s.replace(/(=\?[^?\s]+\?[bq]\?[^?]*\?=)(\s+(?==\?[^?\s]+\?[bq]\?))?/gi, '$1').replace(/(?:=\?[^?\s]+\?[bq]\?[^?]*\?=)+/gi, run => {
    const parts = [];
    for (const [, cs, enc, data] of run.matchAll(/=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi)) {
      const charset = cs.split('*')[0].toLowerCase();
      let bin;
      try { bin = enc.toLowerCase() === 'b' ? atob(data) : data.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }
      catch { return run; }
      const last = parts[parts.length - 1];
      if (last && last.charset === charset) last.bin += bin; else parts.push({ charset, bin });
    }
    try { return parts.map(p => new TextDecoder(p.charset).decode(Uint8Array.from(p.bin, c => c.charCodeAt(0)))).join(''); }
    catch { return run; }
  });
}
/** Kopfzeilen einer Mail → Aufgabe: Betreff als Titel, Absender und Link zur Mail als Notiz */
export function fromMail(raw, fileName = ''){
  const head = String(raw).replace(/\r\n?/g, '\n').split('\n\n')[0].replace(/\n[ \t]+/g, ' ');
  const get = name => oneLine(decodeWords((head.match(new RegExp(`^${name}:(.*)$`, 'im')) || [])[1] || ''));
  const id = (get('Message-ID').match(/<([^<>\s]+)>/) || [])[1];
  const link = id && `message://%3C${encodeURIComponent(id).replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16))}%3E`;
  const from = get('From');
  return task(get('Subject') || oneLine(fileName.replace(/\.eml$/i, '')) || 'Mail', [from && `Von: ${from}`, link].filter(Boolean).join('\n'));
}
/** Die Kopfzeilen stehen am Anfang – große Anhänge müssen nicht gelesen werden */
export const readMails = mails => Promise.all(mails.map(async f => fromMail(await f.slice(0, 262144).text(), f.name)));
