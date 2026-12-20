<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/lib/http.php';

applyCorsHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = getJsonBody();

// Honeypot check
if (!empty($data['botcheck'])) {
    jsonResponse(['message' => 'Message sent.']);
}

$name = cleanString($data['name'] ?? '', 120);
$email = filter_var(trim((string) ($data['email'] ?? '')), FILTER_VALIDATE_EMAIL);
$message = cleanString($data['message'] ?? '', 5000);

if ($name === '' || !$email || $message === '') {
    jsonError('Invalid input data.', 400);
}

$savedToDb = false;
try {
    require_once __DIR__ . '/lib/db.php';
    $stmt = db()->prepare(
        'INSERT INTO contact_submissions (name, email, message, status) VALUES (?, ?, ?, "new")'
    );
    $stmt->execute([$name, $email, $message]);
    $savedToDb = true;
} catch (Throwable $e) {
    error_log('contact.php DB save skipped: ' . $e->getMessage());
}

$to = env('ADMIN_EMAIL', 'chris@maracentral.com');
$from = env('MAIL_FROM', 'noreply@chriscam.pro');
$subject = "New Lead from ChrisCam.pro - {$name}";
$body = "You have received a new message from your portfolio website.\n\n";
$body .= "Name: {$name}\n";
$body .= "Email: {$email}\n\n";
$body .= "Message:\n{$message}\n";

$headers = "From: {$from}\r\n";
$headers .= "Reply-To: {$email}\r\n";
$headers .= 'X-Mailer: PHP/' . phpversion();

$mailSent = @mail($to, $subject, $body, $headers);

if ($savedToDb || $mailSent) {
    jsonResponse(['message' => 'Message sent successfully.', 'saved' => $savedToDb, 'emailed' => $mailSent], 200);
}

jsonError('Server error. Unable to send or store message.', 500);
