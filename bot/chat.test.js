import test from 'node:test';
import assert from 'node:assert/strict';
import { createBot } from './chat.js';
import { getImage } from './telegram.js';

function setup() {
  const calls = [];
  const jobs = [];
  const bot = createBot('123:testing', async input => {
    jobs.push(input);
    return { png: Buffer.from('png'), missed: 0, hidden: 0 };
  });
  bot.botInfo = { id: 123, is_bot: true, username: 'test_bot', first_name: 'CashBaker' };
  bot.api.config.use(async (_, method, payload) => {
    calls.push({ method, payload });
    return { ok: true, result: { message_id: calls.length } };
  });
  const send = (id, fields, type = 'private') => {
    const message = { chat: { id, type }, message_id: 1, date: 1, from: { id }, ...fields };
    return bot.handleUpdate({ update_id: calls.length + 1, message });
  };
  const button = (id, data) => bot.handleUpdate({
    update_id: calls.length + 1,
    callback_query: { id: 'q', from: { id }, data, message: { chat: { id, type: 'private' }, message_id: 1 } },
  });
  const keys = () => calls.at(-1).payload.reply_markup.inline_keyboard.flat();
  return { calls, jobs, send, button, keys };
}

test('Альбом и свой фон дают один PNG в нужном чате', async () => {
  const { calls, jobs, send, button, keys } = setup();
  await send(10, { photo: [{ file_id: 'small' }, { file_id: 'first' }] });
  await send(10, { document: { mime_type: 'image/png', file_id: 'second' } });
  assert.equal(keys().length, 6);
  await button(10, keys().at(-1).callback_data);
  await send(10, { photo: [{ file_id: 'photo' }] });
  assert.deepEqual(jobs, [{ screenshots: ['first', 'second'], theme: 'custom', background: 'photo' }]);
  const files = calls.filter(call => call.method === 'sendDocument');
  assert.equal(files.length, 1);
  assert.equal(files[0].payload.chat_id, 10);
  assert.equal(files[0].payload.document.filename, 'cashback-wallpaper.png');
});

test('Кнопка чужого чата и устаревшая кнопка не запускают обработку', async () => {
  const { jobs, send, button, keys } = setup();
  await send(10, { photo: [{ file_id: 'first' }] });
  const theme = keys()[0].callback_data;
  await send(11, { photo: [{ file_id: 'other' }] });
  await button(11, theme);
  await button(10, theme);
  await button(10, theme);
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs[0].screenshots, ['first']);
  assert.equal(jobs[0].theme, 'fir');
});

test('Группы и неподходящие файлы игнорируются', async () => {
  const { calls, send } = setup();
  await send(10, { photo: [{ file_id: 'first' }] }, 'group');
  assert.equal(calls.length, 0);
  assert.equal(getImage({ document: { mime_type: 'application/pdf' } }), null);
  assert.equal(getImage({ photo: [{ file_size: 21 * 1024 * 1024 }] }), null);
});
