import { Bot, InlineKeyboard, InputFile } from 'grammy';
import { randomUUID } from 'node:crypto';
import { THEMES } from '../src/canvas/backgrounds.js';
import { getImage } from './telegram.js';

const intro = 'Пришлите скриншоты кэшбэка из банков. Можно одним альбомом. Затем выберите фон.\n\n' +
  'Фото обрабатываются через Telegram и бота. Скрывайте личные данные. /cancel — начать заново.';
const themes = new Map(THEMES.map(theme => [theme.id, theme.name]));
const lifetime = 15 * 60_000;

function keyboard(session) {
  const keys = new InlineKeyboard();
  for (const [id, label] of themes) {
    keys.text(label, session.id + ':' + id);
    if (id === 'midnight' || id === 'sand') keys.row();
  }
  return keys.text('Свой фон', session.id + ':custom');
}

function createBot(token, generate) {
  const bot = new Bot(token);
  const sessions = new Map();
  const jobs = [];
  let running = false;

  function reset(chat) {
    const session = sessions.get(chat);
    if (session) clearTimeout(session.timer);
    sessions.delete(chat);
  }

  function store(chat, session) {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => reset(chat), lifetime);
    session.timer.unref();
    sessions.set(chat, session);
  }

  async function processJobs() {
    if (running) return;
    running = true;
    try {
      while (jobs.length) {
        const { chat, session, input } = jobs.shift();
        if (sessions.get(chat) !== session) continue;
        try {
          const result = await generate(input);
          if (sessions.get(chat) !== session) continue;
          if (!result) {
            await bot.api.sendMessage(chat, 'Категории не найдены. Пришлите чёткие скриншоты заново.');
            continue;
          }
          const caption = ['Обои готовы.'];
          if (result.missed) caption.push('Пропущено скриншотов: ' + result.missed);
          if (result.hidden) caption.push('Не поместилось категорий: ' + result.hidden);
          await bot.api.sendDocument(chat, new InputFile(result.png, 'cashback-wallpaper.png'), {
            caption: caption.join('\n'),
          });
        } catch {
          if (sessions.get(chat) === session) {
            await bot.api.sendMessage(chat, 'Не удалось создать обои. Попробуйте ещё раз с фото до 20 МБ.').catch(() => {});
          }
        } finally {
          if (sessions.get(chat) === session) reset(chat);
        }
      }
    } finally {
      running = false;
    }
  }

  async function enqueue(ctx, session, theme, background) {
    if (jobs.length >= 8) return ctx.reply('Сейчас много запросов. Попробуйте чуть позже.');
    session.busy = true;
    store(ctx.chat.id, session);
    jobs.push({ chat: ctx.chat.id, session, input: { screenshots: session.screenshots, theme, background } });
    try {
      await ctx.reply('Готовлю обои…');
    } finally {
      void processJobs();
    }
  }

  bot.use(async (ctx, next) => {
    if (ctx.chat?.type === 'private') await next();
  });
  bot.command(['start', 'cancel'], async ctx => {
    reset(ctx.chat.id);
    await ctx.reply(intro);
  });
  bot.command('help', ctx => ctx.reply(intro));
  bot.on('callback_query:data', async ctx => {
    const session = sessions.get(ctx.chat.id);
    const [id, theme] = ctx.callbackQuery.data.split(':');
    if (!session || session.id !== id || session.busy || (!themes.has(theme) && theme !== 'custom')) {
      return ctx.answerCallbackQuery({ text: 'Эта кнопка устарела. Пришлите скриншоты заново.' });
    }
    await ctx.answerCallbackQuery();
    if (theme === 'custom') {
      session.custom = true;
      store(ctx.chat.id, session);
      return ctx.reply('Пришлите одно фото для фона. Обрежу по центру.', { reply_markup: keyboard(session) });
    }
    await enqueue(ctx, session, theme);
  });
  bot.on(['message:photo', 'message:document'], async ctx => {
    const chat = ctx.chat.id;
    const file = getImage(ctx.message);
    if (!file) return ctx.reply('Пришлите фото или файл PNG, JPG, WebP до 20 МБ.');
    const session = sessions.get(chat) || { id: randomUUID(), screenshots: [] };
    if (session.busy) return ctx.reply('Уже готовлю обои. /cancel — начать заново.');
    if (session.custom) return enqueue(ctx, session, 'custom', file);
    if (session.screenshots.length >= 12) return ctx.reply('Можно добавить до 12 скриншотов. Выберите фон.');
    session.screenshots.push(file);
    store(chat, session);
    if (session.prompt) {
      await ctx.api.editMessageText(chat, session.prompt, 'Скриншотов: ' + session.screenshots.length + '. Выберите фон или добавьте ещё.', {
        reply_markup: keyboard(session),
      }).catch(() => { session.prompt = null; });
    }
    if (!session.prompt) {
      const sent = await ctx.reply('Выберите фон или добавьте ещё скриншоты.', { reply_markup: keyboard(session) });
      session.prompt = sent.message_id;
    }
  });
  bot.on('message', ctx => ctx.reply(intro));
  return bot;
}

export { createBot };
