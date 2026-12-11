(() => {
  const C = window.CRAWL;
  const $ = (s) => document.querySelector(s);
  const slug = C.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const KEY = { rsvp: `${slug}_rsvp`, name: `${slug}_name` };
  const photoKey = (i) => `${slug}_stop_${i}`;
  const SB = C.supabase || {};
  const shared = !!(SB.url && SB.anonKey && SB.bucket);

  const mine = C.stops.map(() => []);   // my drinks per stop: [{ blob, time, path, shared, url }]
  let crew = [];                         // everyone's shared photos: [{ url, name, stop, time }]
  let map, markers = [], pendingStop = null, feedFilter = "all";
  let sleigh, trail, sleighAt = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------- Storage (IndexedDB for my photos) ----------------
  const DB = {
    db: null,
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open("xmas-bar-crawl", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("photos");
        r.onsuccess = () => { this.db = r.result; res(); };
        r.onerror = () => rej(r.error);
      });
    },
    req(mode, fn) {
      return new Promise((res, rej) => {
        const tx = this.db.transaction("photos", mode);
        const r = fn(tx.objectStore("photos"));
        tx.oncomplete = () => res(r && r.result);
        tx.onerror = () => rej(tx.error);
      });
    },
    get(k) { return this.req("readonly", (s) => s.get(k)); },
    put(k, v) { return this.req("readwrite", (s) => s.put(v, k)); },
    del(k) { return this.req("readwrite", (s) => s.delete(k)); },
  };
  const saveStop = (i) =>
    DB.db && DB.put(photoKey(i), mine[i].map(({ blob, time, path, shared }) => ({ blob, time, path, shared }))).catch(() => {});

  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

  // ---------------- Shared feed (Supabase Storage) ----------------
  const sbHeaders = () => ({ apikey: SB.anonKey, Authorization: `Bearer ${SB.anonKey}` });
  const publicUrl = (path) => `${SB.url}/storage/v1/object/public/${SB.bucket}/${path}`;

  async function uploadShared(rec) {
    if (!shared) return false;
    try {
      const r = await fetch(`${SB.url}/storage/v1/object/${SB.bucket}/${rec.path}`, {
        method: "POST",
        headers: { ...sbHeaders(), "Content-Type": "image/jpeg", "x-upsert": "false" },
        body: rec.blob,
      });
      if (r.ok) return true;
      const t = await r.text();
      return /duplicate|already exists/i.test(t);   // already uploaded on an earlier try
    } catch { return false; }
  }

  async function fetchCrew() {
    if (!shared) {
      crew = mine.flatMap((arr, i) => arr.map((p) => ({ url: p.url, name: ls.get(KEY.name) || "You", stop: i, time: p.time })));
      return renderFeed();
    }
    try {
      const lists = await Promise.all(C.stops.map((_, i) =>
        fetch(`${SB.url}/storage/v1/object/list/${SB.bucket}`, {
          method: "POST",
          headers: { ...sbHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ prefix: `${slug}/stop-${i + 1}/`, limit: 500, sortBy: { column: "name", order: "desc" } }),
        }).then((r) => (r.ok ? r.json() : []))
      ));
      crew = lists.flatMap((files, i) =>
        (Array.isArray(files) ? files : [])
          .filter((f) => f.name && f.name.endsWith(".jpg"))
          .map((f) => {
            const [ts, who] = f.name.replace(/\.jpg$/, "").split("_");
            return { url: publicUrl(`${slug}/stop-${i + 1}/${f.name}`), name: (who || "Someone").replace(/-/g, " "), stop: i, time: +ts };
          })
      );
      $("#feed-status").textContent = `${crew.length} photo${crew.length === 1 ? "" : "s"}`;
    } catch {
      $("#feed-status").textContent = "Offline, will retry";
    }
    renderFeed();
  }

  // ---------------- Helpers ----------------
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const cleanName = (n) => (n || "Guest").normalize("NFKD").replace(/[^A-Za-z0-9 ]/g, "").trim().replace(/\s+/g, "-").slice(0, 30) || "Guest";

  let toastTimer;
  function toast(msg, ms = 3000) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
  }

  function openModal(html) { $("#modal-body").innerHTML = html; $("#modal").classList.remove("hidden"); }
  function closeModal() { $("#modal").classList.add("hidden"); }

  function show(id) {
    ["invite", "declined", "main"].forEach((s) => $("#" + s).classList.toggle("hidden", s !== id));
    window.scrollTo(0, 0);
  }

  function distanceMeters(a, b) {
    const R = 6371000, rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  async function compress(file, max = 1280) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((res) => c.toBlob((b) => res(b || file), "image/jpeg", 0.82));
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------------- Snow ----------------
  function makeSnow() {
    const box = $("#snow"), flakes = ["❄", "❅", "❆", "•"];
    for (let i = 0; i < 40; i++) {
      const f = document.createElement("span");
      f.className = "flake";
      f.textContent = flakes[i % flakes.length];
      f.style.left = Math.random() * 100 + "vw";
      f.style.fontSize = 8 + Math.random() * 16 + "px";
      f.style.animationDuration = 6 + Math.random() * 10 + "s";
      f.style.animationDelay = -Math.random() * 15 + "s";
      box.appendChild(f);
    }
  }

  // ---------------- Invitation ----------------
  function fillInvite() {
    document.title = C.title;
    $("#inv-title").textContent = C.title;
    $("#inv-host").textContent = C.host;
    $("#inv-date").textContent = C.date;
    $("#inv-time").textContent = `Starts at ${C.startTime}`;
    $("#inv-start").textContent = C.meetingSpot;
    $("#inv-dress").textContent = C.dressCode;
    $("#inv-rules").innerHTML = C.rules.map((r) => `<li>${esc(r)}</li>`).join("");
    $("#guest-name").value = ls.get(KEY.name) || "";
    $("#main-title").textContent = C.title;
  }

  // ---------------- Map ----------------
  function initMap() {
    if (map) { map.invalidateSize(); return; }
    const pts = C.stops.map((s) => [s.lat, s.lng]);
    const bounds = L.latLngBounds(pts);
    map = L.map("map", { zoomSnap: 0.25, minZoom: 13, maxZoom: 19 }).setView(bounds.getCenter(), 13);

    // View 1: illustrated Christmas village of the real neighbourhood (village.js)
    const village = window.buildVillage(map, pts);
    map.setMaxBounds(village.bounds.pad(0.15));

    // View 2: real street map (GPS style) with an icy frost over the tiles
    map.createPane("frost").style.zIndex = 250;
    const street = L.layerGroup([
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }),
      L.rectangle([[-85, -180], [85, 180]], { pane: "frost", stroke: false, fillColor: "#cfe8ff", fillOpacity: 0.22, interactive: false }),
    ]);

    const setView = (v) => {
      const isStreet = v === "street";
      map.removeLayer(isStreet ? village.layer : street);
      (isStreet ? street : village.layer).addTo(map);
      map.getContainer().classList.toggle("village", !isStreet);
      $("#map-mode").textContent = isStreet ? "🎄 Village view" : "🗺️ Street map";
      ls.set(`${slug}_mapview`, v);
    };
    setView(ls.get(`${slug}_mapview`) === "street" ? "street" : "village");
    $("#map-mode").onclick = () => setView(map.hasLayer(street) ? "village" : "street");

    // Candy-cane route: white base + marching red stripes, and a green trail for where the crew has been
    L.polyline(pts, { color: "#fff", weight: 10, opacity: 1, lineCap: "round", lineJoin: "round", interactive: false, className: "route-glow" }).addTo(map);
    L.polyline(pts, { color: "#d42030", weight: 10, dashArray: "10 10", lineCap: "butt", lineJoin: "round", interactive: false, className: "route-stripes" }).addTo(map);
    trail = L.polyline([pts[0]], { color: "#1f9a4c", weight: 6, lineCap: "round", lineJoin: "round", interactive: false, className: "route-trail" }).addTo(map);

    markers = C.stops.map((s, i) =>
      L.marker([s.lat, s.lng], { icon: markerIcon(i, ""), riseOnHover: true })
        .addTo(map)
        .bindTooltip(esc(s.name), { permanent: true, direction: "bottom", offset: [0, 14], className: "bar-label" })
        .bindPopup(`<b>${i + 1}. ${esc(s.name)}</b><br>${esc(s.time || "")}${s.note ? "<br>💡 " + esc(s.note) : ""}`)
    );

    // Santa's sleigh rides the route to whichever bar is next
    sleigh = L.marker(pts[0], {
      icon: L.divIcon({ className: "", html: '<div class="sleigh"><span>🦌</span><span>🛷</span></div>', iconSize: [64, 40], iconAnchor: [32, 44] }),
      interactive: false, zIndexOffset: 1000,
    }).addTo(map);

    // Snow falling over the map
    const snow = document.createElement("div");
    snow.className = "map-snow";
    snow.innerHTML = Array.from({ length: 28 }, () =>
      `<i style="left:${Math.random() * 100}%;animation-duration:${5 + Math.random() * 7}s;animation-delay:${-Math.random() * 12}s;font-size:${8 + Math.random() * 10}px">❄</i>`).join("");
    map.getContainer().appendChild(snow);

    const labels = () => map.getContainer().classList.toggle("show-labels", map.getZoom() >= 15);
    map.on("zoomend", labels);
    labels();

    $("#whole-route").onclick = () => map.flyToBounds(bounds, { paddingTopLeft: [30, 40], paddingBottomRight: [30, 90], duration: 1.2 });

    // Intro: swoop in from above like Santa arriving
    setTimeout(() => {
      map.invalidateSize();
      map.flyToBounds(bounds, { paddingTopLeft: [30, 40], paddingBottomRight: [30, 90], duration: reduced ? 0 : 2.2 });
    }, 250);
  }

  const markerIcon = (i, state) => L.divIcon({
    className: "",
    html: `<div class="orn ${state}" style="--d:${(i % 4) * -0.6}s"><span class="cap"></span><b>${state === "done" ? "★" : i + 1}</b></div>`,
    iconSize: [36, 44], iconAnchor: [18, 26], popupAnchor: [0, -26], tooltipAnchor: [0, 6],
  });

  // Glide the sleigh along the route to stop index `to`, drawing the green trail behind it
  function moveSleigh(to) {
    if (!sleigh) return;
    const from = sleighAt;
    sleighAt = to;
    const at = (s) => {
      const k = Math.min(Math.floor(s), C.stops.length - 1), f = s - k;
      const a = C.stops[k], b = C.stops[Math.min(k + 1, C.stops.length - 1)];
      return [a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f];
    };
    const draw = (s) => {
      sleigh.setLatLng(at(s));
      const path = C.stops.slice(0, Math.floor(s) + 1).map((p) => [p.lat, p.lng]);
      path.push(at(s));
      trail.setLatLngs(path);
    };
    if (reduced || from === to) return draw(to);
    const dur = Math.min(3500, 900 + Math.abs(to - from) * 700), t0 = performance.now();
    cancelAnimationFrame(moveSleigh.raf);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      draw(from + (to - from) * e);
      if (t < 1) moveSleigh.raf = requestAnimationFrame(step);
    };
    moveSleigh.raf = requestAnimationFrame(step);
  }

  // ---------------- Stops list ----------------
  function stateOf(i) {
    if (mine[i].length) return "done";
    if (C.requireOrder && i > 0 && !mine[i - 1].length) return "locked";
    if (C.requireOrder) return "current";
    return i === mine.findIndex((a) => !a.length) ? "current" : "open";
  }

  function render() {
    const done = mine.filter((a) => a.length).length;
    const drinks = mine.reduce((n, a) => n + a.length, 0);
    $("#progress-label").textContent = `🍹 ${done} of ${C.stops.length} bars · ${drinks} drink${drinks === 1 ? "" : "s"}`;
    $("#progress-fill").style.width = `${(done / C.stops.length) * 100}%`;

    $("#stops").innerHTML = C.stops.map((s, i) => {
      const st = stateOf(i), n = mine[i].length;
      const dir = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.name + ", " + s.address)}`;
      const crewCount = crew.filter((p) => p.stop === i).length;
      let action;
      if (st === "done") action = `<span class="logged">✓ ${n} drink${n > 1 ? "s" : ""} logged</span><button class="btn-sm outline" data-checkin="${i}">🍻 Add another</button>`;
      else if (st === "locked") action = `<span class="lock">🔒 Finish stop ${i} first</span>`;
      else action = `<button class="btn-sm btn-red" data-checkin="${i}">📸 I'm here! Log my drink</button>`;

      return `
        <div class="stop ${st}" id="stop-${i}">
          <div class="num">${st === "done" ? "✓" : i + 1}</div>
          <div class="info">
            <h3 data-fly="${i}">${esc(s.name)}</h3>
            <p class="meta">${s.time ? esc(s.time) + " · " : ""}${esc(s.address)}</p>
            ${s.note ? `<p class="special">💡 ${esc(s.note)}</p>` : ""}
            <div class="actions">
              <a class="btn-sm outline" href="${dir}" target="_blank" rel="noopener">🧭 Directions</a>
              ${action}
              ${shared && crewCount ? `<button class="btn-sm link" data-filter="${i}">👥 ${crewCount} crew pic${crewCount > 1 ? "s" : ""}</button>` : ""}
            </div>
            ${n ? `<div class="mythumbs">${mine[i].map((p, k) => `<img class="thumb" src="${p.url}" alt="" data-view="${i}:${k}">`).join("")}</div>` : ""}
          </div>
        </div>`;
    }).join("");

    markers.forEach((m, i) => m.setIcon(markerIcon(i, stateOf(i))));
    const next = mine.findIndex((a) => !a.length);
    const target = next === -1 ? C.stops.length - 1 : next;
    if (!sleigh) return;
    if (!render.started) { render.started = true; setTimeout(() => moveSleigh(target), reduced ? 0 : 2500); }
    else if (target !== sleighAt) moveSleigh(target);
  }

  // ---------------- Crew feed ----------------
  function renderFeed() {
    const list = crew
      .filter((p) => feedFilter === "all" || p.stop === +feedFilter)
      .sort((a, b) => b.time - a.time);
    const chips = [["all", "All stops"], ...C.stops.map((s, i) => [String(i), `${i + 1}. ${s.name}`])];
    $("#feed-filters").innerHTML = chips
      .map(([v, label]) => `<button class="chip ${feedFilter === v ? "on" : ""}" data-chip="${v}">${esc(label)}</button>`).join("");
    $("#feed").innerHTML = list.length
      ? list.map((p, k) => `
          <figure class="tile" data-crew="${k}">
            <img src="${esc(p.url)}" alt="" loading="lazy">
            <figcaption><b>${esc(p.name)}</b><span>Stop ${p.stop + 1} · ${fmtTime(p.time)}</span></figcaption>
          </figure>`).join("")
      : `<p class="empty">No drinks here yet. Be the first! 🍸</p>`;
    $("#feed").dataset.list = "";
    renderFeed.list = list;
    if (!shared) $("#feed-status").textContent = "Only your photos (shared feed not set up)";
    render();
  }

  // ---------------- Check-in flow ----------------
  async function startCheckIn(i) {
    const s = C.stops[i];
    if (stateOf(i) === "locked") return toast(`Finish stop ${i} first!`);
    if (C.checkLocation && !(await verifyLocation(s))) return;

    const again = mine[i].length > 0;
    openModal(`
      <h2>${esc(s.name)}</h2>
      <p>${again
        ? "Going for another? Love that. Snap it! 🍻"
        : `You made it to stop ${i + 1}! It's <b>1 drink minimum</b> here. Snap a pic of yours to check in.`}</p>
      <div class="btn-row"><button class="btn btn-red" id="take-photo">📸 Add my drink photo</button></div>
      <p class="tiny">💧 Grab a water while you're at it.</p>`);
    $("#take-photo").onclick = () => {
      pendingStop = i;
      $("#file-input").value = "";
      $("#file-input").click();
      closeModal();
    };
  }

  function verifyLocation(stop) {
    return new Promise((res) => {
      if (!navigator.geolocation) { toast("Location isn't available, so we'll trust you 😉"); return res(true); }
      toast("📍 Checking you're at the bar…", 10000);
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const d = distanceMeters({ lat: p.coords.latitude, lng: p.coords.longitude }, stop);
          if (d <= C.checkRadiusMeters) { $("#toast").classList.add("hidden"); res(true); }
          else {
            const away = d > 1000 ? (d / 1609).toFixed(1) + " miles" : Math.round(d * 3.28) + " ft";
            toast(`You're about ${away} from ${stop.name}. Get closer to check in! 🦌`, 4500);
            res(false);
          }
        },
        () => { toast("Couldn't get your location. Allow location access and try again."); res(false); },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  async function onPhotoChosen() {
    const file = $("#file-input").files[0];
    const i = pendingStop;
    pendingStop = null;
    if (!file || i == null) return;

    const wasDone = mine[i].length > 0;
    toast("Saving your drink… 🍸", 8000);
    const blob = await compress(file).catch(() => file);
    const time = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const rec = { blob, time, path: `${slug}/stop-${i + 1}/${time}_${cleanName(ls.get(KEY.name))}_${rand}.jpg`, shared: false };
    rec.url = URL.createObjectURL(blob);
    mine[i].push(rec);
    await saveStop(i);
    render();

    if (shared) {
      rec.shared = await uploadShared(rec);
      await saveStop(i);
      toast(rec.shared ? "Cheers! 🥂 Shared with the crew." : "Saved on your phone. We'll share it when you have signal.", 3500);
    } else toast("Cheers! 🥂 Drink logged.", 2500);
    await fetchCrew();

    if (wasDone) return;
    if (mine.every((a) => a.length)) return celebrate();
    const next = mine.findIndex((a) => !a.length);
    setTimeout(() => toast(`Next stop: ${C.stops[next].name} 🎄`, 4000), shared ? 3600 : 0);
    document.getElementById(`stop-${next}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    map.flyTo([C.stops[next].lat, C.stops[next].lng], 16);
  }

  async function retryUnshared() {
    if (!shared) return;
    for (let i = 0; i < mine.length; i++) {
      let changed = false;
      for (const rec of mine[i]) {
        if (!rec.shared && (rec.shared = await uploadShared(rec))) changed = true;
      }
      if (changed) await saveStop(i);
    }
  }

  function bigPhoto({ url, blob, title, sub }) {
    const canShare = blob && navigator.canShare && navigator.canShare({ files: [new File([blob], "drink.jpg", { type: "image/jpeg" })] });
    openModal(`
      <img class="big" src="${esc(url)}" alt="">
      <h2>${esc(title)}</h2>
      <p>${esc(sub)}</p>
      ${canShare ? `<div class="btn-row"><button class="btn btn-green" id="share-photo">📤 Share</button></div>` : ""}`);
    if (canShare) $("#share-photo").onclick = () =>
      navigator.share({ files: [new File([blob], "drink.jpg", { type: "image/jpeg" })], text: `🍻 ${title}` }).catch(() => {});
  }

  function celebrate() {
    const name = ls.get(KEY.name);
    const drinks = mine.reduce((n, a) => n + a.length, 0);
    openModal(`
      <h2>🎉 You conquered the crawl!</h2>
      <p>${name ? esc(name) + ", all" : "All"} ${C.stops.length} bars and ${drinks} drinks. Santa is proud. Drink some water and get home safe! 🛷</p>
      <div class="gallery">${mine.map((a) => `<img src="${a[0].url}" alt="">`).join("")}</div>
      <div class="btn-row"><button class="btn btn-green" id="close-celebrate">Ho ho ho 🎅</button></div>`);
    $("#close-celebrate").onclick = closeModal;
  }

  // ---------------- RSVP ----------------
  function showMain() {
    const name = ls.get(KEY.name);
    $("#greeting").textContent = name ? `Merry Christmas, ${name}! 🎄` : "Merry Christmas! 🎄";
    show("main");
    initMap();
    render();
    fetchCrew();
  }

  // Add ?reset or #reset to the URL to wipe your RSVP + photos on this phone (handy for testing)
  async function maybeReset() {
    if (!new URLSearchParams(location.search).has("reset") && location.hash !== "#reset") return;
    ls.del(KEY.rsvp); ls.del(KEY.name);
    await Promise.all(C.stops.map((_, i) => DB.del(photoKey(i)).catch(() => {})));
    history.replaceState(null, "", location.pathname);
  }

  // ---------------- Boot ----------------
  async function init() {
    makeSnow();
    fillInvite();

    try {
      await DB.open();
      await maybeReset();
      $("#guest-name").value = ls.get(KEY.name) || "";
      for (let i = 0; i < C.stops.length; i++) {
        const recs = await DB.get(photoKey(i));
        if (Array.isArray(recs)) mine[i] = recs.map((r) => ({ ...r, url: URL.createObjectURL(r.blob) }));
      }
    } catch (e) { console.warn("Photo storage unavailable", e); }

    $("#btn-accept").onclick = () => {
      const n = $("#guest-name").value.trim();
      if (!n) { $("#guest-name").focus(); $("#guest-name").classList.add("shake"); setTimeout(() => $("#guest-name").classList.remove("shake"), 500); return toast("Add your name so the crew knows whose drink is whose 🎅"); }
      ls.set(KEY.name, n);
      ls.set(KEY.rsvp, "accepted");
      showMain();
      toast("🎅 You're on the list! See you at stop #1.");
    };
    $("#btn-decline").onclick = () => { ls.set(KEY.rsvp, "declined"); show("declined"); };
    $("#btn-reconsider").onclick = () => { ls.del(KEY.rsvp); show("invite"); };

    // Start over: wipe this phone's RSVP, name and logged drinks (shared crew photos stay)
    $("#btn-reset").onclick = () => {
      openModal(`
        <h2>Start over?</h2>
        <p>This takes you back to the invitation and clears your name and the drinks you've logged on this phone. Photos already shared with the crew stay in the feed.</p>
        <div class="btn-row">
          <button class="btn btn-red" id="confirm-reset">Yes, start over</button>
          <button class="btn btn-ghost" id="cancel-reset">Cancel</button>
        </div>`);
      $("#cancel-reset").onclick = closeModal;
      $("#confirm-reset").onclick = async () => {
        $("#confirm-reset").disabled = true;
        ls.del(KEY.rsvp); ls.del(KEY.name);
        try { if (DB.db) await Promise.all(C.stops.map((_, i) => DB.del(photoKey(i)).catch(() => {}))); } catch {}
        // reset in place (no page reload needed)
        mine.forEach((arr) => { arr.forEach((p) => URL.revokeObjectURL(p.url)); arr.length = 0; });
        feedFilter = "all";
        $("#guest-name").value = "";
        closeModal();
        render();
        fetchCrew();
        show("invite");
        toast("All reset. Accept the invite to start again 🎄");
      };
    };

    $("#stops").addEventListener("click", (e) => {
      const t = e.target.closest("[data-checkin],[data-view],[data-fly],[data-filter]");
      if (!t) return;
      if (t.dataset.checkin) startCheckIn(+t.dataset.checkin);
      else if (t.dataset.view) {
        const [i, k] = t.dataset.view.split(":").map(Number), p = mine[i][k];
        bigPhoto({ url: p.url, blob: p.blob, title: C.stops[i].name, sub: `Stop ${i + 1} · your drink #${k + 1} · ${fmtTime(p.time)}` });
      } else if (t.dataset.filter) {
        feedFilter = t.dataset.filter; renderFeed();
        $("#feed-wrap").scrollIntoView({ behavior: "smooth" });
      } else {
        const i = +t.dataset.fly;
        map.flyTo([C.stops[i].lat, C.stops[i].lng], 17);
        markers[i].openPopup();
        $("#map").scrollIntoView({ behavior: "smooth" });
      }
    });

    $("#feed-filters").addEventListener("click", (e) => {
      const c = e.target.closest("[data-chip]");
      if (c) { feedFilter = c.dataset.chip; renderFeed(); }
    });
    $("#feed").addEventListener("click", (e) => {
      const t = e.target.closest("[data-crew]");
      if (!t) return;
      const p = renderFeed.list[+t.dataset.crew];
      bigPhoto({ url: p.url, title: `${p.name} @ ${C.stops[p.stop].name}`, sub: `Stop ${p.stop + 1} · ${fmtTime(p.time)}` });
    });
    $("#feed-refresh").onclick = () => { $("#feed-status").textContent = "Refreshing…"; fetchCrew(); };

    $("#file-input").addEventListener("change", onPhotoChosen);
    $("#modal-close").onclick = closeModal;
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });

    const rsvp = ls.get(KEY.rsvp);
    if (rsvp === "accepted") showMain();
    else if (rsvp === "declined") show("declined");
    else show("invite");

    if (shared) {
      retryUnshared().then(fetchCrew);
      setInterval(() => { if (!$("#main").classList.contains("hidden")) { retryUnshared(); fetchCrew(); } }, 30000);
    }
  }

  init();
})();
