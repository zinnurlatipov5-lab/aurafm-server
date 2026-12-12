
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// --- База данных ---
const db = new sqlite3.Database('./aurafm.db', (err) => {
  if (err) console.error(err.message);
  else {
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      avatar TEXT DEFAULT '',
      aura_level INTEGER DEFAULT 1
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      sender_name TEXT NOT NULL,
      content TEXT NOT NULL,
      room TEXT DEFAULT 'global',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('База данных готова');
  }
});

// --- Проверка жизнеспособности (Render её пингует) ---
app.get('/', (req, res) => {
  res.send('AURA.FM server is running');
});

// --- Регистрация ---
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Заполните все поля' });
  if (String(password).length < 4) return res.status(400).json({ error: 'Пароль минимум 4 символа' });

  const hashedPassword = await bcrypt.hash(String(password), 10);

  db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword], function (err) {
    if (err) return res.status(400).json({ error: 'Такой ник уже занят' });
    res.json({ success: true, user: { id: this.lastID, username: username } });
  });
});

// --- Вход ---
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err || !user) return res.status(400).json({ error: 'Неверный логин или пароль' });

    const validPassword = await bcrypt.compare(String(password), user.password);
    if (!validPassword) return res.status(400).json({ error: 'Неверный логин или пароль' });

    res.json({ success: true, user: { id: user.id, username: user.username, avatar: user.avatar, aura_level: user.aura_level } });
  });
});

// --- История сообщений ---
app.get('/api/messages', (req, res) => {
  db.all('SELECT * FROM messages ORDER BY created_at DESC LIMIT 50', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// --- Чат в реальном времени ---
io.on('connection', (socket) => {
  console.log('Пользователь подключился:', socket.id);

  socket.on('join_room', (room) => {
    socket.join(room);
  });

  socket.on('send_message', (data) => {
    const { senderId, senderName, content, room = 'global' } = data;
    if (!senderId || !senderName || !content) return;

    db.run(
      'INSERT INTO messages (sender_id, sender_name, content, room) VALUES (?, ?, ?, ?)',
      [senderId, senderName, content, room],
      function (err) {
        if (err) { console.error(err); return; }
        io.to(room).emit('new_message', {
          id: this.lastID,
          senderId,
          senderName,
          content,
          room,
          createdAt: new Date().toISOString()
        });
      }
    );
  });

  socket.on('disconnect', () => {
    console.log('Пользователь отключился:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Сервер запущен на порту ' + PORT));
