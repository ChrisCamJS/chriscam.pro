<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/http.php';

function base64UrlEncode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode(string $data): string
{
    $remainder = strlen($data) % 4;
    if ($remainder !== 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    return $decoded === false ? '' : $decoded;
}

function getJwtSecret(): string
{
    $secret = env('JWT_SECRET');
    if ($secret === null || $secret === '' || $secret === 'change_this_to_a_64_char_random_hex_string') {
        // Fallback derived from project path for local dev only; always set JWT_SECRET in .env!
        return hash('sha256', __FILE__ . '|' . (env('DB_PASS', 'dev-fallback')));
    }
    return $secret;
}

function createAuthToken(array $user): string
{
    $ttl = (int) (env('JWT_TTL_SECONDS', '604800'));
    $header = base64UrlEncode(json_encode(['typ' => 'JWT', 'alg' => 'HS256']));
    $payload = base64UrlEncode(json_encode([
        'sub' => (int) $user['id'],
        'email' => $user['email'],
        'role' => $user['role'],
        'iat' => time(),
        'exp' => time() + $ttl,
    ]));

    $signature = hash_hmac('sha256', "{$header}.{$payload}", getJwtSecret(), true);
    return "{$header}.{$payload}." . base64UrlEncode($signature);
}

function verifyAuthToken(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }

    [$header, $payload, $signature] = $parts;
    $expected = base64UrlEncode(hash_hmac('sha256', "{$header}.{$payload}", getJwtSecret(), true));
    if (!hash_equals($expected, $signature)) {
        return null;
    }

    $data = json_decode(base64UrlDecode($payload), true);
    if (!is_array($data)) {
        return null;
    }

    if (isset($data['exp']) && (int) $data['exp'] < time()) {
        return null;
    }

    return $data;
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strtolower($k) === 'authorization') {
                $header = $v;
                break;
            }
        }
    }

    if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $matches)) {
        return trim($matches[1]);
    }

    // Fallback for hosts that strip Authorization header
    $fallback = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
    if (trim($fallback) !== '') {
        return trim($fallback);
    }

    return null;
}

function getCurrentUser(): ?array
{
    $token = getBearerToken();
    if ($token === null) {
        return null;
    }

    $claims = verifyAuthToken($token);
    if ($claims === null || !isset($claims['sub'])) {
        return null;
    }

    $stmt = db()->prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([(int) $claims['sub']]);
    $user = $stmt->fetch();
    return $user ?: null;
}

function requireAuth(): array
{
    $user = getCurrentUser();
    if ($user === null) {
        jsonError('Authentication required.', 401);
    }
    return $user;
}

function requireAdmin(): array
{
    $user = requireAuth();
    if (($user['role'] ?? '') !== 'admin') {
        jsonError('Admin access required.', 403);
    }
    return $user;
}
