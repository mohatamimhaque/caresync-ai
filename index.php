<?php
declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 86400 * 7,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

require_once __DIR__ . '/backend/config/database.php';
require_once __DIR__ . '/backend/services/StateService.php';

// Dynamic protocol, domain, and base path detection (works on localhost, ProFreeHost, or any domain)
$isHttps = (
    (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') ||
    (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') ||
    ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443)
);
$scheme = $isHttps ? 'https' : 'http';
$domain = (string) ($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? 'localhost');
$basePath = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php')), '/');
if ($basePath === '/' || $basePath === '.') {
    $basePath = '';
}
$siteOrigin = $scheme . '://' . $domain;
$siteUrl    = $siteOrigin . $basePath;

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$relativePath = $requestPath;
if ($basePath !== '' && str_starts_with($relativePath, $basePath)) {
    $relativePath = substr($relativePath, strlen($basePath));
}
$routeSlug = trim($relativePath, '/');
if ($routeSlug === 'index.php') {
    $routeSlug = trim((string) ($_GET['route'] ?? ''), '/');
}

$validRoutes = ['dashboard', 'chat', 'records', 'medications', 'scanner', 'digital-twin', 'settings', 'login', 'signup'];
$authRoutes  = ['login', 'signup'];

$isAuthenticated = false;
$serverState = null;

try {
    $pdo = Database::getConnection();
    $sessionUid = !empty($_SESSION['caresync_user_id']) ? (int) $_SESSION['caresync_user_id'] : null;
    if ($sessionUid !== null) {
        $stmt = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$sessionUid]);
        if ($stmt->fetchColumn()) {
            $serverState = StateService::loadUserState($pdo, $sessionUid);
            $isAuthenticated = true;
        } else {
            unset($_SESSION['caresync_user_id']);
        }
    }
} catch (Throwable $e) {
    // Database connection failure falls back cleanly to unauthenticated shell
}

if (!$isAuthenticated) {
    $initialRoute = in_array($routeSlug, $authRoutes, true) ? $routeSlug : 'login';
} else {
    if ($routeSlug === '' || in_array($routeSlug, $authRoutes, true) || !in_array($routeSlug, $validRoutes, true)) {
        $initialRoute = 'dashboard';
    } else {
        $initialRoute = $routeSlug;
    }
}

$isAuthShell = !$isAuthenticated || in_array($initialRoute, $authRoutes, true);
$headerInitials  = $isAuthenticated && $serverState ? (string) ($serverState['profile']['initials'] ?? '') : '';
$headerShortName = $isAuthenticated && $serverState ? (string) ($serverState['profile']['shortName'] ?? '') : '';
$initialLang     = $isAuthenticated && $serverState ? (string) ($serverState['language'] ?? 'en') : 'en';
switch ($initialRoute) {
    case 'chat':         $initialPageTitle = 'AI Chat'; break;
    case 'records':      $initialPageTitle = 'Health Records'; break;
    case 'medications':  $initialPageTitle = 'Medications'; break;
    case 'scanner':      $initialPageTitle = 'Prescription Scanner'; break;
    case 'digital-twin': $initialPageTitle = 'Digital Twin'; break;
    case 'settings':     $initialPageTitle = 'Settings'; break;
    case 'signup':       $initialPageTitle = 'Sign Up'; break;
    case 'login':        $initialPageTitle = 'Sign In'; break;
    default:             $initialPageTitle = 'Dashboard'; break;
}

$bootstrapPayload = [
    'siteOrigin'      => $siteOrigin,
    'siteUrl'         => $siteUrl,
    'basePath'        => $basePath,
    'isAuthenticated' => $isAuthenticated,
    'initialRoute'    => $initialRoute,
    'state'           => $serverState,
];
?><!doctype html>
<html lang="<?= htmlspecialchars($initialLang, ENT_QUOTES, 'UTF-8') ?>" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title><?= htmlspecialchars($initialPageTitle, ENT_QUOTES, 'UTF-8') ?> | CareSync AI</title>
    <meta
      name="description"
      content="Privacy-first personal health dashboard with AI companion, medication tracking, prescription scanning, and cardiovascular scenario modeling."
    />
    <meta property="og:title" content="CareSync AI | Patient Health Dashboard" />
    <meta
      property="og:description"
      content="Privacy-first personal health dashboard with AI companion, medication tracking, prescription scanning, and cardiovascular scenario modeling."
    />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="<?= htmlspecialchars($basePath . '/assets/images/caresync-icon.png', ENT_QUOTES, 'UTF-8') ?>" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/svg+xml" href="<?= htmlspecialchars($basePath . '/assets/images/caresync-logo.svg', ENT_QUOTES, 'UTF-8') ?>" />
    <link rel="icon" type="image/png" sizes="64x64" href="<?= htmlspecialchars($basePath . '/assets/images/favicon.png', ENT_QUOTES, 'UTF-8') ?>" />
    <link rel="apple-touch-icon" sizes="180x180" href="<?= htmlspecialchars($basePath . '/assets/images/apple-touch-icon.png', ENT_QUOTES, 'UTF-8') ?>" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="<?= htmlspecialchars($basePath . '/assets/styles/main.css?v=' . @filemtime(__DIR__ . '/assets/styles/main.css'), ENT_QUOTES, 'UTF-8') ?>" />
    <script>
      window.__CARESYNC_BOOTSTRAP__ = <?= json_encode($bootstrapPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?>;
    </script>
  </head>
  <body>
    <div class="ambient-glow-layer" aria-hidden="true">
      <div class="ambient-glow-primary"></div>
      <div class="ambient-glow-accent"></div>
    </div>

    <a href="#main-content" class="skip-link">Skip to main content</a>

    <div id="app-shell" class="app-shell<?= $isAuthShell ? ' is-auth-mode' : '' ?>">
      <?php require __DIR__ . '/views/partials/sidebar.php'; ?>

      <div id="sidebar-backdrop" class="sidebar-backdrop" hidden></div>

      <!-- Main Workspace Column -->
      <div class="workspace-column">
        <?php require __DIR__ . '/views/partials/header.php'; ?>

        <div id="global-emergency-banner" class="global-emergency-banner" role="alert" hidden></div>

        <main id="main-content" class="main-content" tabindex="-1"></main>
      </div>
    </div>

    <!-- Modal Host -->
    <div id="modal-root" class="modal-backdrop" role="dialog" aria-modal="true" hidden>
      <div id="modal-panel" class="modal-panel" role="document"></div>
    </div>

    <!-- Toast & Screen-Reader Live Region -->
    <div id="toast-region" class="toast-region" aria-live="polite" aria-atomic="true"></div>
    <div id="a11y-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>

    <script type="module" src="<?= htmlspecialchars($basePath . '/assets/js/app.js?v=' . @filemtime(__DIR__ . '/assets/js/app.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  </body>
</html>
