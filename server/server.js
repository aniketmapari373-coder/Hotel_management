const express = require('express');
const cors    = require('cors');
require('dotenv').config();
const db   = require('./db');
const path = require('path');

const app  = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const PORT = process.env.PORT || 3000;

// ============================================================
// AUTH ROUTES
// ============================================================

// POST /api/auth/register
// trg_audit_new_guest trigger fires automatically on INSERT
app.post('/api/auth/register', async (req, res) => {
    const { first_name, last_name, email, password, dob } = req.body;
    try {
        const [result] = await db.query(
            'INSERT INTO guests (first_name, last_name, email, password, date_of_birth) VALUES (?, ?, ?, ?, ?)',
            [first_name, last_name, email, password, dob || null]
        );
        res.status(201).json({ message: 'User registered successfully', userId: result.insertId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Email already registered.' });
        }
        res.status(500).json({ error: err.message });
    }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const [users] = await db.query(
            'SELECT * FROM guests WHERE email = ? AND password = ?',
            [email, password]
        );
        if (users.length > 0) {
            res.json({ message: 'Login successful', user: users[0] });
        } else {
            res.status(401).json({ message: 'Invalid credentials' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// ROOM ROUTES  ← now using VIEWS
// ============================================================

// GET /api/rooms — uses vw_available_rooms VIEW
app.get('/api/rooms', async (req, res) => {
    try {
        const [rooms] = await db.query('SELECT * FROM vw_available_rooms');
        res.json(rooms);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rooms/all — uses vw_all_rooms VIEW (admin)
app.get('/api/rooms/all', async (req, res) => {
    try {
        const [rooms] = await db.query('SELECT * FROM vw_all_rooms');
        res.json(rooms);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/rooms/:id/status — admin manually update room status
app.patch('/api/rooms/:id/status', async (req, res) => {
    const { id }     = req.params;
    const { status } = req.body;
    const allowed    = ['Available', 'Occupied', 'Maintenance'];
    if (!allowed.includes(status)) {
        return res.status(400).json({ error: 'Invalid status value' });
    }
    try {
        await db.query('UPDATE rooms SET status = ? WHERE room_number = ?', [status, id]);
        res.json({ message: 'Room status updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// BOOKING ROUTES  ← now using MakeBooking STORED PROCEDURE
// ============================================================

// POST /api/booking — calls MakeBooking() stored procedure
// trg_prevent_double_booking trigger fires inside the procedure
app.post('/api/booking', async (req, res) => {
    const { guest_id, room_number, room_type, check_in_date, num_days, payment_mode } = req.body;

    if (!guest_id || !room_number || !room_type || !check_in_date || !num_days || !payment_mode) {
        return res.status(400).json({ error: 'All fields are required.' });
    }

    const connection = await db.getConnection();
    try {
        // Call the MakeBooking stored procedure
        await connection.query(
            `CALL MakeBooking(?, ?, ?, ?, ?, ?, @booking_id, @total_amount, @checkout)`,
            [guest_id, room_number, room_type, check_in_date, num_days, payment_mode]
        );

        // Retrieve OUT parameters
        const [[outParams]] = await connection.query(
            'SELECT @booking_id AS booking_id, @total_amount AS total_amount, @checkout AS check_out_date'
        );

        res.status(201).json({
            message:        'Booking successful!',
            booking_id:     outParams.booking_id,
            total_amount:   outParams.total_amount,
            check_out_date: outParams.check_out_date
        });
    } catch (err) {
        // trg_prevent_double_booking raises SQLSTATE 45000 — friendly message
        if (err.sqlState === '45000') {
            return res.status(400).json({ error: err.message });
        }
        res.status(500).json({ error: err.message });
    } finally {
        connection.release();
    }
});

// GET /api/booking/user/:guest_id — my bookings (uses vw_booking_summary VIEW)
app.get('/api/booking/user/:guest_id', async (req, res) => {
    const { guest_id } = req.params;
    try {
        const [bookings] = await db.query(
            'SELECT * FROM vw_booking_summary WHERE guest_id = ? ORDER BY created_at DESC',
            [guest_id]
        );
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/booking/all — all bookings admin (uses vw_booking_summary VIEW)
app.get('/api/booking/all', async (req, res) => {
    try {
        const [bookings] = await db.query(
            'SELECT * FROM vw_booking_summary ORDER BY created_at DESC'
        );
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/booking/:id/status — admin update status
// trg_free_room_on_complete trigger automatically frees room — no manual UPDATE needed
app.patch('/api/booking/:id/status', async (req, res) => {
    const { id }     = req.params;
    const { status } = req.body;

    const allowed = ['Booked', 'Completed', 'Cancelled'];
    if (!allowed.includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }

    try {
        const [result] = await db.query(
            'UPDATE bookings SET status = ? WHERE booking_id = ?',
            [status, id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        // NOTE: trg_free_room_on_complete trigger fires automatically in MySQL
        // No need to manually UPDATE rooms here anymore
        res.json({ message: `Booking status updated to ${status}` });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// ADMIN ROUTES
// ============================================================

// GET /api/admin/users
app.get('/api/admin/users', async (req, res) => {
    try {
        const [users] = await db.query(
            "SELECT guest_id, first_name, last_name, email, role, created_at FROM guests ORDER BY created_at DESC"
        );
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/stats — dashboard stat cards
app.get('/api/admin/stats', async (req, res) => {
    try {
        const [[{ total_users }]]    = await db.query("SELECT COUNT(*) AS total_users FROM guests WHERE role='user'");
        const [[{ total_bookings }]] = await db.query("SELECT COUNT(*) AS total_bookings FROM bookings");
        const [[{ active_bookings }]]= await db.query("SELECT COUNT(*) AS active_bookings FROM bookings WHERE status='Booked'");
        const [[{ total_revenue }]]  = await db.query("SELECT COALESCE(SUM(total_amount),0) AS total_revenue FROM bookings WHERE status != 'Cancelled'");
        // available_rooms uses vw_available_rooms view
        const [[{ available_rooms }]]= await db.query("SELECT COUNT(*) AS available_rooms FROM vw_available_rooms");
        res.json({ total_users, total_bookings, active_bookings, total_revenue, available_rooms });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/reports/room-stats — uses vw_revenue_by_type VIEW
app.get('/api/admin/reports/room-stats', async (req, res) => {
    try {
        const [stats] = await db.query('SELECT * FROM vw_revenue_by_type');
        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/auto-complete — calls AutoCompleteBookings() cursor procedure
app.post('/api/admin/auto-complete', async (req, res) => {
    try {
        await db.query('CALL AutoCompleteBookings(@cnt)');
        const [[{ completed }]] = await db.query('SELECT @cnt AS completed');
        res.json({
            message:   `Auto-complete done. ${completed} overdue booking(s) marked Completed.`,
            completed
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/audit-log — shows audit_log table (trigger-populated)
app.get('/api/admin/audit-log', async (req, res) => {
    try {
        const [logs] = await db.query('SELECT * FROM audit_log ORDER BY logged_at DESC LIMIT 50');
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/guest-revenue/:id — uses CalculateGuestRevenue() function
app.get('/api/admin/guest-revenue/:id', async (req, res) => {
    try {
        const [[{ revenue }]] = await db.query(
            'SELECT CalculateGuestRevenue(?) AS revenue', [req.params.id]
        );
        res.json({ guest_id: req.params.id, total_revenue: revenue });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Fallback — serve index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
    console.log(`\n🏨  Grand Palace Hotel running at http://localhost:${PORT}`);
    console.log(`    ✅ Using: Views | Stored Procedure | Triggers | Cursor | Function\n`);
});
