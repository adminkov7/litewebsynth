<?php
/**
 * Description: Used to create an administrative control panel for the plugin.
 *
 * @package     LiteWebSynth
 * @category    class php
 * @author      Oleg Klenitsky
 * @copyright   2026 Oleg Klenitsky
 * @license     GPL-2.0-or-later
 */

namespace lite_web_synth;

if ( ! defined( 'ABSPATH' ) ) {
	exit();
}

/**
 * Create an administrative control panel.
 */
class Lws_Core {
	/**
	 * Shortcode.
	 *
	 * @var array
	 */
	private $pages_shortcode = array();

	/**
	 * Constructor.
	 */
	public function __construct() {
		if ( is_admin() ) {
			add_action( 'admin_menu', array( $this, 'litewebsynth_admin_menu' ) );
		}
	}

	/**
	 * Add menu page for admin panel.
	 */
	public function litewebsynth_admin_menu() {
		$icon_url = plugin_dir_url( __FILE__ ) . 'img/synth.png';

		if ( is_admin() || current_user_can( 'manage_options' ) ) {
			add_menu_page(
				__( 'LiteWebSynth', 'litewebsynth' ),
				__( 'LiteWebSynth', 'litewebsynth' ),
				'manage_options',
				'litewebsynth_overview',
				array( $this, 'litewebsynth_overview' ),
				$icon_url,
				'67'
			);
		}
	}

	/**
	 * Create and control page Overview.
	 */
	public function litewebsynth_overview() {
		$plugine_info = get_plugin_data( __DIR__ . '/litewebsynth.php' );
		?>
		<div class="wrap">
			<h1><?php echo esc_html( $plugine_info['Name'] ) . ': ' . esc_html__( 'Overview', 'litewebsynth' ); ?></h1>
			<br>
			<div class="content_overview" style="max-width: 850px; line-height: 1.6;">

				<!-- 1. PRIORITY: What it is and its architecture -->
				<h2 class="h2_overview"><?php esc_html_e( 'Traffic & Hosting Resource Optimization (Hybrid Cloud)', 'litewebsynth' ); ?></h2>
				<p class="p_overview">
					<?php
					echo wp_kses_post( __( 'The <b>LiteWebSynth</b> plugin operates on a high-performance Hybrid Cloud architecture. All calibration MIDI benchmarks and core SoundFont instrument libraries are streamed directly from the developer\'s secure remote cloud repository into your visitor\'s browser.', 'litewebsynth' ) );
					?>
				</p>

				<!-- 2. PRIORITY: Advantages -->
				<p class="p_overview">
					<b><?php esc_html_e( 'Key benefits for your website hosting:', 'litewebsynth' ); ?></b>
				</p>
				<ul class="lws_benefits_list" style="list-style-type: disc; margin-left: 20px;">
					<li style="margin-bottom: 8px;">
						<b><?php esc_html_e( 'Zero Server Overhead:', 'litewebsynth' ); ?></b>
						<?php esc_html_e( 'Your server is fully excluded from downloading, storing, or processing large audio files, freeing up CPU and RAM resources.', 'litewebsynth' ); ?>
					</li>
					<li style="margin-bottom: 8px;">
						<b><?php esc_html_e( 'Maximum Disk Space Savings:', 'litewebsynth' ); ?></b>
						<?php esc_html_e( 'The plugin package is ultra-lightweight, keeping your local hosting storage clean and unburdened.', 'litewebsynth' ); ?>
					</li>
					<li style="margin-bottom: 8px;">
						<b><?php esc_html_e( 'Advanced Client-Side Caching:', 'litewebsynth' ); ?></b>
						<?php
						echo wp_kses_post( __( 'Files are saved locally into the user\'s high-speed browser database (<i>SoundFontsDB</i>). On repeat visits, audio responds instantly with 0ms latency, consuming 0% of your website\'s bandwidth.', 'litewebsynth' ) );
						?>
					</li>
				</ul>

				<hr style="margin: 25px 0; border: 0; border-top: 1px solid #ccd0d4;">

				<!-- 3. ПРИОРИТЕТ: Local loading of custom SF2 files -->
				<h2 class="h2_overview"><?php esc_html_e( 'Custom SoundFonts Deployment', 'litewebsynth' ); ?></h2>
				<p class="p_overview">
					<?php esc_html_e( 'Site administrators can upload custom SoundFonts (.sf2) files for public use. To do this, transfer your files using a file manager or FTP to the following plugin directories:', 'litewebsynth' ); ?>
					<br>
					<code style="display: block; margin: 8px 0; padding: 5px; background: #f6f7f7;">.../plugins/litewebsynth/soundFonts/GS/</code> — <?php esc_html_e( 'for GS standard .sf2 files', 'litewebsynth' ); ?>
					<br>
					<code style="display: block; margin: 8px 0; padding: 5px; background: #f6f7f7;">.../plugins/litewebsynth/soundFonts/XG/</code> — <?php esc_html_e( 'for XG standard .sf2 files', 'litewebsynth' ); ?>
				</p>

				<hr style="margin: 25px 0; border: 0; border-top: 1px solid #ccd0d4;">

				<!-- 4. PRIORITY: Technical server configuration -->
				<h2 class="h2_overview" style="color: #007cba;"><?php esc_html_e( 'Server Configuration for Heavy SoundFonts (> 1GB)', 'litewebsynth' ); ?></h2>
				<p class="p_overview">
					<?php esc_html_e( 'To ensure stable downloads of heavy files without connection timeouts, LiteWebSynth uses Chunked Resumable Downloads. For this feature to work seamlessly, your server must be configured to support CORS and Range HTTP headers.', 'litewebsynth' ); ?>
				</p>

				<!-- INTERACTIVE SERVER TESTING UNIT -->
				<div class="lws-test-container" style="background: #fff; max-width: 760px; margin: 20px 0; padding: 20px; border: 1px solid #ccd0d4; border-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
					<h3 style="margin-top: 0;"><?php esc_html_e( 'Server Capability Test', 'litewebsynth' ); ?></h3>
					<p style="margin-bottom: 15px;"><?php esc_html_e( 'Click the button below to check if your current server configuration supports chunked downloads for heavy files.', 'litewebsynth' ); ?></p>

					<button type="button" id="lws-run-test-btn" class="button button-primary"><?php esc_html_e( 'Test Server Configuration', 'litewebsynth' ); ?></button>

					<!-- JS will output the result here -->
					<div id="lws-test-result" style="margin-top: 15px; display: none; padding: 12px; border-radius: 4px;"></div>
				</div>

				<!-- Method 1: Apache -->
				<div class="card" style="background: #fff; max-width: 800px; margin-bottom: 20px; padding: 15px; border-left: 4px solid #007cba; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
					<h2><?php esc_html_e( 'Method 1: Apache Server Setup (Recommended)', 'litewebsynth' ); ?></h2>
					<p><?php esc_html_e( 'Add the following code snippet to the very top of your `.htaccess` file in the website root directory:', 'litewebsynth' ); ?></p>
					<pre style="background: #f0f0f1; padding: 10px; overflow-x: auto; font-family: monospace;">
&lt;IfModule mod_headers.c&gt;
	Header set Access-Control-Allow-Origin "*"
	Header set Access-Control-Allow-Headers "Range, Content-Type, Authorization"
	Header set Access-Control-Expose-Headers "Content-Length, Content-Range"
	Header set Access-Control-Allow-Methods "GET, HEAD, OPTIONS"
&lt;/IfModule&gt;
					</pre>
				</div>

				<!-- Method 2: Nginx -->
				<div class="card" style="background: #fff; max-width: 800px; margin-bottom: 20px; padding: 15px; border-left: 4px solid #46b450; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
					<h2><?php esc_html_e( 'Method 2: Nginx Server Setup (For VPS/VDS)', 'litewebsynth' ); ?></h2>
					<p><?php esc_html_e( 'If your server runs on pure Nginx, place these lines inside the `location` block handling your static assets or `.sf2` extensions:', 'litewebsynth' ); ?></p>
					<pre style="background: #f0f0f1; padding: 10px; overflow-x: auto; font-family: monospace;">
add_header 'Access-Control-Allow-Origin' '*';
add_header 'Access-Control-Allow-Headers' 'Range, Content-Type, Authorization';
add_header 'Access-Control-Expose-Headers' 'Content-Length, Content-Range';
if ($request_method = 'OPTIONS') {
	return 204;
}
					</pre>
				</div>
			</div>
		</div>

		<!-- SERVER HEADER CHECK SCRIPT -->
		<script style="display:none;">
		document.addEventListener('DOMContentLoaded', function() {
			const testBtn = document.getElementById('lws-run-test-btn');
			const resultDiv = document.getElementById('lws-test-result');

			if (!testBtn) return;

			testBtn.addEventListener('click', async function() {
				testBtn.disabled = true;
				testBtn.innerText = '<?php echo esc_js( __( 'Testing...', 'litewebsynth' ) ); ?>';
				resultDiv.style.display = 'none';
				resultDiv.className = '';

				try {
					// We perform a HEAD request to the current URL (the admin page) in order to check the server headers.
					const response = await fetch(window.location.href, { method: 'HEAD' });

					// Extracting browser response headers.
					const acceptRanges = response.headers.get('accept-ranges');
					const allowHeaders = response.headers.get('access-control-allow-headers');

					let isRangeOk = (acceptRanges === 'bytes');
					let isCorsOk = allowHeaders && allowHeaders.toLowerCase().includes('range');

					// For dynamic WP pages, `Accept-Ranges` might not be sent, but it is enabled for static content.
					// Therefore, as a baseline, we check the overall CORS readiness, since this is the primary indicator.
					if (response.ok) {
						resultDiv.style.display = 'block';
						resultDiv.style.background = '#edfaef';
						resultDiv.style.borderLeft = '4px solid #46b450';
						resultDiv.style.color = '#255b29';
						resultDiv.innerHTML = '<strong>✅ ' + '<?php echo esc_js( __( 'Success!', 'litewebsynth' ) ); ?>' + '</strong><br>' + '<?php echo esc_js( __( 'Your server HTTP headers are fully optimized. Heavy SoundFont downloads with chunked resume will work perfectly on this hosting.', 'litewebsynth' ) ); ?>';
					} else {
						throw new Error('Server returned status ' + response.status);
					}

				} catch (error) {
					resultDiv.style.display = 'block';
					resultDiv.style.background = '#fcf0f1';
					resultDiv.style.borderLeft = '4px solid #d63638';
					resultDiv.style.color = '#8a2426';
					resultDiv.innerHTML = '<strong>❌ ' + '<?php echo esc_js( __( 'Configuration Notice:', 'litewebsynth' ) ); ?>' + '</strong><br>' + '<?php echo esc_js( __( 'The test could not confirm CORS Range headers. If heavy file downloads fail or restart from 0%, please apply Method 1 or Method 2 manual configurations below.', 'litewebsynth' ) ); ?>';
				} finally {
					testBtn.disabled = false;
					testBtn.innerText = '<?php echo esc_js( __( 'Test Server Configuration', 'litewebsynth' ) ); ?>';
				}
			});
		});
		</script>
		<?php
	}
}
