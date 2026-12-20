<?php
declare(strict_types=1);

/**
 * CLI script to create or promote an admin user safely.
 * Usage: php backend/sql/seed_admin.php admin@chriscam.pro "YourStrongPassword" "Chris Cameron"
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only.\n");
}

require_once __DIR__ . '/../lib/db.php';

$email = strtolower(trim($argv[1] ?? ''));
$password = (string) ($argv[2] ?? '');
$name = trim($argv[3] ?? 'Admin');

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
    fwrite(STDERR, "Usage: php backend/sql/seed_admin.php <email> <password(min 8 chars)> [name]\n");
    exit(1);
}

$pdo = db();
$hash = password_hash($password, PASSWORD_DEFAULT);

$stmt = $pdo->prepare('SELECT id FROM users WHERE email = ?');
$stmt->execute([$email]);
$existing = $stmt->fetch();

if ($existing) {
    $update = $pdo->prepare("UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?");
    $update->execute([$name, $hash, $existing['id']]);
    echo "Updated existing user '{$email}' to admin.\n";
} else {
    $insert = $pdo->prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')");
    $insert->execute([$name, $email, $hash]);
    echo "Created admin user '{$email}'.\n";
}
