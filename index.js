require('dotenv').config();
const { Telegraf, session, Markup } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error('Please set BOT_TOKEN in .env');
  process.exit(1);
}

// Admin ID (use provided ID or set via .env)
const ADMIN_ID = process.env.ADMIN_ID ? Number(process.env.ADMIN_ID) : 7620275941;

// Optional: a channel id to enforce membership (in-memory)
let FORCE_CHANNEL = process.env.FORCE_CHANNEL || null;

const bot = new Telegraf(BOT_TOKEN);
bot.use(session());

// In-memory known users map: id -> { id, username, first_name, last_name }
const knownUsers = new Map();

function registerUserFromCtx(ctx) {
  try {
    const u = ctx.from;
    if (!u || !u.id) return;
    knownUsers.set(u.id, {
      id: u.id,
      username: u.username || null,
      first_name: u.first_name || null,
      last_name: u.last_name || null
    });
  } catch (e) {
    console.error('registerUser error', e);
  }
}

function resetGameState(ctx) {
  ctx.session.game = {
    round: 0,
    total: 10
  };
}

bot.start(async (ctx) => {
  ctx.session = ctx.session || {};
  ctx.session.state = 'idle';
  registerUserFromCtx(ctx);
  // If force channel configured, remind user to join
  if (FORCE_CHANNEL) {
    try {
      await ctx.reply(`تنبيه: يجب الانضمام إلى القناة أولاً. الرجاء الانضمام: ${FORCE_CHANNEL}`);
    } catch (e) {
      // ignore
    }
  }
  await ctx.reply('😎❤️ مرحبًا! اضغط زر Start للبدء', Markup.inlineKeyboard([
    Markup.button.callback('Start', 'START')
  ]));
});

bot.action('START', async (ctx) => {
  await ctx.answerCbQuery();
  ctx.session.state = 'awaiting_id';
  registerUserFromCtx(ctx);
  await ctx.editMessageText('أرسل الـ ID الخاص بك الآن:');
});

bot.on('text', async (ctx) => {
  ctx.session = ctx.session || {};
  registerUserFromCtx(ctx);
  const state = ctx.session.state || 'idle';
  const text = ctx.message.text && String(ctx.message.text).trim();

  if (state === 'awaiting_id') {
    ctx.session.storedId = text;
    await ctx.reply('جاري التحقق من الـ ID...');
    // simulate verification delay
    setTimeout(async () => {
      await ctx.reply('تم التحقق بنجاح. الآن أدخل الباسورد:');
      ctx.session.state = 'awaiting_password';
    }, 3000);
    return;
  }

  if (state === 'awaiting_password') {
    const expected = '2%TX-Pg6D-HN';
    if (text === expected) {
      ctx.session.authenticated = true;
      ctx.session.state = 'idle';
      await ctx.reply('تم التحقق من الباسورد. اضغط لبدء الجولة', Markup.inlineKeyboard([
        Markup.button.callback('بدء الجولة', 'START_ROUND')
      ]));
    } else {
      await ctx.reply('كلمة المرور خاطئة، حاول مرة أخرى');
    }
    return;
  }

  // Admin interactive flows (no persistent storage)
  if (ctx.from && ctx.from.id === ADMIN_ID) {
    const adminState = ctx.session.admin || {};
    if (adminState.action === 'broadcast_waiting') {
      // Broadcast the provided text to all known users
      const message = text;
      await ctx.reply(`سيتم إرسال الرسالة إلى ${knownUsers.size} مستخدم(ين)...`);
      for (const [id] of knownUsers) {
        try {
          await ctx.telegram.sendMessage(id, `📢 إشعار من الأدمن:\n\n${message}`);
        } catch (e) {
          console.warn('broadcast error to', id, e && e.message);
        }
      }
      ctx.session.admin = {};
      await ctx.reply('تم الإرسال (تمت العملية في الذاكرة فقط).');
      return;
    }

    if (adminState.action === 'reply_waiting_for_id') {
      // expecting: user id
      const targetId = Number(text);
      if (!targetId || !knownUsers.has(targetId)) {
        await ctx.reply('معرف المستخدم غير موجود في الذاكرة. أعد المحاولة أو استخدم /users لعرض المعرفات.');
        return;
      }
      ctx.session.admin = { action: 'reply_waiting_for_message', targetId };
      await ctx.reply(`اكتب الرسالة التي تريد إرسالها إلى ${targetId}:`);
      return;
    }

    if (adminState.action === 'reply_waiting_for_message') {
      const { targetId } = adminState;
      const message = text;
      try {
        await ctx.telegram.sendMessage(targetId, `✉️ رسالة من الأدمن:\n\n${message}`);
        await ctx.reply('تم إرسال الرسالة.');
      } catch (e) {
        await ctx.reply('فشل الإرسال: ' + (e.message || 'unknown'));
      }
      ctx.session.admin = {};
      return;
    }
  }

  // If user is mid-game input (we use buttons), ignore free text
});

bot.action('START_ROUND', async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session || !ctx.session.authenticated) {
    await ctx.reply('يجب عليك التسجيل أولاً. استخدم /start');
    return;
  }
  // initialize game
  resetGameState(ctx);
  await sendRound(ctx);
});

async function sendRound(ctx) {
  ctx.session.game = ctx.session.game || { round: 0, total: 10 };
  const g = ctx.session.game;
  if (g.round >= g.total) {
    await ctx.reply('🎉 تهانينا! انتهت الجولات. شكراً لدعم مطور السكريبت.');
    return;
  }
  g.round += 1;
  const slot = Math.floor(Math.random() * 5) + 1; // 1..5
  const text = `🍎 التفاحة في الخانة رقم ${slot} اضغط عليها في التطبيق (جولة ${g.round}/${g.total})`;
  await ctx.reply(text, Markup.inlineKeyboard([
    Markup.button.callback('التالي', 'NEXT_ROUND')
  ]));
}

bot.action('NEXT_ROUND', async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session || !ctx.session.authenticated) {
    await ctx.reply('يجب عليك التسجيل أولاً. استخدم /start');
    return;
  }
  await sendRound(ctx);
  // if finished after sending, send congrats
  const g = ctx.session.game || {};
  if (g.round >= g.total) {
    await ctx.reply('🎉 مبروك! لقد أكملت 10 جولات. شكراً لدعم مطور السكريبت.');
  }
});

// Admin command: show admin menu (only ADMIN_ID)
bot.command('admin', async (ctx) => {
  if (!ctx.from || ctx.from.id !== ADMIN_ID) {
    await ctx.reply('غير مصرح. هذا الأمر مخصص للأدمن فقط.');
    return;
  }
  await ctx.reply('لوحة الأدمن — اختر إجراء:', Markup.inlineKeyboard([
    [Markup.button.callback('قائمة المستخدمين', 'ADMIN_USERS')],
    [Markup.button.callback('بث رسالة', 'ADMIN_BROADCAST')],
    [Markup.button.callback('الرد لمستخدم', 'ADMIN_REPLY')],
    [Markup.button.callback('تعيين/مسح قناة إجبارية', 'ADMIN_FORCE')]
  ]));
});

bot.command('users', async (ctx) => {
  if (!ctx.from || ctx.from.id !== ADMIN_ID) {
    await ctx.reply('غير مصرح.');
    return;
  }
  const total = knownUsers.size;
  if (total === 0) return ctx.reply('لا يوجد مستخدمين في الذاكرة بعد.');
  let lines = [];
  for (const [id, u] of knownUsers) {
    lines.push(`${id}${u.username ? ' (@' + u.username + ')' : ''}`);
    if (lines.length >= 100) break;
  }
  await ctx.reply(`المستخدمون (${total}):\n` + lines.join('\n'));
});

// Admin callbacks
bot.action('ADMIN_USERS', async (ctx) => {
  await ctx.answerCbQuery();
  // Build and send users list directly
  const total = knownUsers.size;
  if (total === 0) return ctx.reply('لا يوجد مستخدمين في الذاكرة بعد.');
  let lines = [];
  for (const [id, u] of knownUsers) {
    lines.push(`${id}${u.username ? ' (@' + u.username + ')' : ''}`);
    if (lines.length >= 100) break;
  }
  await ctx.reply(`المستخدمون (${total}):\n` + lines.join('\n'));
});

bot.action('ADMIN_BROADCAST', async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.from || ctx.from.id !== ADMIN_ID) return ctx.reply('غير مصرح.');
  ctx.session.admin = { action: 'broadcast_waiting' };
  await ctx.reply('أرسل الآن نص الرسالة التي تريد بثها:');
});

bot.action('ADMIN_REPLY', async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.from || ctx.from.id !== ADMIN_ID) return ctx.reply('غير مصرح.');
  ctx.session.admin = { action: 'reply_waiting_for_id' };
  await ctx.reply('أرسل الآن معرف المستخدم الذي تريد الرد له (رقم):');
});

bot.action('ADMIN_FORCE', async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.from || ctx.from.id !== ADMIN_ID) return ctx.reply('غير مصرح.');
  // Toggle behavior: ask to set channel or clear
  ctx.session.admin = { action: 'force_waiting' };
  await ctx.reply('أرسل معرف القناة أو اسم المستخدم @channelUsername لتعيينه، أو اكتب CLEAR لمسح الإعداد.');
});

// handle text for force_waiting
bot.on('text', async (ctx, next) => {
  if (!ctx.from || ctx.from.id !== ADMIN_ID) return next();
  const adminState = ctx.session.admin || {};
  const text = String(ctx.message.text || '').trim();
  if (adminState.action === 'force_waiting') {
    if (text.toUpperCase() === 'CLEAR') {
      FORCE_CHANNEL = null;
      ctx.session.admin = {};
      await ctx.reply('تم مسح قناة الإجبارية (الذاكرة فقط).');
      return;
    }
    FORCE_CHANNEL = text;
    ctx.session.admin = {};
    await ctx.reply(`تم تعيين قناة الإجبارية إلى: ${FORCE_CHANNEL} (الذاكرة فقط)`);
    return;
  }
  return next();
});

bot.launch().then(()=>{
  console.log('Bot started', { ADMIN_ID, FORCE_CHANNEL });
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
