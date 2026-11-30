import { mkdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { database, migrate, row, transaction } from './db.mjs';
import { command } from './crm.mjs';
import { discordSettings } from './discord.mjs';
import { InputError, requireInput } from './input.mjs';
import { createOpenClawGateway } from './openclaw-gateway.mjs';
import { prospect } from './prospect.mjs';
import { createCampaign, importResearch, openClawProcess, research } from './research.mjs';
import { telegramSettings } from './telegram.mjs';
import { runWorker } from './worker.mjs';

async function readJson(path) {
  requireInput(path, 'Informe o caminho do arquivo JSON.');
  const content = await readFile(path, 'utf8');
  requireInput(content.length <= 1_000_000, 'Arquivo JSON acima do limite.');
  try {
    return JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw new InputError('Arquivo JSON inválido.');
  }
}

const [action = 'help', ...args] = process.argv.slice(2);
let pool;
try {
  if (action === 'help') {
    console.log('CRM local • help | doctor | gateway-check | migrate | campaign ARQUIVO | campaigns | import ID ARQUIVO | research ID | prospect | run | cmd "/ajuda" | claw');
  } else if (action === 'claw') {
    const launcher = openClawProcess(process.env);
    const cwd = launcher.env.OPENCLAW_STATE_DIR;
    await mkdir(cwd, { recursive: true });
    const child = spawn(launcher.file, [...launcher.args, ...args], { env: launcher.env, cwd, stdio: 'inherit' });
    const [code] = await once(child, 'exit');
    process.exitCode = code ?? 1;
  } else if (action === 'gateway-check') {
    const startedAt = Date.now();
    const elapsed = () => Math.round((Date.now() - startedAt) / 1000);
    const gateway = createOpenClawGateway(process.env, { onProgress: step => console.log(`${elapsed()} s · ${step}`) });
    const close = () => gateway.close();
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    try {
      await gateway.ready();
      console.log(`Gateway OpenClaw pronto em ${elapsed()} segundos. Nenhuma pesquisa foi enviada.`);
    } finally {
      gateway.close();
      process.removeListener('SIGINT', close);
      process.removeListener('SIGTERM', close);
    }
  } else {
    pool = database(process.env.DATABASE_URL);
    if (action === 'doctor') {
      const result = await row(pool, "SELECT current_database() AS database,current_user AS role,to_regclass('public.sales_migrations')::text AS migrations");
      const channel = process.env.SALES_CHANNEL === 'discord' ? 'discord' : telegramSettings(process.env) ? 'telegram' : null;
      console.log({ ...result, channel, openClaw: !!process.env.SALES_OPENCLAW_ENTRY });
    } else if (action === 'migrate') {
      await migrate(pool);
      console.log('Migração verificada.');
    } else if (action === 'campaign') {
      console.log(await createCampaign(pool, await readJson(args[0])));
    } else if (action === 'campaigns') {
      console.table((await pool.query('SELECT id,name,segment,city,is_active FROM campaigns ORDER BY created_at DESC')).rows);
    } else if (action === 'import') {
      console.log(await importResearch(pool, args[0], await readJson(args[1])));
    } else if (action === 'research' || action === 'prospect') {
      const gateway = createOpenClawGateway(process.env);
      const close = () => gateway.close();
      process.once('SIGINT', close);
      process.once('SIGTERM', close);
      try {
        await gateway.ready();
        console.log('Gateway OpenClaw pronto.');
        const destination = process.env.SALES_CHANNEL === 'discord' ? 'owner_discord' : null;
        const outcome = action === 'research' ? await research(pool, args[0], gateway.complete) :
          await prospect(pool, gateway, destination, true);
        console.log(outcome.message ?? outcome);
        if (!['succeeded', 'already_attempted', 'no_new_businesses', 'research_running'].includes(outcome.status)) process.exitCode = 1;
      } finally {
        gateway.close();
        process.removeListener('SIGINT', close);
        process.removeListener('SIGTERM', close);
      }
    } else if (action === 'cmd') {
      console.log(await transaction(pool, db => command(db, args.join(' '))));
    } else if (action === 'run') {
      requireInput(!process.env.SALES_CHANNEL || ['discord', 'telegram'].includes(process.env.SALES_CHANNEL),
        'Use discord ou telegram em SALES_CHANNEL.');
      const settings = process.env.SALES_CHANNEL === 'discord' ? discordSettings(process.env) : telegramSettings(process.env);
      requireInput(settings || process.env.SALES_AUTOMATIONS === '1', 'Configure o Discord, o Telegram ou habilite as automações.');
      const abort = new AbortController();
      process.once('SIGINT', () => abort.abort());
      process.once('SIGTERM', () => abort.abort());
      console.log('Worker local iniciado.');
      await runWorker(pool, settings, process.env, abort.signal);
    } else {
      throw new InputError('Comando desconhecido. Use help.');
    }
  }
} catch (error) {
  console.error(error instanceof InputError ? error.message : `Falha no CRM (${error.code ?? error.name}).`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
