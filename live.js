window.LiveService = (() => {
  const cfg = window.APP_CONFIG;
  const sessionId = localStorage.getItem("iita_session_id") || `u_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem("iita_session_id", sessionId);

  let db = null;
  let onUsersCb = () => {};
  let onMessagesCb = () => {};

  const mockUsers = {
    demo_tunde: {
      sessionId: "demo_tunde",
      name: "Tunde (Demo Staff)",
      note: "By the Main Reception",
      lat: 7.4985,
      lng: 3.9031,
      expiresAt: Date.now() + 3600000
    }
  };
  const mockMessages = [
    { from: "Tunde (Demo Staff)", text: "Hi! I'm near the Reception if you need directions.", ts: Date.now() }
  ];

  function init() {
    if (cfg.useFirebase && window.firebase && cfg.firebase.databaseURL) {
      if (!firebase.apps.length) firebase.initializeApp(cfg.firebase);
      db = firebase.database();

      db.ref("live_users").on("value", (snap) => {
        const now = Date.now();
        const data = snap.val() || {};
        const active = Object.values(data).filter((u) => u && u.expiresAt > now);
        onUsersCb(active);
      });

      db.ref("pings").limitToLast(30).on("value", (snap) => {
        const data = snap.val() || {};
        onMessagesCb(Object.values(data).sort((a, b) => a.ts - b.ts));
      });
    } else {
      onUsersCb(Object.values(mockUsers));
      onMessagesCb(mockMessages);
    }
  }

  function updateMyLocation({ name, note, lat, lng, minutes }) {
    const payload = {
      sessionId,
      name: name || "Visitor",
      note: note || "",
      lat,
      lng,
      expiresAt: Date.now() + minutes * 60000,
      updatedAt: Date.now()
    };
    if (db) {
      db.ref(`live_users/${sessionId}`).set(payload);
    } else {
      mockUsers[sessionId] = payload;
      onUsersCb(Object.values(mockUsers));
    }
  }

  function stopSharing() {
    if (db) {
      db.ref(`live_users/${sessionId}`).remove();
    } else {
      delete mockUsers[sessionId];
      onUsersCb(Object.values(mockUsers));
    }
  }

  function sendMessage(from, text) {
    const msg = { from: from || "Visitor", text, ts: Date.now() };
    if (db) {
      db.ref("pings").push(msg);
    } else {
      mockMessages.push(msg);
      onMessagesCb([...mockMessages]);
    }
  }

  return {
    sessionId,
    init,
    onUsers: (cb) => { onUsersCb = cb; },
    onMessages: (cb) => { onMessagesCb = cb; },
    updateMyLocation,
    stopSharing,
    sendMessage
  };
})();