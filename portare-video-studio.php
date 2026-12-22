<?php
/**
 * Plugin Name: Portare Video Studio
 * Description: Visual video designs from the Media Library, with reusable Brizy-compatible shortcodes.
 * Version: 0.1.1
 * Requires at least: 6.6
 * Requires PHP: 8.0
 * Author: J5 / GeekShop
 * License: MIT
 * Text Domain: portare-video-studio
 */
if (!defined('ABSPATH')) { exit; }
define('PVS_VERSION', '0.1.1');
define('PVS_FILE', __FILE__);
define('PVS_DIR', plugin_dir_path(__FILE__));
require_once PVS_DIR . 'includes/config.php';
require_once PVS_DIR . 'includes/plugin.php';
add_action('plugins_loaded', ['PVS_Plugin', 'boot']);
