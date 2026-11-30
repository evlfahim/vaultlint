const issuesEl = document.getElementById('issues');
const fixesEl = document.getElementById('fixes');
const summaryEl = document.getElementById('summary');

async function load() {
  const res = await fetch('/api/report');
  const report = await res.json();
  render(report);
}

function render(report) {
  summaryEl.textContent = `${report.issueCount} issue(s) · ${report.fixes.length} fix(es) · vault: ${report.vault}`;
  const byKind = new Map();
  for (const i of report.issues) { const l = byKind.get(i.kind) ?? []; l.push(i); byKind.set(i.kind, l); }
  issuesEl.innerHTML = '';
  if (report.issues.length === 0) {
    issuesEl.innerHTML = '<div class="empty">No issues found. 🎉</div>';
  } else {
    for (const [kind, list] of [...byKind.entries()].sort()) {
      const g = document.createElement('div'); g.className = 'group';
      g.innerHTML = `<h2>${kind} (${list.length})</h2>`;
      for (const i of list) {
        const d = document.createElement('div'); d.className = 'issue';
        d.innerHTML = `<div><div class="msg"></div><div class="loc"></div></div>`;
        d.querySelector('.msg').textContent = i.message;
        d.querySelector('.loc').textContent = `${i.path}${i.line ? ':' + i.line : ''}`;
        g.appendChild(d);
      }
      issuesEl.appendChild(g);
    }
  }
  fixesEl.innerHTML = '';
  const fh = document.createElement('div'); fh.className = 'group';
  fh.innerHTML = `<h2>One-click fixes (${report.fixes.length})</h2>`;
  const list = document.createElement('div'); list.className = 'fixes-list';
  for (const f of report.fixes) {
    const item = document.createElement('div'); item.className = 'fix-item';
    item.innerHTML = `<div><div class="desc"></div><div class="path"></div></div>`;
    item.querySelector('.desc').textContent = f.description;
    item.querySelector('.path').textContent = f.newPath ? `${f.path} → ${f.newPath}` : f.path;
    const btn = document.createElement('button'); btn.className = 'fix-btn'; btn.textContent = 'Apply fix';
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Applying…';
      try {
        const res = await fetch('/api/fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fixId: f.id }) });
        const after = await res.json();
        if (res.ok) render(after); else { btn.disabled = false; btn.textContent = 'Apply fix'; alert(after.error ?? 'fix failed'); }
      } catch { btn.disabled = false; btn.textContent = 'Apply fix'; }
    };
    item.appendChild(btn);
    list.appendChild(item);
  }
  fh.appendChild(list);
  fixesEl.appendChild(fh);
}

load();
