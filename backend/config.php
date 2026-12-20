<?php
declare(strict_types=1);

/**
 * Loads environment variables from a .env file without external dependencies.
 * Checks APP_ENV_PATH, parent directory outside webroot, and finally backend/.env.
 */
function loadEnvFile(): void
{
    static $loaded = false;
    if ($loaded) {
        return;
    }
    $loaded = true;

    $candidates = [];
    $customPath = getenv('APP_ENV_PATH');
    if ($customPath !== false && $customPath !== '') {
        $candidates[] = $customPath;
    }
    // Safe locations outside the project webroot (recommended for production)
    $candidates[] = dirname(__DIR__, 2) . '/.chriscam.env';
    $candidates[] = dirname(__DIR__, 2) . '/.env.chriscam';
    // Fallback local location inside backend/ (protected by backend/.htaccess)
    $candidates[] = __DIR__ . '/.env';

    $envPath = null;
    foreach ($candidates as $path) {
        if (is_file($path) && is_readable($path)) {
            $envPath = $path;
            break;
        }
    }

    if ($envPath === null) {
        return;
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $eqPos = strpos($trimmed, '=');
        if ($eqPos === false) {
            continue;
        }

        $key = trim(substr($trimmed, 0, $eqPos));
        $val = trim(substr($trimmed, $eqPos + 1));

        // Strip matching surrounding quotes
        $len = strlen($val);
        if ($len >= 2 && (
            ($val[0] === '"' && $val[$len - 1] === '"') ||
            ($val[0] === "'" && $val[$len - 1] === "'")
        )) {
            $val = substr($val, 1, -1);
        }

        if ($key !== '' && getenv($key) === false) {
            putenv("{$key}={$val}");
            $_ENV[$key] = $val;
        }
    }
}

function env(string $key, ?string $default = null): ?string
{
    loadEnvFile();
    $value = $_ENV[$key] ?? getenv($key);
    if ($value === false || $value === null || $value === '') {
        return $default;
    }
    return (string) $value;
}

loadEnvFile();
