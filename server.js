process.on('unhandledRejection', (err) => { console.log('Error pakra gaya:', err.message); });
process.on('uncaughtException', (err) => { console.log('Error pakra gaya:', err.message); });
const express = require('express');
const path = require('path');
const fs = require('fs');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage, getContentType } = require('@whiskeysockets/baileys');
const { Sticker } = require('wa-sticker-formatter');

// ===== SIRF APNA NUMBER LIKHO =====
const OWNER = '923412757940';
const OWNER_NAME = 'Waleed';
const MAX_BOTS = 10;

const app = express();
app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const pick = a => a[Math.floor(Math.random() * a.length)];
const settings = {};
const warns = {};
const quizAns = {};
const sessions = new Map();
const pairingCodes = new Map();
let ownerSock = null;
const setOf = jid => settings[jid] || (settings[jid] = { antilink:false, welcome:false, autoreact:true });

const JOKES = ['Teacher: Homework kahan hai? Student: Sir, wo to ghar par reh gaya, main bhi wahin reh jata to acha tha 😂','Doctor: Tumhe araam ki sakht zaroorat hai. Mareez: To fees bhi araam se dunga 😂','Biwi: Main moti lag rahi hun? Shohar: Ye sawal hai ya jaal hai? 😂'];
const SHAYARI = ['Dil ne kaha chupke se, ye kya hua hai\nHar pal bas teri hi sada hua hai','Mohabbat me nahi hai farq jeene aur marne ka\nUsi ko dekh kar jeete hain jis kafir pe dam nikle'];
const QUOTES = ['Mehnat itni khamoshi se karo ke kamyabi shor macha de.','Waqt sab ka aata hai, bas sabar rakho.','Jo gir kar sambhal jaye, wahi asal khiladi hai.'];
const FACTS = ['Shehad kabhi kharab nahi hota.','Octopus ke 3 dil hote hain.','Kele me halki si radioactivity hoti hai.'];
const TRUTH = ['Tumhara sab se bara secret kya hai?','Kabhi kisi ka message seen karke reply nahi kiya?','Tumhe group me sab se zyada kon tang karta hai?'];
const DARE = ['Apni gallery ki 5th photo group me bhejo.','Voice note me gana gao.','Apna status ulta likh kar lagao 10 minute ke liye.'];
const ROAST = ['Tumhari aqal bhi WiFi jaisi hai, kabhi kabhi hi connect hoti hai 😂','Tum itne slow ho, kachua bhi tumhe overtake kar le 😂','Tumhari photo dekh kar phone bhi hang ho jata hai 😂'];
const COMP = ['Tum group ki jaan ho ✨','Tumhari smile sab se best hai 😊','Tum jaisa dost naseeb walon ko milta hai ❤️'];
const DUAS = ['Ya Allah, hamare dilon ko sukoon ata farma. Ameen 🤲','Ya Allah, hamari mushkilen asaan farma. Ameen 🤲','Ya Allah, hamein sehat aur halal rizq ata farma. Ameen 🤲'];
const AYAT = ['"Beshak Allah sabar karne walon ke sath hai." (Al-Baqarah 2:153)','"To beshak mushkil ke sath asani hai." (Ash-Sharh 94:6)','"Allah kisi jaan par us ki taqat se zyada bojh nahi dalta." (Al-Baqarah 2:286)'];
const QUIZ = [
  {q:'Pakistan ka darul hukoomat konsa hai?\nA) Karachi\nB) Islamabad\nC) Lahore', a:'b'},
  {q:'2 + 2 x 2 = ?\nA) 8\nB) 6\nC) 4', a:'b'},
  {q:'Duniya ka sab se bara samandar?\nA) Atlantic\nB) Indian\nC) Pacific', a:'c'}
];

function smartEmoji(text, type) {
  const t = (text || '').toLowerCase();
  if (type === 'imageMessage') return '🔥';
  if (type === 'audioMessage') return '🎵';
  if (type === 'stickerMessage') return '😂';
  if (type === 'videoMessage') return '😮';
  if (/sad|dukh|rona|mood kharab|udaas|pareshan|tension/.test(t)) return '😢';
  if (/haha|hehe|lol|😂|🤣/.test(t)) return '😂';
  if (/love|pyaar|mohabbat|miss you|❤️/.test(t)) return '❤️';
  if (/wow|wah|kamaal|zabardast/.test(t)) return '😮';
  if (/gussa|naraz|chup kar|bakwas/.test(t)) return '😡';
  if (/salam|assalam/.test(t)) return '🤲';
  if (/mubarak|congrat/.test(t)) return '🎉';
  if (/shukriya|thanks|thank you/.test(t)) return '🙏';
  if (t.includes('?')) return '🤔';
  if (/^(ok|okay|theek|acha|han|ji)$/.test(t.trim())) return '👍';
  return pick(['❤️','👍','🔥','😊','✨']);
}

async function startBot(number) {
  if (sessions.has(number)) return;
  const { state, saveCreds } = await useMultiFileAuthState('./auth_' + number);
  const sock = makeWASocket({ auth: state, browser: ['Ubuntu', 'Chrome', '20.0.04'], logger: pino({ level: 'silent' }), printQRInTerminal: false });
  sessions.set(number, sock);
  if (number === OWNER) ownerSock = sock;
  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(number);
        pairingCodes.set(number, code);
        console.log('PAIRING CODE', number, ':', code);
        if (ownerSock && number !== OWNER) {
          await ownerSock.sendMessage(OWNER + '@s.whatsapp.net', {
            text: `🔐 Pairing code\nNumber: ${number}\nCode: *${code}*`
          });
        }
      } catch (e) {
        pairingCodes.set(number, 'ERROR');
        console.log('Pairing fail', number, e.message);
      }
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log('Connected:', number);
    if (connection === 'close') {
      sessions.delete(number);
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut && sock.authState.creds.registered) setTimeout(() => startBot(number), 5000);
      else console.log('Logged out:', number);
    }
  });

  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action === 'add' && setOf(id).welcome) {
      for (const p of participants)
        await sock.sendMessage(id, { text: `Welcome @${p.split('@')[0]} 🎉\nGroup me khush amdeed!`, mentions: [p] });
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0];
    if (!m.message || m.key.remoteJid === 'status@broadcast') return;
    const jid = m.key.remoteJid;
    const isGroup = jid.endsWith('@g.us');
    const sender = isGroup ? (m.key.participant || '') : jid;
    const type = getContentType(m.message);
    const msg = m.message[type] || {};
    const text = (m.message.conversation || msg.text || msg.caption || '').trim();
    const ctx = msg.contextInfo || {};
    const mentioned = ctx.mentionedJid || [];
    const quoted = ctx.quotedMessage;
    const quotedSender = ctx.participant;
    const send = (t, extra={}) => sock.sendMessage(jid, { text: t, ...extra }, { quoted: m });
    const isOwner = number === OWNER && (m.key.fromMe || sender.startsWith(OWNER));

    if (!m.key.fromMe && setOf(jid).autoreact && !text.startsWith('.')) {
      setTimeout(() => sock.sendMessage(jid, { react: { text: smartEmoji(text, type), key: m.key } }).catch(()=>{}), 1000);
    }

    if (isGroup && setOf(jid).antilink && /https?:\/\/|chat\.whatsapp\.com/.test(text) && !m.key.fromMe) {
      try {
        const meta = await sock.groupMetadata(jid);
        const isAdmin = meta.participants.find(p => p.id === sender)?.admin;
        if (!isAdmin) {
          await sock.sendMessage(jid, { delete: m.key });
          return send(`@${sender.split('@')[0]} link bhejna mana hai 🚫`, { mentions:[sender] });
        }
      } catch {}
    }

    if (!text.startsWith('.')) return;
    const parts = text.slice(1).split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = text.slice(cmd.length + 1).trim();

    const needAdmin = async () => {
      if (!isGroup) { await send('Ye sirf group me chalega.'); return false; }
      const meta = await sock.groupMetadata(jid);
      const me = sock.user.id.split(':')[0] + '@s.whatsapp.net';
      const iAmAdmin = meta.participants.find(p => p.id === me)?.admin;
      const senderAdmin = m.key.fromMe || meta.participants.find(p => p.id === sender)?.admin;
      if (!senderAdmin) { await send('Sirf admin ye use kar sakta hai.'); return false; }
      if (!iAmAdmin) { await send('Pehle mujhe group ka admin banao.'); return false; }
      return meta;
    };
    const target = () => mentioned[0] || quotedSender;
    const downloadQuoted = async () => {
      if (!quoted) return null;
      return downloadMediaMessage({ message: quoted, key: { remoteJid: jid, id: ctx.stanzaId, participant: quotedSender } }, 'buffer', {});
    };

    try {
      switch (cmd) {
        case 'menu': case 'help': return send(`🤖 *FLEXER BOT MENU*\n👑 Owner: ${OWNER_NAME}\n\n😂 .alive .joke .shayari .quote .fact .truth .dare .roast .compliment .love Naam1 Naam2\n🖼️ .copy .save .vv .sticker .song naam .pic cat\n👥 .all .tagall .hidetag .groupinfo .admins .members\n👑 .owner .remove @banda .add number .promote @banda .demote @banda .warn @banda\n🔒 .mute .unmute .link .revoke .antilink on/off .welcome on/off\n✏️ .setname .setdesc .setpp\n👤 .setmypic .setmyname .setabout .block @banda .unblock @banda\n💬 .archive .pinchat .mutechat .read .del .edit .react ❤️ .poll Sawal?\n🛠️ .calc 5+5 .weather Karachi .qr lafz .password .time .date\n🎓 .quiz .ans b .define lafz\n🤲 .dua .ayat\n😍 .autoreact on/off\n🔐 Owner: .pair number .listbot .removebot number`);

        case 'alive': return send(`🤖 Bot zinda hai!\n👑 Owner: ${OWNER_NAME}\nMenu ke liye .menu likho`);
        case 'owner': return send(`👑 *BOT OWNER*\n\nNaam: ${OWNER_NAME}\nNumber: ${OWNER}\nChat: https://wa.me/${OWNER}`);

        case 'pair': {
          if (!isOwner) return send('Ye sirf owner use kar sakta hai.');
          const num = arg.replace(/\D/g,'');
          if (!num.startsWith('92') || num.length < 12) return send('Aise likho: .pair 923001234567');
          if (sessions.has(num)) return send('Ye number pehle se chal raha hai.');
          if (sessions.size >= MAX_BOTS) return send(`❌ Limit full hai, zyada se zyada ${MAX_BOTS} number chal sakte hain.`);
          await send(`⏳ ${num} ka pairing code bana raha hun, code tumhari apni chat me aayega...`);
          startBot(num);
          return;
        }
        case 'listbot': {
          if (!isOwner) return send('Ye sirf owner use kar sakta hai.');
          const list = [...sessions.keys()];
          return send(`🤖 Chal rahe number (${list.length}/${MAX_BOTS}):\n` + list.map((n,i)=>`${i+1}. ${n}${n===OWNER?' (Waleed)':''}`).join('\n'));
        }
        case 'removebot': {
          if (!isOwner) return send('Ye sirf owner use kar sakta hai.');
          const num = arg.replace(/\D/g,'');
          if (num === OWNER) return send('Apna number nahi hata sakte 😂');
          const s = sessions.get(num);
          if (!s) return send('Ye number chal hi nahi raha.');
          sessions.delete(num);
          try { await s.logout(); } catch {}
          fs.rmSync('./auth_' + num, { recursive:true, force:true });
          return send(`✅ ${num} ka bot band kar diya. Ab jaga khali hai (${sessions.size}/${MAX_BOTS}).`);
        }

        case 'joke': return send(pick(JOKES));
        case 'shayari': return send(pick(SHAYARI));
        case 'quote': return send(pick(QUOTES));
        case 'fact': return send(pick(FACTS));
        case 'truth': return send(pick(TRUTH));
        case 'dare': return send(pick(DARE));
        case 'roast': return send(pick(ROAST));
        case 'compliment': return send(pick(COMP));
        case 'dua': return send(pick(DUAS));
        case 'ayat': return send(pick(AYAT));
        case 'love': {
          const n = arg.split(/\s+/); if (n.length < 2) return send('Aise likho: .love Ahmed Sara');
          let h = 0; for (const c of arg.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 101;
          return send(`❤️ ${n[0]} + ${n[1]} = ${h}% love`);
        }
        case 'time': return send('🕐 ' + new Date().toLocaleTimeString('en-PK', { timeZone:'Asia/Karachi' }));
        case 'date': return send('📅 ' + new Date().toLocaleDateString('en-PK', { timeZone:'Asia/Karachi', weekday:'long', day:'numeric', month:'long', year:'numeric' }));
        case 'password': return send('🔐 ' + Array.from({length:14}, () => pick('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%')).join(''));
        case 'calc': {
          if (!/^[0-9+\-*/(). %]+$/.test(arg)) return send('Aise likho: .calc 25*4+10');
          return send('🧮 ' + arg + ' = ' + Function('return (' + arg + ')')());
        }
        case 'qr': return sock.sendMessage(jid, { image: { url: 'https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=' + encodeURIComponent(arg) } }, { quoted:m });
        case 'weather': {
          const r = await fetch('https://wttr.in/' + encodeURIComponent(arg || 'Karachi') + '?format=%l:+%C+%t,+hawa+%w');
          return send('🌤️ ' + await r.text());
        }
        case 'define': {
          const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(arg));
          const d = await r.json();
          return send(d[0] ? `📖 *${arg}*\n${d[0].meanings[0].definitions[0].definition}` : 'Ye lafz nahi mila.');
        }
        case 'quiz': { const q = pick(QUIZ); quizAns[jid] = q.a; return send('🎓 ' + q.q + '\n\nJawab: .ans a'); }
        case 'ans': return send(quizAns[jid] ? (arg.toLowerCase() === quizAns[jid] ? '✅ Sahi jawab!' : '❌ Galat, sahi tha: ' + quizAns[jid].toUpperCase()) : 'Pehle .quiz likho.');
        case 'pic': return sock.sendMessage(jid, { image: { url: 'https://loremflickr.com/800/600/' + encodeURIComponent(arg || 'nature') }, caption: '🖼️ ' + (arg || 'nature') }, { quoted:m });
        case 'song': {
          if (!arg) return send('Aise likho: .song Atif Aslam Aadat');
          await send('🎵 Gana dhoondh raha hun, thoda intezar karo...');
          const s = await (await fetch('https://api.siputzx.my.id/api/s/youtube?query=' + encodeURIComponent(arg))).json();
          const vid = s.data?.[0]; if (!vid) return send('Gana nahi mila 😢');
          const d = await (await fetch('https://api.siputzx.my.id/api/d/ytmp3?url=' + encodeURIComponent(vid.url))).json();
          const link = d.data?.dl || d.data?.download;
          if (!link) return send('Download fail ho gaya 😢\n' + vid.url);
          return sock.sendMessage(jid, { audio: { url: link }, mimetype: 'audio/mpeg', fileName: vid.title + '.mp3' }, { quoted:m });
        }
        case 'copy': case 'save': case 'vv': case 'savestatus': {
          const buf = await downloadQuoted(); if (!buf) return send('Photo ya video par reply karke likho.');
          const qType = getContentType(quoted);
          if (qType === 'videoMessage') return sock.sendMessage(jid, { video: buf }, { quoted:m });
          if (qType === 'audioMessage') return sock.sendMessage(jid, { audio: buf, mimetype:'audio/mpeg' }, { quoted:m });
          return sock.sendMessage(jid, { image: buf }, { quoted:m });
        }
        case 'sticker': {
          const buf = await downloadQuoted(); if (!buf) return send('Photo par reply karke .sticker likho.');
          const st = new Sticker(buf, { pack:'Waleed Bot', author:'Waleed', type:'full', quality:70 });
          return sock.sendMessage(jid, await st.toMessage(), { quoted:m });
        }
        case 'autoreact': setOf(jid).autoreact = arg !== 'off'; return send('😍 Auto react ' + (setOf(jid).autoreact ? 'ON' : 'OFF'));
        case 'antilink': if (!(await needAdmin())) return; setOf(jid).antilink = arg !== 'off'; return send('🛡️ Antilink ' + (setOf(jid).antilink ? 'ON' : 'OFF'));
        case 'welcome': if (!(await needAdmin())) return; setOf(jid).welcome = arg !== 'off'; return send('👋 Welcome ' + (setOf(jid).welcome ? 'ON' : 'OFF'));

        case 'tagall': case 'all': case 'everyone': case 'hidetag': {
          if (!isGroup) return send('Sirf group me chalega.');
          const meta = await sock.groupMetadata(jid);
          const ids = meta.participants.map(p => p.id);
          const body = cmd === 'hidetag' ? (arg || '📢') : (arg || 'Sab suno 📢') + '\n' + ids.map(i => '@' + i.split('@')[0]).join(' ');
          return sock.sendMessage(jid, { text: body, mentions: ids });
        }
        case 'groupinfo': case 'admins': case 'members': {
          if (!isGroup) return send('Sirf group me chalega.');
          const meta = await sock.groupMetadata(jid);
          if (cmd === 'admins') { const a = meta.participants.filter(p=>p.admin).map(p=>p.id); return sock.sendMessage(jid,{text:'👑 Admins:\n'+a.map(i=>'@'+i.split('@')[0]).join('\n'),mentions:a}); }
          if (cmd === 'members') { const a = meta.participants.map(p=>p.id); return sock.sendMessage(jid,{text:`👥 Members (${a.length}):\n`+a.map(i=>'@'+i.split('@')[0]).join('\n'),mentions:a}); }
          return send(`👥 *${meta.subject}*\nMembers: ${meta.participants.length}\n${meta.desc || ''}`);
        }
        case 'remove': case 'promote': case 'demote': {
          if (!(await needAdmin())) return;
          const t = target(); if (!t) return send('Aise likho: .' + cmd + ' @Ali');
          await sock.groupParticipantsUpdate(jid, [t], cmd === 'remove' ? 'remove' : cmd);
          return send(`✅ Ho gaya @${t.split('@')[0]}`, { mentions:[t] });
        }
        case 'add': {
          if (!(await needAdmin())) return;
          const num = arg.replace(/\D/g,''); if (!num) return send('Aise likho: .add 923001234567');
          await sock.groupParticipantsUpdate(jid, [num + '@s.whatsapp.net'], 'add');
          return send('✅ Add kar diya: ' + num);
        }
        case 'warn': {
          if (!(await needAdmin())) return;
          const t = target(); if (!t) return send('Aise likho: .warn @Ali');
          const k = jid + t; warns[k] = (warns[k] || 0) + 1;
          if (warns[k] >= 3) { warns[k] = 0; await sock.groupParticipantsUpdate(jid,[t],'remove'); return send(`🚫 @${t.split('@')[0]} 3 warning par nikaal diya gaya.`,{mentions:[t]}); }
          return send(`⚠️ @${t.split('@')[0]} warning ${warns[k]}/3`, { mentions:[t] });
        }
        case 'mute': if (!(await needAdmin())) return; await sock.groupSettingUpdate(jid,'announcement'); return send('🔒 Group band, sirf admin bol sakte hain.');
        case 'unmute': if (!(await needAdmin())) return; await sock.groupSettingUpdate(jid,'not_announcement'); return send('🔓 Group khul gaya.');
        case 'link': if (!isGroup) return; return send('🔗 https://chat.whatsapp.com/' + await sock.groupInviteCode(jid));
        case 'revoke': if (!(await needAdmin())) return; return send('🔗 Naya link: https://chat.whatsapp.com/' + await sock.groupRevokeInvite(jid));
        case 'setname': if (!(await needAdmin())) return; await sock.groupUpdateSubject(jid, arg); return send('✅ Naam badal diya.');
        case 'setdesc': if (!(await needAdmin())) return; await sock.groupUpdateDescription(jid, arg); return send('✅ Description badal di.');
        case 'setpp': { if (!(await needAdmin())) return; const buf = await downloadQuoted(); if (!buf) return send('Photo par reply karo.'); await sock.updateProfilePicture(jid, buf); return send('✅ Group photo badal di.'); }

        case 'setmypic': { const buf = await downloadQuoted(); if (!buf) return send('Photo par reply karo.'); await sock.updateProfilePicture(sock.user.id, buf); return send('✅ DP badal di.'); }
        case 'setmyname': await sock.updateProfileName(arg); return send('✅ Naam badal diya.');
        case 'setabout': await sock.updateProfileStatus(arg); return send('✅ About badal diya.');
        case 'block': case 'unblock': { const t = target() || jid; await sock.updateBlockStatus(t, cmd); return send('✅ ' + cmd + ' ho gaya.'); }
        case 'archive': await sock.chatModify({ archive:true, lastMessages:[m] }, jid); return send('✅ Archive ho gaya.');
        case 'pinchat': await sock.chatModify({ pin:true }, jid); return send('✅ Pin ho gaya.');
        case 'mutechat': await sock.chatModify({ mute: 8*60*60*1000 }, jid); return send('✅ 8 ghante mute.');
        case 'read': await sock.readMessages([m.key]); return send('✅ Read kar diya.');
        case 'online': await sock.sendPresenceUpdate('available', jid); return send('✅ Online.');
        case 'typing': await sock.sendPresenceUpdate('composing', jid); return;
        case 'del': {
          if (!ctx.stanzaId) return send('Message par reply karke .del likho.');
          await sock.sendMessage(jid, { delete: { remoteJid:jid, id:ctx.stanzaId, participant:quotedSender, fromMe: quotedSender === sock.user.id.split(':')[0]+'@s.whatsapp.net' } });
          return;
        }
        case 'edit': {
          if (!ctx.stanzaId || !arg) return send('Apne message par reply karke likho: .edit naya text');
          await sock.sendMessage(jid, { text: arg, edit: { remoteJid:jid, id:ctx.stanzaId, fromMe:true } });
          return;
        }
        case 'react': {
          if (!ctx.stanzaId) return send('Message par reply karke likho: .react ❤️');
          await sock.sendMessage(jid, { react: { text: arg || '❤️', key: { remoteJid:jid, id:ctx.stanzaId, participant:quotedSender } } });
          return;
        }
        case 'poll': return sock.sendMessage(jid, { poll: { name: arg || 'Poll', values:['Haan','Nahi'], selectableCount:1 } });
        case 'forward': {
          if (!quoted) return send('Message par reply karo.');
          return sock.sendMessage(jid, { forward: { key:{ remoteJid:jid, id:ctx.stanzaId, participant:quotedSender }, message:quoted } });
        }
        default: return;
      }
    } catch (e) {
      console.log(cmd, e.message);
      send('❌ Ye wala fail ho gaya, dobara try karo.').catch(()=>{});
    }
  });
}

// Website se pair karna
app.get('/pair', async (req, res) => {
  const number = (req.query.number || '').replace(/\D/g,'');
  if (!number) return res.json({ code: 'ERROR' });
  if (!sessions.has(number) && sessions.size >= MAX_BOTS) return res.json({ code: 'FULL' });
  pairingCodes.delete(number);
  await startBot(number);
  setTimeout(() => res.json({ code: pairingCodes.get(number) || 'ERROR' }), 6000);
});

const saved = fs.readdirSync('.').filter(f => f.startsWith('auth_')).map(f => f.slice(5));
const all = [...new Set(saved)].slice(0, MAX_BOTS);
(async () => {
  for (const n of all) { startBot(n); await new Promise(r => setTimeout(r, 5000)); }
})();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server chal gaya, port:', PORT));
