const byId = id => document.getElementById(id);

const state = { columns: ['backlog', 'doing', 'done'], tasks: [] };

async function api(path, opts) {
  const r = await fetch(path, { credentials: 'include', ...opts });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

async function loadBoard() {
  const data = await api('/api/tasks');
  state.columns = data.columns;
  state.tasks = data.tasks;
  renderBoard();
}

function renderBoard() {
  for (const col of state.columns) {
    const ul = byId(`col-${col}`);
    ul.innerHTML = '';
    const tasks = state.tasks.filter(t => t.column === col);
    for (const t of tasks) {
      const li = document.createElement('li');
      li.className = 'card';
      li.draggable = true;
      li.dataset.id = t.id;
      const prBadge = t.priority ? `<span class="prio p-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span>` : '';
      li.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">`+
                     `<div style="flex:1;display:flex;gap:8px;align-items:center"><button class=\"link title\" style=\"all:unset;cursor:pointer;color:#9ad\"><strong>${escapeHtml(t.title)}</strong></button>${prBadge}</div>`+
                     `${col==='backlog' ? '<button class=\"del\" title=\"Delete\">✕</button>' : ''}`+
                     `</div>`+
                     `<div style=\"opacity:.8;margin-top:4px;white-space:pre-wrap\">${escapeHtml((t.description||'').slice(0,500))}</div>`+
                     `${t.note ? `<div style=\"opacity:.7;margin-top:6px;white-space:pre-wrap\"><em>Note:</em> ${escapeHtml((t.note||'').slice(0,500))}</div>` : ''}`;
      // open editor on title click or body click
      li.querySelector('button.title')?.addEventListener('click', () => openEditor(t.id));
      li.querySelector('div:nth-child(2)')?.addEventListener('click', (e) => { if (!(e.target.closest('button'))) openEditor(t.id); });
      if (col === 'backlog') {
        const delBtn = li.querySelector('button.del');
        delBtn?.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = li.dataset.id;
          try {
            await api(`/api/tasks/${id}`, { method: 'DELETE' });
            state.tasks = state.tasks.filter(x => x.id !== id);
            renderBoard();
          } catch (err) {
            console.error(err);
            alert('Failed to delete task');
          }
        });
      }
      attachDrag(li);
      ul.appendChild(li);
    }
    attachDrop(ul, col);
  }
}

function attachDrag(el) {
  el.addEventListener('dragstart', e => {
    el.classList.add('dragging');
    e.dataTransfer.setData('text/plain', el.dataset.id);
  });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
}

function attachDrop(listEl, col) {
  listEl.addEventListener('dragover', e => {
    e.preventDefault();
    listEl.classList.add('dragover');
  });
  listEl.addEventListener('dragleave', () => listEl.classList.remove('dragover'));
  listEl.addEventListener('drop', async e => {
    e.preventDefault();
    listEl.classList.remove('dragover');
    const id = e.dataTransfer.getData('text/plain');
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    await api(`/api/tasks/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ column: col }) });
    task.column = col;
    renderBoard();
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;' }[s]));
}

async function refreshAuthUI() {
  const { user } = await api('/api/me');
  byId('login').style.display = user ? 'none' : 'inline-block';
  byId('logout').style.display = user ? 'inline-block' : 'none';
}

async function loadEmails() {
  const q = byId('search').value.trim();
  const data = await api(`/api/gmail/messages${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const ul = byId('emails');
  ul.innerHTML = '';
  for (const m of data.messages) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = 'Add to Backlog';
    btn.addEventListener('click', () => importEmail(m.id));
    li.innerHTML = `<div style="font-weight:600">${escapeHtml(m.subject)}</div><div style="opacity:.8">${escapeHtml(m.from || '')}</div><div style="opacity:.7;margin-top:4px">${escapeHtml(m.snippet || '')}</div>`;
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

async function importEmail(id) {
  const t = await api('/api/gmail/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messageId: id }) });
  // if existed, just ensure local state has it once
  const existingIdx = state.tasks.findIndex(x => x?.meta?.gmail?.id === id);
  if (existingIdx === -1) {
    state.tasks.push(t);
  } else {
    state.tasks[existingIdx] = t;
  }
  renderBoard();
}

// simple modal editor
let editingId = null;
function openEditor(id){
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  editingId = id;
  byId('edit-title').value = t.title || '';
  byId('edit-priority').value = t.priority || 'medium';
  byId('edit-desc').value = t.description || '';
  byId('edit-note').value = t.note || '';
  byId('modal').style.display = 'flex';
  validateEditor();
}

async function saveEditor(){
  if (!editingId) return closeEditor();
  const title = byId('edit-title').value.trim();
  const description = byId('edit-desc').value;
  const priority = byId('edit-priority').value;
  let note = byId('edit-note').value || '';
  if (note.length > 500) note = note.slice(0,500);
  if (!title || !description.trim()) {
    alert('Title and Description are required.');
    return;
  }
  await api(`/api/tasks/${editingId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description, priority, note }) });
  const t = state.tasks.find(x => x.id === editingId);
  if (t) { t.title = title; t.description = description; t.priority = priority; t.note = note; }
  closeEditor();
  renderBoard();
}

function closeEditor(){
  byId('modal').style.display = 'none';
  editingId = null;
}

function validateEditor(){
  const title = byId('edit-title').value.trim();
  const description = byId('edit-desc').value.trim();
  const btn = byId('save-edit');
  btn.disabled = !(title && description);
}

// wire
byId('login').addEventListener('click', () => { window.location.href = '/auth/login'; });
byId('logout').addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }); await refreshAuthUI(); });
byId('loadEmails').addEventListener('click', loadEmails);
byId('save-edit').addEventListener('click', saveEditor);
byId('cancel-edit').addEventListener('click', closeEditor);
byId('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeEditor(); });
byId('edit-title').addEventListener('input', validateEditor);
byId('edit-desc').addEventListener('input', validateEditor);
byId('edit-note').addEventListener('input', validateEditor);

// init
(async function init(){
  try {
    await refreshAuthUI();
  } catch {}
  await loadBoard();
})();


