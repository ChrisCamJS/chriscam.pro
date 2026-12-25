<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

/**
 * Sends a transactional email.
 * Uses Resend HTTP API when RESEND_API_KEY is configured in backend/.env (recommended),
 * otherwise falls back gracefully to PHP mail().
 */
function sendTransactionalEmail(string $to, string $subject, string $htmlBody, ?string $replyTo = null): bool
{
    $to = trim($to);
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return false;
    }

    $from = (string) env('MAIL_FROM', 'noreply@chriscam.pro');
    $reply = $replyTo && filter_var($replyTo, FILTER_VALIDATE_EMAIL)
        ? $replyTo
        : (string) env('ADMIN_EMAIL', 'chris@maracentral.com');

    $resendKey = (string) env('RESEND_API_KEY', '');
    if ($resendKey !== '' && !str_contains($resendKey, 'replace_me')) {
        $ch = curl_init('https://api.resend.com/emails');
        $payload = [
            'from' => $from,
            'to' => [$to],
            'subject' => $subject,
            'html' => $htmlBody,
            'reply_to' => $reply,
        ];
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . trim($resendKey),
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_TIMEOUT => 15,
        ]);
        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($body !== false && $status >= 200 && $status < 300) {
            return true;
        }
        error_log("Resend email error (HTTP {$status}): " . ($body ?: 'no body'));
    }

    // Fallback to PHP mail()
    $textBody = strip_tags(str_replace(['<br>', '<br/>', '<br />', '</p>'], "\n", $htmlBody));
    $headers = "From: {$from}\r\n";
    $headers .= "Reply-To: {$reply}\r\n";
    $headers .= "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $headers .= 'X-Mailer: PHP/' . phpversion();

    return @mail($to, $subject, $textBody, $headers);
}

function sendOrderConfirmationEmail(string $to, string $name, int $orderId, int $totalCents): bool
{
    $safeName = htmlspecialchars($name ?: 'there', ENT_QUOTES, 'UTF-8');
    $amount = '$' . number_format($totalCents / 100, 2);
    $appUrl = rtrim((string) env('APP_URL', 'https://chriscam.pro'), '/');
    $html = "<div style=\"font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a\">"
        . "<h2 style=\"color:#2563eb\">Order Confirmed (#{$orderId})</h2>"
        . "<p>Hi {$safeName},</p>"
        . "<p>Thank you for your order of <strong>{$amount}</strong> on ChrisCam.pro!</p>"
        . "<p style=\"background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px 16px;\">"
        . "<strong>What happens next?</strong><br/>Someone will be in contact with you within <strong>24–48 hours</strong> with an update on your project and next steps."
        . "</p>"
        . "<p><a href=\"{$appUrl}/account\" style=\"display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700\">Open Client Portal</a></p>"
        . "<p style=\"color:#64748b;font-size:12px;margin-top:24px\">— Chris Cameron, ChrisCam.pro</p>"
        . "</div>";

    return sendTransactionalEmail($to, "Order #{$orderId} Confirmed — ChrisCam.pro", $html);
}

function sendPreviewReadyEmail(string $to, string $name, string $previewUrl): bool
{
    $safeName = htmlspecialchars($name ?: 'there', ENT_QUOTES, 'UTF-8');
    $safeUrl = htmlspecialchars($previewUrl, ENT_QUOTES, 'UTF-8');
    $appUrl = rtrim((string) env('APP_URL', 'https://chriscam.pro'), '/');
    $html = "<div style=\"font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a\">"
        . "<h2 style=\"color:#059669\">Your Live Website Preview Is Ready!</h2>"
        . "<p>Hi {$safeName},</p>"
        . "<p>Your new sandbox preview is live and ready for you to explore:</p>"
        . "<p><a href=\"{$safeUrl}\" style=\"display:inline-block;background:#059669;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700\">View Live Preview</a></p>"
        . "<p>When you're happy with it, log into your <a href=\"{$appUrl}/account\">Client Portal</a> and click <strong>Approve for Launch</strong>!</p>"
        . "<p style=\"color:#64748b;font-size:12px;margin-top:24px\">— Chris Cameron, ChrisCam.pro</p>"
        . "</div>";

    return sendTransactionalEmail($to, 'Your Live Website Preview Is Ready — ChrisCam.pro', $html);
}

function sendPasswordResetEmail(string $to, string $resetUrl): bool
{
    $safeUrl = htmlspecialchars($resetUrl, ENT_QUOTES, 'UTF-8');
    $html = "<div style=\"font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a\">"
        . "<h2 style=\"color:#2563eb\">Reset Your Password</h2>"
        . "<p>We received a request to reset your ChrisCam.pro password. Click the button below (valid for 1 hour):</p>"
        . "<p><a href=\"{$safeUrl}\" style=\"display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700\">Reset Password</a></p>"
        . "<p style=\"color:#64748b;font-size:12px\">If you didn't request this, you can safely ignore this email.</p>"
        . "</div>";

    return sendTransactionalEmail($to, 'Reset Your Password — ChrisCam.pro', $html);
}

function sendAdminLaunchApprovalEmail(string $clientName, string $clientEmail, string $previewUrl): bool
{
    $adminEmail = (string) env('ADMIN_EMAIL', 'chris@maracentral.com');
    $safeName = htmlspecialchars($clientName ?: 'A client', ENT_QUOTES, 'UTF-8');
    $safeEmail = htmlspecialchars($clientEmail, ENT_QUOTES, 'UTF-8');
    $safeUrl = htmlspecialchars($previewUrl, ENT_QUOTES, 'UTF-8');
    $appUrl = rtrim((string) env('APP_URL', 'https://chriscam.pro'), '/');

    $html = "<div style=\"font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a\">"
        . "<h2 style=\"color:#059669\">Client Approved Preview for Launch!</h2>"
        . "<p><strong>{$safeName}</strong> ({$safeEmail}) clicked <strong>Approve for Launch</strong> on their sandbox preview.</p>"
        . "<p>Preview URL: <a href=\"{$safeUrl}\">{$safeUrl}</a></p>"
        . "<p><a href=\"{$appUrl}/admin\" style=\"display:inline-block;background:#0f172a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700\">Open Admin Dashboard</a></p>"
        . "</div>";

    return sendTransactionalEmail($adminEmail, "Launch Approved: {$clientName} — ChrisCam.pro", $html, $clientEmail);
}
