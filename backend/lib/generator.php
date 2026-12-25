<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/sandbox.php';

/**
 * Generates a standalone, responsive HTML5 landing page from a client's business_profiles row
 * and deploys it directly to {SANDBOX_ROOT}/{slug}/index.html.
 * Copies local uploaded logo/hero images into assets/ so the generated site is self-contained.
 */
function generateSandboxFromProfile(array $profile, int $userId, string $slug): array
{
    if (!preg_match('/^[a-z0-9-]+$/', $slug)) {
        throw new RuntimeException('Invalid sandbox slug.');
    }

    $cfg = getSandboxConfig();
    ensureSandboxRoot($cfg['root']);

    $targetDir = $cfg['root'] . '/' . $slug;
    if (is_dir($targetDir)) {
        deleteDirectoryRecursive($targetDir);
    }
    if (!mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        throw new RuntimeException('Unable to create preview folder.');
    }

    // Copy local uploaded logo/hero images into assets/ so the site is portable
    $logoSrc = copyLocalAssetToSandbox((string) ($profile['logo_url'] ?? ''), $targetDir, 'logo');
    $heroSrc = copyLocalAssetToSandbox((string) ($profile['hero_image_url'] ?? ''), $targetDir, 'hero');

    $html = renderClientLandingHtml($profile, $logoSrc, $heroSrc);
    $indexPath = $targetDir . '/index.html';
    if (@file_put_contents($indexPath, $html) === false) {
        deleteDirectoryRecursive($targetDir);
        throw new RuntimeException('Failed to write generated index.html.');
    }

    $previewUrl = $cfg['base_url'] . '/' . $slug . '/';

    return [
        'preview_url' => $previewUrl,
        'preview_slug' => $slug,
        'files_extracted' => 1 + ($logoSrc !== '' && str_starts_with($logoSrc, 'assets/') ? 1 : 0) + ($heroSrc !== '' && str_starts_with($heroSrc, 'assets/') ? 1 : 0),
        'has_index_html' => true,
    ];
}

function copyLocalAssetToSandbox(string $urlPath, string $targetDir, string $prefix): string
{
    $urlPath = trim($urlPath);
    if ($urlPath === '') {
        return '';
    }

    // External URL: keep as-is
    if (preg_match('#^https?://#i', $urlPath)) {
        return $urlPath;
    }

    // Local upload inside /backend/uploads/
    if (str_starts_with($urlPath, '/backend/uploads/')) {
        $fullPath = dirname(__DIR__, 2) . $urlPath;
        if (is_file($fullPath)) {
            $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
            if (in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'], true)) {
                $assetsDir = $targetDir . '/assets';
                if (!is_dir($assetsDir)) {
                    @mkdir($assetsDir, 0755, true);
                }
                $fileName = "{$prefix}.{$ext}";
                if (@copy($fullPath, $assetsDir . '/' . $fileName)) {
                    return "assets/{$fileName}";
                }
            }
        }
    }

    return '';
}

function esc(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function safeHex(string $color, string $fallback): string
{
    return isValidHexColor($color) ? $color : $fallback;
}

function renderClientLandingHtml(array $profile, string $logoSrc, string $heroSrc): string
{
    $brandNameRaw = trim((string) ($profile['business_name'] ?? '')) ?: 'Your Business';
    $taglineRaw = trim((string) ($profile['tagline'] ?? '')) ?: 'Quality you can count on, built around you.';
    $industry = trim((string) ($profile['industry'] ?? ''));
    $descriptionRaw = trim((string) ($profile['description'] ?? '')) ?: 'Welcome to our new website! Reach out anytime to learn more about what we offer.';
    $targetAudience = trim((string) ($profile['target_audience'] ?? ''));
    $ctaTextRaw = trim((string) ($profile['cta_text'] ?? '')) ?: 'Get Started';
    $contactEmail = trim((string) ($profile['contact_email'] ?? ''));
    $contactPhone = trim((string) ($profile['contact_phone'] ?? ''));

    $brandName = esc($brandNameRaw);
    $tagline = esc($taglineRaw);
    $description = esc($descriptionRaw);
    $ctaText = esc($ctaTextRaw);

    $primary = safeHex((string) ($profile['primary_color'] ?? ''), '#2563eb');
    $secondary = safeHex((string) ($profile['secondary_color'] ?? ''), '#0f172a');
    $accent = safeHex((string) ($profile['accent_color'] ?? ''), '#f59e0b');
    $bg = safeHex((string) ($profile['background_color'] ?? ''), '#f8fafc');
    $text = safeHex((string) ($profile['text_color'] ?? ''), '#0f172a');

    $fontPairing = (string) ($profile['font_pairing'] ?? 'modern');
    $fontFamily = match ($fontPairing) {
        'editorial' => 'Georgia, Cambria, "Times New Roman", Times, serif',
        'tech' => 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        default => 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    };

    $layoutStyle = (string) ($profile['layout_style'] ?? 'clean');
    $isBold = in_array($layoutStyle, ['bold', 'startup', 'contractor'], true);
    $isMinimal = in_array($layoutStyle, ['minimal', 'portfolio'], true);
    $isRestaurant = $layoutStyle === 'restaurant';
    $isContractor = $layoutStyle === 'contractor';
    $isStartup = $layoutStyle === 'startup';

    if ($isRestaurant && $fontPairing === 'modern') {
        $fontFamily = 'Georgia, Cambria, "Times New Roman", Times, serif';
    }
    if ($isStartup && $fontPairing === 'modern') {
        $fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    }

    $featuresRaw = (string) ($profile['features_list'] ?? '');
    $features = array_values(array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', $featuresRaw) ?: [])));
    if (empty($features)) {
        $features = ['Fast, Mobile-Ready Design', 'Tailored to Your Brand', 'Dedicated Local Support'];
    }

    $ctaHref = $contactEmail !== ''
        ? 'mailto:' . esc($contactEmail)
        : ($contactPhone !== '' ? 'tel:' . esc(preg_replace('/[^0-9+]/', '', $contactPhone) ?? '') : '#contact');

    $initial = esc(strtoupper(substr($brandNameRaw, 0, 1)));
    $year = date('Y');

    $logoHtml = $logoSrc !== ''
        ? '<img src="' . esc($logoSrc) . '" alt="' . esc($brandNameRaw) . '" class="brand-logo" />'
        : '<span class="brand-mark">' . $initial . '</span>';

    $heroMediaHtml = $heroSrc !== ''
        ? '<div class="hero-media"><img src="' . esc($heroSrc) . '" alt="' . esc($brandNameRaw) . '" /></div>'
        : '';

    $industryHtml = $industry !== ''
        ? '<span class="badge">' . esc($industry) . '</span>'
        : '';

    $audienceHtml = $targetAudience !== ''
        ? '<p class="audience">Built especially for ' . esc($targetAudience) . '.</p>'
        : '';

    $featuresHtml = '';
    foreach ($features as $feat) {
        $featuresHtml .= '<div class="feature-card">'
            . '<div class="feature-check">&#10003;</div>'
            . '<h3>' . esc($feat) . '</h3>'
            . '</div>';
    }

    $contactButtons = '';
    if ($contactEmail !== '') {
        $contactButtons .= '<a href="mailto:' . esc($contactEmail) . '" class="btn btn-primary">' . esc($contactEmail) . '</a>';
    }
    if ($contactPhone !== '') {
        $tel = preg_replace('/[^0-9+]/', '', $contactPhone) ?? '';
        $contactButtons .= '<a href="tel:' . esc($tel) . '" class="btn btn-outline">' . esc($contactPhone) . '</a>';
    }
    if ($contactButtons === '') {
        $contactButtons = '<a href="#top" class="btn btn-primary">' . $ctaText . '</a>';
    }

    $navBg = $isBold ? $secondary : ($isRestaurant ? '#fffaf0' : '#ffffff');
    $navColor = $isBold ? '#ffffff' : $text;
    $navBorder = $isBold ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.08)';
    $heroBg = match (true) {
        $isContractor => "linear-gradient(125deg, {$secondary} 0%, #1e293b 65%, {$primary} 100%)",
        $isStartup => "radial-gradient(circle at top right, {$primary}55 0%, {$secondary} 62%)",
        $isRestaurant => "linear-gradient(180deg, #fffdf8 0%, {$bg} 100%)",
        $isBold => "linear-gradient(135deg, {$secondary} 0%, {$primary} 100%)",
        default => $bg,
    };
    $heroText = $isBold ? '#ffffff' : $text;
    $heroPad = $isMinimal ? '64px 0' : '88px 0';
    $btnPrimaryBg = $isBold ? $accent : $primary;
    $heroOutlineColor = $isBold ? '#ffffff' : $primary;
    $heroOutlineBorder = $isBold ? 'rgba(255,255,255,0.45)' : $primary;
    $heroGridCols = $heroSrc !== '' ? '1.15fr 0.85fr' : '1fr';
    $heroTextAlign = $heroSrc !== '' ? 'left' : 'center';
    $heroActionsJustify = $heroSrc !== '' ? 'flex-start' : 'center';
    $heroInnerMax = $heroSrc !== '' ? 'none' : '760px';

    return <<<HTML
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{$brandName} — {$tagline}</title>
  <style>
    :root {
      --primary: {$primary};
      --secondary: {$secondary};
      --accent: {$accent};
      --bg: {$bg};
      --text: {$text};
      --font: {$fontFamily};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: var(--font);
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }
    header {
      position: sticky; top: 0; z-index: 20;
      background: {$navBg}; color: {$navColor};
      border-bottom: 1px solid {$navBorder};
      backdrop-filter: blur(8px);
    }
    .nav {
      display: flex; align-items: center; justify-content: space-between;
      min-height: 74px; gap: 16px;
    }
    .brand {
      display: flex; align-items: center; gap: 12px;
      text-decoration: none; color: inherit; font-weight: 800; font-size: 1.15rem;
    }
    .brand-logo {
      height: 40px; width: 40px; object-fit: contain;
      border-radius: 10px; background: rgba(255,255,255,0.92); padding: 3px;
    }
    .brand-mark {
      height: 38px; width: 38px; border-radius: 10px;
      background: var(--primary); color: #fff;
      display: inline-flex; align-items: center; justify-content: center; font-weight: 800;
    }
    .nav-links { display: flex; align-items: center; gap: 22px; font-size: 0.95rem; font-weight: 600; }
    .nav-links a { color: inherit; text-decoration: none; opacity: 0.85; transition: opacity 0.2s; }
    .nav-links a:hover { opacity: 1; }
    .nav-cta {
      background: var(--accent); color: #fff !important; opacity: 1 !important;
      padding: 10px 18px; border-radius: 10px; font-weight: 700;
    }
    .hero {
      background: {$heroBg}; color: {$heroText};
      padding: {$heroPad};
    }
    .hero-grid {
      display: grid; grid-template-columns: {$heroGridCols};
      gap: 48px; align-items: center;
    }
    .hero-copy { text-align: {$heroTextAlign}; max-width: {$heroInnerMax}; margin: 0 auto; }
    .badge {
      display: inline-block; font-size: 0.75rem; font-weight: 800;
      text-transform: uppercase; letter-spacing: 0.08em;
      padding: 6px 12px; border-radius: 999px; margin-bottom: 16px;
      background: {$accent}26; color: {$accent};
    }
    h1 {
      font-size: clamp(2rem, 4.5vw, 3.3rem);
      line-height: 1.12; font-weight: 800; margin-bottom: 18px;
      letter-spacing: -0.02em;
    }
    .hero-copy p.lead {
      font-size: 1.1rem; opacity: 0.88; margin-bottom: 14px;
    }
    .audience { font-size: 0.95rem; opacity: 0.72; margin-bottom: 28px; }
    .actions { display: flex; flex-wrap: wrap; gap: 14px; justify-content: {$heroActionsJustify}; margin-top: 24px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 13px 24px; border-radius: 10px; font-weight: 700;
      text-decoration: none; font-size: 0.98rem; transition: transform 0.2s, opacity 0.2s;
    }
    .btn:hover { transform: translateY(-2px); opacity: 0.95; }
    .btn-primary { background: {$btnPrimaryBg}; color: #fff; box-shadow: 0 8px 20px rgba(0,0,0,0.14); }
    .btn-hero-outline { border: 2px solid {$heroOutlineBorder}; color: {$heroOutlineColor}; }
    .btn-outline { border: 2px solid var(--primary); color: var(--primary); }
    .hero-media img {
      width: 100%; max-height: 440px; object-fit: cover;
      border-radius: 18px; box-shadow: 0 24px 48px rgba(0,0,0,0.2);
      border: 4px solid rgba(255,255,255,0.25);
    }
    .section { padding: 72px 0; background: #fff; border-top: 1px solid rgba(15,23,42,0.06); }
    .section-alt { padding: 72px 0; background: var(--bg); border-top: 1px solid rgba(15,23,42,0.06); text-align: center; }
    .section h2, .section-alt h2 {
      font-size: clamp(1.6rem, 3vw, 2.2rem); font-weight: 800; color: var(--secondary);
      text-align: center; margin-bottom: 12px;
    }
    .section-sub {
      text-align: center; max-width: 620px; margin: 0 auto 40px; opacity: 0.72;
    }
    .features-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 22px;
    }
    .feature-card {
      background: var(--bg); border: 1px solid rgba(15,23,42,0.08);
      border-radius: 16px; padding: 26px;
    }
    .feature-check {
      width: 36px; height: 36px; border-radius: 10px;
      background: var(--primary); color: #fff; font-weight: 800;
      display: inline-flex; align-items: center; justify-content: center;
      margin-bottom: 14px;
    }
    .feature-card h3 { font-size: 1.05rem; font-weight: 700; color: var(--secondary); }
    footer {
      background: var(--secondary); color: rgba(255,255,255,0.82);
      padding: 36px 0; font-size: 0.9rem;
    }
    .footer-inner {
      display: flex; flex-wrap: wrap; align-items: center;
      justify-content: space-between; gap: 16px;
    }
    .demo-banner {
      background: #0f172a; color: #e2e8f0; text-align: center;
      padding: 8px 16px; font-size: 0.78rem;
    }
    @media (max-width: 820px) {
      .hero-grid { grid-template-columns: 1fr; text-align: center; }
      .hero-copy { text-align: center; }
      .actions { justify-content: center; }
      .nav-links .hide-sm { display: none; }
    }
  </style>
</head>
<body id="top">
  <div class="demo-banner">Sandbox Demo Preview — Crafted by ChrisCam.pro</div>
  <header>
    <div class="container nav">
      <a href="#top" class="brand">{$logoHtml}<span>{$brandName}</span></a>
      <nav class="nav-links">
        <a href="#features" class="hide-sm">Highlights</a>
        <a href="#contact" class="hide-sm">Contact</a>
        <a href="{$ctaHref}" class="nav-cta">{$ctaText}</a>
      </nav>
    </div>
  </header>

  <section class="hero">
    <div class="container hero-grid">
      <div class="hero-copy">
        {$industryHtml}
        <h1>{$tagline}</h1>
        <p class="lead">{$description}</p>
        {$audienceHtml}
        <div class="actions">
          <a href="{$ctaHref}" class="btn btn-primary">{$ctaText}</a>
          <a href="#features" class="btn btn-hero-outline">Learn More</a>
        </div>
      </div>
      {$heroMediaHtml}
    </div>
  </section>

  <section id="features" class="section">
    <div class="container">
      <h2>Why Choose {$brandName}</h2>
      <p class="section-sub">Everything designed around delivering a fast, memorable experience for your customers.</p>
      <div class="features-grid">
        {$featuresHtml}
      </div>
    </div>
  </section>

  <section id="contact" class="section-alt">
    <div class="container">
      <h2>Ready to Connect?</h2>
      <p class="section-sub">Reach out to {$brandName} directly and let's get started.</p>
      <div class="actions" style="justify-content:center;">
        {$contactButtons}
      </div>
    </div>
  </section>

  <footer>
    <div class="container footer-inner">
      <span>&copy; {$year} {$brandName}. All rights reserved.</span>
      <span>Demo Preview by ChrisCam.pro</span>
    </div>
  </footer>
</body>
</html>
HTML;
}
