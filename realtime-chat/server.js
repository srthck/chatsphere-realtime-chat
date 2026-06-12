const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  maxHttpBufferSize: 5e7 // 50MB for file sharing
});

// ─── In-Memory Store ────────────────────────────────────────────────────────
const users = new Map();       // socketId -> user object
const rooms = new Map();       // roomId -> room object
const messageHistory = new Map(); // roomId/dmKey -> messages[]
const privateChats = new Map(); // dmKey -> messages[]

// Pre-seed rooms
const defaultRooms = [
  { id: 'general',  name: '# General',  icon: '💬', description: 'General chat for everyone' },
  { id: 'tech',     name: '# Tech',     icon: '💻', description: 'Technology discussions' },
  { id: 'gaming',   name: '# Gaming',   icon: '🎮', description: 'Gamers unite!' },
  { id: 'random',   name: '# Random',   icon: '🎲', description: 'Anything goes here' },
];

defaultRooms.forEach(r => {
  rooms.set(r.id, { ...r, members: new Set() });
  messageHistory.set(r.id, []);
});

// ─── Helpers ─────────────────────────────────────────────────────────────────
function getDmKey(id1, id2) {
  return [id1, id2].sort().join('::');
}

function broadcastUserList() {
  const userList = Array.from(users.values()).map(u => ({
    id: u.id,
    socketId: u.socketId,
    username: u.username,
    avatarColor: u.avatarColor,
    status: u.status,
    currentRoom: u.currentRoom,
  }));
  io.emit('users:update', userList);
}

function getRoomData(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  return {
    id: room.id,
    name: room.name,
    icon: room.icon,
    description: room.description,
    memberCount: room.members.size,
  };
}

function systemMessage(roomId, text) {
  const msg = {
    id: uuidv4(),
    type: 'system',
    text,
    timestamp: Date.now(),
    roomId,
  };
  const history = messageHistory.get(roomId) || [];
  history.push(msg);
  if (history.length > 100) history.shift();
  messageHistory.set(roomId, history);
  return msg;
}

// ─── Socket.io Logic ─────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[CONNECT] Socket: ${socket.id}`);

  // ── User Join / Auth ──────────────────────────────────────────────────────
  socket.on('user:join', ({ username, avatarColor }, callback) => {
    // Check duplicate username
    const existing = Array.from(users.values()).find(
      u => u.username.toLowerCase() === username.toLowerCase()
    );
    if (existing) {
      return callback({ error: 'Username already taken. Please choose another.' });
    }

    const user = {
      id: uuidv4(),
      socketId: socket.id,
      username,
      avatarColor,
      status: 'online',
      currentRoom: 'general',
      joinedAt: Date.now(),
    };

    users.set(socket.id, user);

    // Join default room
    socket.join('general');
    const room = rooms.get('general');
    if (room) room.members.add(socket.id);

    const sysMsg = systemMessage('general', `${username} joined the chat 👋`);
    socket.to('general').emit('message:new', sysMsg);

    // Send initial data to the joining user
    callback({
      success: true,
      user,
      rooms: Array.from(rooms.values()).map(r => ({
        id: r.id,
        name: r.name,
        icon: r.icon,
        description: r.description,
        memberCount: r.members.size || 0
      })),
      history: messageHistory.get('general') || [],
    });

    broadcastUserList();
    io.emit('room:updated', getRoomData('general'));

    console.log(`[JOIN] ${username} joined general`);
  });

  // ── Switch Room ───────────────────────────────────────────────────────────
  socket.on('room:join', ({ roomId }, callback) => {
    const user = users.get(socket.id);
    if (!user || !rooms.has(roomId)) return;

    // Leave old room
    const oldRoom = rooms.get(user.currentRoom);
    if (oldRoom) {
      socket.leave(user.currentRoom);
      oldRoom.members.delete(socket.id);
      const sysMsg = systemMessage(user.currentRoom, `${user.username} left the room`);
      socket.to(user.currentRoom).emit('message:new', sysMsg);
      io.emit('room:updated', getRoomData(user.currentRoom));
    }

    // Join new room
    socket.join(roomId);
    user.currentRoom = roomId;
    const newRoom = rooms.get(roomId);
    newRoom.members.add(socket.id);

    const sysMsg = systemMessage(roomId, `${user.username} joined the room 👋`);
    socket.to(roomId).emit('message:new', sysMsg);

    callback({
      success: true,
      history: messageHistory.get(roomId) || [],
      room: getRoomData(roomId),
    });

    io.emit('room:updated', getRoomData(roomId));
    broadcastUserList();
  });

  // ── Create Room ───────────────────────────────────────────────────────────
  socket.on('room:create', ({ name, icon, description }, callback) => {
    const user = users.get(socket.id);
    if (!user) return callback({ error: 'Unauthorized' });

    const cleanName = (name || '').trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 20) {
      return callback({ error: 'Room name must be between 2 and 20 characters.' });
    }
    if (!/^[a-zA-Z0-9_\-. ]+$/.test(cleanName)) {
      return callback({ error: 'Only letters, numbers, spaces, and _ - . allowed.' });
    }

    const roomId = cleanName.toLowerCase().replace(/\s+/g, '-');
    if (rooms.has(roomId)) {
      return callback({ error: 'A room with this name already exists.' });
    }

    const newRoom = {
      id: roomId,
      name: `# ${cleanName}`,
      icon: icon || '💬',
      description: description || 'No description provided',
      members: new Set()
    };

    rooms.set(roomId, newRoom);
    messageHistory.set(roomId, []);

    // Broadcast updated rooms list to all clients
    const roomList = Array.from(rooms.values()).map(r => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      description: r.description,
      memberCount: r.members.size
    }));
    io.emit('rooms:list', roomList);

    console.log(`[ROOM] Created room ${roomId} by ${user.username}`);
    callback({ success: true, roomId });
  });

  // ── Send Message (Room) ───────────────────────────────────────────────────
  socket.on('message:send', ({ roomId, text, fileData, fileName, fileSize }, callback) => {
    const user = users.get(socket.id);
    if (!user) return;

    const msg = {
      id: uuidv4(),
      type: fileData ? 'file' : 'text',
      text: text || '',
      fileData: fileData || null,
      fileName: fileName || null,
      fileSize: fileSize || null,
      sender: {
        id: user.id,
        username: user.username,
        avatarColor: user.avatarColor,
      },
      timestamp: Date.now(),
      roomId,
      reactions: {},
    };

    const history = messageHistory.get(roomId) || [];
    history.push(msg);
    if (history.length > 100) history.shift();
    messageHistory.set(roomId, history);

    io.to(roomId).emit('message:new', msg);
    callback && callback({ success: true, messageId: msg.id });
  });

  // ── Private Message ───────────────────────────────────────────────────────
  socket.on('dm:send', ({ toUserId, text, fileData, fileName, fileSize }, callback) => {
    const sender = users.get(socket.id);
    const recipient = Array.from(users.values()).find(u => u.id === toUserId);
    if (!sender || !recipient) return;

    const dmKey = getDmKey(sender.id, recipient.id);
    const msg = {
      id: uuidv4(),
      type: fileData ? 'file' : 'text',
      text: text || '',
      fileData: fileData || null,
      fileName: fileName || null,
      fileSize: fileSize || null,
      sender: {
        id: sender.id,
        username: sender.username,
        avatarColor: sender.avatarColor,
      },
      recipientId: recipient.id,
      dmKey,
      timestamp: Date.now(),
      reactions: {},
    };

    if (!privateChats.has(dmKey)) privateChats.set(dmKey, []);
    const chat = privateChats.get(dmKey);
    chat.push(msg);
    if (chat.length > 100) chat.shift();

    // Send to both sender and recipient
    socket.emit('dm:new', msg);
    io.to(recipient.socketId).emit('dm:new', msg);

    callback && callback({ success: true });
  });

  // ── Get DM History ────────────────────────────────────────────────────────
  socket.on('dm:history', ({ toUserId }, callback) => {
    const user = users.get(socket.id);
    const other = Array.from(users.values()).find(u => u.id === toUserId);
    if (!user || !other) return callback({ history: [] });

    const dmKey = getDmKey(user.id, other.id);
    callback({ history: privateChats.get(dmKey) || [] });
  });

  // ── Typing Indicators ─────────────────────────────────────────────────────
  socket.on('typing:start', ({ roomId, toUserId }) => {
    const user = users.get(socket.id);
    if (!user) return;
    if (toUserId) {
      const recipient = Array.from(users.values()).find(u => u.id === toUserId);
      if (recipient) io.to(recipient.socketId).emit('typing:start', { username: user.username, isDm: true });
    } else {
      socket.to(roomId).emit('typing:start', { username: user.username, roomId });
    }
  });

  socket.on('typing:stop', ({ roomId, toUserId }) => {
    const user = users.get(socket.id);
    if (!user) return;
    if (toUserId) {
      const recipient = Array.from(users.values()).find(u => u.id === toUserId);
      if (recipient) io.to(recipient.socketId).emit('typing:stop', { username: user.username, isDm: true });
    } else {
      socket.to(roomId).emit('typing:stop', { username: user.username, roomId });
    }
  });

  // ── Message Reactions ─────────────────────────────────────────────────────
  socket.on('reaction:add', ({ messageId, roomId, emoji, dmKey }) => {
    const user = users.get(socket.id);
    if (!user) return;

    const target = roomId ? messageHistory.get(roomId) : privateChats.get(dmKey);
    if (!target) return;

    const msg = target.find(m => m.id === messageId);
    if (!msg) return;

    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    const idx = msg.reactions[emoji].indexOf(user.username);
    if (idx === -1) {
      msg.reactions[emoji].push(user.username);
    } else {
      msg.reactions[emoji].splice(idx, 1);
      if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    }

    if (roomId) {
      io.to(roomId).emit('reaction:updated', { messageId, reactions: msg.reactions, roomId });
    } else {
      // notify both DM participants
      const [uid1, uid2] = dmKey.split('::');
      const p1 = Array.from(users.values()).find(u => u.id === uid1);
      const p2 = Array.from(users.values()).find(u => u.id === uid2);
      if (p1) io.to(p1.socketId).emit('reaction:updated', { messageId, reactions: msg.reactions, dmKey });
      if (p2) io.to(p2.socketId).emit('reaction:updated', { messageId, reactions: msg.reactions, dmKey });
    }
  });

  // ── Status Update ─────────────────────────────────────────────────────────
  socket.on('status:update', ({ status }) => {
    const user = users.get(socket.id);
    if (!user) return;
    user.status = status;
    broadcastUserList();
  });

  // ── Disconnect ────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (!user) return;

    // Remove from current room
    const room = rooms.get(user.currentRoom);
    if (room) {
      room.members.delete(socket.id);
      const sysMsg = systemMessage(user.currentRoom, `${user.username} left the chat`);
      io.to(user.currentRoom).emit('message:new', sysMsg);
      io.emit('room:updated', getRoomData(user.currentRoom));
    }

    users.delete(socket.id);
    broadcastUserList();
    console.log(`[DISCONNECT] ${user.username}`);
  });
});

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🚀 ChatApp server running at http://localhost:${PORT}`);
  console.log(`   WebSocket server ready`);
  console.log(`   Rooms: ${defaultRooms.map(r => r.id).join(', ')}\n`);
});
