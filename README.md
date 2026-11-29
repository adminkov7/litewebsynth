# LiteWebSynth

![WordPress Plugin Version](https://img.shields.io/badge/Version-1.1.2-blue)
![PHP Version](https://img.shields.io/badge/PHP-8.0%2B-777BB4)
![License](https://img.shields.io/badge/License-GPLv2-green)
![Client-Side AI](https://img.shields.io/badge/AI-TensorFlow.js%20%2F%20Basic%20Pitch-orange)
![WordPress Plugin Version](https://shields.io)
![PHP Version](https://shields.io)
![License](https://shields.io)
![Client-Side AI](https://shields.io)
![GitHub All Releases](https://shields.io)

**LiteWebSynth** turns any WordPress page or post into a full-featured browser Digital Audio Workstation (DAW) using the **Web Audio API** and local, client-side AI—requiring **zero server-side audio processing**.

🎹 **[Live Interactive Synthesizer](https://adminkov.bcr.by/midi/)** | 📖 **[User Manual](https://adminkov.bcr.by/wp-content/plugins/litewebsynth/doc/doc_en/litewebsynth_en.html)** | ⚙️ **[Developer API Reference](https://adminkov.bcr.by/doc/lws_doc/index.html)** | 📦 **[WordPress.org Plugin Page](https://wordpress.org/plugins/litewebsynth/)**

---

## Key Features

* **AI Audio-to-MIDI Converter (100% Private & Local):** Convert MP3 and WAV files into editable polyphonic MIDI tracks directly in the browser via Spotify's *Basic Pitch* and TensorFlow.js without uploading audio to external servers.
* **Built-in AI Composer:** Generate original ~3-minute MIDI compositions directly inside the workstation.
* **Multi-Track MIDI Sequencer & Editor:** Full support for Type 0 and Type 1 MIDI files, note editing, CC parameters, and timing adjustments.
* **Sheet Music Generation & Printing:** Render musical notation with support for multiple clefs and direct browser printing.
* **GM, GS & XG Sound Engine:** Real-time synthesis and local `.sf2` SoundFont bank loading.
* **Visual Sound Design & Diagnostics:** Real-time oscilloscope, AHDSR envelopes, Web Audio API node graph, and live RAM usage monitoring.
* **88-Key Virtual & USB MIDI Keyboard:** Play live using your mouse/keyboard or connect a physical hardware USB MIDI controller via the Web MIDI API.
* **Multi-Format Audio Export:** Export MIDI projects to MP3, WAV, FLAC, AAC, M4A, or WMA via API2Convert.

---

## Architecture & Engineering Highlights

* **Zero-Server-Load Execution:** All DSP synthesis, FFT visualizations, and neural network inference run 100% in the visitor's browser—ensuring your WordPress hosting resources remain untouched even under high traffic.
* **Privacy-First Client-Side ML:** Bundled local TensorFlow.js execution eliminates third-party cloud latency, subscription fees, and user data privacy concerns.
* **Clean PHP 8+ Backend (`lite_web_synth`):** Lightweight, modular WordPress integration (`[LiteWebSynth]` shortcode) built without bloated external server dependencies.

---

## Quick Start

1. Download from [WordPress.org](https://wordpress.org/plugins/litewebsynth/) or clone this repository into your `/wp-content/plugins/litewebsynth/` directory.
2. Activate the plugin through the **Plugins** menu in WordPress.
3. Embed the shortcode `[LiteWebSynth]` into any page or post.

## Support & Author

* **Author:** Oleg Klenitsky ([https://adminkov.bcr.by](https://adminkov.bcr.by))
* **Support Portal:** [https://adminkov.bcr.by/support](https://adminkov.bcr.by/support/)
* **Contact:** `klenitskiy.oleg@mail.ru`
