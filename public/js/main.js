// ============================================================
// Grand Palace Hotel — main.js
// ============================================================

const API_URL = 'http://localhost:3000/api';

// ---------- State Helpers ----------
const getUser  = () => {
    // Support old key 'user' from previous version
    const data = localStorage.getItem('gp_user') || localStorage.getItem('user');
    try { return JSON.parse(data); } catch { return null; }
};
const setUser  = (u) => {
    localStorage.removeItem('user'); // clear old key if present
    localStorage.setItem('gp_user', JSON.stringify(u));
};
const clearUser= () => {
    localStorage.removeItem('gp_user');
    localStorage.removeItem('user'); // also clear old key
};

const logout = () => { clearUser(); window.location.href = 'login.html'; };

const fmtDate  = (d) => d ? new Date(d).toLocaleDateString('en-IN') : '—';
const fmtMoney = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

// ---------- Status Badge Helpers ----------
function bookingStatusBadge(status) {
    const map = { Booked:'badge-booked', Completed:'badge-completed', Cancelled:'badge-cancelled' };
    return `<span class="badge ${map[status]||''}">${status}</span>`;
}
function roomStatusBadge(status) {
    const map = { Available:'badge-completed', Occupied:'badge-booked', Maintenance:'badge-cancelled' };
    return `<span class="badge ${map[status]||''}">${status}</span>`;
}

// ============================================================
// DOMContentLoaded — page router
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    const user = getUser();
    updateNav(user);

    const path = window.location.pathname;
    const page = path.split('/').pop() || 'index.html';

    if (page === 'index.html' || page === '') initHomePage();
    if (page === 'login.html')    initLoginPage();
    if (page === 'signup.html')   initSignupPage();
    if (page === 'dashboard.html') initDashboard();
});

// ---------- Nav State ----------
function updateNav(user) {
    const navAuth  = document.getElementById('nav-auth');
    const navDash  = document.getElementById('nav-dash');

    if (user) {
        if (navAuth) navAuth.style.display = 'none';
        if (navDash) navDash.style.display = 'block';
    } else {
        if (navAuth) navAuth.style.display = 'block';
        if (navDash) navDash.style.display = 'none';
    }

    // Always attach logout — works on dashboard too (no nav-auth/nav-dash there)
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });
    }
}

// ============================================================
// HOME PAGE
// ============================================================
let allRooms = [];
let selectedRoom = null;

function initHomePage() {
    loadRooms();

    // Filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderRooms(btn.dataset.filter);
        });
    });

    // Modal: recalculate price on day/type change
    ['book-days', 'book-room-type', 'book-checkin'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', updatePricePreview);
    });
}

async function loadRooms() {
    const container = document.getElementById('room-container');
    if (!container) return;
    try {
        const res = await fetch(`${API_URL}/rooms`);
        allRooms = await res.json();
        renderRooms('all');
    } catch (err) {
        container.innerHTML = `<p style="color:var(--accent)">Error loading rooms: ${err.message}. Is the server running?</p>`;
    }
}

const ROOM_IMGS = {
    'AC':     'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&q=80&w=600',
    'Non-AC': 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&q=80&w=600',
};

function renderRooms(filter) {
    const container = document.getElementById('room-container');
    if (!container) return;

    const rooms = filter === 'all' ? allRooms : allRooms.filter(r => r.room_type === filter);

    if (rooms.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:3rem; color:var(--text-dim); grid-column:1/-1">
            <div style="font-size:3rem; margin-bottom:1rem">🛏️</div>
            <p>No ${filter === 'all' ? '' : filter + ' '}rooms currently available.</p>
        </div>`;
        return;
    }

    container.innerHTML = rooms.map(room => `
        <div class="room-card" data-type="${room.room_type}">
            <div class="room-img" style="background:url('${ROOM_IMGS[room.room_type]}') center/cover">
                <span class="room-type-tag">${room.room_type}</span>
            </div>
            <div class="room-info">
                <h3>Room ${room.room_number}</h3>
                <p style="color:var(--text-dim); margin-bottom:0.5rem">${room.category || room.room_type}</p>
                <p class="room-price">${fmtMoney(room.price)} <span style="font-size:0.8rem;font-weight:normal;color:var(--text-dim)">/ night</span></p>
                <button class="btn" style="width:100%" onclick="openBookingModal(${room.room_number}, '${room.room_type}', ${room.price})">Book Now</button>
            </div>
        </div>
    `).join('');
}

// ---------- Booking Modal ----------
function openBookingModal(roomNo, roomType, price) {
    const user = getUser();
    if (!user) {
        alert('Please login to book a room.');
        window.location.href = 'login.html';
        return;
    }
    selectedRoom = { room_number: roomNo, room_type: roomType, price };

    document.getElementById('modal-room-no').textContent = `#${roomNo}`;
    document.getElementById('modal-room-info').textContent = `${roomType} · ₹${price} per night`;

    const typeSelect = document.getElementById('book-room-type');
    typeSelect.value = roomType;

    const today = new Date().toISOString().split('T')[0];
    document.getElementById('book-checkin').value = today;
    document.getElementById('book-days').value = 1;

    document.getElementById('booking-modal').style.display = 'flex';
    updatePricePreview();
}

function closeModal() {
    document.getElementById('booking-modal').style.display = 'none';
    selectedRoom = null;
}

function updatePricePreview() {
    if (!selectedRoom) return;
    const days = parseInt(document.getElementById('book-days').value) || 1;
    const total = selectedRoom.price * days;
    const preview = document.getElementById('price-preview');
    const totalEl = document.getElementById('price-total');
    if (preview && totalEl) {
        preview.style.display = 'flex';
        totalEl.textContent = fmtMoney(total);
    }
}

async function submitBooking() {
    if (!selectedRoom) return;
    const user = getUser();
    const room_type   = document.getElementById('book-room-type').value;
    const check_in_date = document.getElementById('book-checkin').value;
    const num_days    = parseInt(document.getElementById('book-days').value);
    const payment_mode = document.getElementById('book-payment').value;

    if (!check_in_date || num_days < 1) {
        alert('Please fill in all booking details.');
        return;
    }

    try {
        const res = await fetch(`${API_URL}/booking`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                guest_id: user.guest_id,
                room_number: selectedRoom.room_number,
                room_type,
                check_in_date,
                num_days,
                payment_mode
            })
        });
        const data = await res.json();
        if (res.ok) {
            closeModal();
            alert(`✅ Booking Confirmed!\nRoom: ${selectedRoom.room_number}\nTotal: ₹${data.total_amount}\nCheck-out: ${data.check_out_date}`);
            loadRooms(); // refresh availability
        } else {
            alert('Booking failed: ' + data.error);
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
}

// Close modal on backdrop click
document.addEventListener('click', (e) => {
    if (e.target.id === 'booking-modal') closeModal();
});

// ============================================================
// LOGIN PAGE
// ============================================================
function initLoginPage() {
    const form = document.getElementById('login-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById('login-error');
        errorEl.style.display = 'none';

        const email    = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (res.ok) {
                    const { password, ...safeUser } = data.user; // never store password
                    setUser(safeUser);
                    window.location.href = 'dashboard.html';
            } else {
                errorEl.textContent = data.message || 'Invalid credentials.';
                errorEl.style.display = 'block';
            }
        } catch (err) {
            errorEl.textContent = 'Cannot connect to server. Is it running?';
            errorEl.style.display = 'block';
        }
    });
}

// ============================================================
// SIGNUP PAGE
// ============================================================
function initSignupPage() {
    const form = document.getElementById('signup-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorEl   = document.getElementById('signup-error');
        const successEl = document.getElementById('signup-success');
        errorEl.style.display = 'none';
        successEl.style.display = 'none';

        const payload = {
            first_name: document.getElementById('fname').value.trim(),
            last_name:  document.getElementById('lname').value.trim(),
            email:      document.getElementById('email').value.trim(),
            password:   document.getElementById('password').value,
            dob:        document.getElementById('dob').value || null
        };

        try {
            const res = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (res.ok) {
                successEl.textContent = '✅ Account created! Redirecting to login...';
                successEl.style.display = 'block';
                setTimeout(() => window.location.href = 'login.html', 1500);
            } else {
                errorEl.textContent = data.error || 'Registration failed.';
                errorEl.style.display = 'block';
            }
        } catch (err) {
            errorEl.textContent = 'Cannot connect to server.';
            errorEl.style.display = 'block';
        }
    });
}

// ============================================================
// DASHBOARD PAGE
// ============================================================
function initDashboard() {
    const user = getUser();
    if (!user) {
        window.location.href = 'login.html';
        return;
    }

    document.getElementById('welcome-msg').textContent = `Welcome, ${user.first_name} ${user.last_name}`;
    document.getElementById('welcome-sub').textContent  = user.email;

    const badge = document.getElementById('role-badge');
    if (badge) {
        badge.textContent = user.role.toUpperCase();
        badge.className   = 'role-badge ' + (user.role === 'admin' ? 'badge-admin' : 'badge-user-role');
    }

    if (user.role === 'admin') {
        document.getElementById('admin-view').style.display = 'block';
        loadAdminStats();
        loadAdminBookings();
        loadAdminUsers();
        loadAdminRooms();
        loadReports();
        loadAuditLog();
    } else {
        document.getElementById('user-view').style.display = 'block';
        loadUserBookings(user.guest_id);
    }
}

// ---------- Tab Switching ----------
function switchTab(tabName, clickedBtn) {
    document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const tab = document.getElementById(`tab-${tabName}`);
    if (tab) tab.style.display = 'block';
    if (clickedBtn) clickedBtn.classList.add('active');
}

// ---------- Admin Stats ----------
async function loadAdminStats() {
    try {
        const res  = await fetch(`${API_URL}/admin/stats`);
        const data = await res.json();
        document.getElementById('stat-users').textContent    = data.total_users;
        document.getElementById('stat-bookings').textContent = data.total_bookings;
        document.getElementById('stat-active').textContent   = data.active_bookings;
        document.getElementById('stat-revenue').textContent  = fmtMoney(data.total_revenue);
        document.getElementById('stat-rooms').textContent    = data.available_rooms;
    } catch (err) {
        console.error('Stats error:', err);
    }
}

// ---------- Admin: All Bookings ----------
async function loadAdminBookings() {
    const tbody = document.getElementById('admin-bookings-body');
    if (!tbody) return;
    try {
        const res      = await fetch(`${API_URL}/booking/all`);
        const bookings = await res.json();

        if (bookings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" style="text-align:center">No bookings yet</td></tr>';
            return;
        }
        tbody.innerHTML = bookings.map(b => `
            <tr>
                <td>#${b.booking_id}</td>
                <td><strong>${b.guest_name}</strong><br><small style="color:var(--text-dim)">${b.email}</small></td>
                <td>${b.room_number}</td>
                <td>${b.room_type}</td>
                <td>${fmtDate(b.check_in_date)}</td>
                <td>${b.num_days}d</td>
                <td>${b.payment_mode}</td>
                <td>${fmtMoney(b.total_amount)}</td>
                <td>${bookingStatusBadge(b.status)}</td>
                <td>
                    ${b.status === 'Booked' ? `
                    <button class="btn btn-sm" onclick="updateBookingStatus(${b.booking_id}, 'Completed', this)">✓ Complete</button>
                    <button class="btn btn-sm btn-danger" onclick="updateBookingStatus(${b.booking_id}, 'Cancelled', this)" style="margin-top:4px">✕ Cancel</button>
                    ` : '<span style="color:var(--text-dim); font-size:0.8rem">—</span>'}
                </td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="10">Error: ${err.message}</td></tr>`;
    }
}

async function updateBookingStatus(bookingId, status, btn) {
    if (!confirm(`Mark booking #${bookingId} as ${status}?`)) return;
    btn.disabled = true;
    try {
        const res = await fetch(`${API_URL}/booking/${bookingId}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
        if (res.ok) {
            loadAdminBookings();
            loadAdminStats();
            loadAdminRooms();
        } else {
            const d = await res.json();
            alert('Error: ' + d.error);
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
    btn.disabled = false;
}

// ---------- Admin: All Users ----------
async function loadAdminUsers() {
    const tbody = document.getElementById('users-body');
    if (!tbody) return;
    try {
        const res   = await fetch(`${API_URL}/admin/users`);
        const users = await res.json();
        tbody.innerHTML = users.map(u => `
            <tr>
                <td>#${u.guest_id}</td>
                <td>${u.first_name} ${u.last_name}</td>
                <td>${u.email}</td>
                <td><span class="badge ${u.role === 'admin' ? 'badge-booked' : 'badge-completed'}">${u.role}</span></td>
                <td>${fmtDate(u.created_at)}</td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5">Error: ${err.message}</td></tr>`;
    }
}

// ---------- Admin: Manage Rooms ----------
async function loadAdminRooms() {
    const tbody = document.getElementById('rooms-body');
    if (!tbody) return;
    try {
        const res   = await fetch(`${API_URL}/rooms/all`);
        const rooms = await res.json();
        tbody.innerHTML = rooms.map(r => `
            <tr>
                <td>${r.room_number}</td>
                <td>${r.room_type}</td>
                <td>${r.category || '—'}</td>
                <td>${fmtMoney(r.price)}</td>
                <td>${roomStatusBadge(r.status)}</td>
                <td>
                    <select class="form-select form-select-sm" onchange="updateRoomStatus(${r.room_number}, this.value)">
                        <option value="">-- Change --</option>
                        <option value="Available" ${r.status==='Available'?'selected':''}>Available</option>
                        <option value="Occupied"  ${r.status==='Occupied'?'selected':''}>Occupied</option>
                        <option value="Maintenance" ${r.status==='Maintenance'?'selected':''}>Maintenance</option>
                    </select>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6">Error: ${err.message}</td></tr>`;
    }
}

async function updateRoomStatus(roomNo, status) {
    if (!status) return;
    try {
        const res = await fetch(`${API_URL}/rooms/${roomNo}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
        if (res.ok) {
            loadAdminRooms();
            loadAdminStats();
        } else {
            const d = await res.json();
            alert('Error: ' + d.error);
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
}

// ---------- Admin: Reports ----------
async function loadReports() {
    const tbody = document.getElementById('report-body');
    if (!tbody) return;
    try {
        const res  = await fetch(`${API_URL}/admin/reports/room-stats`);
        const data = await res.json();
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" style="text-align:center">No data</td></tr>';
            return;
        }
        tbody.innerHTML = data.map(s => `
            <tr>
                <td>${s.room_type}</td>
                <td>${s.total_bookings}</td>
                <td style="color:var(--primary); font-weight:bold">${fmtMoney(s.total_revenue)}</td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="3">Error: ${err.message}</td></tr>`;
    }
}

// ---------- Admin: Auto-Complete Overdue (cursor procedure) ----------
async function runAutoComplete(btn) {
    if (!confirm('Run AutoCompleteBookings()?\n\nThis will mark all overdue bookings as Completed and free their rooms.')) return;
    btn.disabled = true;
    btn.textContent = 'Running...';
    try {
        const res  = await fetch(`${API_URL}/admin/auto-complete`, { method: 'POST' });
        const data = await res.json();
        alert(data.message);
        loadAdminBookings();
        loadAdminStats();
        loadAdminRooms();
        loadAuditLog();
    } catch (err) {
        alert('Error: ' + err.message);
    }
    btn.disabled = false;
    btn.textContent = 'Auto-Complete Overdue';
}

// ---------- Admin: Audit Log (trigger-populated) ----------
async function loadAuditLog() {
    const tbody = document.getElementById('audit-body');
    if (!tbody) return;
    try {
        const res  = await fetch(`${API_URL}/admin/audit-log`);
        const logs = await res.json();
        if (logs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center">No audit entries yet. Register a new user to see the trigger fire.</td></tr>';
            return;
        }
        tbody.innerHTML = logs.map(log => `
            <tr>
                <td>#${log.log_id}</td>
                <td><span class="badge badge-booked">${log.action}</span></td>
                <td style="font-size:0.82rem; color:var(--text-dim)">${log.detail}</td>
                <td style="font-size:0.82rem">${new Date(log.logged_at).toLocaleString('en-IN')}</td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="4">Error: ${err.message}</td></tr>`;
    }
}
async function loadUserBookings(guestId) {
    const tbody = document.getElementById('user-bookings-body');
    if (!tbody) return;
    try {
        const res      = await fetch(`${API_URL}/booking/user/${guestId}`);
        const bookings = await res.json();

        if (bookings.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:3rem">
                <div style="font-size:2rem; margin-bottom:0.5rem">📭</div>
                No bookings yet. <a href="index.html#rooms" style="color:var(--primary)">Book a room now!</a>
            </td></tr>`;
            return;
        }

        tbody.innerHTML = bookings.map(b => `
            <tr>
                <td>#${b.booking_id}</td>
                <td>${b.room_number}</td>
                <td>${b.room_type}</td>
                <td>${fmtDate(b.check_in_date)}</td>
                <td>${fmtDate(b.check_out_date)}</td>
                <td>${b.num_days} day${b.num_days > 1 ? 's' : ''}</td>
                <td>${b.payment_mode}</td>
                <td>${fmtMoney(b.total_amount)}</td>
                <td>${bookingStatusBadge(b.status)}</td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="9">Error: ${err.message}</td></tr>`;
    }
}
