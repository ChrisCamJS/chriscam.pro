<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

function applyCorsHeaders(): void
{
    $allowedOrigin = env('ALLOWED_ORIGIN', '*');
    $requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';

    if ($allowedOrigin === '*') {
        header('Access-Control-Allow-Origin: *');
    } else {
        $origins = array_map('trim', explode(',', $allowedOrigin));
        if ($requestOrigin !== '' && in_array($requestOrigin, $origins, true)) {
            header("Access-Control-Allow-Origin: {$requestOrigin}");
            header('Vary: Origin');
            header('Access-Control-Allow-Credentials: true');
        } else {
            header("Access-Control-Allow-Origin: {$origins[0]}");
        }
    }

    header('Content-Type: application/json; charset=UTF-8');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token, X-Requested-With, Stripe-Signature');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function jsonResponse(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function jsonError(string $message, int $status = 400, array $extra = []): never
{
    jsonResponse(array_merge(['error' => $message, 'message' => $message], $extra), $status);
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        jsonError('Invalid JSON payload.', 400);
    }
    return $decoded;
}

function cleanString(?string $value, int $maxLength = 500): string
{
    $str = trim((string) $value);
    if (function_exists('mb_substr')) {
        return mb_substr($str, 0, $maxLength);
    }
    return substr($str, 0, $maxLength);
}

function slugify(string $text): string
{
    $text = strtolower(trim($text));
    $text = preg_replace('/[^a-z0-9]+/', '-', $text) ?? '';
    return trim($text, '-') ?: 'service-' . time();
}

function isValidHexColor(string $color): bool
{
    return (bool) preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/', $color);
}
