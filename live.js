// File: live.js
window.LiveService = (() => {
  const cfg = window.APP_CONFIG;
  const sessionId = localStorage.getItem("iita_session_id") || `u_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem("iita_session_id", sessionId);

  let db = null;
  let activeCode = null;
  let activePinCb = null;
  let activePinRef = null;
  let chatRef = null;
  let onMessagesCb = () => {};

  const mockPins = {};
  const mockChats = {};

  function generateCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function init() {
    if (cfg.useFirebase && window.firebase && cfg.firebase.databaseURL) {
      if (!firebase.apps.length) firebase.initializeApp(cfg.firebase);
      db = firebase.database();
    }
  }

  function startOrUpdateShare({ code, name, note, lat, lng, minutes }) {
    const shareCode = (code || generateCode()).trim().toUpperCase();
    const payload = {
      code: shareCode,
      ownerSession: sessionId,
      name: (name || "Visitor").trim(),
      note: (note || "").trim(),
      lat,
      lng,
      expiresAt: Date.now() + minutes * 60000,
      updatedAt: Date.now()
    };

    if (db) {
      db.ref(`shared_pins/${shareCode}`).set(payload).catch((err) => {
        console.error("Failed to save shared pin:", err);
      });
    } else {
      mockPins[shareCode] = payload;
      if (activeCode === shareCode && activePinCb) activePinCb(payload);
    }
    return shareCode;
  }

  function stopShare(code) {
    if (!code) return;
    const upper = code.trim().toUpperCase();
    if (db) {
      db.ref(`shared_pins/${upper}`).remove().catch((err) => {
        console.error("Failed to stop shared pin:", err);
      });
    } else {
      delete mockPins[upper];
      if (activeCode === upper && activePinCb) activePinCb(null);
    }
  }

  function watchPinByCode(code, cb) {
    if (activePinRef) {
      activePinRef.off();
      activePinRef = null;
    }
    activeCode = code ? code.trim().toUpperCase() : null;
    activePinCb = cb;

    if (!activeCode) {
      if (cb) cb(null);
      return;
    }

    if (db) {
      activePinRef = db.ref(`shared_pins/${activeCode}`);
      activePinRef.on("value", (snap) => {
        const val = snap.val();
        if (!val || val.expiresAt <= Date.now()) {
          cb(null);
        } else {
          cb(val);
        }
      });
    } else {
      const val = mockPins[activeCode];
      cb(val && val.expiresAt > Date.now() ? val : null);
    }
  }

  function findPinOnceByCodeOrName(query, cb) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return cb(null, "Enter a code or name first.");

    if (cfg.useFirebase && !db) {
      return cb(null, "Firebase is not connected yet. Check config.js.");
    }

    const upper = q.toUpperCase();
    if (db) {
      db.ref(`shared_pins/${upper}`).once(
        "value",
        (snap) => {
          const direct = snap.val();
          if (direct && direct.expiresAt > Date.now()) {
            return cb(direct, null);
          }
          db.ref("shared_pins").once(
            "value",
            (allSnap) => {
              const now = Date.now();
              const all = Object.values(allSnap.val() || {});
              const matched =
                all.find(
                  (p) =>
                    p &&
                    p.expiresAt > now &&
                    ((p.code || "").toLowerCase() === q || (p.name || "").toLowerCase() === q)
                ) ||
                all.find(
                  (p) => p && p.expiresAt > now && (p.name || "").toLowerCase().includes(q)
                );
              cb(matched || null, matched ? null : "No active shared pin matched that code or name.");
            },
            (err) => cb(null, `Lookup error: ${err.message}`)
          );
        },
        (err) => cb(null, `Lookup error: ${err.message}`)
      );
    } else {
      const now = Date.now();
      const all = Object.values(mockPins);
      const matched = all.find(
        (p) => p && p.expiresAt > now && ((p.code || "").toLowerCase() === q || (p.name || "").toLowerCase().includes(q))
      );
      cb(matched || null, matched ? null : "No active shared pin matched that code or name.");
    }
  }

  function bindChatRoom(code) {
    if (chatRef) {
      chatRef.off();
      chatRef = null;
    }
    const room = (code || "GENERAL").trim().toUpperCase();
    if (db) {
      chatRef = db.ref(`pings/${room}`).limitToLast(30);
      chatRef.on("value", (snap) => {
        const data = snap.val() || {};
        onMessagesCb(Object.values(data).sort((a, b) => a.ts - b.ts));
      });
    } else {
      onMessagesCb(mockChats[room] || []);
    }
  }

  function sendMessage(code, from, text) {
    const room = (code || "GENERAL").trim().toUpperCase();
    const msg = { from: from || "Visitor", text, ts: Date.now() };
    if (db) {
      db.ref(`pings/${room}`).push(msg);
    } else {
      mockChats[room] = mockChats[room] || [];
      mockChats[room].push(msg);
      if (activeCode === room || room === "GENERAL") {
        onMessagesCb([...mockChats[room]]);
      }
    }
  }

  return {
    sessionId,
    generateCode,
    init,
    startOrUpdateShare,
    stopShare,
    watchPinByCode,
    findPinOnceByCodeOrName,
    bindChatRoom,
    onMessages: (cb) => { onMessagesCb = cb; },
    sendMessage
  };
})();