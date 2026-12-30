-- Run after import (read-only checks).
SELECT COUNT(*) AS migration_count FROM migrations;
SELECT COUNT(*) AS companies FROM companies;
SELECT COUNT(*) AS users FROM users;
SELECT COUNT(*) AS invoices FROM invoices;
SELECT COUNT(*) AS payments FROM payments;
SELECT id, amount, balance FROM invoices ORDER BY id DESC LIMIT 3;