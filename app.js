// ===== STATE =====
const DB = {
  get(key, def) {
    try { const v = localStorage.getItem('att_' + key); return v ? JSON.parse(v) : def; } catch { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('att_' + key, JSON.stringify(val)); } catch {}
  }
};

let employees = DB.get('employees', [
  { id: 'EMP001', name: 'أحمد محمد الشريف', dept: 'مدير المبيعات' },
  { id: 'EMP002', name: 'سارة خالد العمري', dept: 'محاسبة' },
  { id: 'EMP003', name: 'محمد علي الحسن', dept: 'مهندس تقني' },
  { id: 'EMP004', name: 'نور إبراهيم سليم', dept: 'موارد بشرية' },
]);

let attendance = DB.get('attendance_' + todayKey(), {});
let scanLog = DB.get('log_' + todayKey(), []);
let pin = DB.get('pin', '1234');
let isLoggedIn = false;
let scannerInstance = null;
let currentPinInput = '';

// ===== HELPERS =====
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function save() {
  DB.set('employees', employees);
  DB.set('attendance_' + todayKey(), attendance);
  DB.set('log_' + todayKey(), scanLog);
}

function getInitials(name) {
  const parts = name.trim().split(' ');
  return parts.length >= 2 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2);
}

function getAvClass(idx) {
  return 'av-' + (idx % 6);
}

function nowTime() {
  return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function todayFull() {
  return new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function showToast(msg, duration = 2500) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), duration);
}

function $(id) { return document.getElementById(id); }

// ===== SPLASH =====
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    $('splash').classList.add('out');
    setTimeout(() => {
      $('splash').classList.add('hidden');
      $('page-login').classList.remove('hidden');
    }, 400);
  }, 1400);
  startClock();
});

// ===== CLOCK =====
function startClock() {
  function tick() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const el = $('live-clock');
    if (el) el.textContent = `${h}:${m}:${s}`;
    const hd = $('header-date');
    if (hd) hd.textContent = todayFull();
    const dd = $('dash-date');
    if (dd) dd.textContent = todayFull();
  }
  tick();
  setInterval(tick, 1000);
}

// ===== PIN LOGIN =====
function updatePinDisplay() {
  const spans = document.querySelectorAll('.pin-display span');
  spans.forEach((s, i) => {
    s.classList.toggle('filled', i < currentPinInput.length);
  });
}

document.querySelectorAll('.pin-btn[data-n]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (currentPinInput.length >= 4) return;
    currentPinInput += btn.dataset.n;
    updatePinDisplay();
    if (currentPinInput.length === 4) setTimeout(checkPin, 100);
  });
});

$('pin-clear').addEventListener('click', () => {
  currentPinInput = currentPinInput.slice(0, -1);
  updatePinDisplay();
});

$('pin-ok').addEventListener('click', checkPin);

function checkPin() {
  if (currentPinInput === pin) {
    isLoggedIn = true;
    $('page-login').classList.add('hidden');
    $('app').classList.remove('hidden');
    renderAll();
  } else {
    const disp = document.querySelector('.pin-display');
    disp.classList.add('shake');
    setTimeout(() => disp.classList.remove('shake'), 300);
    currentPinInput = '';
    updatePinDisplay();
    showToast('رمز خاطئ، حاول مجدداً');
  }
}

$('btn-logout').addEventListener('click', () => {
  isLoggedIn = false;
  currentPinInput = '';
  updatePinDisplay();
  $('app').classList.add('hidden');
  $('page-login').classList.remove('hidden');
  stopScanner();
});

// ===== NAV =====
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    const view = $('view-' + btn.dataset.view);
    if (view) view.classList.add('active');
    stopScanner();
    if (btn.dataset.view === 'dashboard') renderDashboard();
    if (btn.dataset.view === 'employees') renderEmployees();
    if (btn.dataset.view === 'codes') renderCodes();
  });
});

// ===== SCAN =====
$('btn-open-scanner').addEventListener('click', openScanner);
$('btn-cancel-scan').addEventListener('click', () => { stopScanner(); showScanZone(); });

function openScanner() {
  $('scan-zone').classList.add('hidden');
  $('scanner-active').classList.remove('hidden');
  $('scan-result').classList.add('hidden');

  if (typeof Html5Qrcode === 'undefined') {
    showToast('مكتبة الكاميرا غير محملة');
    showScanZone();
    return;
  }

  scannerInstance = new Html5Qrcode('reader');
  const config = { fps: 10, qrbox: { width: 250, height: 250 } };

  Html5Qrcode.getCameras().then(cameras => {
    if (!cameras || cameras.length === 0) {
      showToast('لا توجد كاميرا متاحة');
      showScanZone();
      return;
    }
    const backCam = cameras.find(c => c.label.toLowerCase().includes('back')) || cameras[cameras.length - 1];
    scannerInstance.start(backCam.id, config, onScanSuccess, () => {}).catch(err => {
      showToast('تعذّر فتح الكاميرا: ' + err);
      showScanZone();
    });
  }).catch(() => {
    showToast('تعذّر الوصول للكاميرا');
    showScanZone();
  });
}

function stopScanner() {
  if (scannerInstance) {
    scannerInstance.stop().catch(() => {});
    scannerInstance = null;
  }
  showScanZone();
}

function showScanZone() {
  $('scan-zone').classList.remove('hidden');
  $('scanner-active').classList.add('hidden');
}

function onScanSuccess(text) {
  stopScanner();
  try {
    const data = JSON.parse(text);
    if (data.id && data.name) {
      recordAttendance(data.id, data.name);
      return;
    }
  } catch {}
  // Maybe plain ID
  const emp = employees.find(e => e.id === text.trim());
  if (emp) { recordAttendance(emp.id, emp.name); }
  else { showToast('كود غير معروف'); }
}

$('btn-manual-checkin').addEventListener('click', () => {
  const sel = $('manual-emp-select');
  const id = sel.value;
  if (!id) { showToast('اختر موظفاً أولاً'); return; }
  const emp = employees.find(e => e.id === id);
  if (emp) recordAttendance(emp.id, emp.name);
  sel.value = '';
});

function recordAttendance(id, name) {
  const t = nowTime();
  const emp = employees.find(e => e.id === id);
  const empIdx = employees.findIndex(e => e.id === id);
  let action = '';

  if (!attendance[id]) {
    attendance[id] = { checkin: t, checkout: null };
    action = 'تسجيل دخول ✓';
  } else if (!attendance[id].checkout) {
    attendance[id].checkout = t;
    action = 'تسجيل خروج ✓';
  } else {
    showToast('تم تسجيل هذا الموظف مسبقاً اليوم');
    return;
  }

  scanLog.unshift({ id, name, dept: emp ? emp.dept : '', time: t, action, empIdx });
  save();
  showScanResult(name, action, t);
  renderScanLog();
}

function showScanResult(name, action, time) {
  const res = $('scan-result');
  $('result-name').textContent = name;
  $('result-action').textContent = action;
  $('result-time').textContent = time;
  res.classList.remove('hidden');
  setTimeout(() => res.classList.add('hidden'), 3500);
}

function renderScanLog() {
  const el = $('log-list');
  $('log-count').textContent = scanLog.length + ' تسجيل';
  if (scanLog.length === 0) {
    el.innerHTML = '<div class="empty-log">لا يوجد تسجيل اليوم بعد</div>';
    return;
  }
  el.innerHTML = scanLog.slice(0, 20).map((log, i) => {
    const cls = getAvClass(log.empIdx || i);
    const isIn = log.action.includes('دخول');
    return `<div class="log-item">
      <div class="log-emp">
        <div class="log-avatar ${cls}">${getInitials(log.name)}</div>
        <div class="log-info">
          <div class="log-name">${log.name}</div>
          <div class="log-dept">${log.dept}</div>
        </div>
      </div>
      <div class="log-right">
        <div class="log-time">${log.time}</div>
        <div class="log-type ${isIn ? 'type-in' : 'type-out'}">${isIn ? '← دخول' : '→ خروج'}</div>
      </div>
    </div>`;
  }).join('');
}

function populateManualSelect() {
  const sel = $('manual-emp-select');
  sel.innerHTML = '<option value="">— اختر الموظف —</option>' +
    employees.map(e => `<option value="${e.id}">${e.name}</option>`).join('');
}

// ===== DASHBOARD =====
function renderDashboard() {
  const present = Object.keys(attendance).length;
  const total = employees.length;
  const absent = total - present;
  const pct = total > 0 ? Math.round((present / total) * 100) : 0;

  $('s-present').textContent = present;
  $('s-absent').textContent = absent;
  $('s-total').textContent = total;
  $('progress-bar').style.width = pct + '%';
  $('progress-label').textContent = pct + '% حضور اليوم';

  const el = $('emp-table');
  el.innerHTML = employees.map((e, i) => {
    const a = attendance[e.id];
    const cls = getAvClass(i);
    const times = a
      ? `دخول: ${a.checkin}${a.checkout ? ' | خروج: ' + a.checkout : ''}`
      : '—';
    return `<div class="emp-row-dash">
      <div class="log-avatar ${cls}" style="width:34px;height:34px;font-size:0.7rem;">${getInitials(e.name)}</div>
      <div class="emp-dash-info">
        <div class="emp-dash-name">${e.name}</div>
        <div class="emp-dash-dept">${e.dept}</div>
        <div class="emp-dash-times">${times}</div>
      </div>
      <span class="status-badge ${a ? 'badge-present' : 'badge-absent'}">${a ? 'حاضر' : 'غائب'}</span>
    </div>`;
  }).join('');
}

$('btn-export').addEventListener('click', exportCSV);

function exportCSV() {
  const rows = [['الاسم', 'القسم', 'الرقم الوظيفي', 'وقت الدخول', 'وقت الخروج', 'الحالة']];
  employees.forEach(e => {
    const a = attendance[e.id];
    rows.push([
      e.name, e.dept, e.id,
      a ? a.checkin : '',
      a ? (a.checkout || '') : '',
      a ? 'حاضر' : 'غائب'
    ]);
  });
  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `حضور_${todayKey()}.csv`;
  a.click(); URL.revokeObjectURL(url);
  showToast('تم تصدير الملف');
}

// ===== EMPLOYEES =====
$('btn-add-emp').addEventListener('click', addEmployee);
$('inp-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('inp-dept').focus(); });
$('inp-dept').addEventListener('keydown', e => { if (e.key === 'Enter') addEmployee(); });
$('search-emp').addEventListener('input', renderEmployees);

function addEmployee() {
  const name = $('inp-name').value.trim();
  const dept = $('inp-dept').value.trim();
  if (!name) { showToast('أدخل اسم الموظف'); $('inp-name').focus(); return; }
  const id = 'EMP' + Date.now().toString().slice(-6);
  employees.push({ id, name, dept: dept || 'موظف' });
  save();
  $('inp-name').value = '';
  $('inp-dept').value = '';
  $('inp-name').focus();
  renderEmployees();
  populateManualSelect();
  showToast('تمت إضافة ' + name);
}

function removeEmployee(id) {
  if (!confirm('هل أنت متأكد من حذف هذا الموظف؟')) return;
  employees = employees.filter(e => e.id !== id);
  delete attendance[id];
  scanLog = scanLog.filter(l => l.id !== id);
  save();
  renderEmployees();
  renderScanLog();
  populateManualSelect();
  showToast('تم حذف الموظف');
}

function renderEmployees() {
  const q = ($('search-emp').value || '').trim().toLowerCase();
  const filtered = q ? employees.filter(e =>
    e.name.toLowerCase().includes(q) || e.dept.toLowerCase().includes(q)
  ) : employees;

  $('emp-count').textContent = employees.length;
  const el = $('emp-list-view');
  if (filtered.length === 0) {
    el.innerHTML = '<div class="empty-log">لا يوجد موظفون</div>';
    return;
  }
  el.innerHTML = filtered.map((e, i) => {
    const realIdx = employees.findIndex(emp => emp.id === e.id);
    const cls = getAvClass(realIdx);
    return `<div class="emp-item">
      <div class="log-avatar ${cls}" style="width:38px;height:38px;">${getInitials(e.name)}</div>
      <div class="emp-item-info">
        <div class="emp-item-name">${e.name}</div>
        <div class="emp-item-meta">${e.dept}</div>
        <div class="emp-item-id">${e.id}</div>
      </div>
      <button class="emp-del-btn" onclick="removeEmployee('${e.id}')">حذف</button>
    </div>`;
  }).join('');
}

// ===== QR CODES =====
function renderCodes() {
  const grid = $('codes-grid');
  grid.innerHTML = '';
  if (employees.length === 0) {
    grid.innerHTML = '<div class="empty-log" style="grid-column:1/-1">لا يوجد موظفون — أضف موظفين أولاً</div>';
    return;
  }
  employees.forEach((emp, i) => {
    const card = document.createElement('div');
    card.className = 'code-card';

    const qrWrap = document.createElement('div');
    qrWrap.className = 'code-qr';
    qrWrap.id = 'qr-' + emp.id;

    const nameEl = document.createElement('div');
    nameEl.className = 'code-name';
    nameEl.textContent = emp.name;

    const deptEl = document.createElement('div');
    deptEl.className = 'code-id';
    deptEl.textContent = emp.dept + ' · ' + emp.id;

    const printBtn = document.createElement('button');
    printBtn.className = 'code-print-btn';
    printBtn.textContent = 'طباعة';
    printBtn.onclick = () => printSingle(emp);

    card.appendChild(qrWrap);
    card.appendChild(nameEl);
    card.appendChild(deptEl);
    card.appendChild(printBtn);
    grid.appendChild(card);

    setTimeout(() => {
      try {
        new QRCode(qrWrap, {
          text: JSON.stringify({ id: emp.id, name: emp.name }),
          width: 120, height: 120,
          colorDark: '#000000', colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.H
        });
      } catch {}
    }, 50 * i);
  });
}

function printSingle(emp) {
  const pa = $('print-area');
  pa.className = '';
  pa.innerHTML = `
    <div class="print-header">
      <h1>بطاقة حضور — ${emp.name}</h1>
      <p>${emp.dept} | ${emp.id}</p>
    </div>
    <div class="print-grid">
      <div class="print-card">
        <div class="pqr" id="pqr-single"></div>
        <div class="pname">${emp.name}</div>
        <div class="pdept">${emp.dept}</div>
        <div class="pid">${emp.id}</div>
      </div>
    </div>
  `;
  setTimeout(() => {
    new QRCode($('pqr-single'), {
      text: JSON.stringify({ id: emp.id, name: emp.name }),
      width: 180, height: 180,
      colorDark: '#000', colorLight: '#fff',
      correctLevel: QRCode.CorrectLevel.H
    });
    setTimeout(() => window.print(), 200);
  }, 100);
}

$('btn-print-all').addEventListener('click', printAll);

function printAll() {
  const pa = $('print-area');
  pa.className = '';
  pa.innerHTML = `
    <div class="print-header">
      <h1>بطاقات الحضور — ${todayFull()}</h1>
      <p>إجمالي الموظفين: ${employees.length}</p>
    </div>
    <div class="print-grid">
      ${employees.map((e, i) => `
        <div class="print-card">
          <div class="pqr" id="ppqr-${e.id}"></div>
          <div class="pname">${e.name}</div>
          <div class="pdept">${e.dept}</div>
          <div class="pid">${e.id}</div>
        </div>
      `).join('')}
    </div>
  `;
  employees.forEach((emp, i) => {
    setTimeout(() => {
      const el = $('ppqr-' + emp.id);
      if (el) {
        new QRCode(el, {
          text: JSON.stringify({ id: emp.id, name: emp.name }),
          width: 150, height: 150,
          colorDark: '#000', colorLight: '#fff',
          correctLevel: QRCode.CorrectLevel.H
        });
      }
    }, 60 * i);
  });
  setTimeout(() => window.print(), 500 + employees.length * 60);
}

// ===== INIT =====
function renderAll() {
  renderScanLog();
  renderDashboard();
  renderEmployees();
  populateManualSelect();
}

// PWA install
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
