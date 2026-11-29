<?php
/**
 * Description: Get .png images of rules from server.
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
 * Get .png images of rules from server.
 */
function lite_web_synth_get_rules_imgs() {
	check_ajax_referer( 'LiteWebSynth', 'nonce' );

	WP_Filesystem();
	global $wp_filesystem;

	$dir_rules = plugin_dir_path( __FILE__ ) . 'img-rules';
	$filelist  = $wp_filesystem->dirlist( $dir_rules );

	if ( ! empty( $filelist ) ) {
		foreach ( $filelist as $file_path ) {
			if ( empty( $file_path['name'] ) ) {
				continue;
			}

			$image_url = plugin_dir_url( __FILE__ ) . 'img-rules/' . $file_path['name'];

			$html_output = '<img src="' . esc_url( $image_url ) . '" alt="' . esc_attr( basename( $file_path['name'] ) ) . '" width="350" style="border: 1px solid black;">|';

			echo wp_kses(
				$html_output,
				array(
					'img' => array(
						'src'   => array(),
						'alt'   => array(),
						'width' => array(),
						'style' => array(),
					),
				)
			);
		}
	}

	wp_die();
}
