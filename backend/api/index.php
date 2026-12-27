<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/http.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/stripe.php';
require_once __DIR__ . '/../lib/uploads.php';
require_once __DIR__ . '/../lib/sandbox.php';
require_once __DIR__ . '/../lib/generator.php';
require_once __DIR__ . '/../lib/cloudflare.php';
require_once __DIR__ . '/../lib/mailer.php';

applyCorsHeaders();

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

// Support both mod_rewrite (/api/services) and query string (/api/index.php?route=/services)
$route = $_GET['route'] ?? '';
if ($route === '') {
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
    if ($scriptDir !== '' && str_starts_with($path, $scriptDir)) {
        $path = substr($path, strlen($scriptDir));
    }
    $route = $path;
}
$route = '/' . trim($route, '/');

try {
    // ---------------------------------------------------------
    // Public Config & Health
    // ---------------------------------------------------------
    if ($method === 'GET' && $route === '/health') {
        jsonResponse(['ok' => true, 'time' => gmdate('c')]);
    }

    if ($method === 'GET' && $route === '/config/public') {
        $pk = env('STRIPE_PUBLISHABLE_KEY', '');
        jsonResponse([
            'stripe_publishable_key' => ($pk && !str_contains($pk, 'replace_me')) ? $pk : null,
            'checkout_enabled' => isStripeConfigured(),
        ]);
    }

    // ---------------------------------------------------------
    // Public Catalog Endpoints
    // ---------------------------------------------------------
    if ($method === 'GET' && $route === '/services') {
        $stmt = db()->query('SELECT * FROM services WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
        $rows = array_map('formatServiceRow', $stmt->fetchAll());
        jsonResponse(['items' => $rows]);
    }

    if ($method === 'GET' && $route === '/portfolio') {
        $stmt = db()->query('SELECT * FROM portfolio_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
        $rows = array_map('formatPortfolioRow', $stmt->fetchAll());
        jsonResponse(['items' => $rows]);
    }

    if ($method === 'GET' && $route === '/social-links') {
        $stmt = db()->query('SELECT * FROM social_links WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
        jsonResponse(['items' => $stmt->fetchAll()]);
    }

    // ---------------------------------------------------------
    // Public Contact Submission
    // ---------------------------------------------------------
    if ($method === 'POST' && $route === '/contact') {
        $data = getJsonBody();

        // Honeypot check
        if (!empty($data['botcheck'])) {
            jsonResponse(['message' => 'Message sent successfully.']);
        }

        $name = cleanString($data['name'] ?? '', 120);
        $email = filter_var(trim((string) ($data['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        $message = cleanString($data['message'] ?? '', 5000);

        if ($name === '' || !$email || $message === '') {
            jsonError('Please fill out your name, a valid email address, and a message.', 400);
        }

        $stmt = db()->prepare(
            'INSERT INTO contact_submissions (name, email, message, status) VALUES (?, ?, ?, "new")'
        );
        $stmt->execute([$name, $email, $message]);

        // Best-effort email notification
        $to = env('ADMIN_EMAIL', 'chris@maracentral.com');
        $from = env('MAIL_FROM', 'noreply@chriscam.pro');
        $subject = "New Lead from ChrisCam.pro - {$name}";
        $body = "Name: {$name}\nEmail: {$email}\n\nMessage:\n{$message}\n";
        $headers = "From: {$from}\r\nReply-To: {$email}\r\nX-Mailer: PHP/" . phpversion();
        @mail($to, $subject, $body, $headers);

        jsonResponse([
            'id' => (int) db()->lastInsertId(),
            'message' => 'Message sent successfully.',
        ], 201);
    }

    // ---------------------------------------------------------
    // Authentication
    // ---------------------------------------------------------
    if ($method === 'POST' && $route === '/auth/register') {
        $data = getJsonBody();
        $name = cleanString($data['name'] ?? '', 120);
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $password = (string) ($data['password'] ?? '');

        if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Please provide your name and a valid email address.', 400);
        }
        if (strlen($password) < 8) {
            jsonError('Password must be at least 8 characters long.', 400);
        }

        $pdo = db();
        $check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $check->execute([$email]);
        if ($check->fetch()) {
            jsonError('An account with that email already exists.', 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, "user")');
        $stmt->execute([$name, $email, $hash]);
        $userId = (int) $pdo->lastInsertId();

        // Create blank business profile automatically
        $pdo->prepare('INSERT INTO business_profiles (user_id, contact_email) VALUES (?, ?)')
            ->execute([$userId, $email]);

        $user = [
            'id' => $userId,
            'name' => $name,
            'email' => $email,
            'role' => 'user',
        ];
        $token = createAuthToken($user);
        jsonResponse(['token' => $token, 'user' => $user], 201);
    }

    if ($method === 'POST' && $route === '/auth/login') {
        $data = getJsonBody();
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $password = (string) ($data['password'] ?? '');

        if ($email === '' || $password === '') {
            jsonError('Email and password are required.', 400);
        }

        $stmt = db()->prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($password, $row['password_hash'])) {
            jsonError('Invalid email or password.', 401);
        }

        $user = [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
            'role' => $row['role'],
        ];
        $token = createAuthToken($user);
        jsonResponse(['token' => $token, 'user' => $user]);
    }

    if ($method === 'GET' && $route === '/auth/me') {
        $user = requireAuth();
        jsonResponse(['user' => $user]);
    }

    if ($method === 'POST' && $route === '/auth/forgot-password') {
        ensurePasswordResetsTable();
        $data = getJsonBody();
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Please enter a valid email address.', 400);
        }

        $stmt = db()->prepare('SELECT id, email FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if ($user) {
            $rawToken = bin2hex(random_bytes(32));
            $tokenHash = hash('sha256', $rawToken);
            $expiresAt = gmdate('Y-m-d H:i:s', time() + 3600);
            db()->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)')
                ->execute([(int) $user['id'], $tokenHash, $expiresAt]);

            $appUrl = rtrim((string) env('APP_URL', 'https://chriscam.pro'), '/');
            $resetUrl = "{$appUrl}/login?reset_token={$rawToken}";
            sendPasswordResetEmail((string) $user['email'], $resetUrl);
        }

        // Always return generic success message to prevent email enumeration
        jsonResponse(['message' => 'If an account exists for that email, a password reset link has been sent.']);
    }

    if ($method === 'POST' && $route === '/auth/reset-password') {
        ensurePasswordResetsTable();
        $data = getJsonBody();
        $rawToken = trim((string) ($data['token'] ?? ''));
        $newPassword = (string) ($data['password'] ?? '');
        if ($rawToken === '' || strlen($newPassword) < 8) {
            jsonError('Invalid token or password (must be at least 8 characters).', 400);
        }

        $tokenHash = hash('sha256', $rawToken);
        $stmt = db()->prepare(
            'SELECT * FROM password_resets
             WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
             LIMIT 1'
        );
        $stmt->execute([$tokenHash]);
        $reset = $stmt->fetch();
        if (!$reset) {
            jsonError('This reset link is invalid or has expired.', 400);
        }

        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([$newHash, (int) $reset['user_id']]);
        db()->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = ?')
            ->execute([(int) $reset['id']]);

        jsonResponse(['message' => 'Your password has been updated! You can now sign in.']);
    }

    // ---------------------------------------------------------
    // Client Business & Branding Profile
    // ---------------------------------------------------------
    if ($method === 'GET' && $route === '/profile') {
        $user = requireAuth();
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        $assetsStmt = db()->prepare(
            'SELECT id, asset_type, file_name, file_path, mime_type, file_size, created_at
             FROM brand_assets WHERE user_id = ? ORDER BY created_at DESC'
        );
        $assetsStmt->execute([(int) $user['id']]);
        jsonResponse([
            'profile' => $profile,
            'assets' => $assetsStmt->fetchAll(),
        ]);
    }

    if ($method === 'PUT' && $route === '/profile') {
        $user = requireAuth();
        $data = getJsonBody();
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);

        $primaryColor = isValidHexColor((string) ($data['primary_color'] ?? '')) ? $data['primary_color'] : $profile['primary_color'];
        $secondaryColor = isValidHexColor((string) ($data['secondary_color'] ?? '')) ? $data['secondary_color'] : $profile['secondary_color'];
        $accentColor = isValidHexColor((string) ($data['accent_color'] ?? '')) ? $data['accent_color'] : $profile['accent_color'];
        $bgColor = isValidHexColor((string) ($data['background_color'] ?? '')) ? $data['background_color'] : $profile['background_color'];
        $textColor = isValidHexColor((string) ($data['text_color'] ?? '')) ? $data['text_color'] : $profile['text_color'];

        $stmt = db()->prepare(
            'UPDATE business_profiles SET
                business_name = ?,
                tagline = ?,
                industry = ?,
                description = ?,
                target_audience = ?,
                goals = ?,
                website_url = ?,
                primary_color = ?,
                secondary_color = ?,
                accent_color = ?,
                background_color = ?,
                text_color = ?,
                font_pairing = ?,
                layout_style = ?,
                logo_url = ?,
                hero_image_url = ?,
                cta_text = ?,
                features_list = ?,
                contact_email = ?,
                contact_phone = ?,
                notes = ?
             WHERE id = ? AND user_id = ?'
        );
        $stmt->execute([
            cleanString($data['business_name'] ?? $profile['business_name'], 160),
            cleanString($data['tagline'] ?? $profile['tagline'], 240),
            cleanString($data['industry'] ?? $profile['industry'], 120),
            cleanString($data['description'] ?? $profile['description'], 3000),
            cleanString($data['target_audience'] ?? $profile['target_audience'], 255),
            cleanString($data['goals'] ?? $profile['goals'], 2000),
            cleanString($data['website_url'] ?? $profile['website_url'], 255),
            $primaryColor,
            $secondaryColor,
            $accentColor,
            $bgColor,
            $textColor,
            cleanString($data['font_pairing'] ?? $profile['font_pairing'], 60),
            cleanString($data['layout_style'] ?? $profile['layout_style'], 40),
            cleanString($data['logo_url'] ?? $profile['logo_url'], 500),
            cleanString($data['hero_image_url'] ?? $profile['hero_image_url'], 500),
            cleanString($data['cta_text'] ?? $profile['cta_text'], 80) ?: 'Get Started',
            cleanString($data['features_list'] ?? $profile['features_list'], 2000),
            cleanString($data['contact_email'] ?? $profile['contact_email'], 190),
            cleanString($data['contact_phone'] ?? $profile['contact_phone'], 60),
            cleanString($data['notes'] ?? $profile['notes'], 3000),
            (int) $profile['id'],
            (int) $user['id'],
        ]);

        $updated = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        jsonResponse(['profile' => $updated, 'message' => 'Profile saved.']);
    }

    if ($method === 'POST' && $route === '/profile/upload') {
        $user = requireAuth();
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        $assetType = $_POST['asset_type'] ?? 'gallery';
        $allowedTypes = ['logo', 'hero', 'gallery', 'zip', 'site_archive'];
        if (!in_array($assetType, $allowedTypes, true)) {
            $assetType = 'gallery';
        }

        // Ensure older DB imports accept zip & site_archive asset types
        if (in_array($assetType, ['zip', 'site_archive'], true)) {
            $col = db()->query("SHOW COLUMNS FROM brand_assets LIKE 'asset_type'")->fetch();
            if ($col && isset($col['Type']) && !str_contains($col['Type'], "'site_archive'")) {
                db()->exec("ALTER TABLE brand_assets MODIFY COLUMN asset_type ENUM('logo','hero','gallery','zip','site_archive') NOT NULL DEFAULT 'gallery'");
            }
        }

        if ($assetType === 'zip') {
            $upload = handleZipUpload('file', 'user_' . (int) $user['id'], 52_428_800); // 50 MB
        } elseif ($assetType === 'site_archive') {
            $upload = handleZipUpload('file', 'user_' . (int) $user['id'], 104_857_600); // 100 MB
        } else {
            $upload = handleImageUpload('file', 'brands/user_' . (int) $user['id']);
        }

        $stmt = db()->prepare(
            'INSERT INTO brand_assets (user_id, profile_id, asset_type, file_name, file_path, mime_type, file_size)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            (int) $user['id'],
            (int) $profile['id'],
            $assetType,
            $upload['file_name'],
            $upload['file_path'],
            $upload['mime_type'],
            $upload['file_size'],
        ]);
        $assetId = (int) db()->lastInsertId();

        if ($assetType === 'logo') {
            db()->prepare('UPDATE business_profiles SET logo_url = ? WHERE id = ?')
                ->execute([$upload['file_path'], (int) $profile['id']]);
        } elseif ($assetType === 'hero') {
            db()->prepare('UPDATE business_profiles SET hero_image_url = ? WHERE id = ?')
                ->execute([$upload['file_path'], (int) $profile['id']]);
        }

        $autoDeployMsg = '';
        $autoDeployResult = null;
        $autoDeployEnabled = filter_var(env('SANDBOX_AUTO_DEPLOY', 'false'), FILTER_VALIDATE_BOOLEAN);
        if ($autoDeployEnabled && $assetType === 'site_archive') {
            try {
                ensureSandboxColumns();
                $zipFullPath = dirname(__DIR__, 2) . $upload['file_path'];
                $slug = !empty($profile['preview_slug'])
                    ? (string) $profile['preview_slug']
                    : buildSandboxSlug((string) ($profile['business_name'] ?? ''), (int) $user['id']);
                $autoDeployResult = deployArchiveWithProvider($zipFullPath, $slug);
                db()->prepare(
                    'UPDATE business_profiles SET preview_url = ?, preview_slug = ?, preview_deployed_at = NOW() WHERE id = ?'
                )->execute([$autoDeployResult['preview_url'], $autoDeployResult['preview_slug'], (int) $profile['id']]);
                $autoDeployMsg = ' Your live sandbox preview is ready!';
            } catch (Throwable $e) {
                error_log('Auto-deploy skipped: ' . $e->getMessage());
            }
        }

        jsonResponse([
            'asset' => array_merge($upload, ['id' => $assetId, 'asset_type' => $assetType]),
            'preview' => $autoDeployResult,
            'message' => (in_array($assetType, ['zip', 'site_archive'], true) ? 'Archive uploaded.' : 'Image uploaded.') . $autoDeployMsg,
        ], 201);
    }

    if ($method === 'GET' && preg_match('#^/assets/(\d+)/download$#', $route, $m)) {
        $user = requireAuth();
        $assetId = (int) $m[1];
        $stmt = db()->prepare('SELECT * FROM brand_assets WHERE id = ? LIMIT 1');
        $stmt->execute([$assetId]);
        $asset = $stmt->fetch();
        if (!$asset) {
            jsonError('Asset not found.', 404);
        }
        if ((int) $asset['user_id'] !== (int) $user['id'] && ($user['role'] ?? '') !== 'admin') {
            jsonError('Forbidden.', 403);
        }
        if (!str_starts_with($asset['file_path'], '/backend/uploads/')) {
            jsonError('Invalid asset path.', 400);
        }
        $fullPath = dirname(__DIR__, 2) . $asset['file_path'];
        if (!is_file($fullPath)) {
            jsonError('File not found on server.', 404);
        }

        $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', (string) $asset['file_name']) ?: 'download.zip';
        header('Content-Type: ' . ($asset['mime_type'] ?: 'application/octet-stream'));
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        header('Content-Length: ' . filesize($fullPath));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store');
        readfile($fullPath);
        exit;
    }

    if ($method === 'DELETE' && preg_match('#^/profile/assets/(\d+)$#', $route, $m)) {
        $user = requireAuth();
        $assetId = (int) $m[1];
        $stmt = db()->prepare('SELECT * FROM brand_assets WHERE id = ? AND user_id = ? LIMIT 1');
        $stmt->execute([$assetId, (int) $user['id']]);
        $asset = $stmt->fetch();
        if (!$asset) {
            jsonError('Asset not found.', 404);
        }

        db()->prepare('DELETE FROM brand_assets WHERE id = ?')->execute([$assetId]);

        $fullPath = dirname(__DIR__, 2) . $asset['file_path'];
        if (str_starts_with($asset['file_path'], '/backend/uploads/') && is_file($fullPath)) {
            @unlink($fullPath);
        }

        jsonResponse(['message' => 'Asset deleted.']);
    }

    if ($method === 'POST' && $route === '/profile/submit') {
        $user = requireAuth();
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        db()->prepare('UPDATE business_profiles SET status = "submitted", submitted_at = NOW() WHERE id = ?')
            ->execute([(int) $profile['id']]);
        $updated = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        jsonResponse(['profile' => $updated, 'message' => 'Design brief submitted for review!']);
    }

    if ($method === 'POST' && $route === '/profile/approve') {
        $user = requireAuth();
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        if (empty($profile['preview_url'])) {
            jsonError('No sandbox preview is available to approve yet.', 400);
        }
        db()->prepare('UPDATE business_profiles SET status = "approved" WHERE id = ?')
            ->execute([(int) $profile['id']]);
        sendAdminLaunchApprovalEmail((string) $user['name'], (string) $user['email'], (string) $profile['preview_url']);
        $updated = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        jsonResponse(['profile' => $updated, 'message' => 'Preview approved! We are ready to launch your site.']);
    }

    if ($method === 'DELETE' && $route === '/profile') {
        $user = requireAuth();
        if (($user['role'] ?? '') === 'admin') {
            jsonError('Admin accounts cannot be deleted from the Client Portal.', 403);
        }

        $userId = (int) $user['id'];

        // Delete uploaded asset files from disk
        $assetsStmt = db()->prepare('SELECT file_path FROM brand_assets WHERE user_id = ?');
        $assetsStmt->execute([$userId]);
        foreach ($assetsStmt->fetchAll() as $asset) {
            $path = (string) ($asset['file_path'] ?? '');
            if (str_starts_with($path, '/backend/uploads/')) {
                $fullPath = dirname(__DIR__, 2) . $path;
                if (is_file($fullPath)) {
                    @unlink($fullPath);
                }
            }
        }

        // Clean up any deployed sandbox preview directory
        ensureSandboxColumns();
        $sbStmt = db()->prepare('SELECT preview_slug FROM business_profiles WHERE user_id = ? LIMIT 1');
        $sbStmt->execute([$userId]);
        $sbSlug = (string) ($sbStmt->fetchColumn() ?: '');
        if ($sbSlug !== '') {
            removeSandboxSite($sbSlug);
            if (isCloudflareConfigured()) {
                cfDeleteProject($sbSlug);
            }
        }

        db()->prepare('DELETE FROM users WHERE id = ?')->execute([$userId]);
        jsonResponse(['message' => 'Your account has been permanently deleted.']);
    }

    // ---------------------------------------------------------
    // Stripe Checkout & Orders
    // ---------------------------------------------------------
    if ($method === 'POST' && $route === '/checkout/create-session') {
        $user = requireAuth();
        $data = getJsonBody();
        $items = $data['items'] ?? [];
        if (!is_array($items) || empty($items)) {
            jsonError('Your cart is empty.', 400);
        }

        $pdo = db();
        $lineItems = [];
        $orderRows = [];
        $totalCents = 0;
        $hasRecurring = false;

        foreach ($items as $item) {
            $serviceId = (int) ($item['service_id'] ?? $item['id'] ?? 0);
            $qty = max(1, min(20, (int) ($item['quantity'] ?? 1)));
            if ($serviceId <= 0) {
                continue;
            }

            $sStmt = $pdo->prepare('SELECT * FROM services WHERE id = ? AND is_active = 1 LIMIT 1');
            $sStmt->execute([$serviceId]);
            $service = $sStmt->fetch();
            if (!$service) {
                jsonError('One of the selected services is no longer available.', 400);
            }
            if ($service['billing_type'] === 'custom' || (int) $service['price_cents'] <= 0) {
                jsonError('Custom quote services must be requested via the contact form.', 400);
            }

            if ($service['billing_type'] === 'monthly') {
                $hasRecurring = true;
            }

            $unitPrice = (int) $service['price_cents'];
            $totalCents += $unitPrice * $qty;

            $orderRows[] = [
                'service_id' => (int) $service['id'],
                'service_title' => $service['title'],
                'billing_type' => $service['billing_type'],
                'unit_price_cents' => $unitPrice,
                'quantity' => $qty,
            ];

            if (!empty($service['stripe_price_id'])) {
                $lineItems[] = [
                    'price' => $service['stripe_price_id'],
                    'quantity' => $qty,
                ];
            } else {
                $priceData = [
                    'currency' => 'usd',
                    'unit_amount' => $unitPrice,
                    'product_data' => [
                        'name' => $service['title'],
                        'description' => cleanString($service['description'], 200),
                    ],
                ];
                if ($service['billing_type'] === 'monthly') {
                    $priceData['recurring'] = ['interval' => 'month'];
                }

                $lineItems[] = [
                    'price_data' => $priceData,
                    'quantity' => $qty,
                ];
            }
        }

        if (empty($orderRows)) {
            jsonError('No valid services in cart.', 400);
        }

        // Snapshot client's current branding profile with the order
        $profile = ensureBusinessProfile((int) $user['id'], (string) $user['email']);
        $snapshotJson = json_encode($profile, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        $pdo->beginTransaction();
        $oStmt = $pdo->prepare(
            'INSERT INTO orders (user_id, status, total_cents, currency, brand_snapshot_json)
             VALUES (?, "pending", ?, "usd", ?)'
        );
        $oStmt->execute([(int) $user['id'], $totalCents, $snapshotJson]);
        $orderId = (int) $pdo->lastInsertId();

        $oiStmt = $pdo->prepare(
            'INSERT INTO order_items (order_id, service_id, service_title, billing_type, unit_price_cents, quantity)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        foreach ($orderRows as $row) {
            $oiStmt->execute([
                $orderId,
                $row['service_id'],
                $row['service_title'],
                $row['billing_type'],
                $row['unit_price_cents'],
                $row['quantity'],
            ]);
        }
        $pdo->commit();

        if (!isStripeConfigured()) {
            jsonError(
                'Stripe checkout is not configured yet. Add STRIPE_SECRET_KEY to backend/.env to enable live payments.',
                503,
                ['order_id' => $orderId]
            );
        }

        $appUrl = rtrim((string) env('APP_URL', 'http://localhost:5173'), '/');
        $sessionPayload = [
            'mode' => $hasRecurring ? 'subscription' : 'payment',
            'customer_email' => $user['email'],
            'line_items' => $lineItems,
            'success_url' => "{$appUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}",
            'cancel_url' => "{$appUrl}/checkout/cancel?order_id={$orderId}",
            'metadata' => [
                'order_id' => (string) $orderId,
                'user_id' => (string) $user['id'],
            ],
        ];

        $automaticTax = filter_var(env('STRIPE_AUTOMATIC_TAX', 'true'), FILTER_VALIDATE_BOOLEAN);
        if ($automaticTax) {
            $sessionPayload['automatic_tax'] = ['enabled' => true];
        }

        $session = stripeRequest('POST', 'checkout/sessions', $sessionPayload);

        $pdo->prepare('UPDATE orders SET stripe_session_id = ? WHERE id = ?')
            ->execute([$session['id'], $orderId]);

        jsonResponse([
            'order_id' => $orderId,
            'session_id' => $session['id'],
            'url' => $session['url'],
        ]);
    }

    if ($method === 'GET' && $route === '/checkout/verify') {
        $user = requireAuth();
        $sessionId = trim((string) ($_GET['session_id'] ?? ''));
        if ($sessionId === '') {
            jsonError('Missing session_id.', 400);
        }

        $stmt = db()->prepare('SELECT * FROM orders WHERE stripe_session_id = ? AND user_id = ? LIMIT 1');
        $stmt->execute([$sessionId, (int) $user['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            jsonError('Order not found.', 404);
        }

        if ($order['status'] !== 'paid' && isStripeConfigured()) {
            $session = stripeRequest('GET', 'checkout/sessions/' . urlencode($sessionId));
            $paymentStatus = $session['payment_status'] ?? '';
            if ($paymentStatus === 'paid' || $paymentStatus === 'no_payment_required') {
                db()->prepare('UPDATE orders SET status = "paid", stripe_payment_intent_id = ? WHERE id = ?')
                    ->execute([$session['payment_intent'] ?? null, (int) $order['id']]);
                $order['status'] = 'paid';
                sendOrderConfirmationEmail((string) $user['email'], (string) $user['name'], (int) $order['id'], (int) $order['total_cents']);
            }
            if (!empty($session['customer'])) {
                saveUserStripeCustomerId((int) $user['id'], (string) $session['customer']);
            }
        }

        jsonResponse(['order' => formatOrderRow($order)]);
    }

    if ($method === 'GET' && $route === '/orders') {
        $user = requireAuth();
        $stmt = db()->prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC');
        $stmt->execute([(int) $user['id']]);
        $orders = array_map('formatOrderRow', $stmt->fetchAll());
        jsonResponse(['items' => $orders]);
    }

    if ($method === 'POST' && $route === '/billing/portal') {
        $user = requireAuth();
        if (!isStripeConfigured()) {
            jsonError('Stripe is not configured yet.', 503);
        }

        ensureStripeCustomerColumn();
        $stmt = db()->prepare('SELECT stripe_customer_id FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([(int) $user['id']]);
        $customerId = (string) ($stmt->fetchColumn() ?: '');

        // Fallback for subscribers who checked out before stripe_customer_id was stored
        if ($customerId === '') {
            $lookup = stripeRequest('GET', 'customers', [
                'email' => $user['email'],
                'limit' => 1,
            ]);
            if (!empty($lookup['data'][0]['id'])) {
                $customerId = (string) $lookup['data'][0]['id'];
                saveUserStripeCustomerId((int) $user['id'], $customerId);
            }
        }

        if ($customerId === '') {
            jsonError('No Stripe billing profile was found for your account yet. Place an order first to manage subscriptions or invoices.', 404);
        }

        $appUrl = rtrim((string) env('APP_URL', 'http://localhost:5173'), '/');
        $portal = stripeRequest('POST', 'billing_portal/sessions', [
            'customer' => $customerId,
            'return_url' => "{$appUrl}/account",
        ]);

        jsonResponse(['url' => $portal['url']]);
    }

    // ---------------------------------------------------------
    // Stripe Webhook
    // ---------------------------------------------------------
    if ($method === 'POST' && $route === '/webhooks/stripe') {
        $payload = file_get_contents('php://input') ?: '';
        $sigHeader = $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '';
        $secret = (string) env('STRIPE_WEBHOOK_SECRET', '');

        if ($secret === '' || str_contains($secret, 'replace_me')) {
            jsonError('Webhook secret not configured.', 503);
        }
        if (!verifyStripeWebhookSignature($payload, $sigHeader, $secret)) {
            jsonError('Invalid Stripe signature.', 400);
        }

        $event = json_decode($payload, true);
        $type = $event['type'] ?? '';
        $obj = $event['data']['object'] ?? [];

        if ($type === 'checkout.session.completed' && !empty($obj['id'])) {
            db()->prepare(
                'UPDATE orders SET status = "paid", stripe_payment_intent_id = ? WHERE stripe_session_id = ?'
            )->execute([$obj['payment_intent'] ?? null, $obj['id']]);

            if (!empty($obj['customer']) && !empty($obj['metadata']['user_id'])) {
                saveUserStripeCustomerId((int) $obj['metadata']['user_id'], (string) $obj['customer']);
            }
        } elseif ($type === 'checkout.session.expired' && !empty($obj['id'])) {
            db()->prepare(
                'UPDATE orders SET status = "cancelled" WHERE stripe_session_id = ? AND status = "pending"'
            )->execute([$obj['id']]);
        } elseif ($type === 'customer.subscription.deleted' && !empty($obj['customer'])) {
            ensureStripeCustomerColumn();
            $uStmt = db()->prepare('SELECT id FROM users WHERE stripe_customer_id = ? LIMIT 1');
            $uStmt->execute([(string) $obj['customer']]);
            $subUserId = (int) ($uStmt->fetchColumn() ?: 0);
            if ($subUserId > 0) {
                db()->prepare(
                    'UPDATE orders SET status = "cancelled"
                     WHERE user_id = ? AND status = "paid"
                     ORDER BY created_at DESC LIMIT 1'
                )->execute([$subUserId]);
            }
        }

        jsonResponse(['received' => true]);
    }

    // ---------------------------------------------------------
    // Admin Endpoints (role === 'admin')
    // ---------------------------------------------------------
    if (str_starts_with($route, '/admin/')) {
        $admin = requireAdmin();
        $pdo = db();

        // Stats overview
        if ($method === 'GET' && $route === '/admin/stats') {
            $stats = [
                'services' => (int) $pdo->query('SELECT COUNT(*) FROM services')->fetchColumn(),
                'portfolio' => (int) $pdo->query('SELECT COUNT(*) FROM portfolio_items')->fetchColumn(),
                'social_links' => (int) $pdo->query('SELECT COUNT(*) FROM social_links')->fetchColumn(),
                'open_contacts' => (int) $pdo->query('SELECT COUNT(*) FROM contact_submissions WHERE status = "new"')->fetchColumn(),
                'users' => (int) $pdo->query('SELECT COUNT(*) FROM users WHERE role = "user"')->fetchColumn(),
                'approved_launches' => (int) $pdo->query('SELECT COUNT(*) FROM business_profiles WHERE status = "approved"')->fetchColumn(),
                'orders' => (int) $pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn(),
                'revenue_cents' => (int) $pdo->query("SELECT COALESCE(SUM(total_cents), 0) FROM orders WHERE status IN ('paid', 'completed')")->fetchColumn(),
            ];
            jsonResponse(['stats' => $stats]);
        }

        // One-click idempotent seed of default services, portfolio, and social links
        if ($method === 'POST' && $route === '/admin/seed-defaults') {
            $seeded = ['services' => 0, 'portfolio' => 0, 'social_links' => 0];

            // Ensure stripe columns exist on older imports
            $cols = $pdo->query("SHOW COLUMNS FROM services LIKE 'stripe_product_id'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec('ALTER TABLE services ADD COLUMN stripe_product_id VARCHAR(100) NULL AFTER features_json');
            }
            $cols2 = $pdo->query("SHOW COLUMNS FROM services LIKE 'stripe_price_id'")->fetchAll();
            if (empty($cols2)) {
                $pdo->exec('ALTER TABLE services ADD COLUMN stripe_price_id VARCHAR(100) NULL AFTER stripe_product_id');
            }

            $defaultServices = [
                ['Site Audit & Consultation', 'site-audit-consultation', 4900, 'Starts at $49', 'one_time', 'Search', 'A comprehensive technical tear-down of your current site, delivered with a prioritized, actionable fix list.', 'prod_VqR0o2oGRHkLRt', 'price_1Uok8qI1aIqsyOz6kKvj2osy', 1],
                ['Single-Page Landing Site', 'single-page-landing-site', 9900, 'Starts at $99', 'one_time', 'LayoutTemplate', 'High-converting, lightning-fast, and mobile-responsive. Perfect for local shops or new product launches.', 'prod_VqR01N38CE8n3c', 'price_1Uok8qI1aIqsyOz6k3I8WQLr', 2],
                ['Personal Portfolio / Blog', 'personal-portfolio-blog', 29900, 'Starts at $299', 'one_time', 'Briefcase', 'Showcase your creative work or writing with a bespoke, effortlessly elegant digital presence.', 'prod_VqR00TkgLFXSby', 'price_1Uok8rI1aIqsyOz6d7p9b3zp', 3],
                ['React Frontend Migration', 'react-frontend-migration', 49900, 'Starts at $499', 'one_time', 'ArrowRightLeft', 'Rescue your dusty legacy site and upgrade it to a blazing-fast, modern React Single Page Application.', 'prod_VqR0p4OEk3a8Q0', 'price_1Uok8rI1aIqsyOz6CAxXkjzx', 4],
                ['AI & API Integrations', 'ai-api-integrations', 59900, 'Starts at $599', 'one_time', 'Cpu', 'Automate workflows or add smart functionality using cutting-edge tools like the Gemini API.', 'prod_VqR0yQ2yhhLsiR', 'price_1Uok8sI1aIqsyOz62ODFcLCE', 5],
                ['E-Commerce Setup', 'ecommerce-setup', 79900, 'Starts at $799', 'one_time', 'ShoppingCart', 'Secure, conversion-optimized digital storefronts designed to scale with your growing revenue.', 'prod_VqR00jv0wTCpKz', 'price_1Uok8xI1aIqsyOz6BfXE6z3m', 6],
                ['Headless Architecture', 'headless-architecture', 99900, 'Starts at $999', 'one_time', 'Database', 'Decoupled front-end and back-end environments (like a headless PHP API) for ultimate speed and flexibility.', 'prod_VqR14vk3YF1Qwv', 'price_1Uok8yI1aIqsyOz6z2Up6OXD', 7],
                ['Full-Stack Web App', 'full-stack-web-app', 149900, 'Starts at $1,499', 'one_time', 'MonitorSmartphone', 'A heavy-hitting, custom React front-end seamlessly paired with a robust PHP/MySQL backend.', 'prod_VqR1D2al4v66Bm', 'price_1Uok8yI1aIqsyOz6FSDAgSmC', 8],
                ['Ongoing Maintenance', 'ongoing-maintenance', 9900, 'Starts at $99/mo', 'monthly', 'Wrench', 'Monthly technical support, security patches, and database backups so you can sleep soundly.', 'prod_VqR14BS09csnif', 'price_1Uok8zI1aIqsyOz6tSZ7AIdm', 9],
                ['The Enterprise Solution', 'enterprise-solution', 0, 'Custom Quote', 'custom', 'Rocket', 'Sprawling, complex digital infrastructure engineered strictly to your exact, uncompromising specifications.', 'prod_VqR1xuijkPotqt', null, 10],
            ];
            $chkSvc = $pdo->prepare('SELECT id FROM services WHERE slug = ? LIMIT 1');
            $insSvc = $pdo->prepare(
                'INSERT INTO services (title, slug, price_cents, price_label, billing_type, icon, description, stripe_product_id, stripe_price_id, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
            );
            foreach ($defaultServices as $s) {
                $chkSvc->execute([$s[1]]);
                if (!$chkSvc->fetch()) {
                    $insSvc->execute($s);
                    $seeded['services']++;
                }
            }

            $defaultPortfolio = [
                ['Marquee Planner', '/images/marquee.webp', 'React 19 + Headless PHP', 'A complex dinner and calendar planning application. Integrates with the TMDB API to calculate "watch time" for shows and automatically blocks out calendar slots. Features a veto system and timeline views.', [['name'=>'React 19','bg'=>'bg-cyan-100','text'=>'text-cyan-700'],['name'=>'Vite','bg'=>'bg-purple-100','text'=>'text-purple-700'],['name'=>'TMDB API','bg'=>'bg-yellow-100','text'=>'text-yellow-700']], 'https://marquee.chrisandemmashow.com', 1],
                ['The Pantry', '/images/pantry-home-page.webp', 'Full Stack PHP', 'A robust nutritional ecosystem. Features a custom "Remix" recipe system, automated macro/micro calculations, and a secure admin portal for content moderation.', [['name'=>'PHP','bg'=>'bg-indigo-100','text'=>'text-indigo-700'],['name'=>'MySQL','bg'=>'bg-blue-100','text'=>'text-blue-700'],['name'=>'Auth','bg'=>'bg-yellow-100','text'=>'text-yellow-700']], 'https://pantry.chrisandemmashow.com', 2],
                ['Hilltop Welding & Maintenance', '/images/hilltop.webp', 'PHP + Tailwind (Build)', 'A full-service digital transformation for a local Ohio Valley business. Features a mobile-optimized responsive design, custom branding, and a high-performance CSS build for lightning-fast load times.', [['name'=>'PHP','bg'=>'bg-blue-100','text'=>'text-blue-700'],['name'=>'Tailwind CLI','bg'=>'bg-teal-100','text'=>'text-teal-700'],['name'=>'Branding','bg'=>'bg-orange-100','text'=>'text-orange-700']], 'https://hilltopweldingandmaintenancellc.com', 3],
                ['Photos UI & API', '/images/mara-central-api-image1.webp', 'React 19 + REST API', 'A decoupled photography platform. A custom PHP REST API serves JSON envelopes with metadata, consumed by a React 19 frontend with custom hooks.', [['name'=>'React 19','bg'=>'bg-cyan-100','text'=>'text-cyan-700'],['name'=>'REST API','bg'=>'bg-indigo-100','text'=>'text-indigo-700']], 'https://photos.maracentral.com', 4],
                ['Custom React Portfolio Gallery', '/images/tier1-portfolio1.webp', 'React SPA + Upwork Package', 'A premium, lightning-fast React portfolio designed specifically for artists, writers, and creatives. This is my flagship Tier One package, currently available for commission on Upwork.', [['name'=>'React 19','bg'=>'bg-cyan-100','text'=>'text-cyan-700'],['name'=>'Tailwind CSS','bg'=>'bg-teal-100','text'=>'text-teal-700'],['name'=>'Upwork Service','bg'=>'bg-green-100','text'=>'text-green-700']], 'https://tier-one.maracentral.com', 5],
                ['Wellness Dashboard', '/images/wellness-calculator.webp', 'PHP + Math Logic', 'A health tracking suite featuring a BMI Calculator, Caloric Needs Engine (calculating BMR & TDEE), and a custom Macronutrient Planner.', [['name'=>'PHP','bg'=>'bg-indigo-100','text'=>'text-indigo-700'],['name'=>'Math Logic','bg'=>'bg-green-100','text'=>'text-green-700']], 'https://wellness.chrisandemmashow.com', 6],
                ['Sketchy', '/images/sketchy.webp', 'React + Canvas API', 'A browser-based drawing application using the HTML5 Canvas API. Users can draw, save sketches as images, and utilize template backgrounds.', [['name'=>'React','bg'=>'bg-cyan-100','text'=>'text-cyan-700'],['name'=>'Canvas API','bg'=>'bg-orange-100','text'=>'text-orange-700']], 'https://sketchy.maracentral.com', 7],
                ['Podcast Platform', '/images/ce1.webp', 'PHP + MySQL', 'Official website for the podcast. Built with a custom PHP/MySQL backend to manage episodes, show notes, and RSS feeds.', [['name'=>'PHP','bg'=>'bg-indigo-100','text'=>'text-indigo-700'],['name'=>'MySQL','bg'=>'bg-blue-100','text'=>'text-blue-700']], 'https://chrisandemmashow.com', 8],
                ["Ruby Roo's BBQ", '/images/ruby-roos.webp', 'React + CSS Themes', 'A themed restaurant website featuring a custom dark/light mode toggle and responsive menu layouts.', [['name'=>'React','bg'=>'bg-cyan-100','text'=>'text-cyan-700'],['name'=>'CSS Themes','bg'=>'bg-purple-100','text'=>'text-purple-700']], 'https://bbq.maracentral.com', 9],
            ];
            $chkPort = $pdo->prepare('SELECT id FROM portfolio_items WHERE title = ? LIMIT 1');
            $insPort = $pdo->prepare(
                'INSERT INTO portfolio_items (title, image_url, overlay_text, description, tags_json, live_url, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
            );
            foreach ($defaultPortfolio as $p) {
                $chkPort->execute([$p[0]]);
                if (!$chkPort->fetch()) {
                    $insPort->execute([$p[0], $p[1], $p[2], $p[3], json_encode($p[4]), $p[5], $p[6]]);
                    $seeded['portfolio']++;
                }
            }

            $defaultSocials = [
                ['GitHub', 'GitHub', 'https://github.com/ChrisCamJS', 'github', 1],
                ['YouTube', 'YouTube', 'https://www.youtube.com/@ChrisThePlantBased', 'youtube', 2],
                ['LinkedIn', 'LinkedIn', 'https://www.linkedin.com/in/christopher-cameron-382b2992/', 'linkedin', 3],
                ['Upwork', 'Upwork', 'https://www.upwork.com/freelancers/~01b5d53ca88901397e?mp_source=share', 'upwork', 4],
                ['Instagram', 'Instagram', 'https://www.instagram.com/chris_cameron_503/', 'instagram', 5],
            ];
            $chkSoc = $pdo->prepare('SELECT id FROM social_links WHERE platform = ? LIMIT 1');
            $insSoc = $pdo->prepare(
                'INSERT INTO social_links (platform, label, url, icon_key, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, 1)'
            );
            foreach ($defaultSocials as $sl) {
                $chkSoc->execute([$sl[0]]);
                if (!$chkSoc->fetch()) {
                    $insSoc->execute($sl);
                    $seeded['social_links']++;
                }
            }

            jsonResponse([
                'seeded' => $seeded,
                'message' => "Loaded {$seeded['services']} services, {$seeded['portfolio']} portfolio pieces, and {$seeded['social_links']} social links.",
            ]);
        }

        // Admin image upload (portfolio screenshots)
        if ($method === 'POST' && $route === '/admin/upload') {
            $upload = handleImageUpload('file', 'portfolio');
            jsonResponse($upload, 201);
        }

        // Bulk reorder services, portfolio_items, or social_links
        if ($method === 'PUT' && $route === '/admin/reorder') {
            $data = getJsonBody();
            $resource = (string) ($data['resource'] ?? '');
            $ids = $data['ids'] ?? [];
            $tableMap = [
                'services' => 'services',
                'portfolio' => 'portfolio_items',
                'social-links' => 'social_links',
            ];
            if (!isset($tableMap[$resource]) || !is_array($ids) || empty($ids)) {
                jsonError('Invalid reorder request.', 400);
            }
            $table = $tableMap[$resource];
            $pdo->beginTransaction();
            $stmt = $pdo->prepare("UPDATE `{$table}` SET sort_order = ? WHERE id = ?");
            $order = 1;
            foreach ($ids as $rawId) {
                $id = (int) $rawId;
                if ($id > 0) {
                    $stmt->execute([$order++, $id]);
                }
            }
            $pdo->commit();
            jsonResponse(['message' => 'Order saved.']);
        }

        // ---- Services CRUD ----
        if ($method === 'GET' && $route === '/admin/services') {
            $stmt = $pdo->query('SELECT * FROM services ORDER BY sort_order ASC, id ASC');
            jsonResponse(['items' => array_map('formatServiceRow', $stmt->fetchAll())]);
        }

        if ($method === 'POST' && $route === '/admin/services') {
            $data = getJsonBody();
            $title = cleanString($data['title'] ?? '', 160);
            if ($title === '') {
                jsonError('Service title is required.', 400);
            }
            $slug = uniqueServiceSlug($pdo, cleanString($data['slug'] ?? $title, 160));
            $billingType = in_array($data['billing_type'] ?? '', ['one_time', 'monthly', 'custom'], true)
                ? $data['billing_type']
                : 'one_time';
            $priceCents = max(0, (int) ($data['price_cents'] ?? 0));
            $priceLabel = cleanString($data['price_label'] ?? '', 80)
                ?: defaultPriceLabel($priceCents, $billingType);

            $stmt = $pdo->prepare(
                'INSERT INTO services (title, slug, price_cents, price_label, billing_type, icon, description, features_json, stripe_product_id, stripe_price_id, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $title,
                $slug,
                $priceCents,
                $priceLabel,
                $billingType,
                cleanString($data['icon'] ?? 'LayoutTemplate', 60),
                cleanString($data['description'] ?? '', 2000),
                json_encode($data['features'] ?? []),
                cleanString($data['stripe_product_id'] ?? '', 100) ?: null,
                cleanString($data['stripe_price_id'] ?? '', 100) ?: null,
                (int) ($data['sort_order'] ?? 0),
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : 1,
            ]);
            $id = (int) $pdo->lastInsertId();
            $row = $pdo->query("SELECT * FROM services WHERE id = {$id}")->fetch();
            jsonResponse(['item' => formatServiceRow($row)], 201);
        }

        if ($method === 'PUT' && preg_match('#^/admin/services/(\d+)$#', $route, $m)) {
            $id = (int) $m[1];
            $existing = $pdo->prepare('SELECT * FROM services WHERE id = ? LIMIT 1');
            $existing->execute([$id]);
            $cur = $existing->fetch();
            if (!$cur) {
                jsonError('Service not found.', 404);
            }
            $data = getJsonBody();
            $billingType = in_array($data['billing_type'] ?? $cur['billing_type'], ['one_time', 'monthly', 'custom'], true)
                ? ($data['billing_type'] ?? $cur['billing_type'])
                : 'one_time';
            $priceCents = isset($data['price_cents']) ? max(0, (int) $data['price_cents']) : (int) $cur['price_cents'];
            $priceLabel = array_key_exists('price_label', $data)
                ? (cleanString($data['price_label'], 80) ?: defaultPriceLabel($priceCents, $billingType))
                : $cur['price_label'];

            $stmt = $pdo->prepare(
                'UPDATE services SET
                    title = ?, price_cents = ?, price_label = ?, billing_type = ?, icon = ?,
                    description = ?, features_json = ?, stripe_product_id = ?, stripe_price_id = ?,
                    sort_order = ?, is_active = ?
                 WHERE id = ?'
            );
            $stmt->execute([
                cleanString($data['title'] ?? $cur['title'], 160),
                $priceCents,
                $priceLabel,
                $billingType,
                cleanString($data['icon'] ?? $cur['icon'], 60),
                cleanString($data['description'] ?? $cur['description'], 2000),
                isset($data['features']) ? json_encode($data['features']) : $cur['features_json'],
                array_key_exists('stripe_product_id', $data) ? (cleanString($data['stripe_product_id'], 100) ?: null) : ($cur['stripe_product_id'] ?? null),
                array_key_exists('stripe_price_id', $data) ? (cleanString($data['stripe_price_id'], 100) ?: null) : ($cur['stripe_price_id'] ?? null),
                isset($data['sort_order']) ? (int) $data['sort_order'] : (int) $cur['sort_order'],
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : (int) $cur['is_active'],
                $id,
            ]);
            $row = $pdo->query("SELECT * FROM services WHERE id = {$id}")->fetch();
            jsonResponse(['item' => formatServiceRow($row)]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/services/(\d+)$#', $route, $m)) {
            $stmt = $pdo->prepare('DELETE FROM services WHERE id = ?');
            $stmt->execute([(int) $m[1]]);
            jsonResponse(['message' => 'Service deleted.']);
        }

        // ---- Portfolio CRUD ----
        if ($method === 'GET' && $route === '/admin/portfolio') {
            $stmt = $pdo->query('SELECT * FROM portfolio_items ORDER BY sort_order ASC, id ASC');
            jsonResponse(['items' => array_map('formatPortfolioRow', $stmt->fetchAll())]);
        }

        if ($method === 'POST' && $route === '/admin/portfolio') {
            $data = getJsonBody();
            $title = cleanString($data['title'] ?? '', 160);
            if ($title === '') {
                jsonError('Project title is required.', 400);
            }
            $tags = normalizeTags($data['tags'] ?? []);
            $stmt = $pdo->prepare(
                'INSERT INTO portfolio_items (title, image_url, overlay_text, description, tags_json, live_url, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $title,
                cleanString($data['image_url'] ?? '', 500),
                cleanString($data['overlay_text'] ?? '', 120),
                cleanString($data['description'] ?? '', 2000),
                json_encode($tags),
                cleanString($data['live_url'] ?? '', 500),
                (int) ($data['sort_order'] ?? 0),
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : 1,
            ]);
            $id = (int) $pdo->lastInsertId();
            $row = $pdo->query("SELECT * FROM portfolio_items WHERE id = {$id}")->fetch();
            jsonResponse(['item' => formatPortfolioRow($row)], 201);
        }

        if ($method === 'PUT' && preg_match('#^/admin/portfolio/(\d+)$#', $route, $m)) {
            $id = (int) $m[1];
            $existing = $pdo->prepare('SELECT * FROM portfolio_items WHERE id = ? LIMIT 1');
            $existing->execute([$id]);
            $cur = $existing->fetch();
            if (!$cur) {
                jsonError('Portfolio item not found.', 404);
            }
            $data = getJsonBody();
            $tagsJson = array_key_exists('tags', $data)
                ? json_encode(normalizeTags($data['tags']))
                : $cur['tags_json'];

            $stmt = $pdo->prepare(
                'UPDATE portfolio_items SET
                    title = ?, image_url = ?, overlay_text = ?, description = ?, tags_json = ?,
                    live_url = ?, sort_order = ?, is_active = ?
                 WHERE id = ?'
            );
            $stmt->execute([
                cleanString($data['title'] ?? $cur['title'], 160),
                cleanString($data['image_url'] ?? $cur['image_url'], 500),
                cleanString($data['overlay_text'] ?? $cur['overlay_text'], 120),
                cleanString($data['description'] ?? $cur['description'], 2000),
                $tagsJson,
                cleanString($data['live_url'] ?? $cur['live_url'], 500),
                isset($data['sort_order']) ? (int) $data['sort_order'] : (int) $cur['sort_order'],
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : (int) $cur['is_active'],
                $id,
            ]);
            $row = $pdo->query("SELECT * FROM portfolio_items WHERE id = {$id}")->fetch();
            jsonResponse(['item' => formatPortfolioRow($row)]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/portfolio/(\d+)$#', $route, $m)) {
            $pdo->prepare('DELETE FROM portfolio_items WHERE id = ?')->execute([(int) $m[1]]);
            jsonResponse(['message' => 'Portfolio item deleted.']);
        }

        // ---- Social Links CRUD ----
        if ($method === 'GET' && $route === '/admin/social-links') {
            $stmt = $pdo->query('SELECT * FROM social_links ORDER BY sort_order ASC, id ASC');
            jsonResponse(['items' => $stmt->fetchAll()]);
        }

        if ($method === 'POST' && $route === '/admin/social-links') {
            $data = getJsonBody();
            $platform = cleanString($data['platform'] ?? '', 60);
            $url = cleanString($data['url'] ?? '', 500);
            if ($platform === '' || $url === '') {
                jsonError('Platform name and URL are required.', 400);
            }
            $stmt = $pdo->prepare(
                'INSERT INTO social_links (platform, label, url, icon_key, sort_order, is_active)
                 VALUES (?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $platform,
                cleanString($data['label'] ?? $platform, 80),
                $url,
                strtolower(cleanString($data['icon_key'] ?? $platform, 40)),
                (int) ($data['sort_order'] ?? 0),
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : 1,
            ]);
            $id = (int) $pdo->lastInsertId();
            $row = $pdo->query("SELECT * FROM social_links WHERE id = {$id}")->fetch();
            jsonResponse(['item' => $row], 201);
        }

        if ($method === 'PUT' && preg_match('#^/admin/social-links/(\d+)$#', $route, $m)) {
            $id = (int) $m[1];
            $existing = $pdo->prepare('SELECT * FROM social_links WHERE id = ? LIMIT 1');
            $existing->execute([$id]);
            $cur = $existing->fetch();
            if (!$cur) {
                jsonError('Social link not found.', 404);
            }
            $data = getJsonBody();
            $stmt = $pdo->prepare(
                'UPDATE social_links SET platform = ?, label = ?, url = ?, icon_key = ?, sort_order = ?, is_active = ? WHERE id = ?'
            );
            $stmt->execute([
                cleanString($data['platform'] ?? $cur['platform'], 60),
                cleanString($data['label'] ?? $cur['label'], 80),
                cleanString($data['url'] ?? $cur['url'], 500),
                strtolower(cleanString($data['icon_key'] ?? $cur['icon_key'], 40)),
                isset($data['sort_order']) ? (int) $data['sort_order'] : (int) $cur['sort_order'],
                isset($data['is_active']) ? (int) (bool) $data['is_active'] : (int) $cur['is_active'],
                $id,
            ]);
            $row = $pdo->query("SELECT * FROM social_links WHERE id = {$id}")->fetch();
            jsonResponse(['item' => $row]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/social-links/(\d+)$#', $route, $m)) {
            $pdo->prepare('DELETE FROM social_links WHERE id = ?')->execute([(int) $m[1]]);
            jsonResponse(['message' => 'Social link deleted.']);
        }

        // ---- Contact Submissions ----
        if ($method === 'GET' && $route === '/admin/contacts') {
            $statusFilter = $_GET['status'] ?? '';
            if (in_array($statusFilter, ['new', 'replied', 'archived'], true)) {
                $stmt = $pdo->prepare('SELECT * FROM contact_submissions WHERE status = ? ORDER BY created_at DESC');
                $stmt->execute([$statusFilter]);
            } else {
                $stmt = $pdo->query('SELECT * FROM contact_submissions ORDER BY created_at DESC');
            }
            jsonResponse(['items' => $stmt->fetchAll()]);
        }

        if ($method === 'POST' && preg_match('#^/admin/contacts/(\d+)/reply$#', $route, $m)) {
            $id = (int) $m[1];
            $existing = $pdo->prepare('SELECT * FROM contact_submissions WHERE id = ? LIMIT 1');
            $existing->execute([$id]);
            $contact = $existing->fetch();
            if (!$contact) {
                jsonError('Submission not found.', 404);
            }
            $data = getJsonBody();
            $reply = cleanString($data['reply'] ?? '', 5000);
            if ($reply === '') {
                jsonError('Reply message cannot be empty.', 400);
            }

            $from = env('MAIL_FROM', 'noreply@chriscam.pro');
            $subject = 'Re: Your message on ChrisCam.pro';
            $headers = "From: {$from}\r\nReply-To: " . env('ADMIN_EMAIL', 'chris@maracentral.com') . "\r\nX-Mailer: PHP/" . phpversion();
            $mailSent = @mail($contact['email'], $subject, $reply, $headers);

            $pdo->prepare(
                'UPDATE contact_submissions SET admin_reply = ?, status = "replied", replied_at = NOW(), replied_by = ? WHERE id = ?'
            )->execute([$reply, (int) $admin['id'], $id]);

            $row = $pdo->query("SELECT * FROM contact_submissions WHERE id = {$id}")->fetch();
            jsonResponse([
                'item' => $row,
                'mail_sent' => $mailSent,
                'message' => $mailSent ? 'Reply sent and saved.' : 'Reply saved (email delivery not configured on this server).',
            ]);
        }

        if ($method === 'PUT' && preg_match('#^/admin/contacts/(\d+)/status$#', $route, $m)) {
            $id = (int) $m[1];
            $data = getJsonBody();
            $status = $data['status'] ?? '';
            if (!in_array($status, ['new', 'replied', 'archived'], true)) {
                jsonError('Invalid status.', 400);
            }
            $pdo->prepare('UPDATE contact_submissions SET status = ? WHERE id = ?')->execute([$status, $id]);
            $row = $pdo->query("SELECT * FROM contact_submissions WHERE id = {$id}")->fetch();
            jsonResponse(['item' => $row]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/contacts/(\d+)$#', $route, $m)) {
            $pdo->prepare('DELETE FROM contact_submissions WHERE id = ?')->execute([(int) $m[1]]);
            jsonResponse(['message' => 'Submission deleted.']);
        }

        // ---- Orders & Clients ----
        if ($method === 'GET' && $route === '/admin/orders') {
            $stmt = $pdo->query(
                'SELECT o.*, u.name AS customer_name, u.email AS customer_email
                 FROM orders o
                 JOIN users u ON u.id = o.user_id
                 ORDER BY o.created_at DESC'
            );
            jsonResponse(['items' => array_map('formatOrderRow', $stmt->fetchAll())]);
        }

        if ($method === 'PUT' && preg_match('#^/admin/orders/(\d+)/status$#', $route, $m)) {
            $id = (int) $m[1];
            $data = getJsonBody();
            $status = $data['status'] ?? '';
            if (!in_array($status, ['pending', 'paid', 'completed', 'failed', 'refunded', 'cancelled'], true)) {
                jsonError('Invalid order status.', 400);
            }
            // Ensure older DB imports accept the 'completed' status
            if ($status === 'completed') {
                $col = $pdo->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
                if ($col && isset($col['Type']) && !str_contains($col['Type'], "'completed'")) {
                    $pdo->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pending','paid','completed','failed','refunded','cancelled') NOT NULL DEFAULT 'pending'");
                }
            }
            $pdo->prepare('UPDATE orders SET status = ? WHERE id = ?')->execute([$status, $id]);
            $row = $pdo->query(
                "SELECT o.*, u.name AS customer_name, u.email AS customer_email
                 FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = {$id}"
            )->fetch();
            if (!$row) {
                jsonError('Order not found.', 404);
            }
            jsonResponse(['item' => formatOrderRow($row)]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/orders/(\d+)$#', $route, $m)) {
            $id = (int) $m[1];
            $stmt = $pdo->prepare('DELETE FROM orders WHERE id = ?');
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) {
                jsonError('Order not found.', 404);
            }
            jsonResponse(['message' => 'Order deleted.']);
        }

        if ($method === 'GET' && $route === '/admin/users') {
            ensureSandboxColumns();
            $stmt = $pdo->query(
                'SELECT u.id, u.name, u.email, u.role, u.created_at,
                        bp.business_name, bp.tagline, bp.industry, bp.primary_color,
                        bp.secondary_color, bp.accent_color, bp.logo_url, bp.hero_image_url,
                        bp.status AS profile_status, bp.submitted_at, bp.description, bp.cta_text,
                        bp.preview_url, bp.preview_slug, bp.custom_domain, bp.preview_deployed_at
                 FROM users u
                 LEFT JOIN business_profiles bp ON bp.user_id = u.id
                 ORDER BY u.created_at DESC'
            );
            $users = $stmt->fetchAll();
            $assetsStmt = $pdo->query(
                'SELECT id, user_id, asset_type, file_name, file_path, mime_type, file_size, created_at
                 FROM brand_assets ORDER BY created_at DESC'
            );
            $assetsByUser = [];
            foreach ($assetsStmt->fetchAll() as $asset) {
                $assetsByUser[(int) $asset['user_id']][] = $asset;
            }
            foreach ($users as &$u) {
                $u['assets'] = $assetsByUser[(int) $u['id']] ?? [];
            }
            unset($u);
            jsonResponse(['items' => $users]);
        }

        // Admin Custom Quote Stripe Checkout Link Generator
        if ($method === 'POST' && $route === '/admin/quotes/create-link') {
            if (!isStripeConfigured()) {
                jsonError('Stripe is not configured in backend/.env.', 503);
            }
            $data = getJsonBody();
            $title = cleanString($data['title'] ?? 'Custom Web Project', 160);
            $description = cleanString($data['description'] ?? 'Custom scoped project from ChrisCam.pro', 300);
            $customerEmail = filter_var(trim((string) ($data['customer_email'] ?? '')), FILTER_VALIDATE_EMAIL);
            $amountDollars = (float) ($data['amount_dollars'] ?? 0);
            $amountCents = (int) round($amountDollars * 100);

            if ($amountCents < 100) {
                jsonError('Amount must be at least $1.00.', 400);
            }

            $appUrl = rtrim((string) env('APP_URL', 'https://chriscam.pro'), '/');
            $sessionPayload = [
                'mode' => 'payment',
                'line_items' => [[
                    'price_data' => [
                        'currency' => 'usd',
                        'unit_amount' => $amountCents,
                        'product_data' => [
                            'name' => $title,
                            'description' => $description,
                        ],
                    ],
                    'quantity' => 1,
                ]],
                'success_url' => "{$appUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}",
                'cancel_url' => "{$appUrl}/checkout/cancel",
            ];
            if ($customerEmail) {
                $sessionPayload['customer_email'] = $customerEmail;
            }
            $automaticTax = filter_var(env('STRIPE_AUTOMATIC_TAX', 'true'), FILTER_VALIDATE_BOOLEAN);
            if ($automaticTax) {
                $sessionPayload['automatic_tax'] = ['enabled' => true];
            }

            $session = stripeRequest('POST', 'checkout/sessions', $sessionPayload);
            jsonResponse([
                'url' => $session['url'],
                'session_id' => $session['id'],
                'amount_cents' => $amountCents,
                'message' => 'Custom payment link created!',
            ], 201);
        }

        // Deploy a client's uploaded ZIP / website folder to the static sandbox
        if ($method === 'POST' && preg_match('#^/admin/assets/(\d+)/deploy-sandbox$#', $route, $m)) {
            ensureSandboxColumns();
            $assetId = (int) $m[1];
            $stmt = $pdo->prepare('SELECT * FROM brand_assets WHERE id = ? LIMIT 1');
            $stmt->execute([$assetId]);
            $asset = $stmt->fetch();
            if (!$asset) {
                jsonError('Asset not found.', 404);
            }
            if (!in_array($asset['asset_type'], ['zip', 'site_archive'], true)) {
                jsonError('Only .zip and website folder archives can be deployed to the sandbox.', 400);
            }
            if (!str_starts_with($asset['file_path'], '/backend/uploads/')) {
                jsonError('Invalid archive path.', 400);
            }

            $zipFullPath = dirname(__DIR__, 2) . $asset['file_path'];
            $userId = (int) $asset['user_id'];

            $uStmt = $pdo->prepare('SELECT email FROM users WHERE id = ? LIMIT 1');
            $uStmt->execute([$userId]);
            $userEmail = (string) ($uStmt->fetchColumn() ?: '');
            $profile = ensureBusinessProfile($userId, $userEmail);

            $slug = !empty($profile['preview_slug'])
                ? (string) $profile['preview_slug']
                : buildSandboxSlug((string) ($profile['business_name'] ?? ''), $userId);

            $result = deployArchiveWithProvider($zipFullPath, $slug);

            $pdo->prepare(
                'UPDATE business_profiles SET preview_url = ?, preview_slug = ?, preview_deployed_at = NOW() WHERE id = ?'
            )->execute([$result['preview_url'], $result['preview_slug'], (int) $profile['id']]);

            if ($userEmail !== '') {
                sendPreviewReadyEmail($userEmail, (string) ($profile['business_name'] ?? ''), (string) $result['preview_url']);
            }

            $targetLabel = ($result['provider'] ?? 'local') === 'cloudflare_pages' ? 'Cloudflare Pages' : 'sandbox';
            $msg = "Deployed {$result['files_extracted']} static file(s) to {$targetLabel}.";
            if (!empty($result['skipped_files'])) {
                $msg .= " Skipped {$result['skipped_files']} non-static/blocked file(s).";
            }
            if (isset($result['has_index_html']) && !$result['has_index_html']) {
                $msg .= ' Note: no index.html was found at the root.';
            }

            jsonResponse(array_merge($result, ['message' => $msg]));
        }

        // Auto-generate a standalone HTML landing page from a client's branding profile
        if ($method === 'POST' && preg_match('#^/admin/users/(\d+)/generate-sandbox$#', $route, $m)) {
            ensureSandboxColumns();
            $userId = (int) $m[1];
            $uStmt = $pdo->prepare('SELECT email FROM users WHERE id = ? LIMIT 1');
            $uStmt->execute([$userId]);
            $userEmail = $uStmt->fetchColumn();
            if ($userEmail === false) {
                jsonError('User not found.', 404);
            }
            $profile = ensureBusinessProfile($userId, (string) $userEmail);
            $slug = !empty($profile['preview_slug'])
                ? (string) $profile['preview_slug']
                : buildSandboxSlug((string) ($profile['business_name'] ?? ''), $userId);

            $result = generateSandboxFromProfile($profile, $userId, $slug);

            if (isCloudflareConfigured()) {
                $cfg = getSandboxConfig();
                $localDir = $cfg['root'] . '/' . $slug;
                $cfResult = cfDeployDirectory($localDir, $slug);
                removeSandboxSite($slug);
                $result = array_merge($result, $cfResult);
            }

            $pdo->prepare(
                'UPDATE business_profiles SET preview_url = ?, preview_slug = ?, preview_deployed_at = NOW() WHERE id = ?'
            )->execute([$result['preview_url'], $result['preview_slug'], (int) $profile['id']]);

            if ($userEmail !== '') {
                sendPreviewReadyEmail($userEmail, (string) ($profile['business_name'] ?? ''), (string) $result['preview_url']);
            }

            $targetLabel = ($result['provider'] ?? 'local') === 'cloudflare_pages' ? 'Cloudflare Pages' : 'sandbox';
            jsonResponse(array_merge($result, [
                'message' => "Demo landing page generated and published to {$targetLabel}!",
            ]));
        }

        // Download a client's generated demo site as a standalone .zip (index.html + assets/)
        if ($method === 'GET' && preg_match('#^/admin/users/(\d+)/download-demo$#', $route, $m)) {
            if (!class_exists('ZipArchive')) {
                jsonError('PHP ZipArchive extension is not enabled on this server.', 500);
            }
            $userId = (int) $m[1];
            $uStmt = $pdo->prepare('SELECT email FROM users WHERE id = ? LIMIT 1');
            $uStmt->execute([$userId]);
            $userEmail = $uStmt->fetchColumn();
            if ($userEmail === false) {
                jsonError('User not found.', 404);
            }

            $profile = ensureBusinessProfile($userId, (string) $userEmail);
            $slug = !empty($profile['preview_slug'])
                ? (string) $profile['preview_slug']
                : buildSandboxSlug((string) ($profile['business_name'] ?? ''), $userId);

            // Generate files into a temporary directory
            $tmpDir = rtrim(sys_get_temp_dir(), "/\\") . '/chriscam_dl_' . bin2hex(random_bytes(6));
            mkdir($tmpDir, 0755, true);
            $logoSrc = copyLocalAssetToSandbox((string) ($profile['logo_url'] ?? ''), $tmpDir, 'logo');
            $heroSrc = copyLocalAssetToSandbox((string) ($profile['hero_image_url'] ?? ''), $tmpDir, 'hero');
            $html = renderClientLandingHtml($profile, $logoSrc, $heroSrc);
            file_put_contents($tmpDir . '/index.html', $html);

            $zipPath = $tmpDir . '.zip';
            $zip = new ZipArchive();
            if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                deleteDirectoryRecursive($tmpDir);
                jsonError('Unable to create ZIP archive.', 500);
            }

            $iterator = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($tmpDir, FilesystemIterator::SKIP_DOTS)
            );
            $baseLen = strlen($tmpDir) + 1;
            foreach ($iterator as $fileInfo) {
                if ($fileInfo->isFile()) {
                    $localName = str_replace('\\', '/', substr($fileInfo->getPathname(), $baseLen));
                    $zip->addFile($fileInfo->getPathname(), $localName);
                }
            }
            $zip->close();
            deleteDirectoryRecursive($tmpDir);

            $safeZipName = preg_replace('/[^a-zA-Z0-9._-]/', '_', "{$slug}.zip") ?: 'demo-site.zip';
            header('Content-Type: application/zip');
            header('Content-Disposition: attachment; filename="' . $safeZipName . '"');
            header('Content-Length: ' . filesize($zipPath));
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: no-store');
            readfile($zipPath);
            @unlink($zipPath);
            exit;
        }

        // Attach a custom domain to a client's Cloudflare Pages project
        if ($method === 'POST' && preg_match('#^/admin/users/(\d+)/custom-domain$#', $route, $m)) {
            ensureSandboxColumns();
            $userId = (int) $m[1];
            $data = getJsonBody();
            $domain = strtolower(trim((string) ($data['domain'] ?? '')));
            $domain = preg_replace('#^https?://#i', '', $domain) ?? '';
            $domain = rtrim($domain, '/');
            if ($domain === '' || !preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $domain)) {
                jsonError('Please enter a valid domain name (e.g. mybusiness.com or www.mybusiness.com).', 400);
            }

            $stmt = $pdo->prepare('SELECT id, preview_slug FROM business_profiles WHERE user_id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $profile = $stmt->fetch();
            if (!$profile || empty($profile['preview_slug'])) {
                jsonError('Deploy a sandbox preview for this client before connecting a custom domain.', 400);
            }

            $projectName = (string) $profile['preview_slug'];
            if (isCloudflareConfigured()) {
                cfAddCustomDomain($projectName, $domain);
            }

            $pdo->prepare('UPDATE business_profiles SET custom_domain = ? WHERE id = ?')
                ->execute([$domain, (int) $profile['id']]);

            jsonResponse([
                'custom_domain' => $domain,
                'cname_target' => "{$projectName}.pages.dev",
                'message' => "Domain {$domain} attached! Point a CNAME record to {$projectName}.pages.dev.",
            ]);
        }

        if ($method === 'DELETE' && preg_match('#^/admin/users/(\d+)/custom-domain$#', $route, $m)) {
            ensureSandboxColumns();
            $userId = (int) $m[1];
            $stmt = $pdo->prepare('SELECT id, preview_slug, custom_domain FROM business_profiles WHERE user_id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $profile = $stmt->fetch();
            if ($profile) {
                if (!empty($profile['preview_slug']) && !empty($profile['custom_domain']) && isCloudflareConfigured()) {
                    cfRemoveCustomDomain((string) $profile['preview_slug'], (string) $profile['custom_domain']);
                }
                $pdo->prepare('UPDATE business_profiles SET custom_domain = NULL WHERE id = ?')
                    ->execute([(int) $profile['id']]);
            }
            jsonResponse(['message' => 'Custom domain removed.']);
        }

        // Mark an approved client site as launched
        if ($method === 'POST' && preg_match('#^/admin/users/(\d+)/mark-launched$#', $route, $m)) {
            $userId = (int) $m[1];
            $col = $pdo->query("SHOW COLUMNS FROM business_profiles LIKE 'status'")->fetch();
            if ($col && isset($col['Type']) && !str_contains($col['Type'], "'launched'")) {
                $pdo->exec("ALTER TABLE business_profiles MODIFY COLUMN status ENUM('draft','submitted','approved','launched') NOT NULL DEFAULT 'draft'");
            }
            $pdo->prepare('UPDATE business_profiles SET status = "launched" WHERE user_id = ?')->execute([$userId]);
            jsonResponse(['message' => 'Marked as launched!']);
        }

        // Remove / unpublish a client's static sandbox preview
        if ($method === 'DELETE' && preg_match('#^/admin/users/(\d+)/sandbox$#', $route, $m)) {
            ensureSandboxColumns();
            $userId = (int) $m[1];
            $stmt = $pdo->prepare('SELECT id, preview_slug FROM business_profiles WHERE user_id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $profile = $stmt->fetch();
            if ($profile) {
                if (!empty($profile['preview_slug'])) {
                    $pSlug = (string) $profile['preview_slug'];
                    removeSandboxSite($pSlug);
                    if (isCloudflareConfigured()) {
                        cfDeleteProject($pSlug);
                    }
                }
                $pdo->prepare(
                    'UPDATE business_profiles SET preview_url = NULL, preview_slug = NULL, preview_deployed_at = NULL WHERE id = ?'
                )->execute([(int) $profile['id']]);
            }
            jsonResponse(['message' => 'Sandbox preview unpublished and removed.']);
        }
    }

    jsonError("Endpoint not found: {$method} {$route}", 404);
} catch (PDOException $e) {
    error_log('DB Error: ' . $e->getMessage());
    jsonError('Database error. Check backend/.env credentials and ensure schema.sql has been imported.', 500);
} catch (Throwable $e) {
    error_log('API Error: ' . $e->getMessage());
    jsonError($e->getMessage() ?: 'Internal server error.', 500);
}

// ---------------------------------------------------------
// Helper Formatters
// ---------------------------------------------------------
function formatServiceRow(array $row): array
{
    $features = json_decode((string) ($row['features_json'] ?? '[]'), true);
    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'slug' => $row['slug'],
        'price_cents' => (int) $row['price_cents'],
        'price_label' => $row['price_label'],
        'billing_type' => $row['billing_type'],
        'icon' => $row['icon'],
        'description' => $row['description'],
        'features' => is_array($features) ? $features : [],
        'stripe_product_id' => $row['stripe_product_id'] ?? null,
        'stripe_price_id' => $row['stripe_price_id'] ?? null,
        'sort_order' => (int) $row['sort_order'],
        'is_active' => (bool) $row['is_active'],
    ];
}

function formatPortfolioRow(array $row): array
{
    $tags = json_decode((string) ($row['tags_json'] ?? '[]'), true);
    return [
        'id' => (int) $row['id'],
        'title' => $row['title'],
        'image_url' => $row['image_url'],
        'overlay_text' => $row['overlay_text'],
        'description' => $row['description'],
        'tags' => is_array($tags) ? $tags : [],
        'live_url' => $row['live_url'],
        'sort_order' => (int) $row['sort_order'],
        'is_active' => (bool) $row['is_active'],
    ];
}

function formatOrderRow(array $row): array
{
    $stmt = db()->prepare('SELECT * FROM order_items WHERE order_id = ?');
    $stmt->execute([(int) $row['id']]);
    $items = $stmt->fetchAll();

    $snapshot = json_decode((string) ($row['brand_snapshot_json'] ?? 'null'), true);

    return [
        'id' => (int) $row['id'],
        'user_id' => (int) $row['user_id'],
        'customer_name' => $row['customer_name'] ?? null,
        'customer_email' => $row['customer_email'] ?? null,
        'stripe_session_id' => $row['stripe_session_id'],
        'status' => $row['status'],
        'total_cents' => (int) $row['total_cents'],
        'currency' => $row['currency'],
        'brand_snapshot' => is_array($snapshot) ? $snapshot : null,
        'items' => array_map(static fn ($it) => [
            'id' => (int) $it['id'],
            'service_id' => $it['service_id'] ? (int) $it['service_id'] : null,
            'service_title' => $it['service_title'],
            'billing_type' => $it['billing_type'],
            'unit_price_cents' => (int) $it['unit_price_cents'],
            'quantity' => (int) $it['quantity'],
        ], $items),
        'created_at' => $row['created_at'],
    ];
}

function deployArchiveWithProvider(string $zipFullPath, string $slug): array
{
    $result = deployZipToSandbox($zipFullPath, $slug);
    if (!isCloudflareConfigured()) {
        $result['provider'] = 'local';
        return $result;
    }

    $cfg = getSandboxConfig();
    $localDir = $cfg['root'] . '/' . $slug;
    $cfResult = cfDeployDirectory($localDir, $slug);
    // Clean up local extracted copy since Cloudflare Pages now hosts it
    removeSandboxSite($slug);

    return array_merge($result, $cfResult);
}

function ensurePasswordResetsTable(): void
{
    db()->exec(
        'CREATE TABLE IF NOT EXISTS `password_resets` (
            `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            `user_id` INT UNSIGNED NOT NULL,
            `token_hash` VARCHAR(64) NOT NULL UNIQUE,
            `expires_at` DATETIME NOT NULL,
            `used_at` DATETIME NULL DEFAULT NULL,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT `fk_resets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
}

function ensureSandboxColumns(): void
{
    $pdo = db();
    $col = $pdo->query("SHOW COLUMNS FROM business_profiles LIKE 'preview_url'")->fetch();
    if (!$col) {
        $pdo->exec('ALTER TABLE business_profiles
            ADD COLUMN preview_url VARCHAR(500) NULL AFTER status,
            ADD COLUMN preview_slug VARCHAR(120) NULL AFTER preview_url,
            ADD COLUMN custom_domain VARCHAR(255) NULL AFTER preview_slug,
            ADD COLUMN preview_deployed_at TIMESTAMP NULL DEFAULT NULL AFTER custom_domain');
    } else {
        $domCol = $pdo->query("SHOW COLUMNS FROM business_profiles LIKE 'custom_domain'")->fetch();
        if (!$domCol) {
            $pdo->exec('ALTER TABLE business_profiles ADD COLUMN custom_domain VARCHAR(255) NULL AFTER preview_slug');
        }
    }
}

function ensureStripeCustomerColumn(): void
{
    $pdo = db();
    $col = $pdo->query("SHOW COLUMNS FROM users LIKE 'stripe_customer_id'")->fetch();
    if (!$col) {
        $pdo->exec('ALTER TABLE users ADD COLUMN stripe_customer_id VARCHAR(255) NULL AFTER role');
    }
}

function saveUserStripeCustomerId(int $userId, string $customerId): void
{
    if ($userId <= 0 || $customerId === '') {
        return;
    }
    ensureStripeCustomerColumn();
    db()->prepare('UPDATE users SET stripe_customer_id = ? WHERE id = ?')
        ->execute([$customerId, $userId]);
}

function ensureBusinessProfile(int $userId, string $email): array
{
    $pdo = db();
    $stmt = $pdo->prepare('SELECT * FROM business_profiles WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $profile = $stmt->fetch();
    if (!$profile) {
        $pdo->prepare('INSERT INTO business_profiles (user_id, contact_email) VALUES (?, ?)')
            ->execute([$userId, $email]);
        $stmt->execute([$userId]);
        $profile = $stmt->fetch();
    }
    return $profile;
}

function uniqueServiceSlug(PDO $pdo, string $raw): string
{
    $base = slugify($raw);
    $slug = $base;
    $i = 1;
    while (true) {
        $stmt = $pdo->prepare('SELECT id FROM services WHERE slug = ? LIMIT 1');
        $stmt->execute([$slug]);
        if (!$stmt->fetch()) {
            return $slug;
        }
        $i++;
        $slug = "{$base}-{$i}";
    }
}

function defaultPriceLabel(int $cents, string $billingType): string
{
    if ($billingType === 'custom' || $cents <= 0) {
        return 'Custom Quote';
    }
    $dollars = number_format($cents / 100, $cents % 100 === 0 ? 0 : 2);
    return $billingType === 'monthly' ? "Starts at \${$dollars}/mo" : "Starts at \${$dollars}";
}

function normalizeTags(mixed $rawTags): array
{
    $palette = [
        ['bg' => 'bg-cyan-100', 'text' => 'text-cyan-700'],
        ['bg' => 'bg-indigo-100', 'text' => 'text-indigo-700'],
        ['bg' => 'bg-teal-100', 'text' => 'text-teal-700'],
        ['bg' => 'bg-orange-100', 'text' => 'text-orange-700'],
        ['bg' => 'bg-purple-100', 'text' => 'text-purple-700'],
        ['bg' => 'bg-green-100', 'text' => 'text-green-700'],
    ];
    if (is_string($rawTags)) {
        $rawTags = array_filter(array_map('trim', explode(',', $rawTags)));
    }
    if (!is_array($rawTags)) {
        return [];
    }
    $out = [];
    foreach (array_values($rawTags) as $idx => $tag) {
        if (is_string($tag) && trim($tag) !== '') {
            $color = $palette[$idx % count($palette)];
            $out[] = ['name' => cleanString($tag, 40), 'bg' => $color['bg'], 'text' => $color['text']];
        } elseif (is_array($tag) && !empty($tag['name'])) {
            $color = $palette[$idx % count($palette)];
            $out[] = [
                'name' => cleanString((string) $tag['name'], 40),
                'bg' => cleanString((string) ($tag['bg'] ?? $color['bg']), 40),
                'text' => cleanString((string) ($tag['text'] ?? $color['text']), 40),
            ];
        }
    }
    return $out;
}
