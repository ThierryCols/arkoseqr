// Minimal raw-DDP client over Meteor's /websocket endpoint.
// DDP is plain JSON frames over a websocket (the /websocket endpoint is NOT
// SockJS-wrapped, unlike /sockjs). We only need: connect, login, method call.
import WebSocket from 'ws';

export function connectDDP(url, { timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map(); // method id -> {resolve, reject}
    let nextId = 1;
    const timer = setTimeout(() => reject(new Error('DDP connect timeout')), timeout);

    ws.on('open', () => {
      ws.send(JSON.stringify({ msg: 'connect', version: '1', support: ['1', 'pre2', 'pre1'] }));
    });

    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.msg === 'connected') {
        clearTimeout(timer);
        resolve(api);
      } else if (m.msg === 'ping') {
        ws.send(JSON.stringify({ msg: 'pong', id: m.id }));
      } else if (m.msg === 'result') {
        const p = pending.get(m.id);
        if (p) {
          pending.delete(m.id);
          if (m.error) p.reject(Object.assign(new Error(m.error.reason || m.error.message || 'DDP error'), { ddp: m.error }));
          else p.resolve(m.result);
        }
      }
    });

    ws.on('error', (e) => { clearTimeout(timer); reject(e); });
    ws.on('close', () => { for (const p of pending.values()) p.reject(new Error('DDP closed')); });

    const call = (method, params = []) => new Promise((res, rej) => {
      const id = String(nextId++);
      pending.set(id, { resolve: res, reject: rej });
      ws.send(JSON.stringify({ msg: 'method', method, params, id }));
    });

    const api = {
      call,
      loginResume: (token) => call('login', [{ resume: token }]),
      close: () => ws.close(),
      raw: ws,
    };
  });
}
