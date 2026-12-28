import { createBot } from './chat.js';
import { generate, openBrowser, closeBrowser } from './engine.js';
import { downloadImage } from './telegram.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('Укажите TELEGRAM_BOT_TOKEN в bot/.env или переменных окружения.');
  process.exit(1);
}

const bot = createBot(token, input => generate(input, id => downloadImage(bot.api, token, id)));
bot.catch(() => console.error('Ошибка обработки обновления Telegram.'));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => bot.stop());
}

try {
  await openBrowser();
  await bot.start({
    allowed_updates: ['message', 'callback_query'],
    onStart: () => console.log('CashBaker запущен.'),
  });
} catch {
  console.error('Ошибка запуска. Проверьте Chromium, токен и подключение к Telegram.');
  process.exitCode = 1;
} finally {
  await closeBrowser();
}
