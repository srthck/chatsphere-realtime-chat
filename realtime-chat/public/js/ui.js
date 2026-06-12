// ─── UI Helpers ───────────────────────────────────────────────────────────────

const UI = (() => {

  // ── Avatar initial ─────────────────────────────────────────────────────────
  function getInitial(username) {
    return username ? username.charAt(0).toUpperCase() : '?';
  }

  // ── Format timestamp ───────────────────────────────────────────────────────
  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  }

  // ── Render avatar element ──────────────────────────────────────────────────
  function avatar(username, color, size = 36) {
    const el = document.createElement('div');
    el.className = 'message-avatar';
    el.style.cssText = `background:${color};width:${size}px;height:${size}px;font-size:${Math.floor(size*0.38)}px;`;
    el.textContent = getInitial(username);
    return el;
  }

  // ── Render reactions ───────────────────────────────────────────────────────
  function renderReactions(reactions, messageId, currentUsername, roomId, dmKey) {
    const div = document.createElement('div');
    div.className = 'message-reactions';
    div.dataset.msgId = messageId;

    for (const [emoji, users] of Object.entries(reactions)) {
      if (!users || users.length === 0) continue;
      const chip = document.createElement('button');
      chip.className = 'reaction-chip' + (users.includes(currentUsername) ? ' mine' : '');
      chip.title = users.join(', ');
      chip.dataset.emoji = emoji;
      chip.dataset.msgId = messageId;
      chip.innerHTML = `<span>${emoji}</span><span class="reaction-count">${users.length}</span>`;
      div.appendChild(chip);
    }
    return div;
  }

  // ── Build a single message element ─────────────────────────────────────────
  function buildMessageEl(msg, currentUsername, prevMsg, roomId, dmKey) {
    if (msg.type === 'system') {
      const el = document.createElement('div');
      el.className = 'message-system';
      el.dataset.msgId = msg.id;
      el.innerHTML = `<span>${escapeHtml(msg.text)}</span>`;
      return el;
    }

    const isConsecutive = prevMsg &&
      prevMsg.type !== 'system' &&
      prevMsg.sender?.id === msg.sender?.id &&
      (msg.timestamp - prevMsg.timestamp) < 5 * 60 * 1000; // 5 min gap

    const el = document.createElement('div');
    el.className = 'message' + (isConsecutive ? ' consecutive' : '');
    el.dataset.msgId = msg.id;
    if (msg.sender) {
      el.dataset.senderId = msg.sender.id;
      el.dataset.timestamp = msg.timestamp;
    }

    // Avatar
    const av = avatar(msg.sender.username, msg.sender.avatarColor);
    av.title = msg.sender.username;
    el.appendChild(av);

    // Body
    const body = document.createElement('div');
    body.className = 'message-body';

    // Meta
    if (!isConsecutive) {
      const meta = document.createElement('div');
      meta.className = 'message-meta';
      const uname = document.createElement('span');
      uname.className = 'message-username';
      uname.style.color = msg.sender.avatarColor;
      uname.textContent = msg.sender.username;
      const time = document.createElement('span');
      time.className = 'message-time';
      time.textContent = formatTime(msg.timestamp);
      meta.appendChild(uname);
      meta.appendChild(time);
      body.appendChild(meta);
    }

    // Content
    if (msg.type === 'file' && msg.fileData) {
      const fileDiv = document.createElement('div');
      fileDiv.className = 'message-file';

      const mimeType = msg.fileData.split(';')[0].replace('data:', '');
      const isImage = mimeType.startsWith('image/');
      const isVideo = mimeType.startsWith('video/');
      const isAudio = mimeType.startsWith('audio/');

      if (isImage) {
        // ── Image ─────────────────────────────────────────────
        const img = document.createElement('img');
        img.src = msg.fileData;
        img.alt = msg.fileName || 'shared image';
        img.loading = 'lazy';
        fileDiv.appendChild(img);

      } else if (isVideo) {
        // ── Video ─────────────────────────────────────────────
        const video = document.createElement('video');
        video.src = msg.fileData;
        video.controls = true;
        video.preload = 'metadata';
        fileDiv.appendChild(video);

      } else if (isAudio) {
        // ── Audio ─────────────────────────────────────────────
        const audioLabel = document.createElement('div');
        audioLabel.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:6px;';
        audioLabel.innerHTML = `<span style="font-size:20px;">🎵</span><span style="font-size:13px;color:var(--text-secondary);">${escapeHtml(msg.fileName || 'Audio file')}</span>`;
        fileDiv.appendChild(audioLabel);
        const audio = document.createElement('audio');
        audio.src = msg.fileData;
        audio.controls = true;
        audio.preload = 'metadata';
        fileDiv.appendChild(audio);

      } else {
        // ── Document / Other ──────────────────────────────────
        const a = document.createElement('a');
        a.className = 'file-doc-card';
        a.href = msg.fileData;
        a.download = msg.fileName || 'file';
        a.innerHTML = `
          <span class="file-doc-icon">${getFileIcon(msg.fileName || '')}</span>
          <div class="file-doc-info">
            <div class="file-doc-name">${escapeHtml(msg.fileName || 'Unknown file')}</div>
            <div class="file-doc-meta">${escapeHtml(msg.fileSize || '')} · Click to download</div>
          </div>
          <span class="file-doc-dl">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
            </svg>
          </span>
        `;
        fileDiv.appendChild(a);
      }

      if (msg.text) {
        const textP = document.createElement('div');
        textP.className = 'message-text';
        textP.style.marginTop = '4px';
        textP.textContent = msg.text;
        fileDiv.appendChild(textP);
      }
      body.appendChild(fileDiv);
    } else {
      const textEl = document.createElement('div');
      textEl.className = 'message-text';
      textEl.innerHTML = formatMessageText(msg.text);
      body.appendChild(textEl);
    }

    // Reactions
    if (msg.reactions && Object.keys(msg.reactions).length > 0) {
      body.appendChild(renderReactions(msg.reactions, msg.id, currentUsername, roomId, dmKey));
    } else {
      const emptyReactions = document.createElement('div');
      emptyReactions.className = 'message-reactions';
      emptyReactions.dataset.msgId = msg.id;
      body.appendChild(emptyReactions);
    }

    el.appendChild(body);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'message-actions';
    const hasText = msg.text && msg.type !== 'system';
    actions.innerHTML = `
      <button class="msg-action-btn react-btn" data-msg-id="${msg.id}" title="React">😊</button>
      ${hasText ? `<button class="msg-action-btn copy-btn" data-msg-id="${msg.id}" title="Copy text">📋</button>` : ''}
    `;
    el.appendChild(actions);

    return el;
  }

  // ── File type icon helper ──────────────────────────────────────────────────
  function getFileIcon(fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const icons = {
      pdf: '📄', doc: '📝', docx: '📝', txt: '📃',
      xls: '📊', xlsx: '📊', csv: '📊',
      ppt: '📋', pptx: '📋',
      zip: '🗜️', rar: '🗜️', '7z': '🗜️',
      mp4: '🎬', mov: '🎬', avi: '🎬', mkv: '🎬',
      mp3: '🎵', wav: '🎵', ogg: '🎵', m4a: '🎵',
      jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', webp: '🖼️',
    };
    return icons[ext] || '📎';
  }

  // ── Escape HTML ────────────────────────────────────────────────────────────
  function escapeHtml(text) {
    return (text || '')
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  // ── Format message text (links, emojis) ───────────────────────────────────
  function formatMessageText(text) {
    if (!text) return '';
    let safe = escapeHtml(text);
    // URLs
    safe = safe.replace(
      /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g,
      '<a href="$1" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:underline;">$1</a>'
    );
    return safe;
  }

  // ── Toast Notification ─────────────────────────────────────────────────────
  function showToast(title, msg, icon = '💬', duration = 4000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <div class="toast-body">
        <div class="toast-title">${escapeHtml(title)}</div>
        <div class="toast-msg">${escapeHtml(msg)}</div>
      </div>
    `;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // ── Render Room List Item ──────────────────────────────────────────────────
  function buildRoomItem(room, isActive, unread = 0) {
    const el = document.createElement('div');
    el.className = 'room-item' + (isActive ? ' active' : '');
    el.dataset.roomId = room.id;
    el.innerHTML = `
      <span class="room-icon">${room.icon}</span>
      <span class="room-name">${escapeHtml(room.name)}</span>
      ${unread > 0 ? `<span class="room-badge badge-pulse">${unread}</span>` : ''}
    `;
    return el;
  }

  // ── Render User List Item ──────────────────────────────────────────────────
  function buildUserItem(user, isActive, unread = 0) {
    const el = document.createElement('div');
    el.className = 'user-item' + (isActive ? ' active' : '');
    el.dataset.userId = user.id;
    el.innerHTML = `
      <div class="user-item-avatar" style="background:${user.avatarColor};">
        ${getInitial(user.username)}
        <span class="status-dot ${user.status || 'offline'}"></span>
      </div>
      <span class="user-item-name">${escapeHtml(user.username)}</span>
      ${unread > 0 ? `<span class="user-item-unread badge-pulse">${unread}</span>` : ''}
    `;
    return el;
  }

  // ── Lightbox for images ────────────────────────────────────────────────────
  function openLightbox(src) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<img src="${src}" alt="image" />`;
    lb.onclick = () => lb.remove();
    document.body.appendChild(lb);
  }

  return {
    getInitial, formatTime, formatDate, avatar,
    buildMessageEl, renderReactions, showToast,
    buildRoomItem, buildUserItem, openLightbox,
    escapeHtml, formatMessageText
  };
})();
