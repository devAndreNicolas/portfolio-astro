import { readFileSync } from 'node:fs';

export const salesPlaybook = readFileSync(new URL('../skills/consultative-sales/SKILL.md', import.meta.url), 'utf8')
  .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();

export const salesSender = { training: 'Formação em Engenharia de Software', localPractice: 'Maceió, AL' };
