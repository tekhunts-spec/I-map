// File: app.js
(() => {
  const cfg = window.APP_CONFIG;
  const map = L.map("map", { zoomControl: false }).setView(cfg.campusCenter, cfg.defaultZoom);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);

  let places = [];
  let userPos = null;
  let gpsReady = false;
  let deviceHeading = null;
  let target = null;
  let routeLine = null;
  let myMarker = null;
  let targetMarker = null;
  let trackedMarker = null;
  let activeTrackedCode = null;
  let myShareCode = null;
  let shareWatchId = null;
  let guideWatchId = null;
  let isSharing = false;

  const $ = (id) => document.getElementById(id);

  fetch("data/places.json")
    .then((r) => r.json())
    .then((data) => {
      places = data;
      const dl = $("placesList");
      places.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.name;
        dl.appendChild(opt);

        L.circleMarker([p.lat, p.lng], {
          radius: 7,
          color: cfg.colors.green,
          fillColor: "#fff",
          fillOpacity: 1,
          weight: 2.5
        })
          .addTo(map)
          .bindPopup(`<b>${p.name}</b><br><small>${p.hint || ""}</small><br><button onclick="window._guideTo('${p.id}')" style="margin-top:6px;padding:4px 8px;background:#0F4C2A;color:#fff;border:none;border-radius:6px;cursor:pointer;">Guide here</button>`);
      });
    });

  window._guideTo = (id) => {
    const p = places.find((x) => x.id === id);
    if (p) {
      $("toInput").value = p.name;
      setTarget(p);
      map.closePopup();
    }
  };

  function distanceMeters(a, b) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function bearingDeg(a, b) {
    const toRad = (d) => (d * Math.PI) / 180;
    const toDeg = (r) => (r * 180) / Math.PI;
    const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
    const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function formatWalkTime(distMeters) {
    if (distMeters < 15) return "Here (< 1 min)";
    const mins = Math.ceil(distMeters / 80); // ~80 m/min walking pace
    if (mins < 60) return `~${mins} min walk`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `~${hrs}h ${rem}m walk` : `~${hrs}h walk`;
  }

  function getStartPoint() {
    const typed = $("fromInput").value.trim().toLowerCase();
    const match = places.find((p) => p.name.toLowerCase() === typed);
    if (match) return { lat: match.lat, lng: match.lng, source: "landmark" };
    if (userPos) return { lat: userPos.lat, lng: userPos.lng, source: "gps" };
    return { lat: cfg.campusCenter[0], lng: cfg.campusCenter[1], source: "fallback" };
  }

  function updateMyMarker(pos) {
    if (!myMarker) {
      myMarker = L.circleMarker([pos.lat, pos.lng], {
        radius: 8,
        color: "#fff",
        fillColor: "#2563EB",
        fillOpacity: 1,
        weight: 2.5
      }).addTo(map).bindPopup("You");
    } else {
      myMarker.setLatLng([pos.lat, pos.lng]);
    }
  }

  function startGuidingWatch() {
    if (!navigator.geolocation || guideWatchId !== null) return;
    guideWatchId = navigator.geolocation.watchPosition(
      (p) => {
        userPos = { lat: p.coords.latitude, lng: p.coords.longitude };
        gpsReady = true;
        updateMyMarker(userPos);
        updateHud();
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  }

  function stopGuidingWatch() {
    if (guideWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(guideWatchId);
      guideWatchId = null;
    }
  }

  function setTarget(dest, autoFit = true) {
    target = dest;
    const start = getStartPoint();
    if (routeLine) map.removeLayer(routeLine);
    if (targetMarker) map.removeLayer(targetMarker);

    targetMarker = L.circleMarker([dest.lat, dest.lng], {
      radius: 9,
      color: "#fff",
      fillColor: cfg.colors.orange,
      fillOpacity: 1,
      weight: 2.5
    }).addTo(map);

    routeLine = L.polyline([[start.lat, start.lng], [dest.lat, dest.lng]], {
      color: cfg.colors.orange,
      weight: 4,
      dashArray: "8, 8"
    }).addTo(map);

    if (autoFit) {
      map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });
    }
    $("compassHud").classList.remove("hidden");
    startGuidingWatch();
    updateHud();
  }

  function updateHud() {
    if (!target) return;
    const start = getStartPoint();

    if (start.source === "fallback" && !gpsReady) {
      $("hudDestName").textContent = target.name;
      $("hudDistance").textContent = "Waiting for your GPS...";
      $("hudBearing").textContent = "Allow location access";
      return;
    }

    const dist = distanceMeters(start, target);
    const brg = bearingDeg(start, target);
    const arrowAngle = deviceHeading !== null ? brg - deviceHeading : brg;

    $("hudDestName").textContent = target.name;
    const distText = dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`;
    const etaText = formatWalkTime(dist);
    $("hudDistance").textContent = `${distText} • ${etaText}`;
    $("hudBearing").textContent = `Bearing ${Math.round(brg)}°`;
    $("compassArrow").style.transform = `rotate(${arrowAngle}deg)`;

    if (targetMarker) {
      targetMarker.setLatLng([target.lat, target.lng]);
    }
    if (routeLine) {
      routeLine.setLatLngs([[start.lat, start.lng], [target.lat, target.lng]]);
    }
  }

  $("goBtn").addEventListener("click", () => {
    const q = $("toInput").value.trim().toLowerCase();
    const found = places.find((p) => p.name.toLowerCase().includes(q));
    if (found) setTarget(found);
  });

  $("clearRouteBtn").addEventListener("click", () => {
    target = null;
    stopGuidingWatch();
    if (routeLine) map.removeLayer(routeLine);
    if (targetMarker) map.removeLayer(targetMarker);
    $("compassHud").classList.add("hidden");
  });

  $("recenterBtn").addEventListener("click", () => {
    if (userPos) {
      map.setView([userPos.lat, userPos.lng], 17);
    } else {
      map.setView(cfg.campusCenter, cfg.defaultZoom);
    }
  });

  function locateOnce(cb) {
    const fallback = userPos || { lat: cfg.campusCenter[0], lng: cfg.campusCenter[1] };
    if (!navigator.geolocation) return cb && cb(fallback);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        gpsReady = true;
        updateMyMarker(userPos);
        updateHud();
        if (cb) cb(userPos);
      },
      () => cb && cb(fallback),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  $("useGpsBtn").addEventListener("click", () => {
    locateOnce((pos) => {
      $("fromInput").value = "My GPS Location";
      map.setView([pos.lat, pos.lng], 17);
    });
  });

  window.addEventListener("deviceorientation", (e) => {
    if (typeof e.webkitCompassHeading === "number") {
      deviceHeading = e.webkitCompassHeading;
      updateHud();
    } else if (typeof e.alpha === "number") {
      deviceHeading = 360 - e.alpha;
      updateHud();
    }
  });

  const openSheet = () => $("peopleSheet").classList.remove("hidden");
  const closeSheet = () => $("peopleSheet").classList.add("hidden");
  $("openPeopleBtn").addEventListener("click", openSheet);
  $("toggleLiveBtn").addEventListener("click", openSheet);
  $("closePeopleBtn").addEventListener("click", closeSheet);

  function buildShareUrl(code) {
    const url = new URL(window.location.href);
    url.searchParams.set("meet", code);
    return url.toString();
  }

  function stopSharingSession() {
    const codeToStop = myShareCode;
    isSharing = false;
    myShareCode = null;
    if (shareWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(shareWatchId);
      shareWatchId = null;
    }
    if (codeToStop) {
      LiveService.stopShare(codeToStop);
    }
    $("confirmShareBtn").textContent = "Start Sharing";
    $("toggleLiveBtn").classList.remove("active");
    $("liveBtnLabel").textContent = "Share Location";
    $("shareResultBox").classList.add("hidden");
    $("myShareCode").textContent = "--";
    $("myShareLinkText").textContent = "";
  }

  $("confirmShareBtn").addEventListener("click", () => {
    if (isSharing) {
      stopSharingSession();
      return;
    }

    const name = $("myNameInput").value.trim() || "Visitor";
    const note = $("myNoteInput").value.trim();
    const minutes = parseInt($("expirySelect").value, 10);

    myShareCode = LiveService.generateCode();
    isSharing = true;
    $("confirmShareBtn").textContent = "Stop Sharing";
    $("toggleLiveBtn").classList.add("active");
    $("liveBtnLabel").textContent = "Live ON";
    $("myShareCode").textContent = myShareCode;
    $("myShareLinkText").textContent = buildShareUrl(myShareCode);
    $("shareResultBox").classList.remove("hidden");
    LiveService.bindChatRoom(myShareCode);

    const initialPos = userPos || { lat: cfg.campusCenter[0], lng: cfg.campusCenter[1] };
    LiveService.startOrUpdateShare({
      code: myShareCode,
      name,
      note,
      lat: initialPos.lat,
      lng: initialPos.lng,
      minutes
    });

    locateOnce((pos) => {
      if (!isSharing || !myShareCode) return;
      LiveService.startOrUpdateShare({
        code: myShareCode,
        name,
        note,
        lat: pos.lat,
        lng: pos.lng,
        minutes
      });
    });

    if (navigator.geolocation) {
      shareWatchId = navigator.geolocation.watchPosition(
        (p) => {
          if (!isSharing || !myShareCode) return;
          userPos = { lat: p.coords.latitude, lng: p.coords.longitude };
          gpsReady = true;
          updateMyMarker(userPos);
          LiveService.startOrUpdateShare({
            code: myShareCode,
            name,
            note,
            lat: userPos.lat,
            lng: userPos.lng,
            minutes
          });
          updateHud();
        },
        null,
        { enableHighAccuracy: true, maximumAge: 2000 }
      );
    }
  });

  $("copyShareLinkBtn").addEventListener("click", () => {
    if (!myShareCode) return;
    navigator.clipboard?.writeText(buildShareUrl(myShareCode));
    $("copyShareLinkBtn").textContent = "Copied!";
    setTimeout(() => { $("copyShareLinkBtn").textContent = "Copy Link"; }, 1500);
  });

  function subscribeToSharedPin(code) {
    activeTrackedCode = code.trim().toUpperCase();
    LiveService.bindChatRoom(activeTrackedCode);
    startGuidingWatch();
    locateOnce();

    LiveService.watchPinByCode(activeTrackedCode, (pin) => {
      if (trackedMarker) {
        map.removeLayer(trackedMarker);
        trackedMarker = null;
      }
      if (!pin) {
        $("foundPersonStatus").textContent = "Shared pin expired or stopped.";
        return;
      }
      $("foundPersonStatus").textContent = `Found ${pin.name}${pin.note ? ` — "${pin.note}"` : ""}`;
      trackedMarker = L.circleMarker([pin.lat, pin.lng], {
        radius: 9,
        color: "#fff",
        fillColor: cfg.colors.orange,
        fillOpacity: 1,
        weight: 2.5
      }).addTo(map).bindPopup(`<b>${pin.name}</b><br>${pin.note || "Shared pin"}`);

      const nextTarget = { name: `${pin.name} (Shared Pin)`, lat: pin.lat, lng: pin.lng };
      const shouldFit = !target;
      setTarget(nextTarget, shouldFit);
    });
  }

  $("findPersonBtn").addEventListener("click", () => {
    const query = $("findCodeInput").value.trim();
    if (!query) {
      $("foundPersonStatus").textContent = "Enter a share code or name first.";
      return;
    }
    $("foundPersonStatus").textContent = "Searching...";
    LiveService.findPinOnceByCodeOrName(query, (pin, errMsg) => {
      if (!pin) {
        $("foundPersonStatus").textContent = errMsg || "No active shared pin matched that code or name.";
        return;
      }
      $("findCodeInput").value = pin.code;
      subscribeToSharedPin(pin.code);
      closeSheet();
    });
  });

  LiveService.onMessages((msgs) => {
    const box = $("chatMessages");
    box.innerHTML = msgs.map((m) => `<div><b>${m.from}:</b> ${m.text}</div>`).join("");
    box.scrollTop = box.scrollHeight;
  });

  document.querySelectorAll(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const room = activeTrackedCode || myShareCode || "GENERAL";
      LiveService.sendMessage(room, $("myNameInput").value.trim() || "Visitor", btn.dataset.msg);
    });
  });

  $("chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("chatInput").value.trim();
    if (!text) return;
    const room = activeTrackedCode || myShareCode || "GENERAL";
    LiveService.sendMessage(room, $("myNameInput").value.trim() || "Visitor", text);
    $("chatInput").value = "";
  });

  LiveService.init();

  const urlCode = new URLSearchParams(window.location.search).get("meet");
  if (urlCode) {
    $("findCodeInput").value = urlCode.toUpperCase();
    subscribeToSharedPin(urlCode);
    closeSheet();
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();