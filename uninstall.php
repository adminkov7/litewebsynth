<?php
/**
 * Description: Deletes the plugin settings from the database of the website.
 *
 * @package     LiteWebSynth
 * @category    module php
 * @author      Oleg Klenitsky
 * @copyright   2024 Oleg Klenitsky
 * @license     GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit();
}
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit();
}

lite_web_synth_uninstall();

/**
 * Delete all options and tables of plugin LiteWebSynth.
 */
function lite_web_synth_uninstall() {
	global $wpdb;
	// Delete options.
}
