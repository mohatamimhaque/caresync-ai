<?php
declare(strict_types=1);
/** @var string $headerInitials */
/** @var string $headerShortName */
/** @var string $initialPageTitle */
?>
        <header id="app-header" class="app-header">
          <div class="header-left">
            <button
              type="button"
              id="mobile-menu-btn"
              class="icon-btn mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded="false"
            ></button>
            <div class="header-context">
              <h1 id="header-page-title" class="header-page-title"><?= htmlspecialchars($initialPageTitle, ENT_QUOTES, 'UTF-8') ?></h1>
            </div>
          </div>

          <div class="header-actions">
            <button
              type="button"
              id="theme-toggle-btn"
              class="header-action-btn"
              aria-label="Toggle color theme"
              title="Toggle light/dark theme"
            >
              <span class="material-symbols-outlined" id="theme-toggle-icon" aria-hidden="true">light_mode</span>
            </button>

            <div class="lang-switch" role="group" aria-label="Language selector">
              <button type="button" class="lang-btn is-active" data-lang="en">EN</button>
              <button type="button" class="lang-btn" data-lang="bn">বাংলা</button>
            </div>

            <div class="header-popover-anchor">
              <button
                type="button"
                id="notifications-btn"
                class="header-action-btn"
                aria-label="Notifications"
                aria-expanded="false"
                aria-controls="notifications-popover"
              >
                <span id="notifications-icon"></span>
                <span id="notifications-count" class="notif-count" hidden>0</span>
              </button>
              <div
                id="notifications-popover"
                class="popover-panel"
                role="region"
                aria-label="Notifications list"
                hidden
              ></div>
            </div>

            <div class="header-popover-anchor">
              <button
                type="button"
                id="profile-btn"
                class="profile-trigger"
                aria-label="Patient profile menu"
                aria-expanded="false"
                aria-controls="profile-popover"
              >
                <span id="profile-avatar" class="profile-avatar"><?= htmlspecialchars($headerInitials, ENT_QUOTES, 'UTF-8') ?></span>
                <span id="profile-name-short" class="profile-name-short"><?= htmlspecialchars($headerShortName, ENT_QUOTES, 'UTF-8') ?></span>
              </button>
              <div
                id="profile-popover"
                class="popover-panel popover-panel-sm"
                role="menu"
                aria-label="Profile actions"
                hidden
              ></div>
            </div>
          </div>
        </header>
