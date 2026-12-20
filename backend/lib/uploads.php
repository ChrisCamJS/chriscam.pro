<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';

/**
 * Handles secure image uploads into backend/uploads/{subdir}/.
 * Returns metadata array with relative public URL path.
 */
function handleImageUpload(string $fieldName, string $subdir = 'brands', int $maxBytes = 5_242_880): array
{
    if (!isset($_FILES[$fieldName]) || !is_array($_FILES[$fieldName])) {
        jsonError('No file uploaded.', 400);
    }

    $file = $_FILES[$fieldName];
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        jsonError('Upload failed. Please try again.', 400);
    }

    $size = (int) ($file['size'] ?? 0);
    if ($size <= 0 || $size > $maxBytes) {
        jsonError('Image must be smaller than 5 MB.', 400);
    }

    $tmpPath = (string) ($file['tmp_name'] ?? '');
    if (!is_uploaded_file($tmpPath)) {
        jsonError('Invalid uploaded file.', 400);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmpPath);

    $allowed = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    if (!isset($allowed[$mime])) {
        jsonError('Only JPG, PNG, WebP, and GIF images are allowed.', 400);
    }

    $safeSubdir = preg_replace('/[^a-z0-9_-]/i', '', $subdir) ?: 'general';
    $targetDir = dirname(__DIR__) . '/uploads/' . $safeSubdir;
    if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        jsonError('Unable to create upload directory.', 500);
    }

    $ext = $allowed[$mime];
    $randomName = bin2hex(random_bytes(16)) . '.' . $ext;
    $destPath = $targetDir . '/' . $randomName;

    if (!move_uploaded_file($tmpPath, $destPath)) {
        jsonError('Failed to save uploaded image.', 500);
    }

    $relativePath = "/backend/uploads/{$safeSubdir}/{$randomName}";

    return [
        'file_name' => cleanString((string) ($file['name'] ?? $randomName), 200),
        'file_path' => $relativePath,
        'mime_type' => $mime,
        'file_size' => $size,
    ];
}

/**
 * Handles secure unextracted ZIP archive uploads into backend/uploads/archives/{subdir}/.
 * Direct HTTP access is blocked by .htaccess; serve only via authenticated download endpoint.
 */
function handleZipUpload(string $fieldName, string $subdir = 'archives', int $maxBytes = 52_428_800): array
{
    if (!isset($_FILES[$fieldName]) || !is_array($_FILES[$fieldName])) {
        jsonError('No archive file uploaded.', 400);
    }

    $file = $_FILES[$fieldName];
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        $errCode = (int) ($file['error'] ?? -1);
        if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
            jsonError('File exceeds the server upload size limit. Increase upload_max_filesize and post_max_size in PHP settings.', 413);
        }
        jsonError('Archive upload failed. Please try again.', 400);
    }

    $size = (int) ($file['size'] ?? 0);
    $maxMb = (int) round($maxBytes / 1_048_576);
    if ($size <= 0 || $size > $maxBytes) {
        jsonError("Archive must be smaller than {$maxMb} MB.", 400);
    }

    $originalName = (string) ($file['name'] ?? 'upload.zip');
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    if ($ext !== 'zip') {
        jsonError('Only .zip archive files are allowed.', 400);
    }

    $tmpPath = (string) ($file['tmp_name'] ?? '');
    if (!is_uploaded_file($tmpPath)) {
        jsonError('Invalid uploaded file.', 400);
    }

    // Verify ZIP magic bytes (PK\x03\x04 or empty archive PK\x05\x06)
    $fh = fopen($tmpPath, 'rb');
    $magic = $fh ? fread($fh, 4) : '';
    if ($fh) {
        fclose($fh);
    }
    if (!in_array($magic, ["PK\x03\x04", "PK\x05\x06", "PK\x07\x08"], true)) {
        jsonError('Uploaded file is not a valid ZIP archive.', 400);
    }

    $safeSubdir = preg_replace('/[^a-z0-9_-]/i', '', $subdir) ?: 'general';
    $targetDir = dirname(__DIR__) . '/uploads/archives/' . $safeSubdir;
    if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        jsonError('Unable to create archive storage directory.', 500);
    }

    $randomName = bin2hex(random_bytes(16)) . '.zip';
    $destPath = $targetDir . '/' . $randomName;

    if (!move_uploaded_file($tmpPath, $destPath)) {
        jsonError('Failed to save uploaded archive.', 500);
    }

    $relativePath = "/backend/uploads/archives/{$safeSubdir}/{$randomName}";

    return [
        'file_name' => cleanString(basename($originalName), 200),
        'file_path' => $relativePath,
        'mime_type' => 'application/zip',
        'file_size' => $size,
    ];
}
