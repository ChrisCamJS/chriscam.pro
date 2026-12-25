<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

function isCloudflareConfigured(): bool
{
    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    $token = (string) env('CLOUDFLARE_API_TOKEN', '');
    return $accountId !== '' && $token !== ''
        && !str_contains($accountId, 'replace_me')
        && !str_contains($token, 'replace_me');
}

function cfProjectName(string $slug): string
{
    $prefix = strtolower(preg_replace('/[^a-z0-9-]/', '', (string) env('CLOUDFLARE_PROJECT_PREFIX', 'chriscam-')) ?? '');
    $cleanSlug = strtolower(preg_replace('/[^a-z0-9-]/', '-', $slug) ?? '');
    $name = trim($prefix . $cleanSlug, '-');
    // Cloudflare Pages project names must be <= 58 chars
    return substr($name, 0, 58);
}

function cfApiRequest(string $method, string $path, array $options = []): array
{
    $token = trim((string) ($options['bearer'] ?? env('CLOUDFLARE_API_TOKEN', '')));
    $url = 'https://api.cloudflare.com/client/v4/' . ltrim($path, '/');

    $ch = curl_init();
    $headers = [
        'Authorization: Bearer ' . $token,
    ];

    $upper = strtoupper($method);
    if ($upper === 'POST') {
        curl_setopt($ch, CURLOPT_POST, true);
    } elseif ($upper !== 'GET') {
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $upper);
    }

    if (array_key_exists('json', $options)) {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($options['json']));
    } elseif (array_key_exists('multipart', $options)) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $options['multipart']);
    }

    curl_setopt_array($ch, [
        CURLOPT_URL => $url,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 60,
    ]);

    $body = curl_exec($ch);
    $curlErr = curl_error($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($body === false) {
        throw new RuntimeException('Cloudflare network error: ' . $curlErr);
    }

    $decoded = json_decode($body, true);
    if (!is_array($decoded)) {
        $snippet = substr(trim(strip_tags($body)), 0, 180);
        throw new RuntimeException("Invalid response from Cloudflare API [{$upper} {$path} HTTP {$status}]: {$snippet}");
    }

    return ['status' => $status, 'body' => $decoded];
}

function cfEnsureProject(string $projectName): void
{
    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    $res = cfApiRequest('GET', "accounts/{$accountId}/pages/projects/{$projectName}");
    if ($res['status'] === 200 && !empty($res['body']['success'])) {
        return;
    }

    if ($res['status'] === 404 || empty($res['body']['success'])) {
        $create = cfApiRequest('POST', "accounts/{$accountId}/pages/projects", [
            'json' => [
                'name' => $projectName,
                'production_branch' => 'main',
            ],
        ]);
        if ($create['status'] >= 400 || empty($create['body']['success'])) {
            $errMsg = $create['body']['errors'][0]['message'] ?? 'Failed to create Cloudflare Pages project.';
            throw new RuntimeException("Cloudflare error [create_project HTTP {$create['status']}]: {$errMsg}");
        }
    }
}

/**
 * Uploads a directory of validated static files to Cloudflare Pages via Direct Upload API.
 * Returns ['preview_url' => ..., 'project_name' => ..., 'deployment_id' => ..., 'files_uploaded' => ...].
 */
function cfDeployDirectory(string $directory, string $slug): array
{
    if (!isCloudflareConfigured()) {
        throw new RuntimeException('Cloudflare Pages is not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in backend/.env.');
    }
    if (!is_dir($directory)) {
        throw new RuntimeException('Source directory for Cloudflare deploy does not exist.');
    }

    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    $projectName = cfProjectName($slug);
    cfEnsureProject($projectName);

    // 1. Build manifest of leading-slash paths => 32-char hex MD5 hash
    $manifest = [];
    $filesByHash = [];
    $baseLen = strlen(rtrim($directory, "/\\"));

    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($iterator as $fileInfo) {
        if (!$fileInfo->isFile()) {
            continue;
        }
        $fullPath = $fileInfo->getPathname();
        $rel = str_replace('\\', '/', substr($fullPath, $baseLen));
        $rel = '/' . ltrim($rel, '/');

        // Never upload protective .htaccess to Cloudflare Pages
        if (str_ends_with(strtolower($rel), '/.htaccess') || strtolower($rel) === '/.htaccess') {
            continue;
        }

        $hash = md5_file($fullPath);
        if ($hash === false) {
            continue;
        }
        $manifest[$rel] = $hash;
        $filesByHash[$hash] = $fullPath;
    }

    if (empty($manifest)) {
        throw new RuntimeException('No static files found to deploy to Cloudflare Pages.');
    }

    // 2. Request short-lived upload JWT
    $tokenRes = cfApiRequest('GET', "accounts/{$accountId}/pages/projects/{$projectName}/upload-token");
    $jwt = (string) ($tokenRes['body']['result']['jwt'] ?? '');
    if ($tokenRes['status'] >= 400 || $jwt === '') {
        $errMsg = $tokenRes['body']['errors'][0]['message'] ?? 'Failed to retrieve Cloudflare upload token.';
        throw new RuntimeException("Cloudflare error [upload_token HTTP {$tokenRes['status']}]: {$errMsg}");
    }

    // 3. Upload assets as JSON array of base64 objects using the upload JWT
    // (Cloudflare's /pages/assets/upload uses KV bulk-write JSON format)
    $chunks = array_chunk($filesByHash, 10, true);
    foreach ($chunks as $chunk) {
        $payload = [];
        foreach ($chunk as $hash => $path) {
            $contents = @file_get_contents($path);
            if ($contents === false) {
                continue;
            }
            $mime = mime_content_type($path) ?: 'application/octet-stream';
            $payload[] = [
                'base64' => true,
                'key' => $hash,
                'metadata' => [
                    'contentType' => $mime,
                ],
                'value' => base64_encode($contents),
            ];
        }
        if (empty($payload)) {
            continue;
        }
        $uploadRes = cfApiRequest('POST', 'pages/assets/upload', [
            'bearer' => $jwt,
            'json' => $payload,
        ]);
        if ($uploadRes['status'] >= 400 || empty($uploadRes['body']['success'])) {
            $errMsg = $uploadRes['body']['errors'][0]['message'] ?? 'Failed to upload assets to Cloudflare Pages.';
            throw new RuntimeException("Cloudflare error [assets_upload HTTP {$uploadRes['status']}]: {$errMsg}");
        }
    }

    // 4. Create deployment referencing the manifest as a multipart form field (uses main API token)
    $deployRes = cfApiRequest('POST', "accounts/{$accountId}/pages/projects/{$projectName}/deployments", [
        'multipart' => [
            'manifest' => json_encode($manifest, JSON_UNESCAPED_SLASHES),
        ],
    ]);
    if ($deployRes['status'] >= 400 || empty($deployRes['body']['success'])) {
        $errMsg = $deployRes['body']['errors'][0]['message'] ?? 'Failed to create Cloudflare Pages deployment.';
        throw new RuntimeException("Cloudflare error [create_deployment HTTP {$deployRes['status']}]: {$errMsg}");
    }

    $result = $deployRes['body']['result'] ?? [];
    $productionUrl = "https://{$projectName}.pages.dev/";

    return [
        'preview_url' => $productionUrl,
        'deployment_url' => (string) ($result['url'] ?? $productionUrl),
        'preview_slug' => $projectName,
        'deployment_id' => (string) ($result['id'] ?? ''),
        'files_extracted' => count($manifest),
        'provider' => 'cloudflare_pages',
    ];
}

function cfDeleteProject(string $projectName): void
{
    if (!isCloudflareConfigured() || $projectName === '') {
        return;
    }
    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    cfApiRequest('DELETE', "accounts/{$accountId}/pages/projects/{$projectName}");
}

function cfAddCustomDomain(string $projectName, string $domain): array
{
    if (!isCloudflareConfigured()) {
        throw new RuntimeException('Cloudflare Pages is not configured.');
    }
    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    $res = cfApiRequest('POST', "accounts/{$accountId}/pages/projects/{$projectName}/domains", [
        'json' => ['name' => $domain],
    ]);
    if ($res['status'] >= 400 || empty($res['body']['success'])) {
        $errMsg = $res['body']['errors'][0]['message'] ?? 'Failed to attach custom domain in Cloudflare Pages.';
        throw new RuntimeException("Cloudflare error [add_domain HTTP {$res['status']}]: {$errMsg}");
    }
    return $res['body']['result'] ?? [];
}

function cfRemoveCustomDomain(string $projectName, string $domain): void
{
    if (!isCloudflareConfigured() || $projectName === '' || $domain === '') {
        return;
    }
    $accountId = (string) env('CLOUDFLARE_ACCOUNT_ID', '');
    cfApiRequest('DELETE', "accounts/{$accountId}/pages/projects/{$projectName}/domains/" . urlencode($domain));
}
