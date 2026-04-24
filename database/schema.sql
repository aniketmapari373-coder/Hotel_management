-- ============================================================
-- Hotel Management System - Full Schema
-- ============================================================

DROP DATABASE IF EXISTS hotel_db;
CREATE DATABASE hotel_db;
USE hotel_db;

-- 1. Hotels
CREATE TABLE hotels (
    hotel_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    address TEXT,
    phone_number VARCHAR(15)
);

-- 2. Guests / Users
CREATE TABLE guests (
    guest_id INT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    date_of_birth DATE,
    role ENUM('user', 'admin', 'staff') DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Employees
CREATE TABLE employees (
    employee_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    salary DECIMAL(10,2),
    role VARCHAR(50)
);

-- 4. Rooms (1:N with Hotel)
CREATE TABLE rooms (
    room_number INT PRIMARY KEY,
    hotel_id INT,
    room_type ENUM('AC','Non-AC') NOT NULL DEFAULT 'AC',
    category VARCHAR(50),
    price DECIMAL(10,2),
    status ENUM('Available','Occupied','Maintenance') DEFAULT 'Available',
    FOREIGN KEY (hotel_id) REFERENCES hotels(hotel_id) ON DELETE CASCADE
);

-- 5. Bookings (main table for frontend form)
CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    guest_id INT NOT NULL,
    room_number INT NOT NULL,
    room_type ENUM('AC','Non-AC') NOT NULL,
    check_in_date DATE NOT NULL,
    num_days INT NOT NULL DEFAULT 1,
    check_out_date DATE NOT NULL,
    payment_mode ENUM('Cash','Card','UPI','Online') NOT NULL DEFAULT 'Cash',
    total_amount DECIMAL(10,2),
    status ENUM('Booked','Completed','Cancelled') DEFAULT 'Booked',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (guest_id) REFERENCES guests(guest_id) ON DELETE CASCADE,
    FOREIGN KEY (room_number) REFERENCES rooms(room_number) ON DELETE CASCADE
);

-- 6. Reservations (DBMS demo / complex queries)
CREATE TABLE reservations (
    reservation_id INT AUTO_INCREMENT PRIMARY KEY,
    guest_id INT,
    employee_id INT,
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    status ENUM('Pending','Confirmed','Cancelled','Checked-In','Checked-Out') DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (guest_id) REFERENCES guests(guest_id) ON DELETE SET NULL,
    FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE SET NULL
);

-- 7. Booking_Rooms Junction (M:N)
CREATE TABLE booking_rooms (
    reservation_id INT,
    room_number INT,
    PRIMARY KEY (reservation_id, room_number),
    FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE CASCADE,
    FOREIGN KEY (room_number) REFERENCES rooms(room_number) ON DELETE CASCADE
);

-- 8. Check_In_Records (1:1 with Reservation)
CREATE TABLE check_in_records (
    record_id INT AUTO_INCREMENT PRIMARY KEY,
    reservation_id INT UNIQUE,
    actual_check_in_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    num_guests INT,
    FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE CASCADE
);

-- 9. Payments
CREATE TABLE payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    reservation_id INT,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    status ENUM('Completed','Pending','Failed') DEFAULT 'Pending',
    FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE CASCADE
);

-- ============================================================
-- DBMS CONCEPTS (documented for project report)
-- JOIN: bookings + guests + rooms
-- GROUP BY/HAVING: revenue per room_type
-- SUBQUERY: rooms never booked
-- 1:1 (check_in_records), 1:N (rooms), M:N (booking_rooms)
-- ============================================================
