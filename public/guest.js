// Guest app: catalogue (US01), request (US02), My Requests (US05), rating (US09), Hindi (US13), offers (US14)
const I18N = {
  en: {
    home: "Services", mine: "My Requests", offers: "Current offers", pick: "What do you need?",
    min: "min", room: "Room number", notes: "Notes (optional)", submit: "Send", cancel: "Cancel",
    sent: "Request sent", reqId: "Request ID", status: "Status", back: "Back to services", view: "View My Requests",
    none: "You have not raised any requests yet.", refresh: "Refresh", target: "Target", rate: "Rate this service",
    rated: "Your rating", sendRating: "Send rating", comment: "Comment (optional)", started: "Started", done: "Completed",
    roomMissing: "Enter your room number", Open: "Open", "In Progress": "In Progress", Completed: "Completed",
    loading: "Loading...", brand: "Guest Services", roomPrefix: "Room", staffLink: "Staff sign in",
    loadErr: "Could not load services. Check your connection.",
    howTo: "Pick a service below and press Send. We will take care of the rest.",
    expected: "Expected by", welcome: "Welcome", whichRoom: "Which room are you in?", roomAsk: "Enter your room number to begin",
    saveRoom: "Continue", changeRoom: "Change room", wrongRoom: "Wrong room?", changeRoomTitle: "Change your room number",
    saveBtn: "Save", roomChanged: "Room updated", qrDetected: "Room detected from your room card", sendingTo: "Requests will be sent to",
    offerTag: "Offer"
  },
  hi: {
    home: "सेवाएँ", mine: "मेरे अनुरोध", offers: "वर्तमान ऑफ़र", pick: "आपको क्या चाहिए?",
    min: "मिनट", room: "कमरा नंबर", notes: "टिप्पणी (वैकल्पिक)", submit: "भेजें", cancel: "रद्द करें",
    sent: "अनुरोध भेज दिया गया", reqId: "अनुरोध आईडी", status: "स्थिति", back: "सेवाओं पर वापस", view: "मेरे अनुरोध देखें",
    none: "आपने अभी तक कोई अनुरोध नहीं किया है।", refresh: "रीफ़्रेश", target: "लक्ष्य समय", rate: "इस सेवा को रेट करें",
    rated: "आपकी रेटिंग", sendRating: "रेटिंग भेजें", comment: "टिप्पणी (वैकल्पिक)", started: "शुरू हुआ", done: "पूरा हुआ",
    roomMissing: "अपना कमरा नंबर लिखें", Open: "खुला", "In Progress": "प्रगति में", Completed: "पूर्ण",
    loading: "लोड हो रहा है...", brand: "गेस्ट सेवाएँ", roomPrefix: "कमरा", staffLink: "स्टाफ साइन इन",
    loadErr: "सेवाएँ लोड नहीं हो सकीं। कनेक्शन जाँचें।",
    howTo: "नीचे से सेवा चुनें और भेजें दबाएँ। बाकी हम संभाल लेंगे।",
    expected: "अपेक्षित समय", welcome: "स्वागत है", whichRoom: "आप किस कमरे में हैं?", roomAsk: "शुरू करने के लिए अपना कमरा नंबर लिखें",
    saveRoom: "आगे बढ़ें", changeRoom: "कमरा बदलें", wrongRoom: "गलत कमरा?", changeRoomTitle: "अपना कमरा नंबर बदलें",
    saveBtn: "सेव करें", roomChanged: "कमरा बदल दिया गया", qrDetected: "आपके रूम कार्ड से कमरा पहचाना गया", sendingTo: "अनुरोध यहाँ भेजे जाएँगे",
    offerTag: "ऑफ़र"
  }
};
const ERR_HI = [
  ["valid room number", "कृपया सही कमरा नंबर लिखें"],
  ["Too many open requests", "आपके बहुत सारे अनुरोध खुले हैं। कृपया कुछ के पूरे होने का इंतज़ार करें।"],
  ["Service not available", "यह सेवा उपलब्ध नहीं है"],
  ["cannot be rated", "इस अनुरोध को रेट नहीं किया जा सकता"],
  ["can only be changed", "कमरा केवल तब बदला जा सकता है जब अनुरोध खुला हो"],
  ["Invalid guest session", "सत्र अमान्य है। पेज रीलोड करें।"]
];
const SVC_ICON = {
  "Room cleaning": "🧹", "Fresh towels": "🛁", "Extra pillow": "🛌", "Extra blanket": "🧣", "Bed linen change": "🛏️", "Toiletries refill": "🧴",
  "Breakfast order": "🍳", "Lunch or dinner order": "🍛", "Drinking water bottles": "💧", "Tea tray": "☕",
  "Air conditioner not working": "❄️", "TV or remote issue": "📺", "Plumbing or water leak": "🚿", "Light or electrical fault": "💡", "Wi-Fi issue": "📶",
  "Wake-up call": "⏰", "Taxi booking": "🚕", "Late checkout request": "🕐", "Luggage assistance": "🧳",
  "Laundry pickup": "🧺", "Ironing": "👔", "Dry cleaning": "🧥"
};
const CAT_ICON = { "Housekeeping": "🛏️", "Food and Beverage": "🍽️", "Maintenance": "🛠️", "Front Office": "🛎️", "Laundry": "🧺" };

const S = { lang: "en", view: "home", token: null, room: "", fromQR: false, cats: [], services: [], offers: [], requests: [] };

function errMsg(e) {
  const m = (e && e.message) || String(e);
  if (S.lang === "hi") { const h = ERR_HI.find(([k]) => m.includes(k)); if (h) return h[1]; }
  return m;
}
function tr(k) { return I18N[S.lang][k] || k; }
function nm(o) { return S.lang === "hi" && o.name_hi ? o.name_hi : o.name_en; }
const ROOM_RE = /^[A-Za-z0-9-]{1,8}$/;

function initSession() {
  try {
    S.lang = localStorage.getItem("hgs_lang") || "en";
    S.token = localStorage.getItem("hgs_token");
    if (!S.token) {
      const a = new Uint8Array(24); crypto.getRandomValues(a);
      S.token = [...a].map(b => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("hgs_token", S.token);
    }
    // The room card QR code opens /?room=204: use it straight away, then tidy the address
    // so that a later reload cannot undo a room change.
    const q = new URLSearchParams(location.search).get("room");
    if (q && ROOM_RE.test(q)) {
      localStorage.setItem("hgs_room", q.toUpperCase());
      S.fromQR = true;
      try { history.replaceState(null, "", location.pathname); } catch (e) {}
    }
    S.room = localStorage.getItem("hgs_room") || "";
  } catch (e) {
    S.token = S.token || Math.random().toString(16).slice(2).padEnd(24, "0") + Date.now().toString(16);
  }
}
function saveRoom(v) {
  S.room = v.toUpperCase();
  try { localStorage.setItem("hgs_room", S.room); } catch (e) {}
}

async function loadCatalogue() {
  const [c, s, o] = await Promise.all([
    sb.from("service_categories").select("*").order("sort_order"),
    sb.from("services").select("*").eq("active", true).order("id"),
    sb.from("offers").select("*").order("valid_to")
  ]);
  if (c.error || s.error) throw (c.error || s.error);
  S.cats = c.data; S.services = s.data; S.offers = o.data || [];
}

function chrome() {
  $("#brand").firstChild.textContent = CFG.HOTEL_NAME;
  $("#roomLabel").textContent = S.room ? `${tr("brand")} · ${tr("roomPrefix")} ${S.room}` : tr("brand");
  $("#langBtn").textContent = S.lang === "en" ? "हिंदी" : "English";
  $("#tabHome").textContent = tr("home");
  $("#tabReq").textContent = tr("mine");
  $("#tabHome").className = S.view === "home" ? "on" : "";
  $("#tabReq").className = S.view === "requests" ? "on" : "";
  document.documentElement.lang = S.lang;
}

function heroHtml() {
  if (!S.room) {
    return `<div class="hero"><div class="kicker">${tr("welcome")}</div><h2>${tr("whichRoom")}</h2><p>${tr("roomAsk")}</p>
      <div class="row"><input id="roomAskIn" maxlength="8" style="flex:1;min-width:150px" aria-label="${tr("room")}" placeholder="${tr("room")}">
      <button class="btn gold" id="roomAskBtn">${tr("saveRoom")}</button></div></div>`;
  }
  return `<div class="hero"><div class="kicker">${tr("welcome")} · ${esc(CFG.HOTEL_NAME)}</div><h2 id="heroRoom">${tr("roomPrefix")} ${esc(S.room)}</h2>
    <p>${S.fromQR ? "✓ " + tr("qrDetected") + ". " : ""}${tr("howTo")}</p>
    <button class="btn gold sm" id="changeRoomBtn">✎ ${tr("changeRoom")}</button></div>`;
}

function renderHome() {
  const offers = S.offers.length
    ? `<h2>${tr("offers")}</h2><div class="offers">` + S.offers.map(o => `<div class="card offer"><span class="tag">★ ${tr("offerTag")}</span><br><b>${esc(o.title)}</b><div class="muted">${esc(o.description)}</div></div>`).join("") + `</div>`
    : "";
  const groups = S.cats.map(c => {
    const list = S.services.filter(s => s.category_id === c.id);
    if (!list.length) return "";
    return `<div class="cathead"><div class="cico">${CAT_ICON[c.name_en] || "✨"}</div><div class="cat">${esc(nm(c))}</div></div><div class="svc-grid">` +
      list.map(s => `<button class="svc" data-id="${s.id}"><span class="ico">${SVC_ICON[s.name_en] || CAT_ICON[c.name_en] || "✨"}</span><span><span class="nm">${esc(nm(s))}</span><small>${tr("target")}: ${s.target_minutes} ${tr("min")}</small></span></button>`).join("") + `</div>`;
  }).join("");
  $("#app").innerHTML = `${heroHtml()}${offers}<h2>${tr("pick")}</h2>${groups}
    <p style="margin-top:34px"><a class="muted" href="staff.html">${tr("staffLink")}</a></p>`;
  $$(".svc").forEach(b => b.onclick = () => openSheet(+b.dataset.id));
  const rb = $("#roomAskBtn");
  if (rb) {
    const go = () => {
      const v = $("#roomAskIn").value.trim();
      if (!ROOM_RE.test(v)) return toast(tr("roomMissing"), true);
      saveRoom(v); chrome(); renderHome();
    };
    rb.onclick = go;
    $("#roomAskIn").onkeydown = e => { if (e.key === "Enter") go(); };
  }
  const cb = $("#changeRoomBtn");
  if (cb) cb.onclick = () => openRoomSheet(S.room, v => { saveRoom(v); S.fromQR = false; toast(tr("roomChanged")); chrome(); renderHome(); });
}

// Generic "enter a room number" dialog, used for changing the current room and for fixing a wrong room on an Open request
function openRoomSheet(current, onSave) {
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="big">${tr("changeRoomTitle")}</div>
    <label for="newRoomIn">${tr("room")}</label><input id="newRoomIn" maxlength="8" autocomplete="off" value="${esc(current || "")}">
    <div class="row" style="margin-top:16px"><button class="btn gold" id="newRoomOk">${tr("saveBtn")}</button><button class="btn ghost" id="newRoomNo">${tr("cancel")}</button></div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  $("#newRoomNo", bg).onclick = close;
  bg.onclick = e => { if (e.target === bg) close(); };
  const inp = $("#newRoomIn", bg); inp.focus(); inp.select();
  const go = async () => {
    const v = inp.value.trim();
    if (!ROOM_RE.test(v)) return toast(tr("roomMissing"), true);
    $("#newRoomOk", bg).disabled = true;
    const ok = await onSave(v.toUpperCase());
    if (ok === false) { $("#newRoomOk", bg).disabled = false; return; }
    close();
  };
  $("#newRoomOk", bg).onclick = go;
  inp.onkeydown = e => { if (e.key === "Enter") go(); };
}

function openSheet(id) {
  const svc = S.services.find(s => s.id === id);
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
    <div class="row"><span class="ico" style="font-size:2rem">${SVC_ICON[svc.name_en] || "✨"}</span><div class="big">${esc(nm(svc))}</div></div>
    <div class="muted">${tr("target")}: ${svc.target_minutes} ${tr("min")}</div>
    <label for="roomIn">${tr("room")}</label>
    <input id="roomIn" maxlength="8" autocomplete="off" value="${esc(S.room)}" ${S.room ? "" : "autofocus"}>
    <label for="notesIn">${tr("notes")}</label>
    <textarea id="notesIn" maxlength="300"></textarea>
    <div class="row" style="margin-top:16px">
      <button class="btn gold" id="goBtn">${tr("submit")}</button>
      <button class="btn ghost" id="noBtn">${tr("cancel")}</button>
    </div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  $("#noBtn", bg).onclick = close;
  bg.onclick = e => { if (e.target === bg) close(); };
  $("#goBtn", bg).onclick = async () => {
    const room = $("#roomIn", bg).value.trim();
    if (!room) return toast(tr("roomMissing"), true);
    $("#goBtn", bg).disabled = true;
    const { data, error } = await sb.rpc("guest_submit_request", {
      p_token: S.token, p_service_id: id, p_room: room, p_notes: $("#notesIn", bg).value
    });
    if (error) { $("#goBtn", bg).disabled = false; return toast(errMsg(error), true); }
    saveRoom(room);
    chrome();
    $(".sheet", bg).innerHTML = `<div class="big">✅ ${tr("sent")}</div>
      <div class="card" style="margin-top:14px">
        <div class="muted">${tr("reqId")}</div><div class="big" id="newReqNo">${esc(data.request_no)}</div>
        <div class="muted" style="margin-top:10px">${tr("status")}</div><span class="status s-Open">${tr(data.status)}</span>
        <div class="muted" style="margin-top:10px">${esc(nm(svc))} · ${tr("roomPrefix")} ${esc(data.room_no)}</div>
      </div>
      <div class="row"><button class="btn" id="viewBtn">${tr("view")}</button><button class="btn ghost" id="backBtn">${tr("back")}</button></div>`;
    $("#backBtn", bg).onclick = () => { close(); if (S.view === "home") renderHome(); };
    $("#viewBtn", bg).onclick = () => { close(); setView("requests"); };
  };
}

async function loadRequests() {
  const { data, error } = await sb.rpc("guest_my_requests", { p_token: S.token });
  if (error) return toast(errMsg(error), true);
  S.requests = data || [];
}

function renderRequests() {
  const rows = S.requests.map(r => {
    const svc = S.services.find(s => s.id === r.service_id);
    const name = svc ? nm(svc) : r.service_name;
    let extra = `<div class="muted">${fmtTime(r.created_at)} · ${tr("target")}: ${minutesBetween(r.created_at, r.due_at)} ${tr("min")}</div>`;
    if (r.status !== "Completed") extra += `<div class="muted">${tr("expected")}: <b>${fmtTime(r.due_at)}</b></div>`;
    if (r.started_at) extra += `<div class="muted">${tr("started")}: ${fmtTime(r.started_at)}</div>`;
    if (r.completed_at) extra += `<div class="muted">${tr("done")}: ${fmtTime(r.completed_at)}</div>`;
    let more = "";
    if (r.status === "Completed") {
      more = r.rating
        ? `<div style="margin-top:8px">${tr("rated")}: <span class="stars">${stars(r.rating)}</span></div>`
        : `<button class="btn sm gold" style="margin-top:10px" data-rate="${r.id}">${tr("rate")}</button>`;
    } else if (r.status === "Open") {
      more = `<button class="btn sm ghost" style="margin-top:10px" data-fixroom="${r.id}" data-room="${esc(r.room_no)}">✎ ${tr("wrongRoom")} ${tr("changeRoom")}</button>`;
    }
    return `<div class="card"><div class="row between"><b>${esc(r.request_no)} · ${SVC_ICON[r.service_name] || ""} ${esc(name)}</b>
      <span class="status s-${r.status.replace(" ", "")}">${tr(r.status)}</span></div>
      <div class="muted">${tr("roomPrefix")} ${esc(r.room_no)}</div>${extra}${more}</div>`;
  }).join("");
  $("#app").innerHTML = `<div class="row between"><h2 style="margin:6px 0">${tr("mine")}</h2>
    <button class="btn sm ghost" id="refBtn">⟳ ${tr("refresh")}</button></div>
    ${rows || `<div class="card muted">${tr("none")}</div>`}`;
  $("#refBtn").onclick = async () => { await loadRequests(); renderRequests(); };
  $$("[data-rate]").forEach(b => b.onclick = () => openRating(b.dataset.rate));
  $$("[data-fixroom]").forEach(b => b.onclick = () => openRoomSheet(b.dataset.room, async v => {
    const { error } = await sb.rpc("guest_change_request_room", { p_token: S.token, p_request_id: b.dataset.fixroom, p_room: v });
    if (error) { toast(errMsg(error), true); return false; }
    toast(tr("roomChanged")); await loadRequests(); renderRequests();
  }));
}

function openRating(id) {
  let val = 0;
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet"><div class="big">${tr("rate")}</div>
    <div class="starpick" style="margin:8px 0">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" aria-label="${n}">★</button>`).join("")}</div>
    <label>${tr("comment")}</label><textarea id="cmt" maxlength="300"></textarea>
    <div class="row" style="margin-top:16px"><button class="btn gold" id="sendR" disabled>${tr("sendRating")}</button>
    <button class="btn ghost" id="noR">${tr("cancel")}</button></div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  $("#noR", bg).onclick = close;
  bg.onclick = e => { if (e.target === bg) close(); };
  $$("[data-n]", bg).forEach(b => b.onclick = () => {
    val = +b.dataset.n;
    $$("[data-n]", bg).forEach(x => x.classList.toggle("on", +x.dataset.n <= val));
    $("#sendR", bg).disabled = false;
  });
  $("#sendR", bg).onclick = async () => {
    const { error } = await sb.rpc("guest_rate_request", { p_token: S.token, p_request_id: id, p_rating: val, p_comment: $("#cmt", bg).value });
    if (error) return toast(errMsg(error), true);
    close(); await loadRequests(); renderRequests();
  };
}

async function setView(v) {
  S.view = v; chrome();
  if (v === "home") renderHome();
  else { await loadRequests(); renderRequests(); }
  window.scrollTo(0, 0);
}

(async function main() {
  initSession();
  chrome();
  $("#app").innerHTML = `<p class="muted">${tr("loading")}</p>`;
  $("#tabHome").onclick = () => setView("home");
  $("#tabReq").onclick = () => setView("requests");
  $("#langBtn").onclick = () => {
    S.lang = S.lang === "en" ? "hi" : "en";
    try { localStorage.setItem("hgs_lang", S.lang); } catch (e) {}
    setView(S.view);
  };
  try { await loadCatalogue(); } catch (e) { $("#app").innerHTML = `<div class="card">${tr("loadErr")}</div>`; return; }
  setView("home");
})();
