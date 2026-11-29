<?php
/**
 * Description: Execute functions of api2convert.com server.
 * Documentation : https://www.api2convert.com/documentation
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
 * Create a Job for converting MIDI to audio.
 *
 * @param string $_master_api_key  Received from the site [https://account.api2convert.com/user/apikeys].
 * @param string $conversion_data Conversion parameters.
 */
function lite_web_synth_create_job( string $_master_api_key, string $conversion_data ) {
	$url = 'https://api.api2convert.com/v2/jobs';

	$response = wp_remote_post(
		$url,
		array(
			'timeout'     => 60,
			'redirection' => 10,
			'httpversion' => '1.1',
			'blocking'    => true,
			'headers'     => array(
				'x-oc-api-key' => $_master_api_key,
				'Content-Type' => 'application/json',
			),
			'body'        => $conversion_data,
		)
	);

	if ( is_wp_error( $response ) ) {
		return wp_json_encode( array( 'errors' => $response->get_error_message() ) );
	}

	// We return the clean body of the server response (JSON).
	return wp_remote_retrieve_body( $response );
}

/**
 * UPLOAD a local midi file.
 *
 * @param string $_master_api_key Received from the site [https://account.api2convert.com/user/apikeys].
 * @param string $server          Conversion server address.
 * @param string $job_id          Conversion task number.
 * @param string $file            A midi file to be converted to audio format.
 */
function lite_web_synth_file_upload( string $_master_api_key, string $server, string $job_id, $file ) {
	$url = $server . '/upload-file/' . $job_id;

	// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
	$file_contents = file_get_contents( $file );
	if ( false === $file_contents ) {
		return wp_json_encode( array( 'error' => 'Could not read file contents.' ) );
	}

	// We generate a unique boundary for transmitting multipart/form-data.
	$boundary = 'wp_remote_post_boundary_' . wp_rand( 1000, 9999 );

	// Constructing a proper multipart/form-data body.
	$body  = '--' . $boundary . "\r\n";
	$body .= 'Content-Disposition: form-data; name="file"; filename="' . basename( $file ) . '"' . "\r\n";
	$body .= 'Content-Type: audio/midi' . "\r\n\r\n";
	$body .= $file_contents . "\r\n";
	$body .= '--' . $boundary . '--' . "\r\n";

	$response = wp_remote_post(
		$url,
		array(
			'timeout'     => 60,
			'redirection' => 10,
			'httpversion' => '1.1',
			'blocking'    => true,
			'headers'     => array(
				'x-oc-api-key'     => $_master_api_key,
				'x-oc-upload-uuid' => wp_rand( 0, 1000 ),
				'Content-Type'     => 'multipart/form-data; boundary=' . $boundary,
			),
			'body'        => $body,
		)
	);

	if ( is_wp_error( $response ) ) {
		return wp_json_encode( array( 'error' => $response->get_error_message() ) );
	}

	return wp_remote_retrieve_body( $response );
}

/**
 * Receiving the converted file in audio format.
 *
 * @param  string $_master_api_key Received from the site [https://account.api2convert.com/user/apikeys].
 * @param  string $job_id          Conversion task number.
 */
function lite_web_synth_get_job_info( string $_master_api_key, string $job_id ) {
	$url = 'https://api.api2convert.com/v2/jobs/' . $job_id;

	$response = wp_remote_get(
		$url,
		array(
			'timeout'     => 60,
			'redirection' => 10,
			'httpversion' => '1.1',
			'blocking'    => true,
			'headers'     => array(
				'x-oc-api-key' => $_master_api_key,
			),
		)
	);

	if ( is_wp_error( $response ) ) {
		return wp_json_encode( array( 'errors' => $response->get_error_message() ) );
	}

	return wp_remote_retrieve_body( $response );
}

/**
 * The main function of converting a midi file into an audio format.
 *
 * @param string     $_master_api_key   Received from the site [https://account.api2convert.com/user/apikeys].
 * @param string     $_file_midi        Decoded binary content of the source MIDI file.
 * @param string     $_file_name        Sanitized MIDI file name.
 * @param int|string $_file_size        Size of the source MIDI file in bytes.
 * @param string     $_format_audio     Target audio format (mp3, wav, wma, m4a, aac, flac).
 * @param string     $_mode_audio       Audio channel mode (mono, stereo).
 * @param string     $_codec_audio      Audio codec identifier (wma1, wma2, aac, alac, copy).
 * @param int|string $_frequency_audio  Audio sample rate in Hz (8000 to 96000).
 * @param int|string $_resolution_audio Audio bit depth (8, 16, 24, 32).
 * @param int|string $_bitrate_audio    Audio bitrate in kbps (24 to 256).
 * @return void
 */
function lite_web_synth_convert(
	/**
	 * Parameters for converting a MIDI file to audio format.
	 */
	$_master_api_key,
	$_file_midi,
	$_file_name,
	$_file_size,
	$_format_audio,
	$_mode_audio,
	$_codec_audio,
	$_frequency_audio,
	$_resolution_audio,
	$_bitrate_audio
) {

	if ( 'mp3' === $_format_audio || 'aac' === $_format_audio ) {
		$conversion_data = sprintf(
			'{
				"conversion": [{
				    "category": "audio",
				    "target": "%s",
				    "options": {
			    		"channels": "%s",
			        "frequency": %d,
			        "audio_bitrate": %d,
			        "output_filename": "%s"
				    }
				}]
		}',
			$_format_audio,
			$_mode_audio,
			$_frequency_audio,
			$_bitrate_audio,
			$_file_name
		);
	}
	if ( 'wav' === $_format_audio || 'flac' === $_format_audio ) {
		$conversion_data = sprintf(
			'{
				"conversion": [{
				    "category": "audio",
				    "target": "%s",
				    "options": {
			    		"channels": "%s",
			        "frequency": %d,
			        "audio_bitdepth": %d,
			        "output_filename": "%s"
				    }
				}]
			}',
			$_format_audio,
			$_mode_audio,
			$_frequency_audio,
			$_resolution_audio,
			$_file_name
		);
	}

	if ( 'wma' === $_format_audio || 'm4a' === $_format_audio ) {
		$conversion_data = sprintf(
			'{
				"conversion": [{
				    "category": "audio",
				    "target": "%s",
				    "options": {
			    		"channels": "%s",
			    		"audio_codec": "%s",
			        "frequency": %d,
			        "audio_bitrate": %d,
			        "output_filename": "%s"
				    }
				}]
			}',
			$_format_audio,
			$_mode_audio,
			$_codec_audio,
			$_frequency_audio,
			$_bitrate_audio,
			$_file_name
		);
	}

	echo( '<b>STEP 2: Create Job:</b>' );

	$response_as_json  = lite_web_synth_create_job( $_master_api_key, $conversion_data );
	$response_as_array = json_decode( $response_as_json, true );

	if ( ! empty( $response_as_array['errors'] ) ) {
		wp_die( '<br>' . esc_html( 'error: ' . ( is_array( $response_as_array['errors'] ) ? implode( ', ', $response_as_array['errors'] ) : $response_as_array['errors'] ) ) );
	}

	if ( isset( $response_as_array['created_at'] ) ) {
		echo '<br>' . esc_html( 'time: ' . $response_as_array['created_at'] );
	} else {
		wp_die( '<br>no response' );
	}

	$job_id = '';
	if ( isset( $response_as_array['id'] ) ) {
		$job_id = $response_as_array['id'];
		echo '<br>' . esc_html( 'jobId: ' . $job_id );
	} else {
		wp_die( '<br>jobId not defined' );
	}

	$upload_server = '';
	if ( isset( $response_as_array['server'] ) ) {
		$upload_server = $response_as_array['server'];
		echo '<br>' . esc_html( 'upload server: ' . $upload_server );
	} else {
		wp_die( '<br>uploadServer not defined' );
	}

	echo ( '<br><b>STEP 3: Create audio file:</b>' );

	if ( $_format_audio ) {
		echo '<br>' . esc_html( 'format: ' . $_format_audio );
	}
	if ( $_mode_audio ) {
		echo '<br>' . esc_html( 'mode: ' . $_mode_audio );
	}
	if ( $_codec_audio ) {
		echo '<br>' . esc_html( 'codec: ' . $_codec_audio );
	}
	if ( $_frequency_audio ) {
		echo '<br>' . esc_html( 'frequency: ' . $_frequency_audio . ' Hz' );
	}
	if ( $_resolution_audio ) {
		echo '<br>' . esc_html( 'resolution: ' . $_resolution_audio . ' Bit' );
	}
	if ( $_bitrate_audio ) {
		echo '<br>' . esc_html( 'bitrate: ' . $_bitrate_audio . ' kb/sec' );
	}

	$path = plugin_dir_path( __FILE__ );
	$dir  = $path . 'tmp/';
	$file = $dir . $_file_name;

	$response_as_json = lite_web_synth_file_upload(
		$_master_api_key,
		$upload_server,
		$job_id,
		$file
	);

	$response_as_array = json_decode( $response_as_json, true );

	if ( isset( $response_as_array['error'] ) && '' !== $response_as_array['error'] ) {
		wp_die( esc_html( '<br>error: ' . $response_as_array['error'] ) );
	}

	if ( isset( $response_as_array['completed'] ) && true === $response_as_array['completed'] ) {
		echo '<br>' . esc_html( 'status: completed' );
	}

	echo ( '<br><b>STEP 4: Response from Job:</b>' );

	if ( $_file_size > 1 && $_file_size < 10000 ) {
		sleep( 5 );
	}
	if ( $_file_size > 10000 && $_file_size < 50000 ) {
		sleep( 10 );
	}
	if ( $_file_size > 50000 && $_file_size < 100000 ) {
		sleep( 15 );
	}
	if ( $_file_size > 100000 && $_file_size < 120000 ) {
		sleep( 25 );
	}
	if ( $_file_size > 120000 && $_file_size < 150000 ) {
		sleep( 40 );
	}

	$job_status = true;
	while ( $job_status ) {
		$response_as_json = lite_web_synth_get_job_info(
			$_master_api_key,
			$job_id
		);

		$response_as_array = json_decode( $response_as_json, true );
		$cur_job_status    = $response_as_array['status']['code'];

		if ( 'processing' === $cur_job_status ) {
			$job_status = true;
		}
		if ( 'completed' === $cur_job_status ) {
			$job_status = false;
		}
		if ( 'failed' === $cur_job_status ) {
			$job_status = false;
		}

		sleep( 20 );
	}

	$response_as_json = lite_web_synth_get_job_info(
		$_master_api_key,
		$job_id
	);

	$response_as_array = json_decode( $response_as_json, true );
	echo '<br>' . esc_html( 'time:' . $response_as_array['modified_at'] );
	echo '<br>' . esc_html( 'status: ' . $response_as_array['status']['code'] );

	$download = ( isset( $response_as_array['output'][0] ) ) ? $response_as_array['output'][0]['uri'] : '';

	$allowed_html = array(
		'a'  => array(
			'class'    => true,
			'href'     => true,
			'title'    => true,
			'download' => true,
		),
		'br' => array(),
	);

	if ( '' !== $download ) {
		$pure_name = pathinfo( $_file_name, PATHINFO_FILENAME );

		$final_filename = $pure_name . '.' . $_format_audio;

		echo wp_kses(
			'<br><a class="download" href="' . esc_url( $download ) . '" download="' . esc_attr( $final_filename ) . '">download file</a>',
			$allowed_html
		);
	}
}
/**
 * Validate masterAPIkey.
 *
 * @param string $master_api_key Received from the site https://api2convert.com.
 * @return string
 */
function lite_web_synth_validate_master_api_key( $master_api_key ) {
	return trim( stripslashes( $master_api_key ) );
}

/**
 * Validate midi fileName for convert.
 *
 * @param  string $file_name Source midi file for conversion.
 * @return string
 */
function lite_web_synth_validate_file_name( $file_name ) {
	$file_name = sanitize_file_name( $file_name );
	$extension = strtolower( pathinfo( $file_name, PATHINFO_EXTENSION ) );

	if ( 'mid' === $extension || 'midi' === $extension ) {
		return $file_name;
	} else {
		wp_die( esc_html( 'file extension is incorrect: ' . $extension ) );
	}
}

/**
 * Validate midi fileSize for convert.
 *
 * @param  mixed $file_size File size.
 * @return mixed
 */
function lite_web_synth_validate_file_size( $file_size ) {
	return $file_size;
}

/**
 * Validate midi file for convert.
 *
 * @param  string $file_midi Content of midi file.
 * @return string
 */
function lite_web_synth_validate_file_midi( $file_midi ) {
	$base64_data = sanitize_text_field( $file_midi );
	$content     = base64_decode( $base64_data );

	$header = substr( $content, 0, 4 );

	if ( 'MThd' === $header ) {
		return $content;
	} else {
		wp_die( 'Missing MThd header' );
	}
}

/**
 * Validate audio format of convert.
 *
 * @param  string $format_audio Conversion parameter.
 * @return string
 */
function lite_web_synth_validate_format_audio( $format_audio ) {
	$arr_format = array( 'mp3', 'wav', 'wma', 'm4a', 'aac', 'flac' );
	if ( in_array( $format_audio, $arr_format, true ) ) {
		return $format_audio;
	} else {
		wp_die( esc_html( 'failed format: ' . $format_audio ) );
	}
}

/**
 * Validate audio mode of convert.
 *
 * @param string $mode_audio Conversion parameter.
 * @return string
 */
function lite_web_synth_validate_mode_audio( $mode_audio ) {
	$arr_mode = array( 'mono', 'stereo' );
	if ( in_array( $mode_audio, $arr_mode, true ) ) {
		return $mode_audio;
	} else {
		wp_die( esc_html( 'failed mode: ' . $mode_audio ) );
	}
}

/**
 * Validate audio codec of convert.
 *
 * @param string $codec_audio Conversion parameter.
 * @return string|void
 */
function lite_web_synth_validate_codec_audio( $codec_audio ) {
	$arr_codec = array( 'wma1', 'wma2', 'aac', 'alac', 'copy' );
	if ( in_array( $codec_audio, $arr_codec, true ) ) {
		return $codec_audio;
	} elseif ( '' !== $codec_audio ) {
		wp_die( esc_html( 'failed codec: ' . $codec_audio ) );
	}
}

/**
 * Validate audio frequency of convert.
 *
 * @param  string $frequency_audio Conversion parameter.
 * @return string
 */
function lite_web_synth_validate_frequency_audio( $frequency_audio ) {
	$arr_frequency = array( '8000', '16000', '24000', '32000', '48000', '96000' );
	if ( in_array( $frequency_audio, $arr_frequency, true ) ) {
		return $frequency_audio;
	} else {
		wp_die( esc_html( 'failed frequency: ' . $frequency_audio ) );
	}
}

/**
 * Validate audio resolution of convert.
 *
 * @param  string $resolution_audio Conversion parameter.
 * @return string|void
 */
function lite_web_synth_validate_resolution_audio( $resolution_audio ) {
	$arr_resolution = array( '8', '16', '24', '32' );
	if ( in_array( $resolution_audio, $arr_resolution, true ) ) {
		return $resolution_audio;
	} elseif ( '' !== $resolution_audio ) {
		wp_die( esc_html( 'failed resolution: ' . $resolution_audio ) );
	}
}

/**
 * Validate audio bitrate of convert.
 *
 * @param string $bitrate_audio Conversion parameter.
 * @return string|void
 */
function lite_web_synth_validate_bitrate_audio( $bitrate_audio ) {
	$arr_bitrate = array( '24', '48', '96', '128', '192', '256' );
	if ( in_array( $bitrate_audio, $arr_bitrate, true ) ) {
		return $bitrate_audio;
	} elseif ( '' !== $bitrate_audio ) {
		wp_die( esc_html( 'failed bitrate: ' . $bitrate_audio ) );
	}
}

/**
 * Execute functions of api2convert.com server.
 *
 * NOTE FOR WORDPRESS.ORG REVIEWERS:
 * This function is intended to be used on the front-end by any site visitor
 * (including non-logged-in users). Users provide their own Master API Key
 * to convert their MIDI files. Therefore, strict current_user_can() checks
 * are intentionally omitted here to allow public front-end functionality.
 */
function lite_web_synth_export() {
	if ( ! check_ajax_referer( 'LiteWebSynth', 'nonce', false ) ) {
		wp_send_json_error( 'Invalid security token', 403 );
	}

	$master_api_key = isset( $_POST['master_api_key'] ) ? sanitize_text_field( wp_unslash( $_POST['master_api_key'] ) ) : '';
	$file_id        = isset( $_POST['file_id'] ) ? absint( $_POST['file_id'] ) : 0;

	$master_api_key = isset( $_POST['master_api_key'] ) ? sanitize_text_field( wp_unslash( $_POST['master_api_key'] ) ) : '';
	$file_id        = isset( $_POST['file_id'] ) ? absint( $_POST['file_id'] ) : 0;
	$format         = isset( $_POST['format'] ) ? sanitize_key( $_POST['format'] ) : 'mp3';

	if ( ! isset( $_POST['nonce'] ) ) {
		wp_die( 'LiteWebSynth: nonce missing.', 'Security Error', array( 'response' => 403 ) );
	}

	$_lite_web_synth_nonce = sanitize_text_field( wp_unslash( $_POST['nonce'] ) );

	if ( ! wp_verify_nonce( $_lite_web_synth_nonce, 'LiteWebSynth' ) ) {
		wp_die( 'Security check failed!', 'Security Error', array( 'response' => 403 ) );
	}

	$_master_api_key = '';
	if ( array_key_exists( 'masterAPIkey', $_POST ) ) {
		$_master_api_key = filter_input( INPUT_POST, 'masterAPIkey', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_master_api_key' ) );
	}

	$_file_name = '';
	if ( array_key_exists( 'fileName', $_POST ) ) {
		$_file_name = filter_input( INPUT_POST, 'fileName', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_file_name' ) );
	}

	$_file_size = '';
	if ( array_key_exists( 'fileSize', $_POST ) ) {
		$_file_size = filter_input( INPUT_POST, 'fileSize', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_file_size' ) );
	}

	$_file_midi = '';
	if ( array_key_exists( 'fileMidi', $_POST ) ) {
		$_file_midi = filter_input( INPUT_POST, 'fileMidi', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_file_midi' ) );
	}

	$_format_audio = '';
	if ( array_key_exists( 'formatAudio', $_POST ) ) {
		$_format_audio = filter_input( INPUT_POST, 'formatAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_format_audio' ) );
	}

	$_mode_audio = '';
	if ( array_key_exists( 'modeAudio', $_POST ) ) {
		$_mode_audio = filter_input( INPUT_POST, 'modeAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_mode_audio' ) );
	}

	$_codec_audio = '';
	if ( array_key_exists( 'codecAudio', $_POST ) ) {
		$_codec_audio = filter_input( INPUT_POST, 'codecAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_codec_audio' ) );
	}

	$_frequency_audio = '';
	if ( array_key_exists( 'frequencyAudio', $_POST ) ) {
		$_frequency_audio = filter_input( INPUT_POST, 'frequencyAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_frequency_audio' ) );
	}

	$_resolution_audio = '';
	if ( array_key_exists( 'resolutionAudio', $_POST ) ) {
		$_resolution_audio = filter_input( INPUT_POST, 'resolutionAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_resolution_audio' ) );
	}

	$_bitrate_audio = '';
	if ( array_key_exists( 'bitrateAudio', $_POST ) ) {
		$_bitrate_audio = filter_input( INPUT_POST, 'bitrateAudio', FILTER_CALLBACK, array( 'options' => 'lite_web_synth_validate_bitrate_audio' ) );
	}

	WP_Filesystem();
	global $wp_filesystem;

	$path = plugin_dir_path( __FILE__ );
	$dir  = $path . 'tmp/';

	$file_name = $dir . $_file_name;
	$wp_filesystem->put_contents( $file_name, $_file_midi, FS_CHMOD_FILE );

	lite_web_synth_convert(
		$_master_api_key,
		$_file_midi,
		$_file_name,
		$_file_size,
		$_format_audio,
		$_mode_audio,
		$_codec_audio,
		$_frequency_audio,
		$_resolution_audio,
		$_bitrate_audio
	);

	$wp_filesystem->delete( $file_name );

	wp_die();
}
