const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

// --- База данных: JSON-файл в постоянном хранилище /data ---
// На Amvera файлы в /data выживают после пересборки проекта,
// локально используется папка проекта.
let dbPath = path.join(__dirname, 'messages.json');
if (fs.existsSync('/data')) {
  dbPath = path.join('/data', 'messages.json');
}

let messages = [];
try {
  if (fs.existsSync(dbPath)) {
    messages = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
  }
} catch (e) {
  console.error('Ошибка чтения базы:', e);
  messages = [];
}
console.log('База данных готова');

function saveMessages() {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(messages, null, 2));
  } catch (e) {
    console.error('Ошибка сохранения базы:', e);
  }
}

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  next();
});

// Раздаём статические файлы, если они есть в проекте (не обязательно)
app.use(express.static(__dirname));

// История сообщений
app.get('/api/messages', (req, res) => {
  res.json(messages);
});

// Заглушка на главной
app.get('/', (req, res) => {
  res.send('AURA.FM server is running');
});

io.on('connection', (socket) => {
  // Отправляем историю при подключении
  socket.emit('messages', messages);

  socket.on('chat_message', (data) => {
    if (!data || typeof data.text !== 'string') return;
    const text = data.text.trim().slice(0, 500);
    if (!text) return;
    const name = (typeof data.name === 'string' && data.name.trim())
      ? data.name.trim().slice(0, 30) : 'Гость';

    const msg = {
      name: name,
      text: text,
      time: new Date().toISOString()
    };
    messages.push(msg);
    // Храним максимум 500 последних сообщений
    if (messages.length > 500) messages = messages.slice(-500);
    saveMessages();
    io.emit('messages', messages);
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log('Сервер запущен на порту ' + PORT);
});
