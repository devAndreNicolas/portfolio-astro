import { isIP } from 'node:net';

export class InputError extends Error {}

export function requireInput(condition, message) {
  if (!condition) throw new InputError(message);
}

export function cleanText(value, label, max = 240) {
  requireInput(typeof value === 'string' && value.trim() && value.trim().length <= max, `Informe ${label} (até ${max} caracteres).`);
  return value.trim();
}

export function businessUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new InputError('Informe uma URL HTTPS pública.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  requireInput(url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    !isIP(host) && host.includes('.') && !/\.(local|localhost|internal|lan|home|test|invalid|onion)\.?$/i.test(host) &&
    !host.endsWith('.'), 'Informe uma URL HTTPS pública.');
  url.hash = '';
  return url;
}

export function instant(value) {
  const match = typeof value === 'string' && /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::(\d\d)(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.exec(value);
  requireInput(match, 'Confirme a data com fuso, como 2026-12-05T09:00-03:00.');
  const [, day, time, seconds = '00', fraction = '.0'] = match;
  const local = `${day}T${time}:${seconds}${fraction.padEnd(4, '0')}`;
  const date = new Date(value);
  const calendar = new Date(`${local}Z`);
  requireInput(Number.isFinite(+date) && Number.isFinite(+calendar) &&
    calendar.toISOString() === `${local}Z`, 'Data inválida. Confirme o dia, horário e fuso.');
  return date.toISOString();
}

export const operationalZone = 'America/Maceio';
const localFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: operationalZone, weekday: 'short', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export function localParts(date) {
  return Object.fromEntries(localFormatter.formatToParts(date).map(part => [part.type, part.value]));
}

export function localDay(date) {
  const { year, month, day } = localParts(date);
  return `${year}-${month}-${day}`;
}

export function formatDate(value) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: operationalZone, dateStyle: 'short', timeStyle: 'short'
  }).format(new Date(value));
}
