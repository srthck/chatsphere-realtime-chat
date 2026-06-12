<div align="center">

# ⚡ ChatSphere

### Building Real-Time Systems Beyond CRUD

A real-time communication platform engineered with Socket.IO, event-driven architecture, live presence synchronization, private messaging, dynamic rooms, reactions, notifications, and file sharing.

<p>

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-black?style=for-the-badge&logo=socket.io)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

</p>

</div>

---

## Most projects store data.

ChatSphere synchronizes human interaction in real time.

While a typical web application waits for requests and returns responses, ChatSphere maintains continuous bidirectional communication between connected users.

The challenge wasn't displaying messages.

The challenge was building a system capable of:

- Tracking live user presence
- Synchronizing multiple rooms
- Managing direct conversations
- Broadcasting events efficiently
- Handling typing states
- Updating every connected client instantly

without refreshing the page.

---

## Why I Built This

I wanted to understand what happens behind products like:

- Discord
- Slack
- Microsoft Teams

The UI looks simple.

The engineering isn't.

Real-time systems introduce an entirely different set of challenges compared to traditional applications:

- Event synchronization
- Connection lifecycle management
- Presence tracking
- Message routing
- State consistency
- Network scalability

ChatSphere was built to explore those problems.

---

# Live Experience

### Join a Workspace

![Join Screen](./screenshots/join-screen.png)

### Real-Time Conversations

![Chat Interface](./screenshots/chat-interface.png)

### Dynamic Room Architecture

![Rooms](./screenshots/rooms.png)

---

# Core Capabilities

## Real-Time Messaging Engine

- Instant message delivery
- Multi-room architecture
- Room-based event broadcasting
- Live message synchronization

## Presence System

- Online status
- Away status
- Busy status
- Member tracking
- Room occupancy updates

## Private Communication Layer

- Direct messaging
- User-to-user routing
- Dedicated conversation channels

## Interaction Layer

- Typing indicators
- Message reactions
- Audio notifications
- Browser notifications
- Unread counters

## File Exchange

- Images
- Videos
- Audio
- Documents

---

# Architecture

```text
                        Connected Users
                                │
                                ▼
                     Socket.IO Event Layer
                                │
            ┌───────────────────┼───────────────────┐
            ▼                   ▼                   ▼

      Presence Engine     Messaging Engine     Room Engine

            ▼                   ▼                   ▼

                Real-Time Synchronization Layer

                                ▼

                       Node.js + Express
```

---

# Engineering Concepts Demonstrated

### Event-Driven Architecture

Instead of REST-based communication:

```javascript
POST /message
```

the application operates through events:

```javascript
user:join
message:send
room:create
typing:start
typing:stop
reaction:add
dm:send
```

---

### State Synchronization

Keeping dozens of clients synchronized simultaneously.

When one user performs an action:

```text
Send Message
        ↓
Server Processes Event
        ↓
Broadcast Update
        ↓
Every Connected Client Updates
```

---

### Presence Tracking

Tracking who is:

- Connected
- Available
- Away
- Busy

and synchronizing those updates across all active users.

---

### Room-Based Broadcasting

Messages are routed only to relevant participants.

```javascript
io.to(roomId).emit(...)
```

This reduces unnecessary network traffic and mirrors patterns used by modern communication platforms.

---

# What This Project Taught Me

Building ChatSphere completely changed how I think about software.

CRUD applications taught me how to store data.

Real-time systems taught me how to move information.

And those are very different problems.

---

# Current Limitations

This project intentionally uses in-memory storage to focus on real-time communication mechanics.

Current limitations:

- No database persistence
- No JWT authentication
- No Redis adapter
- Single-server deployment

---

# Production Evolution

If this platform were scaled toward production:

```text
Current
↓
Socket.IO + Memory

Next
↓
JWT Authentication
↓
MongoDB Persistence
↓
Redis Pub/Sub
↓
Horizontal Scaling
↓
Cloud File Storage
```

---

# Tech Stack

Frontend

- HTML5
- CSS3
- Vanilla JavaScript

Backend

- Node.js
- Express.js
- Socket.IO

Browser APIs

- Notification API
- FileReader API
- Web Audio API

---

# Final Thought

Most developers build features.

The interesting challenge begins when those features need to stay synchronized across hundreds of users in real time.

That challenge is what inspired ChatSphere.