(() => {
  const STORAGE_KEY = "video-meeting-assistant:v1";

  const PREP_CHECKLIST_DEFAULT = [
    "发送会议议程与材料链接",
    "明确会议目标与预期输出",
    "确认关键决策人到场",
    "检查麦克风/摄像头/网络",
    "准备问题清单与风险点",
    "会后 24 小时内发出纪要与待办",
  ].map((text) => ({ id: uid(), text, done: false }));

  const $ = (id) => document.getElementById(id);

  const el = {
    btnNew: $("btnNew"),
    btnNewInline: $("btnNewInline"),
    btnDelete: $("btnDelete"),
    btnCopyMd: $("btnCopyMd"),
    btnDownloadMd: $("btnDownloadMd"),
    btnSave: $("btnSave"),

    search: $("search"),
    meetingList: $("meetingList"),
    status: $("status"),

    emptyState: $("emptyState"),
    editor: $("editor"),

    title: $("title"),
    startAt: $("startAt"),
    duration: $("duration"),
    platform: $("platform"),
    meetingLink: $("meetingLink"),

    tabPre: $("tabPre"),
    tabPost: $("tabPost"),
    viewPre: $("viewPre"),
    viewPost: $("viewPost"),

    participants: $("participants"),
    addParticipant: $("addParticipant"),

    agenda: $("agenda"),
    addAgenda: $("addAgenda"),

    materials: $("materials"),
    addMaterial: $("addMaterial"),

    prepChecklist: $("prepChecklist"),

    notes: $("notes"),
    btnNoteTemplate: $("btnNoteTemplate"),

    decisions: $("decisions"),
    addDecision: $("addDecision"),

    actions: $("actions"),
    addAction: $("addAction"),
  };

  const state = {
    meetings: [],
    activeId: null,
    filter: "",
    activeTab: "pre",
    saveTimer: null,
  };

  function uid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return "m_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
  }

  function nowLocalInputValue() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const yyyy = d.getFullYear();
    const mm = pad(d.getMonth() + 1);
    const dd = pad(d.getDate());
    const hh = pad(d.getHours());
    const min = pad(d.getMinutes());
    return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.meetings)) return;
      state.meetings = parsed.meetings;
      state.activeId = parsed.activeId || (state.meetings[0]?.id ?? null);
      state.activeTab = parsed.activeTab || "pre";
      state.filter = "";
    } catch {
      state.meetings = [];
      state.activeId = null;
    }
  }

  function persist() {
    const payload = {
      meetings: state.meetings,
      activeId: state.activeId,
      activeTab: state.activeTab,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function toast(msg) {
    el.status.textContent = msg;
    const ts = Date.now();
    el.status.dataset.ts = String(ts);
    setTimeout(() => {
      if (el.status.dataset.ts === String(ts)) el.status.textContent = "";
    }, 2200);
  }

  function scheduleSave() {
    if (state.saveTimer) clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      persist();
      toast("已自动保存");
      state.saveTimer = null;
    }, 450);
  }

  function activeMeeting() {
    return state.meetings.find((m) => m.id === state.activeId) || null;
  }

  function setActive(id) {
    state.activeId = id;
    persist();
    render();
  }

  function createMeeting() {
    const id = uid();
    const meeting = {
      id,
      title: "",
      startAt: nowLocalInputValue(),
      durationMinutes: 60,
      platform: "",
      meetingLink: "",
      participants: [{ id: uid(), name: "", role: "", contact: "" }],
      agendaItems: [""],
      materials: [{ id: uid(), label: "", url: "" }],
      prepChecklist: PREP_CHECKLIST_DEFAULT.map((x) => ({ ...x, id: uid() })),
      notes: "",
      decisions: [""],
      actionItems: [
        { id: uid(), text: "", owner: "", dueDate: "", status: "todo" },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.meetings = [meeting, ...state.meetings];
    state.activeId = id;
    state.activeTab = "pre";
    persist();
    render();
    toast("已创建会议");
  }

  function deleteActive() {
    const m = activeMeeting();
    if (!m) return;
    const ok = confirm(`删除“${m.title || "未命名会议"}”？此操作不可恢复。`);
    if (!ok) return;
    state.meetings = state.meetings.filter((x) => x.id !== m.id);
    state.activeId = state.meetings[0]?.id ?? null;
    persist();
    render();
    toast("已删除");
  }

  function fmtDateTime(value) {
    if (!value) return "";
    const d = new Date(value);
    if (isNaN(d.getTime())) return value;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function statsForMeeting(m) {
    const actions = (m.actionItems || []).filter((x) => (x.text || "").trim());
    const done = actions.filter((x) => x.status === "done").length;
    return { done, total: actions.length };
  }

  function filteredMeetings() {
    const q = state.filter.trim().toLowerCase();
    if (!q) return state.meetings;
    return state.meetings.filter((m) => {
      const t = (m.title || "").toLowerCase();
      const p = (m.participants || [])
        .map((x) => `${x.name || ""} ${x.role || ""} ${x.contact || ""}`)
        .join(" ")
        .toLowerCase();
      return t.includes(q) || p.includes(q);
    });
  }

  function renderMeetingList() {
    el.meetingList.innerHTML = "";
    const list = filteredMeetings();
    if (list.length === 0) {
      const div = document.createElement("div");
      div.className = "hint";
      div.style.padding = "8px";
      div.textContent = state.meetings.length ? "没有匹配的会议" : "还没有会议";
      el.meetingList.appendChild(div);
      return;
    }

    for (const m of list) {
      const item = document.createElement("div");
      item.className = "item" + (m.id === state.activeId ? " item--active" : "");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.addEventListener("click", () => setActive(m.id));
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") setActive(m.id);
      });

      const title = document.createElement("div");
      title.className = "item__title";
      title.textContent = m.title || "未命名会议";

      const meta = document.createElement("div");
      meta.className = "item__meta";

      const t1 = document.createElement("span");
      t1.textContent = fmtDateTime(m.startAt);

      const s = statsForMeeting(m);
      const b = document.createElement("span");
      b.className = "badge" + (s.total > 0 && s.done === s.total ? " badge--ok" : "");
      b.textContent = s.total ? `待办 ${s.done}/${s.total}` : "无待办";

      meta.appendChild(t1);
      meta.appendChild(b);

      item.appendChild(title);
      item.appendChild(meta);
      el.meetingList.appendChild(item);
    }
  }

  function setTab(tab) {
    state.activeTab = tab;
    el.tabPre.setAttribute("aria-selected", tab === "pre" ? "true" : "false");
    el.tabPost.setAttribute("aria-selected", tab === "post" ? "true" : "false");
    el.viewPre.hidden = tab !== "pre";
    el.viewPost.hidden = tab !== "post";
    persist();
  }

  function bindInput(input, getValue, setValue) {
    input.value = getValue() ?? "";
    input.oninput = () => {
      setValue(input.value);
      scheduleSave();
      renderMeetingList();
    };
  }

  function renderParticipants(m) {
    el.participants.innerHTML = "";

    const header = document.createElement("div");
    header.className = "row";
    header.innerHTML = `
      <div class="muted" style="grid-column: span 4">姓名</div>
      <div class="muted" style="grid-column: span 3">角色/部门</div>
      <div class="muted" style="grid-column: span 4">联系方式</div>
      <div class="muted" style="grid-column: span 1; text-align:right">操作</div>
    `;
    el.participants.appendChild(header);

    (m.participants || []).forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = "row";

      const name = document.createElement("input");
      name.className = "input";
      name.placeholder = "张三";
      name.value = p.name || "";
      name.style.gridColumn = "span 4";
      name.oninput = () => {
        p.name = name.value;
        touch(m);
      };

      const role = document.createElement("input");
      role.className = "input";
      role.placeholder = "产品/研发/客户";
      role.value = p.role || "";
      role.style.gridColumn = "span 3";
      role.oninput = () => {
        p.role = role.value;
        touch(m);
      };

      const contact = document.createElement("input");
      contact.className = "input";
      contact.placeholder = "邮箱/IM/电话";
      contact.value = p.contact || "";
      contact.style.gridColumn = "span 4";
      contact.oninput = () => {
        p.contact = contact.value;
        touch(m);
      };

      const actions = document.createElement("div");
      actions.className = "row__actions";
      actions.style.gridColumn = "span 1";

      const del = document.createElement("button");
      del.className = "iconbtn";
      del.type = "button";
      del.textContent = "删除";
      del.onclick = () => {
        m.participants.splice(idx, 1);
        if (m.participants.length === 0) m.participants.push({ id: uid(), name: "", role: "", contact: "" });
        touch(m);
        render();
      };

      actions.appendChild(del);

      row.appendChild(name);
      row.appendChild(role);
      row.appendChild(contact);
      row.appendChild(actions);

      el.participants.appendChild(row);
    });
  }

  function renderPills(container, arr, placeholder, onTouch) {
    container.innerHTML = "";
    (arr || []).forEach((val, idx) => {
      const pill = document.createElement("div");
      pill.className = "pill";

      const input = document.createElement("input");
      input.className = "input";
      input.placeholder = placeholder;
      input.value = val || "";
      input.oninput = () => {
        arr[idx] = input.value;
        onTouch();
      };

      const del = document.createElement("button");
      del.className = "iconbtn";
      del.type = "button";
      del.textContent = "删除";
      del.onclick = () => {
        arr.splice(idx, 1);
        if (arr.length === 0) arr.push("");
        onTouch();
        render();
      };

      pill.appendChild(input);
      pill.appendChild(del);
      container.appendChild(pill);
    });
  }

  function renderMaterials(m) {
    el.materials.innerHTML = "";

    const header = document.createElement("div");
    header.className = "row";
    header.innerHTML = `
      <div class="muted" style="grid-column: span 4">名称</div>
      <div class="muted" style="grid-column: span 7">链接</div>
      <div class="muted" style="grid-column: span 1; text-align:right">操作</div>
    `;
    el.materials.appendChild(header);

    (m.materials || []).forEach((x, idx) => {
      const row = document.createElement("div");
      row.className = "row";

      const label = document.createElement("input");
      label.className = "input";
      label.placeholder = "PRD/日报/数据看板";
      label.value = x.label || "";
      label.style.gridColumn = "span 4";
      label.oninput = () => {
        x.label = label.value;
        touch(m);
      };

      const url = document.createElement("input");
      url.className = "input";
      url.placeholder = "https://...";
      url.value = x.url || "";
      url.style.gridColumn = "span 7";
      url.oninput = () => {
        x.url = url.value;
        touch(m);
      };

      const actions = document.createElement("div");
      actions.className = "row__actions";
      actions.style.gridColumn = "span 1";

      const del = document.createElement("button");
      del.className = "iconbtn";
      del.type = "button";
      del.textContent = "删除";
      del.onclick = () => {
        m.materials.splice(idx, 1);
        if (m.materials.length === 0) m.materials.push({ id: uid(), label: "", url: "" });
        touch(m);
        render();
      };

      actions.appendChild(del);

      row.appendChild(label);
      row.appendChild(url);
      row.appendChild(actions);
      el.materials.appendChild(row);
    });
  }

  function renderChecklist(m) {
    el.prepChecklist.innerHTML = "";
    (m.prepChecklist || []).forEach((c, idx) => {
      const wrap = document.createElement("label");
      wrap.className = "check";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!c.done;
      cb.onchange = () => {
        c.done = cb.checked;
        touch(m);
        renderMeetingList();
      };

      const text = document.createElement("div");
      text.className = "check__text";
      text.textContent = c.text;

      const del = document.createElement("button");
      del.type = "button";
      del.className = "iconbtn";
      del.textContent = "×";
      del.style.marginLeft = "auto";
      del.onclick = (e) => {
        e.preventDefault();
        m.prepChecklist.splice(idx, 1);
        if (m.prepChecklist.length === 0) {
          m.prepChecklist = PREP_CHECKLIST_DEFAULT.map((x) => ({ ...x, id: uid() }));
        }
        touch(m);
        render();
      };

      wrap.appendChild(cb);
      wrap.appendChild(text);
      wrap.appendChild(del);
      el.prepChecklist.appendChild(wrap);
    });

    const add = document.createElement("button");
    add.type = "button";
    add.className = "btn btn--small";
    add.textContent = "添加自定义项";
    add.onclick = () => {
      const text = prompt("输入会前检查项：");
      if (!text || !text.trim()) return;
      m.prepChecklist.push({ id: uid(), text: text.trim(), done: false });
      touch(m);
      render();
    };
    el.prepChecklist.appendChild(add);
  }

  function renderActions(m) {
    el.actions.innerHTML = "";

    const header = document.createElement("div");
    header.className = "row";
    header.innerHTML = `
      <div class="muted" style="grid-column: span 5">待办</div>
      <div class="muted" style="grid-column: span 2">负责人</div>
      <div class="muted" style="grid-column: span 2">截止</div>
      <div class="muted" style="grid-column: span 2">状态</div>
      <div class="muted" style="grid-column: span 1; text-align:right">操作</div>
    `;
    el.actions.appendChild(header);

    (m.actionItems || []).forEach((a, idx) => {
      const row = document.createElement("div");
      row.className = "row";

      const text = document.createElement("input");
      text.className = "input";
      text.placeholder = "例如：周三前输出测试用例";
      text.value = a.text || "";
      text.style.gridColumn = "span 5";
      text.oninput = () => {
        a.text = text.value;
        touch(m);
        renderMeetingList();
      };

      const owner = document.createElement("input");
      owner.className = "input";
      owner.placeholder = "张三";
      owner.value = a.owner || "";
      owner.style.gridColumn = "span 2";
      owner.oninput = () => {
        a.owner = owner.value;
        touch(m);
      };

      const due = document.createElement("input");
      due.className = "input";
      due.type = "date";
      due.value = a.dueDate || "";
      due.style.gridColumn = "span 2";
      due.oninput = () => {
        a.dueDate = due.value;
        touch(m);
      };

      const status = document.createElement("select");
      status.className = "input";
      status.style.gridColumn = "span 2";
      status.innerHTML = `
        <option value="todo">未开始</option>
        <option value="doing">进行中</option>
        <option value="done">已完成</option>
      `;
      status.value = a.status || "todo";
      status.onchange = () => {
        a.status = status.value;
        touch(m);
        renderMeetingList();
      };

      const actions = document.createElement("div");
      actions.className = "row__actions";
      actions.style.gridColumn = "span 1";

      const del = document.createElement("button");
      del.className = "iconbtn";
      del.type = "button";
      del.textContent = "删除";
      del.onclick = () => {
        m.actionItems.splice(idx, 1);
        if (m.actionItems.length === 0) {
          m.actionItems.push({ id: uid(), text: "", owner: "", dueDate: "", status: "todo" });
        }
        touch(m);
        render();
      };

      actions.appendChild(del);

      row.appendChild(text);
      row.appendChild(owner);
      row.appendChild(due);
      row.appendChild(status);
      row.appendChild(actions);
      el.actions.appendChild(row);
    });
  }

  function touch(m) {
    m.updatedAt = new Date().toISOString();
    scheduleSave();
  }

  function renderEditor(m) {
    el.emptyState.hidden = true;
    el.editor.hidden = false;

    el.btnDelete.disabled = false;
    el.btnCopyMd.disabled = false;
    el.btnDownloadMd.disabled = false;

    bindInput(el.title, () => m.title, (v) => (m.title = v));
    bindInput(el.startAt, () => m.startAt, (v) => (m.startAt = v));
    bindInput(el.duration, () => m.durationMinutes, (v) => (m.durationMinutes = toInt(v)));
    el.duration.value = String(m.durationMinutes ?? "");

    el.platform.value = m.platform ?? "";
    el.platform.onchange = () => {
      m.platform = el.platform.value;
      touch(m);
    };

    bindInput(el.meetingLink, () => m.meetingLink, (v) => (m.meetingLink = v));

    renderParticipants(m);
    renderPills(el.agenda, m.agendaItems, "例如：进度同步 / 风险评审 / 决策点", () => touch(m));
    renderMaterials(m);
    renderChecklist(m);

    el.notes.value = m.notes || "";
    el.notes.oninput = () => {
      m.notes = el.notes.value;
      touch(m);
    };

    renderPills(el.decisions, m.decisions, "例如：本周五前灰度上线", () => touch(m));
    renderActions(m);

    setTab(state.activeTab);
  }

  function render() {
    renderMeetingList();

    const m = activeMeeting();
    const has = !!m;

    el.btnDelete.disabled = !has;
    el.btnCopyMd.disabled = !has;
    el.btnDownloadMd.disabled = !has;

    el.emptyState.hidden = has;
    el.editor.hidden = !has;

    if (has) renderEditor(m);
  }

  function toInt(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  }

  function mdEscape(s) {
    return (s ?? "").toString().replace(/\|/g, "\\|");
  }

  function mdLink(label, url) {
    const l = (label || "").trim();
    const u = (url || "").trim();
    if (!u) return l;
    return `[${l || u}](${u})`;
  }

  function toMarkdown(m) {
    const lines = [];
    const title = (m.title || "未命名会议").trim();
    lines.push(`# ${title}`);
    lines.push("");

    lines.push("## 基本信息");
    lines.push("");
    lines.push(`- 开始时间：${fmtDateTime(m.startAt) || ""}`);
    lines.push(`- 预计时长：${m.durationMinutes ? m.durationMinutes + " 分钟" : ""}`);
    lines.push(`- 平台：${m.platform || ""}`);
    lines.push(`- 会议链接/号：${m.meetingLink || ""}`);
    lines.push("");

    lines.push("## 参会人");
    lines.push("");
    const ps = (m.participants || []).filter((x) => (x.name || "").trim() || (x.role || "").trim() || (x.contact || "").trim());
    if (!ps.length) {
      lines.push("- （无）");
    } else {
      for (const p of ps) {
        const parts = [p.name, p.role].filter(Boolean).join(" / ");
        const tail = (p.contact || "").trim();
        lines.push(`- ${parts}${tail ? `（${tail}）` : ""}`);
      }
    }
    lines.push("");

    lines.push("## 会前准备");
    lines.push("");

    lines.push("### 议程");
    lines.push("");
    const agenda = (m.agendaItems || []).map((x) => (x || "").trim()).filter(Boolean);
    if (!agenda.length) lines.push("- （无）");
    else agenda.forEach((x, i) => lines.push(`- ${i + 1}. ${x}`));
    lines.push("");

    lines.push("### 材料/链接");
    lines.push("");
    const mats = (m.materials || []).filter((x) => (x.label || "").trim() || (x.url || "").trim());
    if (!mats.length) lines.push("- （无）");
    else mats.forEach((x) => lines.push(`- ${mdLink(mdEscape(x.label), x.url)}`));
    lines.push("");

    lines.push("### 会前检查清单");
    lines.push("");
    const checks = (m.prepChecklist || []).filter((x) => (x.text || "").trim());
    if (!checks.length) lines.push("- （无）");
    else checks.forEach((c) => lines.push(`- ${c.done ? "[x]" : "[ ]"} ${c.text}`));
    lines.push("");

    lines.push("## 会后跟进");
    lines.push("");

    lines.push("### 纪要要点");
    lines.push("");
    const notes = (m.notes || "").trim();
    if (!notes) lines.push("（待补充）");
    else lines.push(notes);
    lines.push("");

    lines.push("### 关键结论/决策");
    lines.push("");
    const ds = (m.decisions || []).map((x) => (x || "").trim()).filter(Boolean);
    if (!ds.length) lines.push("- （无）");
    else ds.forEach((x) => lines.push(`- ${x}`));
    lines.push("");

    lines.push("### 待办事项");
    lines.push("");
    const actions = (m.actionItems || []).filter((x) => (x.text || "").trim());
    if (!actions.length) {
      lines.push("- （无）");
    } else {
      lines.push("| 待办 | 负责人 | 截止 | 状态 |");
      lines.push("| --- | --- | --- | --- |");
      for (const a of actions) {
        const s = a.status === "done" ? "已完成" : a.status === "doing" ? "进行中" : "未开始";
        lines.push(`| ${mdEscape(a.text)} | ${mdEscape(a.owner)} | ${mdEscape(a.dueDate)} | ${s} |`);
      }
    }

    lines.push("");
    lines.push("---");
    lines.push(`最后更新：${fmtDateTime(m.updatedAt)}`);
    lines.push("");

    return lines.join("\n");
  }

  async function copyMarkdown() {
    const m = activeMeeting();
    if (!m) return;
    const md = toMarkdown(m);

    try {
      await navigator.clipboard.writeText(md);
      toast("已复制到剪贴板");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = md;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast("已复制到剪贴板");
    }
  }

  function downloadMarkdown() {
    const m = activeMeeting();
    if (!m) return;
    const md = toMarkdown(m);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    const safeTitle = (m.title || "meeting").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
    a.href = URL.createObjectURL(blob);
    a.download = `${safeTitle || "meeting"}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
    toast("已开始下载");
  }

  function noteTemplate() {
    const m = activeMeeting();
    if (!m) return;
    const agenda = (m.agendaItems || []).map((x) => (x || "").trim()).filter(Boolean);
    const parts = [];
    parts.push("【讨论要点】");
    if (agenda.length) {
      agenda.forEach((x, i) => parts.push(`${i + 1}. ${x}：`));
    } else {
      parts.push("- ");
    }
    parts.push("");
    parts.push("【风险与阻塞】");
    parts.push("- ");
    parts.push("");
    parts.push("【需要同步的人/事项】");
    parts.push("- ");

    const template = parts.join("\n");
    if ((m.notes || "").trim()) {
      const ok = confirm("当前已有纪要内容，仍要覆盖为模板吗？");
      if (!ok) return;
    }
    m.notes = template;
    touch(m);
    render();
    toast("已生成纪要模板");
  }

  function wireEvents() {
    el.btnNew.onclick = createMeeting;
    el.btnNewInline.onclick = createMeeting;
    el.btnDelete.onclick = deleteActive;
    el.btnCopyMd.onclick = copyMarkdown;
    el.btnDownloadMd.onclick = downloadMarkdown;

    el.tabPre.onclick = () => setTab("pre");
    el.tabPost.onclick = () => setTab("post");

    el.search.oninput = () => {
      state.filter = el.search.value;
      renderMeetingList();
    };

    el.addParticipant.onclick = () => {
      const m = activeMeeting();
      if (!m) return;
      m.participants.push({ id: uid(), name: "", role: "", contact: "" });
      touch(m);
      render();
    };

    el.addAgenda.onclick = () => {
      const m = activeMeeting();
      if (!m) return;
      m.agendaItems = m.agendaItems || [];
      m.agendaItems.push("");
      touch(m);
      render();
    };

    el.addMaterial.onclick = () => {
      const m = activeMeeting();
      if (!m) return;
      m.materials = m.materials || [];
      m.materials.push({ id: uid(), label: "", url: "" });
      touch(m);
      render();
    };

    el.addDecision.onclick = () => {
      const m = activeMeeting();
      if (!m) return;
      m.decisions = m.decisions || [];
      m.decisions.push("");
      touch(m);
      render();
    };

    el.addAction.onclick = () => {
      const m = activeMeeting();
      if (!m) return;
      m.actionItems = m.actionItems || [];
      m.actionItems.push({ id: uid(), text: "", owner: "", dueDate: "", status: "todo" });
      touch(m);
      render();
    };

    el.btnSave.onclick = () => {
      persist();
      toast("已保存");
    };

    el.btnNoteTemplate.onclick = noteTemplate;

    window.addEventListener("beforeunload", () => {
      if (state.saveTimer) persist();
    });
  }

  function bootstrap() {
    load();
    wireEvents();
    render();
  }

  bootstrap();
})();
