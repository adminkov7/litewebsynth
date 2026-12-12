=== LiteWebSynth ===
Contributors: adminkov
Tags: midi, synthesizer, audio to midi, music notation, soundfont
Requires at least: 6.2
Tested up to: 7.2
Requires PHP: 8.0
Stable tag: 2.0.0
License: GPLv2
Initiation:	Dedicated to brother Igor Klenitsky

Browser-based GM/GS/XG synthesizer, multi-track MIDI sequencer, sheet music viewer, and local AI Audio-to-MIDI converter for WordPress.

== Description ==

**LiteWebSynth** turns any WordPress page or post into a full-featured browser Digital Audio Workstation (DAW) using the Web Audio API and local, client-side AI—requiring **zero server-side audio processing**.

[Live Interactive Synthesizer](https://adminkov.bcr.by/midi/) | [User Manual](https://adminkov.bcr.by/wp-content/plugins/litewebsynth/doc/doc_en/litewebsynth_en.html) | [Developer API Reference](https://adminkov.bcr.by/doc/lws_doc/index.html)

= Key Features =

* **AI Audio-to-MIDI Converter (100% Private & Local):** Convert MP3 and WAV files into editable polyphonic MIDI tracks directly in the browser via Spotify's *Basic Pitch* and TensorFlow.js without uploading audio to external servers.
* **Built-in AI Composer:** Generate original ~3-minute MIDI compositions directly inside the workstation.
* **Multi-Track MIDI Sequencer & Editor:** Full support for Type 0 and Type 1 MIDI files, note editing, CC parameters, and timing adjustments.
* **Sheet Music Generation & Printing:** Render musical notation with support for multiple clefs and direct browser printing.
* **GM, GS & XG Sound Engine:** Real-time synthesis and local `.sf2` SoundFont bank loading.
* **Visual Sound Design & Diagnostics:** Real-time oscilloscope, AHDSR envelopes, Web Audio API node graph, and live RAM usage monitoring.
* **88-Key Virtual & USB MIDI Keyboard:** Play live using your mouse/keyboard or connect a physical hardware USB MIDI controller via the Web MIDI API.
* **Multi-Format Audio Export:** Export MIDI projects to MP3, WAV, FLAC, AAC, M4A, or WMA via API2Convert.

= Architecture & Engineering Highlights =

* **Three-Thread Audio Engine:** Splits UI rendering (Main Thread), MIDI parsing and sample loading (Web Worker), and real-time DSP synthesis (AudioWorklet) to guarantee glitch-free playback without freezing the browser interface.
* **Zero Hosting Overhead:** Runs audio synthesis, visualizers, and neural networks strictly inside the visitor's browser, leaving your server CPU and RAM completely untouched.
* **Private Browser-Side ML:** Executes bundled TensorFlow models locally with zero cloud latency, no API fees, and complete user privacy.
* **Modern PHP 8+ Integration:** Connects cleanly via the `[LiteWebSynth]` shortcode using lightweight, dependency-free backend code.

**Support & Contact:** [Support Portal](https://adminkov.bcr.by/support/) | Developer Email: `klenitskiy.oleg@mail.ru`

== Installation ==

1. Upload the `litewebsynth` folder to `/wp-content/plugins/` or install via the WordPress dashboard.
2. Activate the plugin.
3. Add the shortcode `[LiteWebSynth]` to any page or post.
4. *(Optional)* Upload shared GS/XG SoundFonts to `/wp-content/plugins/litewebsynth/soundFonts/GS/` or `/XG/`.

== Screenshots ==

1. Synthesizer GM Timbre Editor interface for fine-tuning sound parameters.
2. Synthesizer GS|XG SoundFonts Editor interface for fine-tuning sound parameters.
3. Web Audio API nodes diagram (GM mode) showing the internal audio routing and synthesis graph.
4. Web Audio API nodes diagram (GS|XG modes) showing the internal audio routing and synthesis graph.
5. Built-in multi-track Sequencer for managing and playing back MIDI files.

== External Services ==

This plugin integrates with third-party services and local libraries for audio processing and conversion.

#### 1. API2Convert
* **Purpose & Trigger:** Converts MIDI files into various audio formats when the user clicks "Export".
* **Data transmitted:** The source MIDI file and user API key sent to [API2Convert](https://www.api2convert.com).
* **Policies:** [Terms](https://www.online-convert.com/terms) | [Privacy](https://www.online-convert.com/privacy)

#### 2. TensorFlow (Local AI Processing)
* **Purpose & Data:** Converts WAV/MP3 to MIDI locally in the browser; **no data is transmitted** to external servers.
* **Resources & Licenses:** Uses bundled library (`/js/spotify/tf.min.js`, source on [GitHub](https://github.com/tensorflow/tfjs)).
* **Policies:** [Google Terms](https://developers.google.com/terms/site-policies) | [Apache 2.0 License](https://www.apache.org/licenses/LICENSE-2.0)

#### 3. Spotify Audio Intelligence Lab (Basic Pitch)
* **Purpose & Data:** Core local AI models run entirely in the browser; **no data is shared** with Spotify servers.
* **Project & License:** [Basic Pitch on GitHub](https://github.com/spotify/basic-pitch) | [Apache 2.0 License](https://www.apache.org/licenses/LICENSE-2.0)

== Changelog ==

= 1.1.0 =

* Added conversion of MIDI to audio formats (MP3, WAV, WMA, M4A, AAC, FLAC).

= 1.1.1 =

* Improved loading of test MIDI files into the synthesizer.

= 1.1.2 =

* Added local browser-based AI conversion of WAV/MP3 files to MIDI.

= 2.0.0 =

* Added Web Worker and AudioWorklet support for multi-threaded audio synthesis.

== Frequently Asked Questions ==

= Are my audio files uploaded to an external server? =

No. Audio-to-MIDI conversion runs offline inside your browser using local TensorFlow and Basic Pitch models.

= Can I use a hardware MIDI controller? =

Yes. Plug in your USB MIDI keyboard, reload the page, and pick the device from the selector above the oscilloscope.

= How do I render MIDI tracks to MP3 or WAV? =

Open the Sequencer settings, paste your API key from api2convert.com, and press the Export button.

= Is LiteWebSynth compatible with my theme or page builder? =

Yes. Place the `[LiteWebSynth]` shortcode inside Gutenberg, Elementor, Classic Editor, or any widget area without style conflicts.

= Where can I find SoundFont (.sf2) banks? =

You can load any standard GM, GS, or XG `.sf2` file from your computer, or grab pre-configured sound banks via the User Manual link above.

= What are the system requirements? =

LiteWebSynth is built for desktop and laptop browsers (Chrome, Edge, Firefox, Safari) with full Web Audio API support. Mobile devices and small touchscreens are not supported due to the workspace layout and real-time DSP synthesis load.
