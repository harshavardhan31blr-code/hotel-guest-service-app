// Staff dashboard: queue (US03), status changes (US04), assignment + My Tasks (US07), overdue (US08),
// report (US10), lost items (US15), catalogue (US01) and offers (US14) management.
const ST = { rid: 0, me: null, tab: "queue", staff: [], timer: null, filter: "active" };
const REQ_COLS = "id,request_no,service_name,category_name,room_no,notes,status,target_minutes,created_at,due_at,assigned_to,assigned_at,started_at,completed_at,is_late,rating,rating_comment,started_by,completed_by";

const who = id => { const p = ST.staff.find(x => x.id === id); return p ? p.full_name : "someone"; };
const staffLabel = s => `${s.full_name} (${s.department || s.role})`;
const isMgr = () => ST.me && ST.me.role === "manager";
const canAssign = () => ST.me && (ST.me.role === "manager" || ST.me.role === "supervisor");

function showLogin(msg) {
  $("#outBtn").classList.add("hide"); $("#who").textContent = "";
  clearInterval(ST.timer);
  $("#app").innerHTML = `<div class="card login"><div class="big">Staff sign in</div>
    <p class="muted">For hotel staff only. Guests do not need to sign in: use the QR card in your room.</p>
    ${msg ? `<p style="color:var(--bad)">${esc(msg)}</p>` : ""}
    <form id="lf"><label for="em">Username</label><input id="em" type="text" required autocomplete="username" autocapitalize="none" placeholder="manager, supervisor, staff1 or staff2">
    <label for="pw">Password</label><input id="pw" type="password" required autocomplete="current-password">
    <p><button class="btn" style="width:100%">Sign in</button></p></form></div>`;
  $("#lf").onsubmit = async e => {
    e.preventDefault();
    let em = $("#em").value.trim().toLowerCase();
    em = em.trim().toLowerCase();
    if (!em.includes("@")) em += "@hotel.demo";
    const { error } = await sb.auth.signInWithPassword({ email: em, password: $("#pw").value });
    if (error) return showLogin("Wrong username or password.");
    boot();
  };
}

// Each kind of login gets its own colours so it is obvious who is signed in.
function themeFor(p) {
  if (p.role === "manager") return "manager";
  if (p.role === "supervisor") return "supervisor";
  return { "Housekeeping": "housekeeping", "Maintenance": "maintenance", "Food and Beverage": "fnb", "Front Office": "frontoffice", "Laundry": "laundry" }[p.department] || "manager";
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  const { data: prof } = await sb.from("staff_profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (!prof || !prof.active) {
    // Signed in but not staff (for example a guest account): the dashboard stays hidden.
    await sb.auth.signOut();
    return showLogin("This account does not have staff access.");
  }
  ST.me = prof;
  document.body.dataset.theme = themeFor(prof);
  $("#who").textContent = `${prof.full_name} · ${prof.department || ""} ${prof.role}`;
  $("#outBtn").classList.remove("hide");
  $("#outBtn").onclick = async () => { await sb.auth.signOut(); ST.me = null; ST.rid++; delete document.body.dataset.theme; showLogin(); };
  const { data: sl } = await sb.from("staff_profiles").select("id,full_name,role,department").eq("active", true).order("full_name");
  ST.staff = sl || [];
  ST.tab = "queue";
  render();
}

function tabs() {
  const t = [["queue", "Open requests"], ["mine", "My tasks"], ["lost", "Lost & found"]];
  if (isMgr()) t.push(["report", "Daily report"], ["catalogue", "Catalogue"], ["offers", "Offers"], ["cards", "Room QR cards"]);
  return `<div class="tabbar">${t.map(([k, l]) => `<button data-tab="${k}" class="${ST.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
}

async function render() {
  clearInterval(ST.timer);
  ST.rid++;
  $("#app").innerHTML = tabs() + `<div id="pane"><p class="muted">Loading...</p></div>`;
  $$("[data-tab]").forEach(b => b.onclick = () => {
    if (b.dataset.tab === "cards") { location.href = "cards.html"; return; }
    ST.tab = b.dataset.tab; render();
  });
  const fn = { queue: paneQueue, mine: paneMine, lost: paneLost, report: paneReport, catalogue: paneCatalogue, offers: paneOffers }[ST.tab];
  await fn();
}

function reqCard(r) {
  if (!ST.me) return "";
  const overdue = r.status !== "Completed" && new Date(r.due_at) < new Date();
  const assignee = ST.staff.find(s => s.id === r.assigned_to);
  let actions = "";
  const mine = r.assigned_to === ST.me.id;
  if (r.status === "Open" && (!r.assigned_to || mine || canAssign())) actions += `<button class="btn sm" data-start="${r.id}">Start</button>`;
  if (r.status === "In Progress" && (mine || canAssign())) actions += `<button class="btn sm ok" data-done="${r.id}">Complete</button>`;
  if (canAssign() && r.status !== "Completed") {
    const sug = ST.staff.filter(x => x.department === r.category_name);
    const rest = ST.staff.filter(x => x.department !== r.category_name);
    const opt = x => `<option value="${x.id}" ${x.id === r.assigned_to ? "selected" : ""}>${esc(staffLabel(x))}</option>`;
    actions += `<div class="assignbox"><label for="as${r.id}">Assign to</label><select id="as${r.id}" data-assign="${r.id}"><option value="">Choose a staff member...</option>` +
      (sug.length ? `<optgroup label="Suggested: ${esc(r.category_name)} team">${sug.map(opt).join("")}</optgroup>` : "") +
      `<optgroup label="${sug.length ? "Everyone else" : "All staff"}">${rest.map(opt).join("")}</optgroup></select></div>`;
  }
  const badges = `<span class="status s-${r.status.replace(" ", "")}">${r.status}</span>` +
    (overdue ? ` <span class="status overdue">Overdue ${minutesBetween(r.due_at, new Date())} min</span>` : "") +
    (r.status === "Completed" && r.is_late ? ` <span class="status late">Late completion</span>` : "");
  return `<div class="card req ${overdue ? "over" : ""}">
    <div class="row between"><b class="title">${esc(r.request_no)} · Room ${esc(r.room_no)} · ${esc(r.service_name)}</b><span>${badges}</span></div>
    <div class="muted">${esc(r.category_name)} · raised ${fmtTime(r.created_at)} (${ago(r.created_at)}) · target ${r.target_minutes} min, due ${fmtTime(r.due_at)}</div>
    ${r.notes ? `<div>“${esc(r.notes)}”</div>` : ""}
    <div class="muted">Assigned to: ${assignee ? esc(staffLabel(assignee)) : "nobody yet"}
      ${r.started_at ? " · started " + fmtTime(r.started_at) + " by " + esc(who(r.started_by)) : ""}${r.completed_at ? " · completed " + fmtTime(r.completed_at) + " by " + esc(who(r.completed_by)) : ""}</div>
    ${r.rating ? `<div>Guest rating: <span class="stars">${stars(r.rating)}</span> ${r.rating_comment ? "“" + esc(r.rating_comment) + "”" : ""}</div>` : ""}
    ${actions ? `<div class="row" style="margin-top:8px">${actions}</div>` : ""}</div>`;
}

function wireReqActions() {
  $$("[data-start]").forEach(b => b.onclick = () => act("staff_start_request", { p_id: b.dataset.start }));
  $$("[data-done]").forEach(b => b.onclick = () => act("staff_complete_request", { p_id: b.dataset.done }));
  $$("[data-assign]").forEach(s => s.onchange = () => s.value && act("staff_assign_request", { p_id: s.dataset.assign, p_staff: s.value }, "Assigned"));
}
async function act(fn, args, okMsg) {
  const { error } = await sb.rpc(fn, args);
  if (error) toast(error.message, true); else if (okMsg) toast(okMsg);
  (ST.tab === "mine" ? paneMine : paneQueue)(true);
}

async function paneQueue(quiet) {
  const rid = ST.rid;
  const f = ST.filter;
  let q = sb.from("requests").select(REQ_COLS);
  if (f === "active") q = q.neq("status", "Completed").order("created_at", { ascending: true });
  else if (f === "Open") q = q.eq("status", "Open").order("created_at", { ascending: true });
  else if (f === "In Progress") q = q.eq("status", "In Progress").order("created_at", { ascending: true });
  else q = q.eq("status", "Completed").order("completed_at", { ascending: false }).limit(50);
  const { data, error } = await q;
  if (rid !== ST.rid) return;
  if (error) return toast(error.message, true);
  const pills = [["active", "All active"], ["Open", "Open"], ["In Progress", "In progress"], ["done", "Completed"]];
  $("#pane").innerHTML = `<div class="row" style="margin-bottom:10px">${pills.map(([k, l]) => `<button class="pill ${f === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("")}
    <button class="btn sm ghost" id="refQ">Refresh</button><span class="muted">${f === "done" ? "Latest 50, newest first" : "Oldest first"} · ${data.length} request(s) · updated ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span></div>
    ${data.length ? `<div class="reqlist">${data.map(reqCard).join("")}</div>` : `<div class="card muted">Nothing here.</div>`}`;
  $$("[data-f]").forEach(b => b.onclick = () => { ST.filter = b.dataset.f; paneQueue(); });
  $("#refQ").onclick = () => paneQueue();
  wireReqActions();
}

async function paneMine() {
  const rid = ST.rid;
  if (!ST.me) return;
  const { data, error } = await sb.from("requests").select(REQ_COLS).eq("assigned_to", ST.me.id).neq("status", "Completed").order("created_at", { ascending: true });
  if (rid !== ST.rid) return;
  if (error) return toast(error.message, true);
  $("#pane").innerHTML = `<div class="row between"><h2 style="margin:0">My tasks</h2><button class="btn sm ghost" id="refM">Refresh</button></div><div class="muted" style="margin:6px 0 8px">Only requests assigned to you appear here.</div>` +
    (data.length ? `<div class="reqlist">${data.map(reqCard).join("")}</div>` : `<div class="card muted">No tasks assigned to you.</div>`);
  $("#refM").onclick = () => paneMine();
  wireReqActions();
}

async function paneLost() {
  const rid = ST.rid;
  const { data, error } = await sb.from("lost_items").select("*").order("created_at", { ascending: false }).limit(100);
  if (rid !== ST.rid) return;
  if (error) return toast(error.message, true);
  $("#pane").innerHTML = `<div class="card"><b>Log an item found in a room</b>
    <div class="row" style="margin-top:6px"><div style="flex:1;min-width:110px"><label>Room</label><input id="liRoom" maxlength="8"></div>
    <div style="flex:1;min-width:140px"><label>Date found</label><input id="liDate" type="date" value="${todayIST()}"></div></div>
    <label>Description</label><input id="liDesc" maxlength="200" placeholder="Black wallet, phone charger...">
    <p><button class="btn" id="liAdd">Save item</button></p></div>
    <div class="tablewrap"><table><thead><tr><th>Room</th><th>Found</th><th>Description</th><th>Status</th><th></th></tr></thead><tbody>
    ${data.map(i => `<tr><td>${esc(i.room_no)}</td><td>${esc(i.found_date)}</td><td>${esc(i.description)}</td>
      <td><span class="status ${i.status === "Returned" ? "s-Completed" : "s-Open"}">${i.status}</span>${i.returned_to ? `<div class="muted">to ${esc(i.returned_to)}, ${fmtTime(i.returned_at)}</div>` : ""}</td>
      <td>${i.status === "Found" ? `<button class="btn sm ok" data-ret="${i.id}">Mark returned</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No items logged.</td></tr>`}
    </tbody></table></div>`;
  $("#liAdd").onclick = async () => {
    const room = $("#liRoom").value.trim().toUpperCase(), desc = $("#liDesc").value.trim();
    if (!room || !desc) return toast("Room and description are required", true);
    const { error } = await sb.from("lost_items").insert({ room_no: room, description: desc, found_date: $("#liDate").value || todayIST() });
    if (error) return toast(error.message, true);
    toast("Item logged"); paneLost();
  };
  $$("[data-ret]").forEach(b => b.onclick = async () => {
    const bg = document.createElement("div");
    bg.className = "sheet-bg";
    bg.innerHTML = `<div class="sheet"><div class="big">Mark as returned</div>
      <label for="retTo">Returned to (guest name)</label><input id="retTo" maxlength="80" autofocus>
      <div class="row" style="margin-top:14px"><button class="btn ok" id="retOk">Mark returned</button><button class="btn ghost" id="retNo">Cancel</button></div></div>`;
    document.body.appendChild(bg);
    $("#retNo", bg).onclick = () => bg.remove();
    $("#retOk", bg).onclick = async () => {
      const who = $("#retTo", bg).value.trim() || "Guest";
      const { error } = await sb.from("lost_items").update({ status: "Returned", returned_to: who, returned_at: new Date().toISOString() }).eq("id", b.dataset.ret);
      bg.remove();
      if (error) return toast(error.message, true);
      toast("Marked returned"); paneLost();
    };
  });
}

async function paneReport() {
  const rid = ST.rid;
  const date = ST.reportDate || todayIST();
  $("#pane").innerHTML = `<div class="row"><label style="margin:0">Date</label><input type="date" id="rd" value="${date}" style="width:auto"><button class="btn sm" id="rgo">Show report</button></div><div id="rbody"></div>`;
  const run = async () => {
    ST.reportDate = $("#rd").value;
    const { data: r, error } = await sb.rpc("manager_daily_report", { p_date: ST.reportDate });
    if (rid !== ST.rid) return;
    if (error) return toast(error.message, true);
    const m = v => (v === null || v === undefined ? "n/a" : v);
    $("#rbody").innerHTML = `<h2>Summary for ${esc(r.date)}</h2><div class="kpis">
      <div class="kpi"><b>${r.total}</b>Total requests</div>
      <div class="kpi"><b>${r.completed}</b>Completed</div>
      <div class="kpi"><b>${r.still_open}</b>Still open</div>
      <div class="kpi"><b style="color:var(--bad)">${r.overdue}</b>Overdue now</div>
      <div class="kpi"><b style="color:var(--bad)">${r.late_completions}</b>Late completions</div>
      <div class="kpi"><b>${m(r.avg_response_minutes)}</b>Avg response time (min)</div>
      <div class="kpi"><b>${m(r.avg_rating)}</b>Average rating</div></div>
      <h2>Average rating per service category</h2>
      <div class="tablewrap"><table><thead><tr><th>Category</th><th>Requests</th><th>Rated</th><th>Avg rating</th></tr></thead><tbody>
      ${r.by_category.map(c => `<tr><td>${esc(c.category)}</td><td>${c.requests}</td><td>${c.rated}</td><td>${c.avg_rating === null ? "no ratings" : `<span class="stars">${stars(Math.round(c.avg_rating))}</span> ${c.avg_rating}`}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">No requests on this day.</td></tr>`}
      </tbody></table></div>`;
  };
  $("#rgo").onclick = run; run();
}

async function paneCatalogue() {
  const rid = ST.rid;
  const [c, s] = await Promise.all([sb.from("service_categories").select("*").order("sort_order"), sb.from("services").select("*").order("category_id").order("id")]);
  if (rid !== ST.rid) return;
  if (c.error || s.error) return toast((c.error || s.error).message, true);
  const catOpts = sel => c.data.map(x => `<option value="${x.id}" ${x.id === sel ? "selected" : ""}>${esc(x.name_en)}</option>`).join("");
  $("#pane").innerHTML = `<div class="card"><b>Add a service</b><div class="row" style="margin-top:6px">
      <div style="flex:2;min-width:150px"><label>Name (English)</label><input id="nEn"></div>
      <div style="flex:2;min-width:150px"><label>Name (Hindi)</label><input id="nHi"></div>
      <div style="flex:1;min-width:130px"><label>Category</label><select id="nCat">${catOpts()}</select></div>
      <div style="flex:1;min-width:90px"><label>Target (min)</label><input id="nMin" type="number" min="1" value="30"></div></div>
      <p><button class="btn" id="nAdd">Add service</button></p></div>
    <p class="muted">${s.data.length} services. Changes apply to new requests only: requests already raised keep the target time they were given.</p>
    <div class="tablewrap"><table><thead><tr><th>Category</th><th>English</th><th>Hindi</th><th>Target</th><th>Active</th><th></th></tr></thead><tbody>
    ${s.data.map(x => `<tr data-row="${x.id}"><td><select data-f="category_id">${catOpts(x.category_id)}</select></td>
      <td><input data-f="name_en" value="${esc(x.name_en)}"></td><td><input data-f="name_hi" value="${esc(x.name_hi)}"></td>
      <td><input data-f="target_minutes" type="number" min="1" value="${x.target_minutes}" style="width:80px"></td>
      <td><input data-f="active" type="checkbox" ${x.active ? "checked" : ""} style="width:auto"></td>
      <td><button class="btn sm" data-save="${x.id}">Save</button></td></tr>`).join("")}</tbody></table></div>`;
  $("#nAdd").onclick = async () => {
    const row = { name_en: $("#nEn").value.trim(), name_hi: $("#nHi").value.trim(), category_id: +$("#nCat").value, target_minutes: +$("#nMin").value };
    if (!row.name_en || !row.name_hi || !(row.target_minutes > 0)) return toast("English name, Hindi name and target time are required", true);
    const { error } = await sb.from("services").insert(row);
    if (error) return toast(error.message, true);
    toast("Service added"); paneCatalogue();
  };
  $$("[data-save]").forEach(b => b.onclick = async () => {
    const tr = $(`[data-row="${b.dataset.save}"]`);
    const g = f => $(`[data-f="${f}"]`, tr);
    const upd = { category_id: +g("category_id").value, name_en: g("name_en").value.trim(), name_hi: g("name_hi").value.trim(), target_minutes: +g("target_minutes").value, active: g("active").checked };
    if (!upd.name_en || !upd.name_hi || !(upd.target_minutes > 0)) return toast("Names and a positive target time are required", true);
    const { error } = await sb.from("services").update(upd).eq("id", b.dataset.save);
    if (error) return toast(error.message, true);
    toast("Saved");
  });
}

async function paneOffers() {
  const rid = ST.rid;
  const { data, error } = await sb.from("offers").select("*").order("valid_to", { ascending: false });
  if (rid !== ST.rid) return;
  if (error) return toast(error.message, true);
  const today = todayIST();
  $("#pane").innerHTML = `<div class="card"><b>Add an offer</b>
    <label>Title</label><input id="oT" maxlength="80"><label>Description</label><textarea id="oD" maxlength="300"></textarea>
    <div class="row"><div style="flex:1"><label>Shown from</label><input id="oF" type="date" value="${today}"></div><div style="flex:1"><label>Hidden after</label><input id="oU" type="date"></div></div>
    <p><button class="btn" id="oAdd">Publish offer</button></p></div>
    <div class="tablewrap"><table><thead><tr><th>Offer</th><th>From</th><th>Until</th><th>State</th><th></th></tr></thead><tbody>
    ${data.map(o => {
      const live = o.active && o.valid_from <= today && today <= o.valid_to;
      return `<tr><td><b>${esc(o.title)}</b><div class="muted">${esc(o.description)}</div></td><td>${o.valid_from}</td><td>${o.valid_to}</td>
      <td><span class="status ${live ? "s-Completed" : "s-Open"}">${live ? "Showing" : o.valid_to < today ? "Expired" : o.active ? "Scheduled" : "Hidden"}</span></td>
      <td><button class="btn sm ghost" data-tog="${o.id}" data-act="${o.active}">${o.active ? "Hide" : "Show"}</button></td></tr>`;
    }).join("")}</tbody></table></div>`;
  $("#oAdd").onclick = async () => {
    const row = { title: $("#oT").value.trim(), description: $("#oD").value.trim(), valid_from: $("#oF").value, valid_to: $("#oU").value };
    if (!row.title || !row.description || !row.valid_from || !row.valid_to) return toast("All fields are required", true);
    if (row.valid_to < row.valid_from) return toast("End date must be on or after the start date", true);
    const { error } = await sb.from("offers").insert(row);
    if (error) return toast(error.message, true);
    toast("Offer published"); paneOffers();
  };
  $$("[data-tog]").forEach(b => b.onclick = async () => {
    const { error } = await sb.from("offers").update({ active: b.dataset.act !== "true" }).eq("id", b.dataset.tog);
    if (error) return toast(error.message, true);
    paneOffers();
  });
}

boot();
