-- ============================================================
-- advanced_db.sql
-- Run this AFTER schema.sql + seed.sql
-- Contains: Views, Stored Procedures, Cursors, Triggers
-- ============================================================

USE hotel_db;

-- ============================================================
-- SECTION 1: VIEWS
-- ============================================================

-- View 1: Available rooms with hotel name (used by GET /api/rooms)
DROP VIEW IF EXISTS vw_available_rooms;
CREATE VIEW vw_available_rooms AS
    SELECT
        r.room_number,
        r.hotel_id,
        r.room_type,
        r.category,
        r.price,
        r.status,
        h.name AS hotel_name
    FROM rooms r
    JOIN hotels h ON r.hotel_id = h.hotel_id
    WHERE r.status = 'Available'
    ORDER BY r.room_number;

-- View 2: All rooms with hotel name (used by GET /api/rooms/all)
DROP VIEW IF EXISTS vw_all_rooms;
CREATE VIEW vw_all_rooms AS
    SELECT
        r.room_number,
        r.hotel_id,
        r.room_type,
        r.category,
        r.price,
        r.status,
        h.name AS hotel_name
    FROM rooms r
    JOIN hotels h ON r.hotel_id = h.hotel_id
    ORDER BY r.room_number;

-- View 3: Full booking summary with guest + room (used by GET /api/booking/all)
DROP VIEW IF EXISTS vw_booking_summary;
CREATE VIEW vw_booking_summary AS
    SELECT
        b.booking_id,
        b.guest_id,
        CONCAT(g.first_name, ' ', g.last_name) AS guest_name,
        g.email,
        b.room_number,
        b.room_type,
        r.category,
        r.price        AS room_price,
        b.check_in_date,
        b.check_out_date,
        b.num_days,
        b.payment_mode,
        b.total_amount,
        b.status,
        b.created_at
    FROM bookings b
    JOIN guests g ON b.guest_id    = g.guest_id
    JOIN rooms  r ON b.room_number = r.room_number;

-- View 4: Revenue analytics by room type (used by GET /api/admin/reports/room-stats)
DROP VIEW IF EXISTS vw_revenue_by_type;
CREATE VIEW vw_revenue_by_type AS
    SELECT
        room_type,
        COUNT(*)            AS total_bookings,
        SUM(total_amount)   AS total_revenue,
        AVG(total_amount)   AS avg_booking_value
    FROM bookings
    WHERE status != 'Cancelled'
    GROUP BY room_type
    HAVING total_revenue > 0;

-- ============================================================
-- SECTION 2: TRIGGERS
-- ============================================================

-- Trigger 1: BEFORE INSERT on bookings
-- Prevents booking a room that is not 'Available'
DROP TRIGGER IF EXISTS trg_prevent_double_booking;
DELIMITER $$
CREATE TRIGGER trg_prevent_double_booking
BEFORE INSERT ON bookings
FOR EACH ROW
BEGIN
    DECLARE v_status VARCHAR(20);

    SELECT status INTO v_status
    FROM rooms
    WHERE room_number = NEW.room_number;

    IF v_status != 'Available' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Booking rejected: room is not Available';
    END IF;
END$$
DELIMITER ;

-- Trigger 2: AFTER UPDATE on bookings
-- When status changes to Completed or Cancelled, room is freed automatically
DROP TRIGGER IF EXISTS trg_free_room_on_complete;
DELIMITER $$
CREATE TRIGGER trg_free_room_on_complete
AFTER UPDATE ON bookings
FOR EACH ROW
BEGIN
    IF NEW.status IN ('Completed', 'Cancelled')
       AND OLD.status = 'Booked' THEN
        UPDATE rooms
        SET    status = 'Available'
        WHERE  room_number = NEW.room_number;
    END IF;
END$$
DELIMITER ;

-- Trigger 3: AFTER INSERT on guests
-- Logs every new user registration into audit_log
DROP TABLE IF EXISTS audit_log;
CREATE TABLE audit_log (
    log_id    INT AUTO_INCREMENT PRIMARY KEY,
    action    VARCHAR(100),
    detail    TEXT,
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS trg_audit_new_guest;
DELIMITER $$
CREATE TRIGGER trg_audit_new_guest
AFTER INSERT ON guests
FOR EACH ROW
BEGIN
    INSERT INTO audit_log (action, detail)
    VALUES (
        'NEW_GUEST_REGISTERED',
        CONCAT(
            'Guest ID: ', NEW.guest_id,
            ' | Name: ', NEW.first_name, ' ', NEW.last_name,
            ' | Email: ', NEW.email,
            ' | Role: ', NEW.role
        )
    );
END$$
DELIMITER ;

-- ============================================================
-- SECTION 3: STORED PROCEDURES + FUNCTIONS
-- ============================================================

-- Stored Procedure: MakeBooking
-- Called by POST /api/booking instead of raw INSERT
-- Validates availability, calculates totals, inserts booking, marks room Occupied
DROP PROCEDURE IF EXISTS MakeBooking;
DELIMITER $$
CREATE PROCEDURE MakeBooking(
    IN  p_guest_id     INT,
    IN  p_room_number  INT,
    IN  p_room_type    VARCHAR(10),
    IN  p_check_in     DATE,
    IN  p_num_days     INT,
    IN  p_payment_mode VARCHAR(10),
    OUT p_booking_id   INT,
    OUT p_total_amount DECIMAL(10,2),
    OUT p_checkout     DATE
)
BEGIN
    DECLARE v_price  DECIMAL(10,2);
    DECLARE v_status VARCHAR(20);

    -- Get room price and current status
    SELECT price, status
    INTO   v_price, v_status
    FROM   rooms
    WHERE  room_number = p_room_number;

    -- Validate availability (trigger also checks, this is double safety)
    IF v_status != 'Available' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Room is not available for booking';
    END IF;

    -- Calculate derived values
    SET p_total_amount = v_price * p_num_days;
    SET p_checkout     = DATE_ADD(p_check_in, INTERVAL p_num_days DAY);

    -- Insert booking (trg_prevent_double_booking fires here)
    INSERT INTO bookings (
        guest_id, room_number, room_type,
        check_in_date, num_days, check_out_date,
        payment_mode, total_amount, status
    ) VALUES (
        p_guest_id, p_room_number, p_room_type,
        p_check_in, p_num_days, p_checkout,
        p_payment_mode, p_total_amount, 'Booked'
    );

    SET p_booking_id = LAST_INSERT_ID();

    -- Mark room as Occupied
    UPDATE rooms SET status = 'Occupied' WHERE room_number = p_room_number;

END$$
DELIMITER ;

-- Stored Function: CalculateGuestRevenue
-- Returns total confirmed revenue for a specific guest
DROP FUNCTION IF EXISTS CalculateGuestRevenue;
DELIMITER $$
CREATE FUNCTION CalculateGuestRevenue(p_guest_id INT)
RETURNS DECIMAL(10,2)
DETERMINISTIC
READS SQL DATA
BEGIN
    DECLARE v_total DECIMAL(10,2) DEFAULT 0.00;

    SELECT COALESCE(SUM(total_amount), 0)
    INTO   v_total
    FROM   bookings
    WHERE  guest_id = p_guest_id
    AND    status  != 'Cancelled';

    RETURN v_total;
END$$
DELIMITER ;

-- ============================================================
-- SECTION 4: CURSOR-BASED STORED PROCEDURE
-- ============================================================

-- Procedure: AutoCompleteBookings
-- Iterates row-by-row over overdue 'Booked' records
-- Marks them Completed; trg_free_room_on_complete trigger frees the rooms
-- Called by POST /api/admin/auto-complete
DROP PROCEDURE IF EXISTS AutoCompleteBookings;
DELIMITER $$
CREATE PROCEDURE AutoCompleteBookings(OUT p_count INT)
BEGIN
    DECLARE v_done       INT DEFAULT 0;
    DECLARE v_booking_id INT;
    DECLARE v_count      INT DEFAULT 0;

    -- Cursor: all bookings whose check-out date has passed but still 'Booked'
    DECLARE cur_overdue CURSOR FOR
        SELECT booking_id
        FROM   bookings
        WHERE  status          = 'Booked'
        AND    check_out_date  < CURDATE();

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

    OPEN cur_overdue;

    overdue_loop: LOOP
        FETCH cur_overdue INTO v_booking_id;
        IF v_done = 1 THEN
            LEAVE overdue_loop;
        END IF;

        -- Update booking to Completed
        -- trg_free_room_on_complete will automatically free the room
        UPDATE bookings
        SET    status = 'Completed'
        WHERE  booking_id = v_booking_id;

        SET v_count = v_count + 1;
    END LOOP overdue_loop;

    CLOSE cur_overdue;

    SET p_count = v_count;
END$$
DELIMITER ;

-- ============================================================
-- VERIFY: Show all created objects
-- ============================================================
SELECT 'VIEWS' AS object_type, TABLE_NAME AS name
    FROM information_schema.VIEWS
    WHERE TABLE_SCHEMA = 'hotel_db'
UNION ALL
SELECT 'TRIGGER', TRIGGER_NAME
    FROM information_schema.TRIGGERS
    WHERE TRIGGER_SCHEMA = 'hotel_db'
UNION ALL
SELECT 'PROCEDURE', ROUTINE_NAME
    FROM information_schema.ROUTINES
    WHERE ROUTINE_SCHEMA = 'hotel_db' AND ROUTINE_TYPE = 'PROCEDURE'
UNION ALL
SELECT 'FUNCTION', ROUTINE_NAME
    FROM information_schema.ROUTINES
    WHERE ROUTINE_SCHEMA = 'hotel_db' AND ROUTINE_TYPE = 'FUNCTION';
