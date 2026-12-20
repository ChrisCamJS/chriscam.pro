<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

function isStripeConfigured(): bool
{
    $key = env('STRIPE_SECRET_KEY', '');
    return $key !== null && $key !== '' && !str_contains($key, 'replace_me');
}

/**
 * Performs a form-encoded request against the Stripe REST API using cURL.
 */
function stripeRequest(string $method, string $endpoint, array $params = []): array
{
    $secretKey = env('STRIPE_SECRET_KEY', '');
    if ($secretKey === null || $secretKey === '' || str_contains($secretKey, 'replace_me')) {
        throw new RuntimeException('Stripe is not configured yet. Add STRIPE_SECRET_KEY to backend/.env.');
    }

    $url = 'https://api.stripe.com/v1/' . ltrim($endpoint, '/');
    $ch = curl_init();

    $headers = [
        'Authorization: Bearer ' . $secretKey,
    ];

    if (strtoupper($method) === 'POST') {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query(normalizeStripeParams($params)));
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    } elseif (!empty($params)) {
        $url .= '?' . http_build_query(normalizeStripeParams($params));
    }

    curl_setopt_array($ch, [
        CURLOPT_URL => $url,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 20,
    ]);

    $responseBody = curl_exec($ch);
    $curlError = curl_error($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($responseBody === false) {
        throw new RuntimeException('Stripe network error: ' . $curlError);
    }

    $decoded = json_decode($responseBody, true);
    if (!is_array($decoded)) {
        throw new RuntimeException('Invalid response from Stripe API.');
    }

    if ($httpCode >= 400) {
        $msg = $decoded['error']['message'] ?? 'Stripe API error.';
        throw new RuntimeException($msg);
    }

    return $decoded;
}

/**
 * Converts PHP booleans to literal "true"/"false" strings because http_build_query()
 * serializes booleans as 1/0, which Stripe rejects as invalid booleans.
 */
function normalizeStripeParams(array $params): array
{
    $out = [];
    foreach ($params as $key => $value) {
        if (is_bool($value)) {
            $out[$key] = $value ? 'true' : 'false';
        } elseif (is_array($value)) {
            $out[$key] = normalizeStripeParams($value);
        } else {
            $out[$key] = $value;
        }
    }
    return $out;
}

/**
 * Verifies a Stripe-Signature webhook header.
 */
function verifyStripeWebhookSignature(string $payload, string $sigHeader, string $secret, int $tolerance = 300): bool
{
    if ($sigHeader === '' || $secret === '') {
        return false;
    }

    $timestamp = null;
    $signatures = [];
    foreach (explode(',', $sigHeader) as $part) {
        $kv = explode('=', trim($part), 2);
        if (count($kv) !== 2) {
            continue;
        }
        if ($kv[0] === 't') {
            $timestamp = (int) $kv[1];
        } elseif ($kv[0] === 'v1') {
            $signatures[] = $kv[1];
        }
    }

    if ($timestamp === null || empty($signatures)) {
        return false;
    }

    if (abs(time() - $timestamp) > $tolerance) {
        return false;
    }

    $signedPayload = "{$timestamp}.{$payload}";
    $expected = hash_hmac('sha256', $signedPayload, $secret);

    foreach ($signatures as $sig) {
        if (hash_equals($expected, $sig)) {
            return true;
        }
    }
    return false;
}
