const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

// Постоянное хранилище на Amvera монтируется в /data
const DATA_DIR = '/data';
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const MAX_MESSAGES = 500;

function loadMessages() {
  try {
    return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf-8'));
  } catch (e) {
    return [];
  }
}

function saveMessages(list) {
  try {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(list));
  } catch (e) {
    console.error('Не удалось сохранить базу:', e.message);
  }
}

let messages = loadMessages();
console.log('База данных готова');

app.get('/', (req, res) => {
  res.send('AURA.FM server is running');
});

app.get('/api/messages', (req, res) => {
  res.json(messages);
});

io.on('connection', (socket) => {
  console.log('Новый клиент подключился');
  socket.emit('chat_history', messages);

  socket.on('chat_message', (data) => {
    if (!data || typeof data.text !== 'string' || typeof data.name !== 'string') return;
    const text = data.text.slice(0, 500).trim();
    const name = data.name.slice(0, 20).trim();
    if (!text) return;

    const msg = { name: name || 'Гость', text: text, time: new Date().toISOString() };
    messages.push(msg);
    if (messages.length > MAX_MESSAGES) {
      messages = messages.slice(-MAX_MESSAGES);
    }
    saveMessages(messages);
    io.emit('chat_message', msg);
  });

  socket.on('disconnect', () => {
    console.log('Клиент отключился');
  });
});

server.listen(3000, () => {
  console.log('Сервер запущен на порту 3000');
});
