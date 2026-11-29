<?php
/**
 * Description: Get names/content of soundFontsGS, soundFontsXG from server.
 *
 * @package     LiteWebSynth
 * @category    module
 * @author      Oleg Klenitsky
 * @copyright   2024 Oleg Klenitsky
 * @license     GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit();
}

/**
 * Get names of soundFontsGS from server.
 */
function lite_web_synth_get_sound_fonts_gs() {
	check_ajax_referer( 'LiteWebSynth', 'nonce' );

	WP_Filesystem();
	global $wp_filesystem;

	$dir_gs   = plugin_dir_path( __FILE__ ) . 'soundFonts/GS';
	$filelist = wp_json_encode( $wp_filesystem->dirlist( $dir_gs ) );

	wp_send_json_success( $filelist );
}

/**
 * Get names of soundFontsXG from server.
 */
function lite_web_synth_get_sound_fonts_xg() {
	check_ajax_referer( 'LiteWebSynth', 'nonce' );

	WP_Filesystem();
	global $wp_filesystem;

	$dir_xg   = plugin_dir_path( __FILE__ ) . 'soundFonts/XG';
	$filelist = wp_json_encode( $wp_filesystem->dirlist( $dir_xg ) );

	wp_send_json_success( $filelist );
}
