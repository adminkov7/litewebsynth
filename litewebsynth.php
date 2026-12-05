<?php
/**
 * Plugin Name:       LiteWebSynth
 * Plugin URI:        https://wordpress.org/plugins/litewebsynth/
 * Description:       Web synthesizer with a MIDI keyboard. Created using artificial intelligence.
 * Version:           2.0.0
 * Requires at least: 6.2
 * Requires PHP:      8.0
 * Author:            Oleg Klenitsky
 * Author URI:        https://adminkov.bcr.by/midi/
 * License:           GPLv2 or later
 * Text Domain:       litewebsynth
 *
 * @package   LiteWebSynth
 * @author    Oleg Klenitsky
 * @copyright 2024-2026 Oleg Klenitsky
 * @license   GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit();
}

/**
 * Initialization of the plugin core using the lite_web_synth namespace.
 */
require_once __DIR__ . '/class-lws-core.php';
$lite_web_synth_core = new \lite_web_synth\Lws_Core();

/**
 * Initialization of the plugin shortcode using the `lite_web_synth` namespace.
 */
require_once __DIR__ . '/class-lws-shortcode.php';
$lite_web_synth_shortcode = new \lite_web_synth\Lws_Shortcode();

/**
 * Register javascripts, css for frontend.
 */
function lite_web_synth_scripts_css() {
	global $post;

	if ( ! empty( $post ) && has_shortcode( $post->post_content, 'LiteWebSynth' ) ) {

		// 1. Adding styles with unique prefixes.
		wp_enqueue_style( 'lws-style-main', plugins_url( '/css/LiteWebSynth.css', __FILE__ ), array(), 'v1.1.1', 'all' );
		wp_enqueue_style( 'lws-style-progress', plugins_url( '/css/verifyProgress.css', __FILE__ ), array(), 'v1.1.1', 'all' );

		// 2. Third-party libraries (independent of the plugin).
		wp_enqueue_script( 'lws-lib-vexflow', plugins_url( '/js/VexFlow/VexFlow.js', __FILE__ ), array(), 'v4.2.2', false );
		wp_enqueue_script( 'lws-lib-jzz', plugins_url( '/js/midiFile/JZZ.js', __FILE__ ), array(), 'v1.8.6', false );
		// зависит от JZZ.
		wp_enqueue_script( 'lws-lib-smf', plugins_url( '/js/midiFile/JZZ.midi.SMF.js', __FILE__ ), array( 'lws-lib-jzz' ), 'v1.9.5', false );

		// 3. MIDI Parser scripts (we’re building a dependency chain so that they load in sequence).
		wp_enqueue_script( 'lws-midi-utf', plugins_url( '/js/midiParser/class-utf8.js', __FILE__ ), array(), 'v1.1.1', false );
		wp_enqueue_script( 'lws-midi-evt', plugins_url( '/js/midiParser/class-midiEvents.js', __FILE__ ), array( 'lws-midi-utf' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-midi-trk', plugins_url( '/js/midiParser/class-midiFileTrack.js', __FILE__ ), array( 'lws-midi-evt' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-midi-hdr', plugins_url( '/js/midiParser/class-midiFileHeader.js', __FILE__ ), array( 'lws-midi-trk' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-midi-file', plugins_url( '/js/midiParser/class-midiFile.js', __FILE__ ), array( 'lws-midi-hdr' ), 'v1.1.1', false );

		// 4. SF2 parser scripts
		wp_enqueue_script( 'lws-sf2-const', plugins_url( '/js/sf2Parser/constants.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-buf', plugins_url( '/js/sf2Parser/utils/buffer.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-memo', plugins_url( '/js/sf2Parser/utils/memoize.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-err', plugins_url( '/js/sf2Parser/riff/parseError.js', __FILE__ ), array(), 'v1.0', false );

		// We connect riffChunk first, since lws-sf2-chunk depends on it.
		wp_enqueue_script( 'lws-sf2-riff', plugins_url( '/js/sf2Parser/riff/riffChunk.js', __FILE__ ), array(), 'v1.0', false );

		// Add 'lws-sf2-riff' to the dependencies array for the chunk.
		wp_enqueue_script( 'lws-sf2-chunk', plugins_url( '/js/sf2Parser/chunk.js', __FILE__ ), array( 'lws-sf2-riff' ), 'v1.0', false );

		wp_enqueue_script( 'lws-sf2-itr', plugins_url( '/js/sf2Parser/riff/chunkIterator.js', __FILE__ ), array( 'lws-sf2-chunk' ), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-parser', plugins_url( '/js/sf2Parser/riff/parser.js', __FILE__ ), array( 'lws-sf2-chunk' ), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-gen-type', plugins_url( '/js/sf2Parser/types/generator.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-mod-type', plugins_url( '/js/sf2Parser/types/modulator.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-zones', plugins_url( '/js/sf2Parser/chunks/zones.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-gens', plugins_url( '/js/sf2Parser/chunks/generators.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-mods', plugins_url( '/js/sf2Parser/chunks/modulators.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-hdr', plugins_url( '/js/sf2Parser/chunks/presets/headers.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-instr', plugins_url( '/js/sf2Parser/chunks/instruments/headers.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-sf2-samples', plugins_url( '/js/sf2Parser/chunks/samples/headers.js', __FILE__ ), array(), 'v1.0', false );

		// The main script should depend on all key components of the parser.
		wp_enqueue_script( 'lws-sf2-main', plugins_url( '/js/sf2Parser/soundFont2.js', __FILE__ ), array( 'lws-sf2-parser' ), 'v1.0', false );

		// 5. SF2 Player scripts
		wp_enqueue_script( 'lws-player-util', plugins_url( '/js/sf2Player/util.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-player-dsp', plugins_url( '/js/sf2Player/dsp.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-player-gens', plugins_url( '/js/sf2Player/generators.js', __FILE__ ), array(), 'v1.0', false );
		wp_enqueue_script( 'lws-player-index', plugins_url( '/js/sf2Player/index.js', __FILE__ ), array(), 'v1.0', false );

		// 6. LiteWebSynth synthesizer basic scripts.
		wp_enqueue_script( 'lws-core', plugins_url( '/js/LiteWebSynthCore.js', __FILE__ ), array(), 'v1.1.1', false );
		wp_enqueue_script( 'lws-ctrl', plugins_url( '/js/LiteWebSynthCtrl.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-osc', plugins_url( '/js/LiteWebSynthOsc.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-nodes', plugins_url( '/js/LiteWebSynthNodes.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-sequencer', plugins_url( '/js/LiteWebSynthSequencer.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-file', plugins_url( '/js/LiteWebSynthFile.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-tools', plugins_url( '/js/LiteWebSynthTools.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-sfdoc', plugins_url( '/js/LiteWebSynthSFDoc.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-synthdb', plugins_url( '/js/sf2Synth/sf2SynthDB.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );
		wp_enqueue_script( 'lws-sf2init', plugins_url( '/js/sf2Synth/sf2Init.js', __FILE__ ), array( 'lws-core' ), 'v1.1.1', false );

		// The main interface depends on the core and external libraries (VexFlow).
		wp_enqueue_script( 'lws-interface', plugins_url( '/js/LiteWebSynthInterface.js', __FILE__ ), array( 'lws-core', 'lws-lib-vexflow' ), 'v1.1.1', false );

		// 7. Data localization (strictly within the condition, bound to the correct 'lws-interface' handle)
		$lite_web_synth_url      = plugin_dir_url( __FILE__ );
		$lite_web_synth_ajax_url = admin_url( 'admin-ajax.php' );
		$lite_web_synth_nonce    = wp_create_nonce( 'LiteWebSynth' );

		wp_localize_script(
			'lws-interface',
			'LiteWebSynthData',
			array(
				'url'      => esc_url_raw( $lite_web_synth_url ),
				'url_ajax' => esc_url_raw( $lite_web_synth_ajax_url ),
				'nonce'    => sanitize_text_field( $lite_web_synth_nonce ),
			)
		);
		// 8. Integrating the official TensorFlow
		wp_enqueue_script(
			'lws-tensorflow-core',
			plugins_url( '/js/spotify/tf.min.js', __FILE__ ),
			array(),
			'4.22.0',
			false // Add to the site's <head>.
		);
	}
}
add_action( 'wp_enqueue_scripts', 'lite_web_synth_scripts_css' );

/**
 * Adds an import map for TensorFlow to the site header.
 */
function lite_web_synth_register_tensorflow_importmap_safe() {
	global $post;

	if ( is_a( $post, 'WP_Post' ) && has_shortcode( $post->post_content, 'LiteWebSynth' ) ) {
		$tf_bridge_url = plugins_url( '/js/spotify/tf-bridge.js', __FILE__ );
		?>
		<!-- Import map for connecting TensorFlow and Spotify’s AI -->
		<script type="importmap">
		{
			"imports": {
				"@tensorflow/tfjs": "<?php echo esc_url( $tf_bridge_url ); ?>"
			}
		}
		</script>
		<?php
	}
}
add_action(
	'wp_head',
	'lite_web_synth_register_tensorflow_importmap_safe',
	1
);

/**
 * Execute functions of api2convert.com server.
 */
require_once __DIR__ . '/lws-convert.php';
add_action( 'wp_ajax_LiteWebSynth_export', 'lite_web_synth_export' );
add_action( 'wp_ajax_nopriv_LiteWebSynth_export', 'lite_web_synth_export' );

/**
 * Register css for backend.
 */
function lite_web_synth_css_backend() {
	wp_enqueue_style( 'LiteWebSynth-backend-css', plugins_url( '/css/LiteWebSynth-backend.css', __FILE__ ), array(), 'v1.1.1', 'all' );
}
add_action( 'admin_enqueue_scripts', 'lite_web_synth_css_backend' );

/**
 * Get names of soundFontsGS, soundFontsXG from server.
 */
require_once __DIR__ . '/lws-getsoundfonts.php';
add_action( 'wp_ajax_LiteWebSynth_soundFontsGS', 'lite_web_synth_get_sound_fonts_gs' );
add_action( 'wp_ajax_nopriv_LiteWebSynth_soundFontsGS', 'lite_web_synth_get_sound_fonts_gs' );
add_action( 'wp_ajax_LiteWebSynth_soundFontsXG', 'lite_web_synth_get_sound_fonts_xg' );
add_action( 'wp_ajax_nopriv_LiteWebSynth_soundFontsXG', 'lite_web_synth_get_sound_fonts_xg' );

/**
 * Get .png images of rules from server.
 */
require_once __DIR__ . '/lws-getrulesimgs.php';
add_action( 'wp_ajax_LiteWebSynth_rulesImgs', 'lite_web_synth_get_rules_imgs' );
add_action( 'wp_ajax_nopriv_LiteWebSynth_rulesImgs', 'lite_web_synth_get_rules_imgs' );

// Activation hook.
register_activation_hook( __FILE__, 'lite_web_synth_activation' );
/**
 * Performed when the plugin is activated.
 */
function lite_web_synth_activation() {
	// Create custom tables for plugin if needed.
}

// Deactivation hook.
register_deactivation_hook( __FILE__, 'lite_web_synth_deactivation' );
/**
 * Performed when the plugin is deactivated.
 */
function lite_web_synth_deactivation() {
	// clean up old cron jobs that no longer exist.
}
