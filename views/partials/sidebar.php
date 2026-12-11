<?php
declare(strict_types=1);
/** @var string $basePath */
?>
      <!-- Desktop / Tablet Sidebar & Mobile Drawer -->
      <aside id="app-sidebar" class="sidebar" aria-label="Primary navigation">
        <div class="sidebar-top">
          <a href="<?= htmlspecialchars($basePath . '/dashboard', ENT_QUOTES, 'UTF-8') ?>" class="brand-lockup" data-route="dashboard" aria-label="CareSync AI Home">
            <span class="brand-logo-box">
              <img
                src="<?= htmlspecialchars($basePath . '/assets/images/caresync-logo.svg', ENT_QUOTES, 'UTF-8') ?>"
                alt="CareSync AI logo"
                class="brand-logo-img"
                width="24"
                height="24"
              />
            </span>
            <span class="brand-wordmark">CareSync AI</span>
          </a>
          <button
            type="button"
            id="sidebar-collapse-btn"
            class="icon-btn sidebar-toggle-desktop"
            aria-label="Collapse sidebar"
            aria-expanded="true"
          ></button>
          <button
            type="button"
            id="sidebar-close-mobile"
            class="icon-btn sidebar-close-mobile"
            aria-label="Close navigation menu"
          ></button>
        </div>

        <nav id="sidebar-nav" class="sidebar-nav" aria-label="Main pages"></nav>

        <div class="sidebar-footer">
          <div class="sidebar-privacy-note" id="sidebar-privacy-note">
            <span class="sidebar-privacy-title" data-i18n="nav.privacyHeading">Privacy-first mode</span>
            <span class="sidebar-privacy-sub" data-i18n="nav.privacySub">Identifiers redacted before AI queries</span>
          </div>
        </div>
      </aside>
