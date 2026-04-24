USE hotel_db;

-- Hotels
INSERT INTO hotels (name, address, phone_number) VALUES
('Grand Palace', '123 Luxury Ave, Mumbai', '022-1234-5678'),
('Seaside Resort', '456 Beach Rd, Goa', '0832-987-6543');

-- Guests (admin + regular users)
-- Passwords plain text for demo; in production use bcrypt
INSERT INTO guests (first_name, last_name, email, password, date_of_birth, role) VALUES
('Admin', 'User', 'admin@hotel.com', 'admin123', '1990-01-01', 'admin'),
('Rahul', 'Sharma', 'rahul@example.com', 'user123', '1995-05-15', 'user'),
('Priya', 'Patel', 'priya@example.com', 'user123', '1998-08-20', 'user');

-- Employees
INSERT INTO employees (name, salary, role) VALUES
('Robert Wilson', 50000.00, 'Manager'),
('Sarah Connor', 35000.00, 'Receptionist'),
('Michael Scott', 40000.00, 'Regional Manager');

-- Rooms (AC and Non-AC variants)
INSERT INTO rooms (room_number, hotel_id, room_type, category, price, status) VALUES
(101, 1, 'AC',     'Single',    1200.00, 'Available'),
(102, 1, 'AC',     'Double',    2000.00, 'Available'),
(103, 1, 'AC',     'Suite',     5000.00, 'Available'),
(104, 1, 'Non-AC', 'Single',     700.00, 'Available'),
(105, 1, 'Non-AC', 'Double',    1100.00, 'Available'),
(201, 2, 'AC',     'Deluxe',   3000.00, 'Available'),
(202, 2, 'AC',     'Penthouse',10000.00, 'Available'),
(203, 2, 'Non-AC', 'Single',     800.00, 'Available');

-- Sample bookings for demo
INSERT INTO bookings (guest_id, room_number, room_type, check_in_date, num_days, check_out_date, payment_mode, total_amount, status) VALUES
(2, 101, 'AC',     '2026-05-01', 3, '2026-05-04', 'Card', 3600.00, 'Booked'),
(3, 104, 'Non-AC', '2026-04-20', 2, '2026-04-22', 'Cash', 1400.00, 'Completed');

-- Update room status for the booked room
UPDATE rooms SET status = 'Occupied' WHERE room_number = 101;

-- Legacy reservations (for DBMS demo reports)
INSERT INTO reservations (guest_id, employee_id, check_in_date, check_out_date, status) VALUES
(2, 2, '2026-05-01', '2026-05-04', 'Confirmed'),
(3, 2, '2026-04-20', '2026-04-22', 'Checked-Out');

INSERT INTO booking_rooms (reservation_id, room_number) VALUES
(1, 101), (2, 104);

INSERT INTO payments (reservation_id, amount, status) VALUES
(1, 3600.00, 'Completed'),
(2, 1400.00, 'Completed');
