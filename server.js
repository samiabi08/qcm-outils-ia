'use strict';

// Serveur local multijoueur sans dépendance externe.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const rooms = new Map();
const AVATAR_IDS = new Set(['fox', 'panda', 'frog', 'owl', 'robot', 'dragon', 'bee', 'octopus', 'penguin', 'turtle', 'cat', 'astronaut']);
const LEGACY_AVATARS = { '🧠':'robot', '🚀':'astronaut', '🦊':'fox', '🐼':'panda', '🐸':'frog', '🐙':'octopus', '🐝':'bee', '🦄':'dragon', '🐯':'cat', '🐧':'penguin', '🐲':'dragon', '🦋':'bee', '🐨':'panda', '🦖':'dragon', '🐬':'turtle', '🦉':'owl' };
const normalizeAvatar = (value) => AVATAR_IDS.has(String(value)) ? String(value) : LEGACY_AVATARS[String(value)] || 'fox';
const randomToken = () => crypto.randomBytes(24).toString('hex');
const shuffle = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
const cleanName = (value) => String(value || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18);

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function fail(res, status, message) { send(res, status, { error: message }); }
async function readBody(req) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 1_000_000) throw new Error('Requête trop volumineuse.');
  }
  return data ? JSON.parse(data) : {};
}
function lanAddress() {
  const interfaces = Object.entries(os.networkInterfaces()).flatMap(([name, items]) => (items || []).map((item) => ({ ...item, interfaceName: name })));
  const candidates = interfaces.filter((item) => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.'));
  const physical = candidates.find((item) => /wi-?fi|wireless|wlan|ethernet/i.test(item.interfaceName) && !/virtual|vmware|hyper-v|vpn|loopback/i.test(item.interfaceName));
  return (physical || candidates[0])?.address || 'localhost';
}
function newPin() {
  let pin;
  do { pin = String(crypto.randomInt(100000, 1_000_000)); } while (rooms.has(pin));
  return pin;
}
function updateRoom(room) {
  if (room.status === 'question' && Date.now() >= room.deadline) room.status = 'reveal';
  for (const player of room.players.values()) player.connected = Date.now() - player.lastSeen < 9000;
}
function hostOf(room, token) { return Boolean(token && token === room.hostToken); }
function playerOf(room, token) { return [...room.players.values()].find((player) => player.token === token); }
function publicState(room, token) {
  updateRoom(room);
  const isHost = hostOf(room, token);
  const player = isHost ? null : playerOf(room, token);
  if (!isHost && !player) return null;
  const question = room.deck[room.index] || null;
  const revealed = room.status === 'reveal' || room.status === 'finished';
  const answerCounts = question ? question.options.map((_, optionIndex) => [...room.players.values()].filter((p) => p.questionId === question.id && p.answer === optionIndex).length) : [];
  const leaderboard = [...room.players.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr')).map((p, index) => ({ name: p.name, avatar: p.avatar, score: p.score, streak: p.streak, place: index + 1, connected: p.connected }));
  return {
    role: isHost ? 'host' : 'player', pin: room.pin, status: room.status, hostName: room.hostName, hostAvatar: room.hostAvatar,
    questionIndex: room.index, questionTotal: room.status === 'lobby' ? room.bank.length : room.deck.length, timeLimit: room.timeLimit,
    players: [...room.players.values()].map((p) => ({ name: p.name, avatar: p.avatar, score: p.score, connected: p.connected, answered: Boolean(question && p.questionId === question.id) })),
    onlineCount: [...room.players.values()].filter((p) => p.connected).length,
    answeredCount: question ? [...room.players.values()].filter((p) => p.questionId === question.id).length : 0,
    question: question ? {
      id: question.id, text: question.text, chapter: question.chapter,
      options: question.options, deadline: room.deadline,
      correctIndex: revealed || isHost ? question.answer : undefined,
      explanation: revealed ? question.explanation : undefined,
      answerCounts: isHost || revealed ? answerCounts : undefined,
    } : null,
    player: player ? { name: player.name, avatar: player.avatar, score: player.score, streak: player.streak, answered: Boolean(question && player.questionId === question.id), correct: revealed && player.questionId === question?.id ? player.lastCorrect : null, points: revealed && player.questionId === question?.id ? player.lastPoints : null } : null,
    leaderboard,
  };
}
function startQuestion(room) {
  room.status = 'question';
  room.startedAt = Date.now();
  room.deadline = room.startedAt + room.timeLimit * 1000;
  for (const player of room.players.values()) {
    player.questionId = null;
    player.answer = null;
    player.lastCorrect = null;
    player.lastPoints = 0;
  }
}
function authorize(room, token, role) {
  if (!room) return null;
  updateRoom(room);
  if (role === 'host' || (role === 'any' && hostOf(room, token))) return hostOf(room, token) ? { role: 'host' } : null;
  const player = playerOf(room, token);
  if (player) player.lastSeen = Date.now();
  return player ? { role: 'player', player } : null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const method = req.method || 'GET';
  try {
    if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const page = fs.readFileSync(path.join(ROOT, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(page);
    }
    if (method === 'GET' && url.pathname === '/api/info') return send(res, 200, { address: lanAddress(), port: PORT });
    if (url.pathname === '/api/create' && method === 'POST') {
      const body = await readBody(req);
      const questions = Array.isArray(body.questions) ? body.questions.slice(0, 164) : [];
      const bank = questions.map((q, i) => {
        const options = Array.isArray(q.options) ? q.options.map((option) => String(option).slice(0, 500)) : [];
        const answer = Number(q.answer);
        if (!q.text || options.length < 2 || options.length > 6 || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
        return { id: String(q.id || i), text: String(q.text).slice(0, 1000), chapter: String(q.chapter || '').slice(0, 80), options, answer, explanation: String(q.explanation || '').slice(0, 1200) };
      }).filter(Boolean);
      if (!bank.length) return fail(res, 400, 'Aucune question jouable dans les chapitres choisis.');
      const pin = newPin();
      const room = { pin, hostToken: randomToken(), hostName: cleanName(body.hostName) || 'Animateur', hostAvatar: normalizeAvatar(body.hostAvatar), players: new Map(), bank, deck: [], index: -1, status: 'lobby', timeLimit: Math.min(60, Math.max(10, Number(body.timeLimit) || 20)), createdAt: Date.now(), deadline: 0, startedAt: 0 };
      rooms.set(pin, room);
      return send(res, 201, { pin, token: room.hostToken, address: lanAddress(), port: PORT, bankSize: bank.length });
    }
    const joinMatch = url.pathname.match(/^\/api\/rooms\/(\d{6})\/(join|state|start|answer|reveal|next|leave|close)$/);
    if (joinMatch) {
      const [, pin, action] = joinMatch;
      const room = rooms.get(pin);
      if (action === 'join' && method === 'POST') {
        if (!room) return fail(res, 404, 'Code de partie introuvable.');
        updateRoom(room);
        if (room.status !== 'lobby') return fail(res, 409, 'Cette partie a déjà commencé.');
        if (room.players.size >= 60) return fail(res, 409, 'La salle est complète.');
        const body = await readBody(req);
        const name = cleanName(body.name);
        if (name.length < 2) return fail(res, 400, 'Choisis un pseudo de 2 à 18 caractères.');
        if ([...room.players.values()].some((p) => p.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'))) return fail(res, 409, 'Ce pseudo est déjà utilisé dans la salle.');
        const token = randomToken();
        const player = { token, name, avatar: normalizeAvatar(body.avatar), score: 0, streak: 0, lastSeen: Date.now(), connected: true, questionId: null, answer: null, lastCorrect: null, lastPoints: 0 };
        room.players.set(token, player);
        return send(res, 201, { token, pin, name });
      }
      const body = method === 'POST' ? await readBody(req) : {};
      const token = url.searchParams.get('token') || body.token;
      if (!room) return fail(res, 404, 'La salle est fermée ou le code est expiré.');
      const auth = authorize(room, token, ['start','reveal','next','close'].includes(action) ? 'host' : 'any');
      if (!auth) return fail(res, 403, 'Session invalide. Rejoins de nouveau la partie.');
      if (action === 'state' && method === 'GET') return send(res, 200, publicState(room, token));
      if (action === 'start' && method === 'POST') {
        if (room.status !== 'lobby') return fail(res, 409, 'La partie a déjà commencé.');
        const count = Math.max(1, Math.min(room.bank.length, Number(body.count) || 10));
        room.timeLimit = Math.min(60, Math.max(10, Number(body.timeLimit) || room.timeLimit));
        room.deck = shuffle(room.bank).slice(0, count);
        room.index = 0;
        startQuestion(room);
        return send(res, 200, publicState(room, token));
      }
      if (action === 'answer' && method === 'POST') {
        if (auth.role !== 'player') return fail(res, 403, 'Seuls les joueurs répondent ici.');
        updateRoom(room);
        if (room.status !== 'question') return fail(res, 409, 'Le temps est écoulé.');
        const question = room.deck[room.index];
        const option = Number(body.option);
        if (!Number.isInteger(option) || option < 0 || option >= question.options.length) return fail(res, 400, 'Réponse invalide.');
        const player = auth.player;
        if (player.questionId === question.id) return fail(res, 409, 'Ta réponse a déjà été enregistrée.');
        player.questionId = question.id;
        player.answer = option;
        player.lastCorrect = option === question.answer;
        player.streak = player.lastCorrect ? player.streak + 1 : 0;
        const remaining = Math.max(0, room.deadline - Date.now()) / (room.timeLimit * 1000);
        player.lastPoints = player.lastCorrect ? Math.round((500 + 500 * remaining) * Math.min(1.5, 1 + Math.max(0, player.streak - 1) * 0.1)) : 0;
        player.score += player.lastPoints;
        player.lastSeen = Date.now();
        return send(res, 200, { ok: true, points: player.lastPoints });
      }
      if (action === 'reveal' && method === 'POST') {
        if (room.status !== 'question') return fail(res, 409, 'Aucune question en cours.');
        room.status = 'reveal';
        return send(res, 200, publicState(room, token));
      }
      if (action === 'next' && method === 'POST') {
        if (room.status !== 'reveal') return fail(res, 409, 'Révèle d’abord les réponses.');
        room.index += 1;
        if (room.index >= room.deck.length) room.status = 'finished';
        else startQuestion(room);
        return send(res, 200, publicState(room, token));
      }
      if (action === 'leave' && method === 'POST') {
        if (auth.role !== 'player') return fail(res, 403, 'Action réservée aux joueurs.');
        room.players.delete(token);
        return send(res, 200, { ok: true });
      }
      if (action === 'close' && method === 'POST') {
        rooms.delete(pin);
        return send(res, 200, { ok: true });
      }
    }
    if (method === 'GET' && url.pathname.startsWith('/api/')) return fail(res, 404, 'Action inconnue.');
    return fail(res, 404, 'Page introuvable.');
  } catch (error) {
    return fail(res, 400, error instanceof SyntaxError ? 'Requête invalide.' : error.message || 'Erreur serveur.');
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [pin, room] of rooms) if (now - room.createdAt > 3 * 60 * 60 * 1000) rooms.delete(pin);
}, 60_000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Quiz B1 multijoueur prêt : http://localhost:${PORT}`);
  console.log(`Sur le même Wi-Fi : http://${lanAddress()}:${PORT}`);
});
