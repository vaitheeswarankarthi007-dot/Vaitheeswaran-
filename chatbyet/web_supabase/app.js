(function () {
  const client = window.createChatbyetSupabaseClient();
  const state = {
    role: 'student',
    section: 'overview',
    search: '',
    hostelRows: [
      { regNo: '21CS001', name: 'Priya Raman', category: 'Hostel', detail: 'Kaveri Hostel · Block A · Room 201' },
      { regNo: '21CS002', name: 'Karthik Kumar', category: 'Day Scholar', detail: 'Route 11 · Tambaram Shuttle (Chromepet)' },
    ],
    alumniEvents: [
      { title: 'CHATBYET Annual Alumni Homecoming', date: '2026-08-22', venue: 'Main Auditorium', rsvps: 42 },
    ],
    timetable: [
      { day: 'Monday', period: 1, time: '09:00 - 09:50', code: 'CS3501', subject: 'Compiler Design', faculty: 'Prof. A. Lakshmi', room: 'LH-201 (Classroom)' },
      { day: 'Saturday', period: 2, time: '10:30 - 12:10', code: 'CS3594', subject: 'Mobile Dev Lab', faculty: 'Dr. S. Karthikeyan', room: 'AI Lab (Laboratory)' },
    ],
  };

  function render() {
    const root = document.getElementById('view-container');
    const q = state.search.toLowerCase();

    if (state.section === 'overview') {
      root.innerHTML = `
        <div class="cb-grid">
          <div class="cb-card"><h3>Hostel / Day Scholar</h3><p class="cb-muted">${state.hostelRows.length} student allocations active</p></div>
          <div class="cb-card"><h3>Digital ID Card</h3><p class="cb-muted">QR generation, print & verification enabled</p></div>
          <div class="cb-card"><h3>Alumni Meet</h3><p class="cb-muted">${state.alumniEvents.length} reunion event open for RSVP</p></div>
          <div class="cb-card"><h3>Smart Timetable</h3><p class="cb-muted">Monday–Saturday live classroom & lab grid</p></div>
        </div>
      `;
    } else if (state.section === 'hostel') {
      const items = state.hostelRows.filter((r) => `${r.name} ${r.regNo} ${r.category} ${r.detail}`.toLowerCase().includes(q));
      root.innerHTML = `<div class="cb-grid">${items
        .map((r) => `<div class="cb-card"><strong>${r.name} (${r.regNo})</strong><p>${r.category}</p><p class="cb-muted">${r.detail}</p></div>`)
        .join('')}</div>`;
    } else if (state.section === 'digital-id') {
      root.innerHTML = `
        <div class="cb-card">
          <h3>CHATBYET Verified Digital ID</h3>
          <p><strong>Priya Raman</strong> · 21CS001 · Computer Science · III Year Sec A</p>
          <p class="cb-muted">Token: CHATBYET-ID|SB01|21CS001|2025-26|VERIFIED</p>
          <button type="button" class="cb-btn primary" onclick="window.print()">Print ID Card</button>
        </div>`;
    } else if (state.section === 'alumni') {
      root.innerHTML = `<div class="cb-grid">${state.alumniEvents
        .map((ev) => `<div class="cb-card"><strong>${ev.title}</strong><p>${ev.date} · ${ev.venue}</p><p class="cb-muted">${ev.rsvps} registered</p></div>`)
        .join('')}</div>`;
    } else if (state.section === 'timetable') {
      const items = state.timetable.filter((t) => `${t.day} ${t.code} ${t.subject} ${t.faculty} ${t.room}`.toLowerCase().includes(q));
      root.innerHTML = `<div class="cb-grid">${items
        .map((t) => `<div class="cb-card"><strong>${t.day} P${t.period} · ${t.code}</strong><p>${t.subject}</p><p class="cb-muted">${t.faculty} · ${t.room} · ${t.time}</p></div>`)
        .join('')}</div>`;
    }
  }

  document.getElementById('role-select').addEventListener('change', (e) => {
    state.role = e.target.value;
    document.getElementById('role-subtitle').textContent = client
      ? `Supabase Live Connected · Role: ${state.role}`
      : `Preview Mode (Configure supabase-config.js) · Role: ${state.role}`;
    render();
  });

  document.getElementById('global-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
  });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    document.body.classList.toggle('dark');
  });

  document.querySelectorAll('.cb-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cb-nav-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.section = btn.getAttribute('data-section');
      render();
    });
  });

  render();
})();
