const express = require('express');
const path = require('path');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');

const app = express();
app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

let sock;
let pairingCode = null;

async function startBot(number) {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);

  if (number && !sock.authState.creds.registered) {
    setTimeout(async () => {
      try { pairingCode = await sock.requestPairingCode(number); }
      catch (e) { pairingCode = 'ERROR'; }
    }, 3000);
  }

  sock.ev.on('connection.update', (u) => {
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) startBot();
    }
    if (u.connection === 'open') console.log('FLEXER BOT connected');
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message) return;
    const from = msg.key.remoteJid;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    if (!text.startsWith('.')) return;
    const args = text.slice(1).trim().split(/\s+/);
    const cmd = args.shift().toLowerCase();
    const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });
    const jokes = ['Teacher: Homework kahan hai? Student: Sir, ghar par hai, main bhi wahi hona chahiye tha 😂', 'Doctor: Aaram karo. Patient: Doctor sahab, bill dekh kar aaram khatam ho gaya 😂', 'Pappu: Ammi, aaj school me sab ne mujhe genius kaha. Ammi: Kyun? Pappu: Kyunki maine chutti ki application khud likhi thi 😂'];
    const facts = ['Octopus ke 3 dil hote hain.', 'Shehad kabhi kharab nahi hota.', 'Chand har saal Zameen se thora door ho raha hai.', 'Insani dimagh me takreeban 86 arab neurons hote hain.'];
    const quotes = ['Mehnat kabhi zaya nahi jati.', 'Aaj ka chota qadam, kal ki bari kamyabi hai.', 'Seekhne wala kabhi harta nahi.'];
    const pick = (a) => a[Math.floor(Math.random() * a.length)];

    if (cmd === 'menu') return reply('🤖 *FLEXER BOT*\nOwner: Waleed\n\n.menu\n.ping\n.alive\n.joke\n.fact\n.quote\n.calc 25*4\n.time\n.quiz\n.define brave');
    if (cmd === 'ping') return reply('Pong! 🏓 FLEXER fast hai.');
    if (cmd === 'alive') return reply('✅ FLEXER BOT online hai.\nOwner: Waleed');
    if (cmd === 'joke') return reply(pick(jokes));
    if (cmd === 'fact') return reply('🧠 ' + pick(facts));
    if (cmd === 'quote') return reply('✨ ' + pick(quotes));
    if (cmd === 'time') return reply('🕐 ' + new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }));
    if (cmd === 'calc') {
      const exp = args.join('');
      if (!/^[0-9+\-*/(). ]+$/.test(exp)) return reply('Aise likho: .calc 25*4');
      try { return reply('🧮 ' + exp + ' = ' + Function('return (' + exp + ')')()); }
      catch { return reply('Hisab galat likha hai 😂'); }
    }
    if (cmd === 'quiz') return reply('❓ Quiz: Pakistan ka darul hukumat konsa hai?\nJawab likho: .ans Islamabad');
    if (cmd === 'ans') return reply(args.join(' ').toLowerCase() === 'islamabad' ? '🎉 Sahi jawab! Tum to parhne wale nikle.' : '❌ Galat, dobara socho.');
    if (cmd === 'define') {
      const words = { brave: 'Bahadur', happy: 'Khush', clever: 'Hoshiyar', honest: 'Imandar', success: 'Kamyabi' };
      const w = (args[0] || '').toLowerCase();
      return reply(words[w] ? '📖 ' + w + ' = ' + words[w] : 'Ye word abhi meri list me nahi. Try: .define brave');
    }
  });
}

app.get('/pair', async (req, res) => {
  const number = (req.query.number || '').replace(/\D/g, '');
  if (!number) return res.json({ error: 'Number likho' });
  pairingCode = null;
  await startBot(number);
  setTimeout(() => res.json({ code: pairingCode }), 5000);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on ' + PORT));
startBot();
