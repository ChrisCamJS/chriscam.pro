<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/http.php';

/**
 * Strict allowlist of safe static web file extensions.
 * Executable scripts (.php, .phtml, .sh, .cgi, etc.) and server config files (.htaccess, .env)
 * are strictly excluded.
 */
function sandboxAllowedExtensions(): array
{
    return [
        'html', 'htm', 'css', 'js', 'mjs', 'json', 'map',
        'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'avif',
        'woff', 'woff2', 'ttf', 'eot', 'otf',
        'txt', 'xml', 'pdf', 'csv',
        'mp4', 'webm', 'mp3', 'wav', 'ogg',
    ];
}

function getSandboxConfig(): array
{
    $root = rtrim((string) env('SANDBOX_ROOT', ''), "/\\");
    $baseUrl = rtrim((string) env('SANDBOX_BASE_URL', ''), '/');

    $useTemp = $root === ''
        || str_contains($root, 'your_dreamhost_user')
        || (function_exists('isCloudflareConfigured') && isCloudflareConfigured());

    if ($useTemp) {
        $root = rtrim(sys_get_temp_dir(), "/\\") . '/chriscam_sandbox';
        if ($baseUrl === '') {
            $baseUrl = '/backend/uploads/sandbox';
        }
    }

    return ['root' => $root, 'base_url' => $baseUrl];
}

function ensureSandboxRoot(string $root): void
{
    if (!is_dir($root) && !mkdir($root, 0755, true) && !is_dir($root)) {
        throw new RuntimeException('Unable to create SANDBOX_ROOT directory.');
    }

    // Write protective .htaccess disabling script execution and directory listing
    $htaccessPath = $root . '/.htaccess';
    if (!is_file($htaccessPath)) {
        $rules = <<<HTACCESS
Options -Indexes -ExecCGI
<FilesMatch "\.(php|phtml|php3|php4|php5|php7|php8|phar|pl|py|cgi|sh|env)$">
    <IfModule mod_authz_core.c>
        Require all denied
    </IfModule>
    <IfModule !mod_authz_core.c>
        Order allow,deny
        Deny from all
    </IfModule>
</FilesMatch>
<IfModule mod_php.c>
    php_flag engine off
</IfModule>
<IfModule mod_php8.c>
    php_flag engine off
</IfModule>
HTACCESS;
        @file_put_contents($htaccessPath, $rules . "\n");
    }
}

function buildSandboxSlug(string $businessName, int $userId): string
{
    $base = slugify($businessName !== '' ? $businessName : 'client-site');
    $base = substr($base, 0, 50);
    return "{$base}-{$userId}";
}

function deleteDirectoryRecursive(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    $items = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($items as $item) {
        if ($item->isDir() && !$item->isLink()) {
            @rmdir($item->getPathname());
        } else {
            @unlink($item->getPathname());
        }
    }
    @rmdir($dir);
}

/**
 * Safely extracts only allowlisted static files from a ZIP archive into {SANDBOX_ROOT}/{slug}/.
 * Strips a single top-level wrapper directory so index.html lands at the root of the preview URL.
 */
function deployZipToSandbox(string $zipFullPath, string $slug): array
{
    if (!class_exists('ZipArchive')) {
        throw new RuntimeException('PHP ZipArchive extension is not enabled on this server.');
    }
    if (!is_file($zipFullPath)) {
        throw new RuntimeException('Archive file not found on server.');
    }
    if (!preg_match('/^[a-z0-9-]+$/', $slug)) {
        throw new RuntimeException('Invalid sandbox slug.');
    }

    $cfg = getSandboxConfig();
    ensureSandboxRoot($cfg['root']);

    $zip = new ZipArchive();
    if ($zip->open($zipFullPath) !== true) {
        throw new RuntimeException('Unable to open ZIP archive.');
    }

    $allowed = sandboxAllowedExtensions();
    $maxFiles = 2000;
    $maxTotalBytes = 157_286_400; // 150 MB extracted cap

    // First pass: detect if all entries share a single top-level wrapper folder
    $entries = [];
    $topDirs = [];
    $fileCount = 0;

    for ($i = 0; $i < $zip->numFiles; $i++) {
        $stat = $zip->statIndex($i);
        if (!is_array($stat)) {
            continue;
        }
        $rawName = str_replace('\\', '/', (string) $stat['name']);

        // Skip directory entries, macOS metadata, path traversal, and absolute paths
        if (str_ends_with($rawName, '/')) {
            continue;
        }
        if (str_starts_with($rawName, '/') || str_contains($rawName, '../') || str_contains($rawName, "\0")) {
            continue;
        }
        if (str_starts_with($rawName, '__MACOSX/')) {
            continue;
        }

        // Skip symlinks (external_attributes check on Unix archives)
        $opsys = $stat['opsys'] ?? -1;
        $extAttr = (int) ($stat['external_attributes'] ?? 0);
        if ($opsys === ZipArchive::OPSYS_UNIX && (($extAttr >> 16) & 0170000) === 0120000) {
            continue;
        }

        $entries[] = ['index' => $i, 'name' => $rawName, 'size' => (int) ($stat['size'] ?? 0)];
        $firstSlash = strpos($rawName, '/');
        if ($firstSlash !== false) {
            $topDirs[substr($rawName, 0, $firstSlash)] = true;
        } else {
            $topDirs['__ROOT__'] = true;
        }

        $fileCount++;
        if ($fileCount > $maxFiles) {
            $zip->close();
            throw new RuntimeException("Archive exceeds the {$maxFiles} file limit.");
        }
    }

    $stripPrefix = '';
    if (count($topDirs) === 1 && !isset($topDirs['__ROOT__'])) {
        $onlyDir = array_key_first($topDirs);
        $stripPrefix = $onlyDir . '/';
    }

    // Prepare clean destination directory
    $targetDir = $cfg['root'] . '/' . $slug;
    if (is_dir($targetDir)) {
        deleteDirectoryRecursive($targetDir);
    }
    if (!mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        $zip->close();
        throw new RuntimeException('Unable to create preview folder.');
    }

    $extracted = 0;
    $skipped = 0;
    $totalBytes = 0;
    $hasIndexHtml = false;

    foreach ($entries as $entry) {
        $rel = $stripPrefix !== '' && str_starts_with($entry['name'], $stripPrefix)
            ? substr($entry['name'], strlen($stripPrefix))
            : $entry['name'];
        $rel = ltrim($rel, '/');

        if ($rel === '' || str_contains($rel, '../')) {
            $skipped++;
            continue;
        }

        // Reject hidden dotfiles (e.g. .htaccess, .env, .git/config)
        $segments = explode('/', $rel);
        $hasDotSegment = false;
        foreach ($segments as $seg) {
            if ($seg === '' || str_starts_with($seg, '.')) {
                $hasDotSegment = true;
                break;
            }
        }
        if ($hasDotSegment) {
            $skipped++;
            continue;
        }

        $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION));
        if ($ext === '' || !in_array($ext, $allowed, true)) {
            $skipped++;
            continue;
        }

        $totalBytes += $entry['size'];
        if ($totalBytes > $maxTotalBytes) {
            $zip->close();
            deleteDirectoryRecursive($targetDir);
            throw new RuntimeException('Extracted archive exceeds the 150 MB safety limit.');
        }

        $destPath = $targetDir . '/' . $rel;
        $destDir = dirname($destPath);
        if (!is_dir($destDir) && !mkdir($destDir, 0755, true) && !is_dir($destDir)) {
            $skipped++;
            continue;
        }

        $stream = $zip->getStream($zip->getNameIndex($entry['index']));
        if ($stream === false) {
            $skipped++;
            continue;
        }
        $out = @fopen($destPath, 'wb');
        if ($out === false) {
            fclose($stream);
            $skipped++;
            continue;
        }
        stream_copy_to_stream($stream, $out);
        fclose($stream);
        fclose($out);

        if (strtolower($rel) === 'index.html' || strtolower($rel) === 'index.htm') {
            $hasIndexHtml = true;
        }
        $extracted++;
    }

    $zip->close();

    if ($extracted === 0) {
        deleteDirectoryRecursive($targetDir);
        throw new RuntimeException('No allowed static web files (HTML, CSS, JS, images, fonts) were found in this archive.');
    }

    $previewUrl = $cfg['base_url'] . '/' . $slug . '/';

    return [
        'preview_url' => $previewUrl,
        'preview_slug' => $slug,
        'files_extracted' => $extracted,
        'skipped_files' => $skipped,
        'has_index_html' => $hasIndexHtml,
    ];
}

function removeSandboxSite(string $slug): void
{
    if ($slug === '' || !preg_match('/^[a-z0-9-]+$/', $slug)) {
        return;
    }
    $cfg = getSandboxConfig();
    $targetDir = $cfg['root'] . '/' . $slug;
    deleteDirectoryRecursive($targetDir);
}
