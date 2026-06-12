/* ═══════════════════════════════════════════════════════════════════════════
   ChatSphere – Main App Logic
   ═══════════════════════════════════════════════════════════════════════════ */

const App = (() => {

  // ── State ──────────────────────────────────────────────────────────────────
  const state = {
    socket: null,
    me: null,
    users: [],
    rooms: [],
    currentRoom: 'general',
    currentDm: null,         // user object if in DM mode
    unread: {},              // { roomId: count } or { userId: count }
    typingTimers: {},
    typingUsers: {},         // { roomId: Set<username> }
    pendingFile: null,
    pendingFileMeta: null,   // { name, size, type }
    selectedColor: '#6366f1',
    membersPanelOpen: false,
  };
  let containerUnreadCount = 0;

  // ── Emoji Data ─────────────────────────────────────────────────────────────
  const EMOJIS = [
    '😀','😁','😂','🤣','😃','😄','😅','😆','😇','😈','😉','😊',
    '😋','😌','😍','🥰','😎','😏','😐','😑','😒','😓','😔','😕',
    '🙁','☹️','😖','😗','😘','😙','😚','😛','😜','🤪','😝','😞',
    '😟','😠','😡','🤬','😢','😣','😤','😥','😦','😧','😨','😩',
    '🤯','😪','😫','🥱','😬','😭','😮','😯','😰','😱','😲','😳',
    '🥺','😴','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕','🤑',
    '🤗','🤭','🤫','🤔','🤠','🥳','🥸','🤡','👻','💀','☠️','👽',
    '🤖','💩','😸','😹','😺','😻','😼','😽','🙀','😾','😿',
    '👋','🤚','✋','🖐','👌','🤌','✌️','🤞','🤟','🤘','👍','👎',
    '👏','🙌','🤝','🤜','🤛','✊','👊','🫶','❤️','🧡','💛','💚',
    '💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','💕','💞','💓','💗','💖',
    '💘','💝','💟','🔥','✨','🌟','⭐','💫','🎉','🎊','🎈','🥂',
    '🍕','🍔','🍟','🌮','🍜','🍣','🍦','🍰','☕','🍺','🍻','🥤',
    '⚽','🏀','🏈','⚾','🎾','🏐','🎮','🎯','🏆','🥇','🎵','🎶',
    '👀','👁','👅','👄','💪','🦾','🦿','🦵','🦶','👂','🦻','👃',
    '✅','❌','⚠️','💡','🔑','🔒','🔓','🎁','📦','📱','💻','⌨️',
    '🖥','📷','📸','📹','🔎','📢','📣','🔔','🔕','💬','💭','🗨',
    '🚀','🛸','🌈','☀️','🌙','⭐','🌊','🌸','🌺','🍀','🌻','🦋',
  ];

  const QUICK_REACTIONS = ['👍','❤️','😂','😮','😢','🔥'];

  // ─────────────────────────────────────────────────────────────────────────
  //  DOM References
  // ─────────────────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);

  // ─────────────────────────────────────────────────────────────────────────
  //  File Size Formatter
  // ─────────────────────────────────────────────────────────────────────────
  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Sound Synth Helper
  // ─────────────────────────────────────────────────────────────────────────
  function playChirpSound() {
    if (localStorage.getItem('chatsphere-muted') === 'true') return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (e) {
      console.warn('Audio play blocked or unsupported', e);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Init
  // ─────────────────────────────────────────────────────────────────────────
  function init() {
    setupAuthScreen();
    setupEmojiPicker();
    setupSoundMute();
  }

  function setupSoundMute() {
    const isMuted = localStorage.getItem('chatsphere-muted') === 'true';
    const muteBtn = $('mute-btn');
    if (!muteBtn) return;
    if (isMuted) {
      muteBtn.classList.add('muted');
      muteBtn.title = 'Unmute sounds';
      $('mute-icon').innerHTML = `
        <path d="M11 5L6 9H2v6h4l5 4V5z"></path>
        <line x1="23" y1="9" x2="17" y2="15"></line>
        <line x1="17" y1="9" x2="23" y2="15"></line>
      `;
    }
    muteBtn.addEventListener('click', () => {
      const currentlyMuted = localStorage.getItem('chatsphere-muted') === 'true';
      if (currentlyMuted) {
        localStorage.setItem('chatsphere-muted', 'false');
        muteBtn.classList.remove('muted');
        muteBtn.title = 'Mute sounds';
        $('mute-icon').innerHTML = `
          <path d="M11 5L6 9H2v6h4l5 4V5z"></path>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"></path>
        `;
        playChirpSound();
      } else {
        localStorage.setItem('chatsphere-muted', 'true');
        muteBtn.classList.add('muted');
        muteBtn.title = 'Unmute sounds';
        $('mute-icon').innerHTML = `
          <path d="M11 5L6 9H2v6h4l5 4V5z"></path>
          <line x1="23" y1="9" x2="17" y2="15"></line>
          <line x1="17" y1="9" x2="23" y2="15"></line>
        `;
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Auth Screen
  // ─────────────────────────────────────────────────────────────────────────
  function setupAuthScreen() {
    const colorPicker = $('color-picker');
    const avatarPreview = $('avatar-preview');
    const usernameInput = $('username-input');
    const joinBtn = $('join-btn');
    const authError = $('auth-error');

    // Color swatch selection
    colorPicker.addEventListener('click', e => {
      const swatch = e.target.closest('.color-swatch');
      if (!swatch) return;
      colorPicker.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
      state.selectedColor = swatch.dataset.color;
      avatarPreview.style.background = state.selectedColor;
    });

    // Live preview
    usernameInput.addEventListener('input', () => {
      authError.textContent = '';
      const val = usernameInput.value.trim();
      avatarPreview.textContent = val ? val.charAt(0).toUpperCase() : 'U';
    });

    usernameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') joinBtn.click();
    });

    joinBtn.addEventListener('click', () => {
      const username = usernameInput.value.trim();
      authError.textContent = '';

      if (!username) { authError.textContent = 'Please enter a username.'; return; }
      if (username.length < 2) { authError.textContent = 'Username must be at least 2 characters.'; return; }
      if (!/^[a-zA-Z0-9_\-. ]+$/.test(username)) {
        authError.textContent = 'Only letters, numbers, spaces, and _ - . allowed.';
        return;
      }

      joinBtn.disabled = true;
      joinBtn.querySelector('span').textContent = 'Connecting…';

      connectSocket(username, state.selectedColor);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Socket Connection
  // ─────────────────────────────────────────────────────────────────────────
  function connectSocket(username, avatarColor) {
    const socket = io({ transports: ['websocket', 'polling'] });
    state.socket = socket;

    socket.on('connect', () => {
      socket.emit('user:join', { username, avatarColor }, (res) => {
        const joinBtn = $('join-btn');
        if (res.error) {
          joinBtn.disabled = false;
          joinBtn.querySelector('span').textContent = 'Join ChatSphere';
          $('auth-error').textContent = res.error;
          return;
        }
        state.me = res.user;
        state.rooms = res.rooms;
        showApp(res);
        NotificationService.request();
      });
    });

    socket.on('disconnect', () => {
      UI.showToast('Disconnected', 'Connection lost. Reconnecting…', '⚠️');
    });

    socket.on('reconnect', () => {
      UI.showToast('Reconnected', 'You are back online!', '✅');
    });

    socket.on('users:update', (users) => {
      state.users = users.filter(u => u.id !== state.me?.id);
      renderUserList();
      renderMembersPanel();
      if (state.me) {
        if (state.currentDm) {
          updateChatHeader('💌', `@${state.currentDm.username}`, `Private conversation`);
        } else {
          const room = state.rooms.find(r => r.id === state.currentRoom);
          updateChatHeader(room?.icon || '💬', room?.name || state.currentRoom, room?.description || '');
        }
      }
    });

    socket.on('room:updated', (room) => {
      const idx = state.rooms.findIndex(r => r.id === room.id);
      if (idx !== -1) state.rooms[idx] = room;
      renderRoomList();
    });

    socket.on('rooms:list', (roomsList) => {
      state.rooms = roomsList;
      renderRoomList();
    });

    socket.on('message:new', (msg) => {
      const isViewingRoom = !state.currentDm && msg.roomId === state.currentRoom;
      if (isViewingRoom) {
        appendMessage(msg);
        
        const container = $('messages-container');
        const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 200;
        if (isNearBottom) {
          scrollToBottom();
        } else {
          containerUnreadCount++;
          const badge = $('scroll-bottom-badge');
          badge.textContent = containerUnreadCount;
          badge.classList.remove('hidden');
        }
      } else {
        // Unread badge
        state.unread[msg.roomId] = (state.unread[msg.roomId] || 0) + 1;
        renderRoomList();
        if (msg.type !== 'system') {
          UI.showToast(msg.sender?.username || 'New message', msg.text || '📎 Media', '💬');
          NotificationService.send(msg.sender?.username || 'ChatSphere', msg.text || 'Sent media');
          playChirpSound();
        }
      }
    });

    socket.on('dm:new', (msg) => {
      const otherId = msg.sender.id === state.me.id ? msg.recipientId : msg.sender.id;
      if (state.currentDm && state.currentDm.id === otherId) {
        appendMessage(msg, null, otherId);
        
        const container = $('messages-container');
        const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 200;
        if (isNearBottom) {
          scrollToBottom();
        } else {
          containerUnreadCount++;
          const badge = $('scroll-bottom-badge');
          badge.textContent = containerUnreadCount;
          badge.classList.remove('hidden');
        }
      } else {
        state.unread[otherId] = (state.unread[otherId] || 0) + 1;
        renderUserList();
        if (msg.sender.id !== state.me.id) {
          UI.showToast(msg.sender.username, msg.text || '📎 Media', '💌');
          NotificationService.send(msg.sender.username, msg.text || 'Sent you media');
          playChirpSound();
        }
      }
    });

    socket.on('typing:start', ({ username, roomId, isDm }) => {
      if (username === state.me?.username) return;
      const key = isDm ? 'dm' : roomId;
      if (!state.typingUsers[key]) state.typingUsers[key] = new Set();
      state.typingUsers[key].add(username);
      renderTypingIndicator();
    });

    socket.on('typing:stop', ({ username, roomId, isDm }) => {
      const key = isDm ? 'dm' : roomId;
      if (state.typingUsers[key]) state.typingUsers[key].delete(username);
      renderTypingIndicator();
    });

    socket.on('reaction:updated', ({ messageId, reactions, roomId, dmKey }) => {
      updateReactions(messageId, reactions);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Show App after auth
  // ─────────────────────────────────────────────────────────────────────────
  function showApp({ user, rooms, history }) {
    $('auth-screen').classList.add('hidden');
    $('app').classList.remove('hidden');

    // Set profile
    $('my-username').textContent = user.username;
    $('my-avatar').style.background = user.avatarColor;
    $('my-avatar').textContent = UI.getInitial(user.username);

    renderRoomList();
    renderUserList();
    loadHistory(history, 'general', null);
    updateInputPlaceholder();

    setupChatControls();
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Sidebar Renders
  // ─────────────────────────────────────────────────────────────────────────
  function renderRoomList(filter = '') {
    const list = $('rooms-list');
    list.innerHTML = '';
    const filtered = state.rooms.filter(r =>
      r.name.toLowerCase().includes(filter.toLowerCase())
    );
    filtered.forEach(room => {
      const isActive = !state.currentDm && room.id === state.currentRoom;
      const el = UI.buildRoomItem(room, isActive, state.unread[room.id] || 0);
      el.addEventListener('click', () => switchToRoom(room.id));
      list.appendChild(el);
    });
    $('rooms-count').textContent = filtered.length;
  }

  function renderUserList(filter = '') {
    const list = $('users-list');
    list.innerHTML = '';
    const filtered = state.users.filter(u =>
      u.username.toLowerCase().includes(filter.toLowerCase())
    );
    filtered.forEach(user => {
      const isActive = state.currentDm?.id === user.id;
      const el = UI.buildUserItem(user, isActive, state.unread[user.id] || 0);
      el.addEventListener('click', () => switchToDm(user));
      list.appendChild(el);
    });
    $('users-count').textContent = filtered.length;
  }

  function renderMembersPanel() {
    const list = $('members-panel-list');
    list.innerHTML = '';
    const membersInRoom = state.users.filter(u =>
      state.currentRoom && u.currentRoom === state.currentRoom
    );
    // Add self
    [state.me, ...membersInRoom].filter(Boolean).forEach(user => {
      const el = document.createElement('div');
      el.className = 'member-item';
      el.innerHTML = `
        <div class="member-avatar" style="background:${user.avatarColor};">
          ${UI.getInitial(user.username)}
          <span class="status-dot ${user.status || 'online'}"></span>
        </div>
        <span class="member-name">${UI.escapeHtml(user.username)}${user.id === state.me?.id ? ' (you)' : ''}</span>
      `;
      if (user.id !== state.me?.id) {
        el.onclick = () => switchToDm(user);
      }
      list.appendChild(el);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Switch Room / DM
  // ─────────────────────────────────────────────────────────────────────────
  function switchToRoom(roomId) {
    if (!state.currentDm && state.currentRoom === roomId) return;
    state.currentDm = null;
    state.currentRoom = roomId;
    state.unread[roomId] = 0;

    removeDmBanner();

    // Close mobile drawers
    const sidebar = document.querySelector('.sidebar');
    const membersPanel = document.querySelector('.members-panel');
    if (sidebar) sidebar.classList.remove('open');
    if (membersPanel) membersPanel.classList.remove('open');
    $('sidebar-backdrop').classList.add('hidden');

    // Reset floating unreads
    containerUnreadCount = 0;
    $('scroll-bottom-btn').classList.add('hidden');
    $('scroll-bottom-badge').classList.add('hidden');
    $('scroll-bottom-badge').textContent = '0';

    state.socket.emit('room:join', { roomId }, (res) => {
      if (!res.success) return;
      loadHistory(res.history, roomId, null);
      const room = res.room || state.rooms.find(r => r.id === roomId);
      updateChatHeader(room?.icon || '💬', room?.name || roomId, room?.description || '');
      updateInputPlaceholder();
    });

    renderRoomList();
    renderUserList();
    renderMembersPanel();
  }

  function switchToDm(user) {
    if (state.currentDm?.id === user.id) return;
    state.currentDm = user;
    state.unread[user.id] = 0;

    // Close mobile drawers
    const sidebar = document.querySelector('.sidebar');
    const membersPanel = document.querySelector('.members-panel');
    if (sidebar) sidebar.classList.remove('open');
    if (membersPanel) membersPanel.classList.remove('open');
    $('sidebar-backdrop').classList.add('hidden');

    // Reset floating unreads
    containerUnreadCount = 0;
    $('scroll-bottom-btn').classList.add('hidden');
    $('scroll-bottom-badge').classList.add('hidden');
    $('scroll-bottom-badge').textContent = '0';

    updateChatHeader('💌', `@${user.username}`, `Private conversation`);
    updateInputPlaceholder();
    renderDmBanner(user);

    state.socket.emit('dm:history', { toUserId: user.id }, (res) => {
      loadHistory(res.history || [], null, user.id);
    });

    renderUserList();
    renderRoomList();
  }

  function updateChatHeader(icon, name, desc) {
    $('chat-icon').textContent = icon;
    $('chat-name').textContent = name;
    
    let displayDesc = desc;
    if (!state.currentDm) {
      const count = state.users.filter(u => u.currentRoom === state.currentRoom).length + 1; // +1 for self
      displayDesc = `${desc} · ${count} online`;
    } else {
      const presenceUser = state.users.find(u => u.id === state.currentDm.id);
      const statusText = presenceUser ? (presenceUser.status || 'online') : 'offline';
      displayDesc = `Private message · Status: ${statusText.charAt(0).toUpperCase() + statusText.slice(1)}`;
    }
    
    $('chat-desc').textContent = displayDesc;
    $('welcome-icon').textContent = icon;
    $('welcome-title').textContent = `Welcome to ${name}!`;
    $('welcome-desc').textContent = displayDesc || 'Start the conversation.';
  }

  function updateInputPlaceholder() {
    const input = $('message-input');
    if (state.currentDm) {
      input.placeholder = `Message @${state.currentDm.username}…`;
    } else {
      const room = state.rooms.find(r => r.id === state.currentRoom);
      input.placeholder = `Message ${room?.name || '#' + state.currentRoom}…`;
    }
  }

  function renderDmBanner(user) {
    removeDmBanner();
    const banner = document.createElement('div');
    banner.className = 'dm-banner';
    banner.id = 'dm-banner';
    banner.innerHTML = `💌 Private message with <strong>${UI.escapeHtml(user.username)}</strong> <button id="dm-back-btn">Back to room</button>`;
    const main = document.querySelector('.chat-main');
    const header = $('chat-header');
    header.after(banner);
    $('dm-back-btn').addEventListener('click', () => switchToRoom(state.currentRoom));
  }

  function removeDmBanner() {
    const b = $('dm-banner');
    if (b) b.remove();
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Message Rendering
  // ─────────────────────────────────────────────────────────────────────────
  function loadHistory(history, roomId, dmUserId) {
    const list = $('messages-list');
    list.innerHTML = '';

    // Re-add welcome banner
    const wb = document.createElement('div');
    wb.className = 'welcome-banner';
    wb.id = 'welcome-banner';
    const currentIcon = $('chat-icon').textContent;
    const currentName = $('chat-name').textContent;
    const currentDesc = $('chat-desc').textContent;
    wb.innerHTML = `<div class="welcome-icon">${currentIcon}</div><h2>Welcome to ${currentName}!</h2><p>${currentDesc}</p>`;
    list.appendChild(wb);

    // Date grouping
    let lastDate = null;
    let prevMsg = null;

    history.forEach(msg => {
      const msgDate = UI.formatDate(msg.timestamp);
      if (msgDate !== lastDate) {
        const divider = document.createElement('div');
        divider.className = 'date-divider';
        divider.textContent = msgDate;
        list.appendChild(divider);
        lastDate = msgDate;
        prevMsg = null; // reset consecutive after date break
      }
      const el = UI.buildMessageEl(msg, state.me?.username, prevMsg, roomId, dmUserId ? getDmKey(state.me.id, dmUserId) : null);
      attachMessageEvents(el, msg, roomId, dmUserId);
      list.appendChild(el);
      prevMsg = msg;
    });

    scrollToBottom(true);
  }

  function appendMessage(msg, prevMsg, dmUserId) {
    const list = $('messages-list');
    const allMsgs = list.querySelectorAll('.message, .message-system');
    const lastEl = allMsgs[allMsgs.length - 1];
    const lastMsgId = lastEl?.dataset.msgId;

    // Get previous msg from DOM context
    const prev = lastMsgId ? findMsgInHistory(lastMsgId) : null;

    // Date divider
    const msgDate = UI.formatDate(msg.timestamp);
    const lastDividers = list.querySelectorAll('.date-divider');
    const lastDividerText = lastDividers.length > 0 ? lastDividers[lastDividers.length - 1].textContent : null;
    if (msgDate !== lastDividerText) {
      const divider = document.createElement('div');
      divider.className = 'date-divider';
      divider.textContent = msgDate;
      list.appendChild(divider);
    }

    const roomId = state.currentDm ? null : state.currentRoom;
    const dmKey = state.currentDm ? getDmKey(state.me.id, state.currentDm.id) : null;
    const el = UI.buildMessageEl(msg, state.me?.username, prev, roomId, dmKey);
    attachMessageEvents(el, msg, roomId, dmUserId);
    list.appendChild(el);
  }

  function findMsgInHistory(msgId) {
    const el = document.querySelector(`[data-msg-id="${msgId}"]`);
    if (!el || el.classList.contains('message-system')) return null;
    const unameEl = el.querySelector('.message-username');
    return {
      type: 'text',
      sender: {
        id: el.dataset.senderId,
        username: unameEl ? unameEl.textContent : '',
        avatarColor: unameEl ? unameEl.style.color : ''
      },
      timestamp: parseInt(el.dataset.timestamp, 10)
    };
  }

  function getDmKey(id1, id2) {
    return [id1, id2].sort().join('::');
  }

  function attachMessageEvents(el, msg, roomId, dmUserId) {
    // Image click → lightbox
    const img = el.querySelector('img');
    if (img) {
      img.addEventListener('click', () => UI.openLightbox(img.src));
    }

    // Avatar / username → DM
    const av = el.querySelector('.message-avatar');
    const uname = el.querySelector('.message-username');
    const openDm = () => {
      if (msg.sender && msg.sender.id !== state.me?.id) {
        const user = state.users.find(u => u.id === msg.sender.id);
        if (user) switchToDm(user);
      }
    };
    if (av) av.addEventListener('click', openDm);
    if (uname) uname.addEventListener('click', openDm);

    // Reaction button
    const reactBtn = el.querySelector('.react-btn');
    if (reactBtn) {
      reactBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showReactionPopup(e.currentTarget, msg.id, roomId, dmUserId);
      });
    }

    // Copy message text button
    const copyBtn = el.querySelector('.copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(msg.text).then(() => {
          UI.showToast('Copied', 'Message copied to clipboard', '📋', 2000);
        }).catch(err => {
          console.error('Copy failed', err);
        });
      });
    }

    // Existing reaction chips
    el.addEventListener('click', e => {
      const chip = e.target.closest('.reaction-chip');
      if (!chip) return;
      e.stopPropagation();
      sendReaction(chip.dataset.emoji, chip.dataset.msgId, roomId, dmUserId);
    });
  }

  function updateReactions(messageId, reactions) {
    // Find message element
    const el = document.querySelector(`[data-msg-id="${messageId}"] .message-reactions,
      .message[data-msg-id="${messageId}"] .message-reactions`);
    // Try querying from list
    const msgEls = document.querySelectorAll('.message, .message-system');
    let found = null;
    for (const m of msgEls) {
      if (m.dataset.msgId === messageId) { found = m; break; }
    }
    if (!found) return;

    const reactionDiv = found.querySelector('.message-reactions');
    if (!reactionDiv) return;

    const roomId = state.currentDm ? null : state.currentRoom;
    const dmKey = state.currentDm ? getDmKey(state.me.id, state.currentDm.id) : null;
    const newDiv = UI.renderReactions(reactions, messageId, state.me?.username, roomId, dmKey);
    reactionDiv.replaceWith(newDiv);

    // Re-attach click
    newDiv.addEventListener('click', e => {
      const chip = e.target.closest('.reaction-chip');
      if (!chip) return;
      sendReaction(chip.dataset.emoji, chip.dataset.msgId, roomId, state.currentDm?.id);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Chat Controls
  // ─────────────────────────────────────────────────────────────────────────
  function setupChatControls() {
    const msgInput = $('message-input');
    const sendBtn = $('send-btn');
    const searchInput = $('search-input');
    const membersBtn = $('members-btn');
    const closeMembersBtn = $('close-members-btn');
    const statusBtn = $('status-btn');
    const statusDropdown = $('status-dropdown');
    const logoutBtn = $('logout-btn');
    const emojiBtn = $('emoji-btn');
    const emojiPicker = $('emoji-picker');
    const attachBtn = $('attach-btn');
    const fileInput = $('file-input');
    const filePreviewRemove = $('file-preview-remove');

    // Send message
    function sendMessage() {
      const text = msgInput.value.trim();
      if (!text && !state.pendingFile) return;

      const payload = {
        text,
        fileData: state.pendingFile || null,
        fileName: state.pendingFileMeta?.name || null,
        fileSize: state.pendingFileMeta?.size || null,
      };

      if (state.currentDm) {
        state.socket.emit('dm:send', { toUserId: state.currentDm.id, ...payload });
      } else {
        state.socket.emit('message:send', { roomId: state.currentRoom, ...payload });
      }

      msgInput.value = '';
      state.pendingFile = null;
      state.pendingFileMeta = null;
      $('file-preview').style.display = 'none';
      stopTyping();
    }

    sendBtn.addEventListener('click', sendMessage);
    msgInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });

    // Typing indicator
    let typingTimeout;
    let isTyping = false;

    function startTyping() {
      if (isTyping) return;
      isTyping = true;
      if (state.currentDm) {
        state.socket.emit('typing:start', { toUserId: state.currentDm.id });
      } else {
        state.socket.emit('typing:start', { roomId: state.currentRoom });
      }
    }

    function stopTyping() {
      if (!isTyping) return;
      isTyping = false;
      if (state.currentDm) {
        state.socket.emit('typing:stop', { toUserId: state.currentDm.id });
      } else {
        state.socket.emit('typing:stop', { roomId: state.currentRoom });
      }
    }

    msgInput.addEventListener('input', () => {
      startTyping();
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(stopTyping, 2000);
    });

    // Search
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim();
      renderRoomList(q);
      renderUserList(q);
    });

    // Members panel
    membersBtn.addEventListener('click', () => {
      state.membersPanelOpen = !state.membersPanelOpen;
      const panel = $('members-panel');
      const app = $('app');
      if (state.membersPanelOpen) {
        panel.classList.remove('hidden');
        app.classList.add('panel-open');
        renderMembersPanel();
      } else {
        panel.classList.add('hidden');
        app.classList.remove('panel-open');
      }
    });
    closeMembersBtn.addEventListener('click', () => {
      state.membersPanelOpen = false;
      $('members-panel').classList.add('hidden');
      $('app').classList.remove('panel-open');
    });

    // Status
    statusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = statusBtn.getBoundingClientRect();
      statusDropdown.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
      statusDropdown.style.left = rect.left + 'px';
      statusDropdown.classList.toggle('hidden');
    });

    statusDropdown.querySelectorAll('.status-option').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.status;
        state.socket.emit('status:update', { status: s });
        state.me.status = s;
        $('status-indicator').className = `status-dot ${s}`;
        $('my-status').textContent = `● ${s.charAt(0).toUpperCase()+s.slice(1)}`;
        $('my-status').style.color = s === 'online' ? 'var(--status-online)' : s === 'away' ? 'var(--status-away)' : 'var(--status-busy)';
        statusDropdown.classList.add('hidden');
      });
    });

    // Logout
    logoutBtn.addEventListener('click', () => {
      state.socket.disconnect();
      location.reload();
    });

    // Emoji Picker
    emojiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'block' : 'none';
    });

    // File attach
    attachBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;

      const maxSize = 10 * 1024 * 1024; // 10MB
      if (file.size > maxSize) {
        UI.showToast('File too large', 'Max file size is 10MB', '⚠️');
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        state.pendingFile = e.target.result;
        state.pendingFileMeta = {
          name: file.name,
          size: formatFileSize(file.size),
          type: file.type,
        };

        const preview = $('file-preview');
        const thumb = $('file-preview-thumb');
        thumb.innerHTML = '';

        if (file.type.startsWith('image/')) {
          const img = document.createElement('img');
          img.src = e.target.result;
          thumb.appendChild(img);
        } else if (file.type.startsWith('video/')) {
          thumb.innerHTML = `<span class="preview-icon">🎬</span>`;
        } else if (file.type.startsWith('audio/')) {
          thumb.innerHTML = `<span class="preview-icon">🎵</span>`;
        } else {
          thumb.innerHTML = `<span class="preview-icon">${UI.getFileIcon ? UI.getFileIcon(file.name) : '📎'}</span>`;
        }

        $('file-preview-name').textContent = file.name;
        $('file-preview-size').textContent = formatFileSize(file.size);
        preview.style.display = 'flex';
      };
      reader.readAsDataURL(file);
      fileInput.value = '';
    });

    filePreviewRemove.addEventListener('click', () => {
      state.pendingFile = null;
      state.pendingFileMeta = null;
      $('file-preview').style.display = 'none';
    });

    // Scroll floating button behavior
    $('scroll-bottom-btn').addEventListener('click', () => {
      scrollToBottom();
      containerUnreadCount = 0;
      $('scroll-bottom-btn').classList.add('hidden');
      $('scroll-bottom-badge').classList.add('hidden');
      $('scroll-bottom-badge').textContent = '0';
    });

    const messagesContainer = $('messages-container');
    messagesContainer.addEventListener('scroll', () => {
      const threshold = 150;
      const isNearBottom = messagesContainer.scrollHeight - messagesContainer.scrollTop - messagesContainer.clientHeight < threshold;
      const scrollBtn = $('scroll-bottom-btn');
      if (isNearBottom) {
        scrollBtn.classList.add('hidden');
        containerUnreadCount = 0;
        $('scroll-bottom-badge').classList.add('hidden');
        $('scroll-bottom-badge').textContent = '0';
      } else {
        scrollBtn.classList.remove('hidden');
      }
    });

    // Mobile navigation buttons
    $('mobile-menu-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const sidebar = document.querySelector('.sidebar');
      sidebar.classList.toggle('open');
      const backdrop = $('sidebar-backdrop');
      if (sidebar.classList.contains('open')) {
        backdrop.classList.remove('hidden');
      } else {
        backdrop.classList.add('hidden');
      }
    });

    $('sidebar-backdrop').addEventListener('click', () => {
      const sidebar = document.querySelector('.sidebar');
      const membersPanel = document.querySelector('.members-panel');
      if (sidebar) sidebar.classList.remove('open');
      if (membersPanel) membersPanel.classList.remove('open');
      $('sidebar-backdrop').classList.add('hidden');
      state.membersPanelOpen = false;
    });

    // Overrides on Members toggle
    membersBtn.addEventListener('click', () => {
      state.membersPanelOpen = !state.membersPanelOpen;
      const panel = $('members-panel');
      const app = $('app');
      if (state.membersPanelOpen) {
        panel.classList.remove('hidden');
        panel.classList.add('open');
        app.classList.add('panel-open');
        renderMembersPanel();
        if (window.innerWidth <= 768) {
          $('sidebar-backdrop').classList.remove('hidden');
        }
      } else {
        panel.classList.add('hidden');
        panel.classList.remove('open');
        app.classList.remove('panel-open');
        $('sidebar-backdrop').classList.add('hidden');
      }
    });

    closeMembersBtn.addEventListener('click', () => {
      state.membersPanelOpen = false;
      $('members-panel').classList.add('hidden');
      $('members-panel').classList.remove('open');
      $('app').classList.remove('panel-open');
      $('sidebar-backdrop').classList.add('hidden');
    });

    // Room modal creations
    $('create-room-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      $('room-modal').classList.remove('hidden');
      $('room-name-input').focus();
      $('room-name-error').textContent = '';
    });

    $('room-modal-close').addEventListener('click', () => {
      $('room-modal').classList.add('hidden');
    });

    $('room-modal').addEventListener('click', (e) => {
      if (e.target === $('room-modal')) {
        $('room-modal').classList.add('hidden');
      }
    });

    const roomEmojiOpts = $('room-emoji-selections');
    let selectedRoomEmoji = '💬';
    roomEmojiOpts.addEventListener('click', (e) => {
      const btn = e.target.closest('.room-emoji-opt');
      if (!btn) return;
      roomEmojiOpts.querySelectorAll('.room-emoji-opt').forEach(opt => opt.classList.remove('active'));
      btn.classList.add('active');
      selectedRoomEmoji = btn.dataset.emoji;
    });

    $('room-create-submit').addEventListener('click', () => {
      const name = $('room-name-input').value.trim();
      const desc = $('room-desc-input').value.trim();
      const errorSpan = $('room-name-error');
      errorSpan.textContent = '';

      if (!name) {
        errorSpan.textContent = 'Room name is required.';
        return;
      }

      state.socket.emit('room:create', { name, icon: selectedRoomEmoji, description: desc }, (res) => {
        if (res.error) {
          errorSpan.textContent = res.error;
          return;
        }

        $('room-modal').classList.add('hidden');
        $('room-name-input').value = '';
        $('room-desc-input').value = '';
        switchToRoom(res.roomId);
      });
    });

    // Close overlays on outside click
    document.addEventListener('click', (e) => {
      if (!emojiBtn.contains(e.target) && !emojiPicker.contains(e.target)) {
        emojiPicker.style.display = 'none';
      }
      if (!statusBtn.contains(e.target) && !statusDropdown.contains(e.target)) {
        statusDropdown.classList.add('hidden');
      }
      const popup = $('reaction-popup');
      if (popup && !popup.contains(e.target) && !e.target.classList.contains('react-btn')) {
        popup.classList.add('hidden');
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Emoji Picker Setup
  // ─────────────────────────────────────────────────────────────────────────
  function setupEmojiPicker() {
    const grid = $('emoji-grid');
    const searchInput = $('emoji-search');

    function renderEmojis(filter = '') {
      grid.innerHTML = '';
      const filtered = EMOJIS.filter(e => !filter || e.includes(filter));
      filtered.forEach(emoji => {
        const btn = document.createElement('button');
        btn.className = 'emoji-btn';
        btn.textContent = emoji;
        btn.addEventListener('click', () => {
          const input = $('message-input');
          const pos = input.selectionStart;
          const before = input.value.substring(0, pos);
          const after = input.value.substring(pos);
          input.value = before + emoji + after;
          input.focus();
          input.setSelectionRange(pos + emoji.length, pos + emoji.length);
          $('emoji-picker').style.display = 'none';
        });
        grid.appendChild(btn);
      });
    }

    renderEmojis();
    searchInput.addEventListener('input', () => renderEmojis(searchInput.value));
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Reaction Popup
  // ─────────────────────────────────────────────────────────────────────────
  function showReactionPopup(btn, msgId, roomId, dmUserId) {
    const popup = $('reaction-popup');
    const popupEmojis = $('reaction-popup-emojis');
    popupEmojis.innerHTML = '';

    QUICK_REACTIONS.forEach(emoji => {
      const el = document.createElement('button');
      el.className = 'quick-emoji-btn';
      el.textContent = emoji;
      el.addEventListener('click', () => {
        sendReaction(emoji, msgId, roomId, dmUserId);
        popup.classList.add('hidden');
      });
      popupEmojis.appendChild(el);
    });

    const rect = btn.getBoundingClientRect();
    popup.style.top = (rect.top - 56) + 'px';
    popup.style.left = rect.left + 'px';
    popup.classList.remove('hidden');
  }

  function sendReaction(emoji, messageId, roomId, dmUserId) {
    const dmKey = dmUserId ? getDmKey(state.me.id, dmUserId) : null;
    state.socket.emit('reaction:add', { messageId, emoji, roomId, dmKey });
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Typing Indicator
  // ─────────────────────────────────────────────────────────────────────────
  function renderTypingIndicator() {
    const bar = $('typing-bar');
    const key = state.currentDm ? 'dm' : state.currentRoom;
    const typingSet = state.typingUsers[key];
    const names = typingSet ? Array.from(typingSet) : [];

    if (names.length === 0) {
      bar.innerHTML = '';
      return;
    }

    const who = names.length === 1 ? names[0] :
                names.length === 2 ? `${names[0]} and ${names[1]}` :
                `${names[0]} and ${names.length - 1} others`;
    const verb = names.length === 1 ? 'is' : 'are';

    bar.innerHTML = `
      <div class="typing-dots"><span></span><span></span><span></span></div>
      <span>${UI.escapeHtml(who)} ${verb} typing…</span>
    `;
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  Scroll to Bottom
  // ─────────────────────────────────────────────────────────────────────────
  function scrollToBottom(instant = false) {
    const container = $('messages-container');
    if (instant) {
      container.scrollTop = container.scrollHeight;
    } else {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }

  return { init };
})();

// Bootstrap
document.addEventListener('DOMContentLoaded', App.init);
