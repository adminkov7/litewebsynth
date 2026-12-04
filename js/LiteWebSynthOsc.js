/**
 * WebAudio CRT Oscillograph, Envelope Visualizer, and RAM Monitor for LiteWebSynth.
 *
 * Renders real-time audio waveforms (`sw0`), GM and GS/XG AHDSR volume envelopes,
 * SoundFont2 modulator transfer curves, zoomable PCM sample waveforms (`sw1`–`sw4`),
 * and V8 JavaScript heap memory usage (`sw5`) onto an HTML5 Canvas.
 *
 * @package    LiteWebSynth
 * @subpackage Oscillograph
 * @author     Oleg Klenitsky <https://bcr.by>
 * @copyright  2024 Oleg Klenitsky
 * @license    GPL-2.0-or-later
 * @since      1.0.0
 */

"use strict";

/**
 * Encapsulated state and configuration container for the oscillograph module.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {HTMLCanvasElement|null}        canvas           Target oscillograph canvas element.
 * @property {CanvasRenderingContext2D|null} ctx              2D rendering context.
 * @property {Object|null}                   synth            Reference to the synthesizer core instance.
 * @property {HTMLElement|null}              timbreEditor     Reference to the GM Timbre Editor table.
 * @property {boolean}                       isPowerOn        Power state flag (true = active, false = off).
 * @property {string}                        currentMode      Active display mode ('sw0' through 'sw5').
 * @property {number|null}                   animationFrameId Active `requestAnimationFrame` ID.
 * @property {string}                        drawCurve        GS/XG sub-mode ('gen', 'mod', or 'smpl').
 * @property {number}                        scaleX           Horizontal timebase / zoom step (0 to 7).
 * @property {number}                        scaleY           Vertical amplitude sensitivity step (-4 to 4).
 * @property {number}                        sampleScrollX    Horizontal scroll offset in PCM samples.
 * @property {boolean}                       isDraggingSample True while dragging to pan a zoomed sample.
 * @property {number}                        lastMouseX       Last recorded pointer X coordinate during drag.
 * @property {Object}                        ram              RAM monitor history, peak, and GC detector state.
 */
const OscConfig = {
  canvas: null,
  ctx: null,
  synth: null,
  timbreEditor: null,

  isPowerOn: false,
  currentMode: 'sw0',
  animationFrameId: null,

  drawCurve: 'gen',  // gen|mod|smpl

  // New sensitivity settings for sliders
  scaleX: 3,  // Default is medium scale (fftSize = 1024)
  scaleY: 0,  // Default initial vertical sensitivity (1:1)

  // New options for sample navigation
  sampleScrollX: 0,         // Current playback offset (in PCM samples)
  isDraggingSample: false,  // Mouse-hold flag for scrolling
  lastMouseX: 0,            // Last X-coordinate of the mouse for delta calculation

  ram: {
    history: [], maxLength: 180, maxPeak: 0, lastUsed: 0, delta: 0,
    updateTimer: 0, lastDisplayed: 0, freezeUntil: 0, lastText: " 0.0Mb", lastColor: "#CACACA"
  }
};

/**
 * Resets oscillograph zoom/amplitude sliders, clears RAM monitor history, and
 * restores the default AnalyserNode FFT size when loading new MIDI files or switching standards.
 *
 * @since 1.0.0
 * @return {void}
 */
function resetOscillographState() {
  // 1. Reset the sliders to their default state, just as they were upon initial load
  OscConfig.scaleX = 3; // Reset to fftSize = 1024
  OscConfig.scaleY = 0; // Amplitude reset to 1:1

  // Synchronizing the physical position of sliders in HTML
  const sliderX = document.getElementById('scaleX');
  const sliderY = document.getElementById('scaleY');
  if (sliderX) sliderX.value = 3;
  if (sliderY) sliderY.value = 0;

  // 2. Completely clear the history and spikes in the RAM monitor (sw5)
  OscConfig.ram.history = [];
  OscConfig.ram.maxPeak = 0;
  OscConfig.ram.lastUsed = 0;
  OscConfig.ram.delta = 0;
  OscConfig.ram.updateTimer = 0;
  OscConfig.ram.lastDisplayed = 0;
  OscConfig.ram.freezeUntil = 0;
  OscConfig.ram.lastText = " 0.0Mb";
  OscConfig.ram.lastColor = "#CACACA";

  // 3. If the device is on and operating in live sound mode, we force an update of `fftSize` in the kernel.
  if (OscConfig.isPowerOn && OscConfig.currentMode === 'sw0') {
    const synth = OscConfig.synth;
    const analyzer = synth && synth.getAnalyzerMain ? synth.getAnalyzerMain() : null;
    if (analyzer) {
      analyzer.fftSize = 1024; // Restoring the base buffer size
    }
  } else if (!OscConfig.isPowerOn) {
    // If the device was turned off, we simply redraw a clean, gray "off" grid.
    gridOscillograph(false);
  }
}

/**
 * Initializes the oscillograph canvas context, binds power toggle and sample
 * pan/drag mouse events, and draws the initial powered-off CRT grid.
 *
 * @since 1.0.0
 *
 * @param {HTMLCanvasElement} canvasElement  Target canvas element (`#canvas_osc`).
 * @param {Object}            synthInstance  Active synthesizer core instance.
 * @param {HTMLElement}       editorInstance GM Timbre Editor table element.
 * @return {void}
 */
function initLiteWebSynthOsc(canvasElement, synthInstance, editorInstance) {
  OscConfig.canvas = canvasElement;
  OscConfig.ctx = canvasElement.getContext("2d");
  OscConfig.synth = synthInstance;
  OscConfig.timbreEditor = editorInstance;

  // 1. Setting status: the device is initially switched off
  OscConfig.isPowerOn = false;

  // 2. GUARANTEED START: Render the screen in its off state (gray grid, 'off' mode)
  gridOscillograph(false);

  // Disable the context menu on the canvas so that the right mouse button functions as a scroll control.
  canvasElement.oncontextmenu = function(e) { e.preventDefault(); };

  canvasElement.addEventListener('mousedown', function(e) {
    // Enable scrolling ONLY in sample mode and only if the device is ON
    if (OscConfig.isPowerOn && OscConfig.currentMode !== 'sw0' && OscConfig.currentMode !== 'sw5' && OscConfig.drawCurve === 'smpl') {
      // Scroll either by using the right mouse button (button === 2) or by using the left mouse button while holding down the Shift key.
      if (e.button === 2 || e.shiftKey) {
        OscConfig.isDraggingSample = true;
        OscConfig.lastMouseX = e.clientX;
        canvasElement.style.cursor = 'grabbing'; // Change the cursor to a hand
        e.preventDefault();
      }
    }
  });

  window.addEventListener('mousemove', function(e) {
    if (OscConfig.isDraggingSample) {
      const deltaX = e.clientX - OscConfig.lastMouseX;
      OscConfig.lastMouseX = e.clientX;

      // We need to know how many samples there are per pixel at the current zoom level.
      // We will calculate this value in drawaSmplesGSXG and either store it or compute it here.
      // The higher the scaleX value, the slower (and thus more precise) the scrolling should be.
      const speedMultiplier = Math.max(1, 10 - OscConfig.scaleX) * 50;

      // Shift the viewing window (moving the mouse to the right causes the sample to move to the left; in other words, we subtract the delta)
      OscConfig.sampleScrollX -= deltaX * speedMultiplier;

      // Lower bound (do not go below zero)
      if (OscConfig.sampleScrollX < 0) OscConfig.sampleScrollX = 0;

      // Requesting a frame redraw
      const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10);
      drawaSmplesGSXG(lineNumber);
    }
  });

  window.addEventListener('mouseup', function(e) {
    if (OscConfig.isDraggingSample) {
      OscConfig.isDraggingSample = false;
      canvasElement.style.cursor = 'pointer'; // Restoring the standard cursor
    }
  });

  // 3. An interactive toggle right on the canvas screen
  canvasElement.onclick = function() {
    if (OscConfig.isPowerOn) {
      // Click on the screen while it’s on -> TURN IT OFF
      OscConfig.isPowerOn = false;

      // We stop the animation to avoid putting a load on the processor.
      if (OscConfig.animationFrameId) {
        cancelAnimationFrame(OscConfig.animationFrameId);
        OscConfig.animationFrameId = null;
      }

      // Redraw the screen in the off state (false)
      gridOscillograph(false);
    } else {
      // Tap on the off screen -> TURN ON
      OscConfig.isPowerOn = true;

      // Restarting the previously saved animation mode
      restartOscLoop();
    }
  };

}

/**
 * Handles mode switch clicks (`sw0`–`sw5` or `p_sw0`–`p_sw5`), synchronizes all
 * `<webaudio-switch>` controls in `#btns_osc`, and restarts the render loop.
 *
 * @since 1.0.0
 *
 * @param {string} mode Switch or label element ID (e.g., 'sw0' or 'p_sw1').
 * @return {void}
 */
function p_swX_click(mode) {
  // 1. Standardize the incoming ID (for example, if "sw1" is received from a switch or text input)
  const targetMode = mode.startsWith('p_') ? mode.replace('p_', '') : mode;

  // 2. We set the current mode in the oscilloscope configuration.
  OscConfig.currentMode = targetMode;

  // 3. Synchronize the visual state of ALL `webaudio-switch` elements within the `#btns_osc` block.
  const switches = document.querySelectorAll('#btns_osc webaudio-switch');
  switches.forEach(sw => {
    if (sw.id === targetMode) {
      // Flip the appropriate switch (set it to 1, if it isn’t already in that position)
      if (sw.value != 1) sw.value = 1;
    } else {
      // Forcefully turn off and reset all other switches in the group
      if (sw.value != 0) sw.value = 0;
    }
  });
  // 4. Restarting the canvas rendering loop
  restartOscLoop();
}

/**
 * Cancels any pending animation frame and safely restarts the main oscillograph render loop.
 *
 * @since 1.0.0
 * @return {void}
 */
function restartOscLoop() {
  if (OscConfig.animationFrameId) {
    cancelAnimationFrame(OscConfig.animationFrameId);
    OscConfig.animationFrameId = null;
  }
  drawLoop();
}

/**
 * Main rendering dispatcher that draws the CRT background grid and routes rendering
 * to the live waveform, GM/GS/XG envelope/modulator/sample plots, or RAM monitor.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawLoop() {
  if (!OscConfig.ctx) return;

  // 1. Clear the canvas and draw the background grid
  gridOscillograph(true);

  // Determining the current MIDI standard (default: GM)
  const currentMidiStandard = typeof standMidi !== 'undefined' ? standMidi : 'GM';

  // 3. Logic branching based on functions
  switch (OscConfig.currentMode) {
    case 'sw0':
      // Rendering live sound
      drawLiveAudioWave();
      // Restarting the animation
      OscConfig.animationFrameId = requestAnimationFrame(drawLoop);
      break;

    case 'sw1':
    case 'sw2':
    case 'sw3':
    case 'sw4':
      // Calculate the line/button number (from 1 to 4)
      const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10);

      // SoundFont modes: rendering via a new, isolated function, using an HTML table4)
      if (currentMidiStandard === 'GS' || currentMidiStandard === 'XG') {
        switch(OscConfig.drawCurve){
          case 'gen':
            drawAHDSRCurveGSXG(lineNumber);
            break;
          case 'mod':
            drawModulatorsGSXG(lineNumber);
            break;
          case 'smpl':
            drawaSmplesGSXG(lineNumber);
            break;
        }
      } else {
        drawAHDSRCurveGM(lineNumber);
      }
      break;

    case 'sw5':
      // V8 Memory Monitor Function
      drawRamToOscilloscope();
      // Restarting the animation
      OscConfig.animationFrameId = requestAnimationFrame(drawLoop);
      break;
  }
}

/**
 * Parses volume envelope generator values (`delayVolEnv` through `releaseVolEnv`)
 * from all rows of the GS/XG SoundFont Editor HTML table.
 *
 * @since 1.0.0
 * @return {Array<Object>} Array of raw generator parameter objects per instrument layer.
 */
function parseTableToSFArray() {
  const table = document.getElementById('soundEditorGSXG');
  if (!table) return [];

  const tbody = table.querySelector('tbody');
  if (!tbody) return [];

  const rows = tbody.querySelectorAll('tr');
  const sfArray = [];

  rows.forEach((row) => {
    // For each row, we assemble an object of generators.
    // We adapt the names of data-gen attributes or input classes to real ones (for example: .input-attack or data-gen="attackVolEnv")
    // Universal search for inputs by their ID/name/attribute within the current row:
    const getVal = (genName) => {
      // We are looking for an input whose name, id, or class matches the name of the SoundFont generator.
      const input = row.querySelector(`input[name="${genName}"], input[id*="${genName}"], input.${genName}`);
      if (input) return input.value;

      // If this is not an input, but rather just a text cell with an attribute (for example, <td data-gen="attackVolEnv">)
      const cell = row.querySelector(`[data-gen="${genName}"]`);
      return cell ? cell.textContent.trim() : undefined;
    };

    const layerGenData = {
      delayVolEnv:   getVal('delayVolEnv'),
      attackVolEnv:  getVal('attackVolEnv'),
      holdVolEnv:    getVal('holdVolEnv'),
      decayVolEnv:   getVal('decayVolEnv'),
      sustainVolEnv: getVal('sustainVolEnv'),
      releaseVolEnv: getVal('releaseVolEnv')
    };

    sfArray.push(layerGenData);
  });

  return sfArray; // Returns an array [{delayVolEnv: "0", attackVolEnv: "-12000", ...}, {...}]
}

/**
 * Renders the radial CRT phosphor background gradient and 15px coordinate grid.
 *
 * @since 1.0.0
 *
 * @param {boolean} mode True for powered-on teal display, false for powered-off dark grey display.
 * @return {void}
 */
function gridOscillograph(mode) {
  const ctx = OscConfig.ctx;
  const canvas = OscConfig.canvas;
  if (!ctx || !canvas) return;

  // Resetting global text settings to defaults (protection against RAM monitor)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Creating a radial glow gradient for a CRT tube
  const gradient = ctx.createRadialGradient(90, 90, 40, 90, 90, 120);

  if (true === mode) {
    // Palette of the device when switched on (turquoise ambient)
    gradient.addColorStop("0", "#3E9495");
    gradient.addColorStop(".9", "#17494A");
    gradient.addColorStop("1", "#5D5D55");

    // Triggering the 'fadein' CSS animation to enable it
    canvas.setAttribute("style", "animation:fadein 1s linear 1 normal forwards; position: absolute; top:42px; left:27px; cursor:pointer;");
  } else {
    // Palette for a switched-off, unpowered device (Deep gray)
    gradient.addColorStop(".9", "#393935");
    gradient.addColorStop("1", "#5D5D55");

    // Static, non-animated style for the off state
    canvas.setAttribute("style", "position: absolute; top:42px; left:27px; cursor:pointer;");
  }

  // Fill the canvas with a background gradient
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Drawing a grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#5D5D55";
  ctx.beginPath();

  // Central X-axis
  ctx.moveTo(0, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height / 2);

  // Horizontal lines (extending up and down from the center)
  for (let i = canvas.height / 2; i < canvas.height; i = i + 15) {
    ctx.moveTo(0, i); ctx.lineTo(canvas.width, i);
  }
  for (let i = canvas.height / 2; i > 0; i = i - 15) {
    ctx.moveTo(0, i); ctx.lineTo(canvas.width, i);
  }

  // Vertical lines (to the left and right of the center)
  for (let i = canvas.width / 2; i < canvas.width; i = i + 15) {
    ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height);
  }
  for (let i = canvas.width / 2; i > 0; i = i - 15) {
    ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height);
  }

  ctx.stroke();
}

/**
 * Renders the real-time time-domain audio waveform (`sw0` mode) from the synthesizer's
 * main AnalyserNode, skipping trace drawing during absolute silence.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawLiveAudioWave() {
  const ctx = OscConfig.ctx;
  const synth = OscConfig.synth;
  if (!synth) return;

  const analyzer = synth.getAnalyzerMain ? synth.getAnalyzerMain() : null;
  if (!analyzer) return;

  // Safe horizontally scalable array
  const fftSizes = new Array(4096, 2048, 1024, 512, 256, 128, 64, 32);

  // Applying horizontal scaling
  analyzer.fftSize = fftSizes[OscConfig.scaleX] || 1024;

  const bufferLength = analyzer.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  analyzer.getByteTimeDomainData(dataArray);

  // 1. SILENCE DETECTOR: Checking for an active signal in the buffer
  let isAbsoluteSilence = true;
  for (let i = 0; i < bufferLength; i++) {
    // If at least one sample has deviated from the central axis (128)
    // if it exceeds the minimum noise threshold (for example, 1), then a signal is present
    if (Math.abs(dataArray[i] - 128) > 1) {
      isAbsoluteSilence = false;
      break; // Signal detected, exiting check mode
    }
  }

  // If there is complete silence on the air, simply exit the function,
  // without drawing a horizontal line across the center of the canvas
  if (isAbsoluteSilence) {
    return;
  }

  // 2. RAY RENDERING (triggers only if sound is present)
  const amplitudeScales = {
    "-4": 0.15, "-3": 0.3, "-2": 0.5, "-1": 0.75,
     "0": 1.0,
     "1": 1.5,   "2": 2.0,  "3": 3.0,  "4": 4.0
  };

  const currentAmpMultiplier = amplitudeScales[OscConfig.scaleY] || 1.0;

  ctx.strokeStyle = 'white';
  ctx.lineWidth = 1;
  ctx.beginPath();

  const sliceWidth = 180 / bufferLength;
  let x = 0;

  for (let i = 0; i < bufferLength; i++) {
    const signal = (dataArray[i] - 128) / 128.0;
    const amplifiedSignal = signal * currentAmpMultiplier;
    const y = 90 + (amplifiedSignal * 90);
    const clampedY = Math.max(0, Math.min(180, y));

    if (i === 0) {
      ctx.moveTo(x, clampedY);
    } else {
      ctx.lineTo(x, clampedY);
    }
    x += sliceWidth;
  }

  ctx.stroke();
}

/**
 * Converts a numeric MIDI note pitch (0–127) into scientific pitch notation (e.g., 'C4').
 *
 * @since 1.0.0
 *
 * @param {number} midiNumber MIDI note number.
 * @return {string} Formatted note name and octave, or '—' if invalid.
 */
function midiNoteToName(midiNumber) {
  if (midiNumber === undefined || midiNumber === null || isNaN(midiNumber)) return '—';
  const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const octave = Math.floor(midiNumber / 12) - 1;
  const noteIndex = midiNumber % 12;
  return `${notes[noteIndex]}${octave}`;
}

/**
 * Renders a zoomable, pannable peak-to-peak PCM waveform for the selected SoundFont
 * zone (`sw1`–`sw4` in `smpl` mode), complete with loop start/end markers and zoom HUD.
 *
 * @since 1.0.0
 * @async
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {Promise<void>}
 */
async function drawaSmplesGSXG(lineNumber) {
  let dataNote = soundFont.getKeyData(curBank, curProg, curNote);
  if (!dataNote) return;

  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');

  if (!table) return;

  // Get the beam colors based on the line number
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 2. Parsing data from a table row
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber ranges from 1 to 4, so the row index is equal to lineNumber - 1
  const row = rows[lineNumber - 1];
  if (!row) return;

    const width = OscConfig.canvas.width;
    const height = OscConfig.canvas.height;
    const midY = height / 2;

    // 2. Safely extract the sample object from the received dataNote data
    const sampleObj = await dataNote.sample;

    if (!sampleObj || typeof sampleObj.getAudioData !== 'function') {
      console.warn("No audio data found for the selected zone");
      // Let’s draw a placeholder so the canvas doesn’t remain empty.
      ctx.fillStyle = '#333';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No audio data', width / 2, height / 2);
      return;
    }

    // We obtain the PCM data for the selected sample
    const pcmData = await sampleObj.getAudioData();
    if (!pcmData || pcmData.length === 0) {
        ctx.clearRect(0, 0, width, height);
        gridOscillograph(true);
        return;
    }

    const totalSamples = pcmData.length;

    // === 1. MATHEMATICS OF X-AXIS SCALING (ZOOM AND SCROLL) ===
    // scaleX ranges from 0 (the entire sample) to 7 (maximum zoom — 512 samples)
    const baseViewPercent = 0.1; // диапазон: 0.01 - 0.5
    let visibleSamplesCount = Math.floor(totalSamples * baseViewPercent);

    if (OscConfig.scaleX > 0) {
        const minWindow = 512; // Minimum window at maximum zoom (in samples)
        const steps = 7;

        // Exponential zoom from our extended base up to a maximum of 512 counts
        const factor = Math.pow(minWindow / (totalSamples * baseViewPercent), OscConfig.scaleX / steps);
        visibleSamplesCount = Math.max(minWindow, Math.floor(totalSamples * baseViewPercent * factor));
    }

    // Calculating the step: how many PCM samples correspond to 1 pixel of the canvas
    const samplesPerPixel = visibleSamplesCount / width;

    // We constrain the scroll (sampleScrollX) so that the screen doesn't move beyond the boundaries of the sample.
    OscConfig.sampleScrollX = Math.max(0, Math.min(OscConfig.sampleScrollX, totalSamples - visibleSamplesCount));
    const startIndex = Math.floor(OscConfig.sampleScrollX);

    // === 2. MATHEMATICS OF Y-SCALING (AMPLITUDE) ===
    // We use the amplitudeScales array. If scaleY is out of range, we take 1.0.
    const amplitudeScales = { "-4": 0.15, "-3": 0.3, "-2": 0.5, "-1": 0.75, "0": 1.0, "1": 1.5, "2": 2.0, "3": 3.0, "4": 4.0 };
    const currentAmpMultiplier = amplitudeScales[OscConfig.scaleY] || 1.0;

    // We determine the divisor based on the data bit depth (for Float32Array, the divisor is 1)
    const amplitudeDivider = (pcmData instanceof Float32Array) ? 1 : 128;

    // Redraw the background grid (the turquoise screen) before plotting the graphs.
    ctx.clearRect(0, 0, width, height);
    gridOscillograph(true);
    // === 3. Peak-to-Peak Waveform Rendering Algorithm ===
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(0, 240, 255, 0.15)';
    ctx.lineWidth = 1;

    // Arrays for storing the upper and lower wave contours
    const topPoints = [];
    const bottomPoints = [];

    for (let x = 0; x < width; x++) {
        const startIdx = startIndex + Math.floor(x * samplesPerPixel);
        const endIdx = startIndex + Math.floor((x + 1) * samplesPerPixel);

        let min = 32767;
        let max = -32768;
        let hasData = false;

        for (let i = startIdx; i < endIdx; i++) {
            if (i >= totalSamples) break;
            const val = pcmData[i];
            if (val < min) min = val;
            if (val > max) max = val;
            hasData = true;
        }

        if (!hasData) {
            min = 0;
            max = 0;
        }

        // If we stretch the chart, we switch to a point-based rendering of the period
        if (samplesPerPixel < 3.0) {
          const sampleIdx = startIndex + Math.floor(x * samplesPerPixel);
          if (sampleIdx < totalSamples) {
            const exactVal = pcmData[sampleIdx];
            min = exactVal;
            max = exactVal;
          }
        }

        const normMin = (min / 32768) * currentAmpMultiplier;
        const normMax = (max / 32768) * currentAmpMultiplier;

        // The maximum moves upward (we subtract), the minimum moves downward (we add)
        const minY = midY - (normMax * midY);
        const maxY = midY - (normMin * midY);

        topPoints.push({ x: x, y: minY });
        bottomPoints.push({ x: x, y: maxY });
    }

    if (topPoints.length > 0) {
      // Let’s start drawing the top outline from left to right.
      ctx.moveTo(topPoints[0].x, topPoints[0].y);
      for (let x = 1; x < topPoints.length; x++) {
        ctx.lineTo(topPoints[x].x, topPoints[x].y);
      }

      // Move to the lower contour and trace it from right to left to close the shape.
      for (let x = bottomPoints.length - 1; x >= 0; x--) {
        ctx.lineTo(bottomPoints[x].x, bottomPoints[x].y);
      }

      ctx.closePath();
      ctx.fill();   // Creates a voluminous wave-like silhouette
      ctx.stroke(); // Draws a clear turquoise line
    }

    // Connect the upper contour linearly from left to right.
    ctx.moveTo(topPoints[0].x, topPoints[0].y);
    for (let x = 1; x < width; x++) {
      ctx.lineTo(topPoints[x].x, topPoints[x].y);
    }

    // Connect the bottom outline from right to left, closing the shape.
    for (let x = width - 1; x >= 0; x--) {
      ctx.lineTo(bottomPoints[x].x, bottomPoints[x].y);
    }

    ctx.closePath();
    ctx.fill();   // Fill the body of the wave with a semi-transparent color (this eliminates the "dotted" effect)
    ctx.stroke(); // Draw a clear outer contour line.

    // === 4. RENDERING OF LOOP START/END MARKERS ===
    const getSmplVal = (smplName) => {
      const input = row.querySelector(`input[name="${smplName}"], input[id*="${smplName}"], input.${smplName}`);
      return input ? input.value : undefined;
    };

    // We retrieve the values and explicitly convert them to numbers to ensure accurate calculations.
    const startLoop = parseInt(getSmplVal('startLoop'), 10);
    const endLoop = parseInt(getSmplVal('endLoop'), 10);

    const drawLoopMarker = (sampleIdx, label) => {
      // If the value could not be parsed into a number, we do not draw the marker.
      if (isNaN(sampleIdx)) return;

      // We convert the sample index into an X-coordinate on the screen, accounting for scroll and zoom.
      const x = Math.floor((sampleIdx - startIndex) / samplesPerPixel);

      // We draw the marker only if it falls within the 180px visible area of the screen.
      if (x >= 0 && x <= width) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 68, 68, 0.85)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]); // Dashed line, so as not to overlap the wave
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.setLineDash([]); // Reset the dotted line

        // Marker label on top
        ctx.font = '9px sans-serif';
        ctx.fillStyle = 'rgba(255, 68, 68, 0.9)';
        ctx.textAlign = (x > width - 35) ? 'right' : 'left'; // Text offset at the edge
        ctx.fillText(label, (x > width - 35) ? x - 4 : x + 4, 12);
      }
    };

    drawLoopMarker(startLoop, 'L-Start');
    drawLoopMarker(endLoop, 'L-End');

    // === 5. INDICATOR RENDERING [ ZOOM / POSITION ] WITH A YELLOW MARKER ===
    ctx.font = 'normal 11px sans-serif';
    ctx.textBaseline = 'middle';

    // Calculating current scale and position values
    const currentCenterSample = startIndex + (visibleSamplesCount / 2);
    const positionPercent = Math.min(100, Math.max(0, ((currentCenterSample / totalSamples) * 100))).toFixed(0) + '%';
    const zoomX = (totalSamples / visibleSamplesCount).toFixed(1) + 'x';

    const textPart1 = `Zoom: `;
    const textPart2 = `  |  Pos: `;

    ctx.textAlign = 'left';
    // We determine the total length of the string for precise centering.
    const totalWidth = ctx.measureText(textPart1).width +
                       ctx.measureText(zoomX).width +
                       ctx.measureText(textPart2).width +
                       ctx.measureText(positionPercent).width;

    let startX = (width - totalWidth) / 2;
    const targetY = 165; // Vertical position in the lower zone of the 180x180 canvas

    // We print in segments, alternating colors.
    ctx.fillStyle = '#CACACA';
    ctx.fillText(textPart1, startX, targetY);
    startX += ctx.measureText(textPart1).width;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(zoomX, startX, targetY);
    startX += ctx.measureText(zoomX).width;

    ctx.fillStyle = '#CACACA';
    ctx.fillText(textPart2, startX, targetY);
    startX += ctx.measureText(textPart2).width;

    ctx.fillStyle = '#FFEB3B';
    ctx.fillText(positionPercent, startX, targetY);
}

/**
 * Animates the real-time transfer curve and lagged input/output crosshair for a
 * SoundFont2 modulator (`sw1`–`sw4` in `mod` mode) based on curve type, polarity, and direction.
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {void}
 */
function drawModulatorsGSXG(lineNumber){
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');

  if (!table) return;

  // Get the beam colors based on the line number
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 2. Parsing data from a table row
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber ranges from 1 to 4, so the row index is equal to lineNumber - 1
  const row = rows[lineNumber - 1];
  if (!row) return;

  // A helper for reading input values from a string
  const getModVal = (modName) => {
    const input = row.querySelector(`input[id*="${modName}"][id*="${OscConfig.modSrc}"]`);
    if("type" === modName || "index" === modName){
      return input ? input.value : undefined;
    }else{
      return input ? input.checked : undefined;
    }
  };

  // We convert raw data into physical seconds and a level value for rendering.
  let type      = getModVal('type');
  let index     = getModVal('index');
  let polarity  = getModVal('polarity');
  let direction = getModVal('direction');
  let palette   = getModVal('palette');

  let inputSlider = document.getElementById('mod-input-source');
  let inputVal = document.getElementById('span-source-val');

  let amountSlider = document.getElementById('mod-input-amount');
  let amountVal = document.getElementById('span-amount-val');

  let lagSlider = document.getElementById('mod-input-lag');
  let lagVal = document.getElementById('span-lag-val');

  let outputVal = document.getElementById('span-output-val');

  // Checking interface readiness
  if(!inputSlider){
    informPanelEditor.style.color = '#FF6B6B';
    informPanelEditor.innerHTML = "Select any prm of Modelators fiield";
    return;
  }

  let currentTargetX = parseInt(inputSlider.value) / 127;
  let animatedX = currentTargetX;
  let lastTime = performance.now();

  function draw() {
    let w = OscConfig.canvas.width;
    let h = OscConfig.canvas.height;
    let midY = h / 2;

    gridOscillograph(true);

    // if (!inputSlider) return;
    let sliderValue = parseInt(inputSlider.value);

    // if (!amountSlider) return;
    let amountPct = parseInt(amountSlider.value);

    // if (!lagSlider) return;
    let lagMs = parseInt(lagSlider.value);

    let now = performance.now();
    let deltaTime = now - lastTime;
    lastTime = now;

    let percent = Math.round((sliderValue / 127) * 100);
    inputVal.textContent = sliderValue + ' (' + percent + '%)';
    amountVal.textContent = (amountPct >= 0 ? '+' : '') + amountPct + '%';
    lagVal.textContent = lagMs + ' мс';

    // SF2 transformation calculation function
    function getCurveY(xVal) {
      let xNorm = xVal;
      if (direction) xNorm = 1 - xNorm;

      let yNorm = xNorm;
      if (type === '1') yNorm = Math.pow(xNorm, 2);                     //Concave
      if (type === '2') yNorm = Math.sin(xNorm * Math.PI / 2);          //Convex
      if (type === '3') yNorm = (1 - Math.cos(xNorm * Math.PI)) / 2;    //Switch

      if (true === polarity) {
        yNorm = yNorm * 2 - 1;
      }

      return yNorm * (amountPct / 100);
    }

    // 2. Plotting the signal curve
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();

    for (let i = 0; i <= w; i++) {
      let x = i / w;
      let y = getCurveY(x);
      let canvasY = midY - (y * midY);

      if (i === 0) ctx.moveTo(i, canvasY);
      else ctx.lineTo(i, canvasY);
    }
    ctx.stroke();

    // 3. Lag Generator
    let targetX = (sliderValue === 64) ? 0.5 : sliderValue / 127;

    if (lagMs === 0) {
      animatedX = targetX;
    } else {
      let factor = deltaTime / lagMs;
      if (factor > 1) factor = 1;
      animatedX += (targetX - animatedX) * factor;
    }

    let finalY = getCurveY(animatedX);

    if (polarity && Math.abs(finalY) < 0.001) {
      finalY = 0;
    }

    if (outputVal) {
      outputVal.textContent = finalY.toFixed(2);
    }

    const canvasPtX = animatedX * w;
    const canvasPtY = midY - (finalY * midY);

    // 4. Drawing crosshair lines
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'white';
    ctx.setLineDash([4, 4]);

    ctx.beginPath();
    ctx.moveTo(canvasPtX, canvasPtY);
    ctx.lineTo(canvasPtX, midY);

    ctx.moveTo(canvasPtX, canvasPtY);
    ctx.lineTo(polarity ? w / 2 : 0, canvasPtY);
    ctx.stroke();

    ctx.setLineDash([]);

    // 5. Indicator dot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(canvasPtX, canvasPtY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Let’s check: if the mode or tab has changed, we stop the animation stream.
    if (OscConfig.currentMode === ('sw' + lineNumber) && OscConfig.drawCurve === 'mod') {
      requestAnimationFrame(draw);
    }
  }
  draw();
}

/**
 * Draws the linear AHDSR (Attack, Hold, Decay, Sustain, Release) volume envelope
 * curve and numeric parameter readout for a GM oscillator row (`sw1`–`sw4`).
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Oscillator row index (1 to 4).
 * @return {void}
 */
function drawAHDSRCurveGM(lineNumber) {
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundeditorGM');

  if (!table) return;

  // Get the beam colors based on the line number
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 1. DRAWING OF COORDINATE AXES
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "white";

  // X-axis (Time)
  ctx.moveTo(15, 90); ctx.lineTo(180, 90);
  ctx.lineTo(170, 88); ctx.lineTo(170, 92); ctx.lineTo(180, 90);
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 10px sans-serif";
  ctx.fillText("sec", 160, 100);

  // Y-axis (Level)
  ctx.moveTo(15, 90); ctx.lineTo(15, 15);
  ctx.lineTo(15, 5);  ctx.lineTo(13, 15); ctx.lineTo(17, 15); ctx.lineTo(15, 5);
  ctx.fillText("dB", 1, 10);
  ctx.stroke();

  // 2. PARSING DATA FROM A DOM TABLE ROW (#soundeditorGM)
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber ranges from 1 to 4, so the row index in the tbody is equal to lineNumber - 1
  const row = rows[lineNumber];
  if (!row) return;

  // A helper for accurately reading input values from the current <tr> row
  // Searches for an input based on its name, id, or class attribute (a, h, d, s, r)
  const getVal = (paramName) => {
    const input = row.querySelector(`input[name="${paramName}"], input[id*="${paramName}"], input.${paramName}`);
    return input ? parseFloat(input.value) : 0;
  };

  // Extracting raw values directly from HTML inputs in a row
  const aVal = getVal('a') || 0; // Attack time in seconds
  const hVal = getVal('h') || 0; // Hold time in seconds
  const dVal = getVal('d') || 0; // Decay time in seconds
  const sVal = getVal('s') || 0; // Sustain level (0.0 - 1.0)
  const rVal = getVal('r') || 0; // Decay time in seconds

  // 3. MATHEMATICAL CALCULATION OF ACTUAL POINTS
  const timeScale = 50;
  const startX = 15; // Origin on the X-axis

  // Calculating the exact X coordinates for each stage
  const attackX  = startX + (aVal * timeScale);
  const holdX    = attackX + (hVal * timeScale);
  const decayX   = holdX + (dVal * timeScale);
  const sustainX = decayX + 30; // Fixed length for the sustain shelf (30px) for clarity
  const releaseX = sustainX + (rVal * timeScale);

  // We constrain the graph to the right edge of the canvas (175px) so that the lines don’t extend beyond the arrow.
  const clampX = (x) => Math.min(175, x);

  // Calculating the Y-coordinate for the Sustain level (operating range from 15px to 90px = 75px in height)
  const sustainY = 90 - (Math.max(0, Math.min(1, sVal)) * 75);

  // 4. RENDERING OF AN ACTUAL AHDSR CURVE (Classic linear, as used in GM)
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;

  ctx.moveTo(startX, 90);                   // 1. Start from zero (15, 90)
  ctx.lineTo(clampX(attackX), 15);          // 2. Attack Peak (volume 100% = Y 15)
  ctx.lineTo(clampX(holdX), 15);            // 3. End of Hold
  ctx.lineTo(clampX(decayX), sustainY);     // 4. Decay to the sustain level
  ctx.lineTo(clampX(sustainX), sustainY);   // 5. Sustain
  ctx.lineTo(clampX(releaseX), 90);         // 6. Complete decay to zero (Release)
  ctx.stroke();

  // 5. Text block code for GM and GS/XG)
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 12px sans-serif";

  ctx.fillText("Attack :", 15, 118);  ctx.fillText(aVal.toFixed(2) + " s", 75, 118);
  ctx.fillText("Hold :", 15, 131);    ctx.fillText(hVal.toFixed(2) + " s", 75, 131);
  ctx.fillText("Decay :", 15, 143);   ctx.fillText(dVal.toFixed(2) + " s", 75, 143);
  ctx.fillText("Sustain :", 15, 156); ctx.fillText(sVal.toFixed(2), 75, 156);
  ctx.fillText("Release :", 15, 169); ctx.fillText(rVal.toFixed(2) + " s", 75, 169);
}

/**
 * Converts SoundFont2 timecents and centibels into physical seconds and decibels,
 * then plots the logarithmic AHDSR envelope curve for a GS/XG layer (`sw1`–`sw4`).
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {void}
 */
function drawAHDSRCurveGSXG(lineNumber) {
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');
  if (!table) return;

  // Get the beam colors based on the line number
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";
  ctx.textAlign = 'left';

  // 1. DRAWING OF COORDINATE AXES
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "white";
  // X-axis (Time)
  ctx.moveTo(15, 90); ctx.lineTo(180, 90); ctx.lineTo(170, 88); ctx.lineTo(170, 92); ctx.lineTo(180, 90);
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 10px sans-serif";
  ctx.fillText("sec", 160, 100);
  // Y-axis (Level)
  ctx.moveTo(15, 90); ctx.lineTo(15, 15); ctx.lineTo(15, 5); ctx.lineTo(13, 15); ctx.lineTo(17, 15); ctx.lineTo(15, 5);
  ctx.fillText("dB", 1, 10);
  ctx.stroke();

  // 2. Parsing data from a table row
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');
  const row = rows[lineNumber - 1];
  if (!row) return;

  // A helper for reading input values from a string
  const getGenVal = (genName) => {
    const input = row.querySelector(`input[name="${genName}"], input[id*="${genName}"], input.${genName}`);
    return input ? input.value : undefined;
  };

  // SoundFont converters (timecents -> seconds, centidibels -> linear)
  const tcToSec = (val, defCents) => {
    if (val === undefined || val === null || val === "") return Math.pow(2, defCents / 1200);
    let cents = parseFloat(val);
    if (isNaN(cents)) cents = defCents;
    if (cents <= -32768) return 0.0;
    return Math.pow(2, cents / 1200);
  };

  const cbToGain = (val, defCb) => {
    if (val === undefined || val === null || val === "") val = defCb;
    let cb = parseFloat(val);
    if (isNaN(cb)) cb = defCb;
    if (cb <= 0) return 1.0;
    const db = cb / 10;
    if (db >= 100) return 0.0;
    return Math.pow(10, -db / 20);
  };

  // We convert raw data into physical seconds and a level for rendering.
  const dlyVal = tcToSec(getGenVal('delayVolEnv'), -12000);
  const aVal = tcToSec(getGenVal('attackVolEnv'), -12000);
  const hVal = tcToSec(getGenVal('holdVolEnv'), -12000);
  const dVal = tcToSec(getGenVal('decayVolEnv'), -12000);
  const sVal = cbToGain(getGenVal('sustainVolEnv'), 0);
  const rVal = tcToSec(getGenVal('releaseVolEnv'), -12000);

  // 3. MATHEMATICAL CALCULATION OF ACTUAL POINTS
  const timeScale = 50;
  const startX = 15; // Calculating X coordinates, taking dlyVal into account
  const delayX = startX + (dlyVal * timeScale);
  const attackX = delayX + (aVal * timeScale);
  const holdX = attackX + (hVal * timeScale);
  const decayX = holdX + (dVal * timeScale);
  const sustainX = decayX + 30; // Sustain shelf length (30px)
  const releaseX = sustainX + (rVal * timeScale);

  const clampX = (x) => Math.min(175, x);

  // The calculation of Y is now in logarithmic decibels (0 cB = Y:15, 1000 cB = Y:90)
  const rawSustainCb = parseFloat(getGenVal('sustainVolEnv'));
  const sustainCb = isNaN(rawSustainCb) ? 0 : Math.max(0, Math.min(1000, rawSustainCb));
  const sustainY = 15 + ((sustainCb / 1000) * 75);

  // 4. PLOTTING THE AHDSR CURVE (The decay is linear on a decibel scale)
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.moveTo(startX, 90);

  if (dlyVal > 0) ctx.lineTo(clampX(delayX), 90);
  ctx.lineTo(clampX(attackX), 15);
  ctx.lineTo(clampX(holdX), 15);

  // In the dB scale, SoundFont attenuation is a straight line, not a Bézier curve.
  ctx.lineTo(clampX(decayX), sustainY);
  ctx.lineTo(clampX(sustainX), sustainY);
  ctx.lineTo(clampX(releaseX), 90);
  ctx.stroke();

  // 5. Text block code for GM and GS/XG
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 12px sans-serif";
  ctx.fillText("Attack :", 15, 118);
  ctx.fillText(aVal.toFixed(2) + " s", 75, 118);
  ctx.fillText("Hold :", 15, 131);
  ctx.fillText(hVal.toFixed(2) + " s", 75, 131);
  ctx.fillText("Decay :", 15, 143);
  ctx.fillText(dVal.toFixed(2) + " s", 75, 143);
  ctx.fillText("Sustain :", 15, 156);
  // We output the value in decibels (e.g., -96.0 dB) to match the graph.
  ctx.fillText("-" + (sustainCb / 10).toFixed(1) + " dB", 75, 156);
  ctx.fillText("Release :", 15, 169);
  ctx.fillText(rVal.toFixed(2) + " s", 75, 169);
}

/**
 * Plots real-time JavaScript heap memory consumption (`performance.memory`), peak
 * usage line, and Garbage Collector (GC) memory reclamation events (`sw5` mode).
 *
 * @since 1.0.0
 * @return {void}
 */
function drawRamToOscilloscope() {
  const ctx = OscConfig.ctx;
  const rState = OscConfig.ram;

  const memory = (window.performance && window.performance.memory) ? window.performance.memory : null;

  // If the browser does not support the Memory API (for example, Firefox or iOS Safari)
  if (!memory) {
    ctx.font = 'normal 12px sans-serif';
    ctx.fillStyle = '#ff5555';
    ctx.textAlign = 'center';
    ctx.fillText("RAM Monitor unsupported", 90, 85);
    ctx.fillText("in this browser", 90, 105);

    drawRamSeparator(ctx);
    return;
  }

  // Convert bytes to megabytes
  const usedMB = memory.usedJSHeapSize / 1024 / 1024;
  const limitMB = memory.jsHeapSizeLimit / 1024 / 1024;

  // We calculate the change (delta) in memory between frames.
  if (rState.lastUsed > 0) {
    rState.delta = usedMB - rState.lastUsed;
  }
  rState.lastUsed = usedMB;

  // We are recording the peak value
  if (usedMB > rState.maxPeak) {
    rState.maxPeak = usedMB;
  }

  // Marking a milestone in history
  rState.history.push(usedMB);
  if (rState.history.length > rState.maxLength) {
    rState.history.shift();
  }

  // Scaling Y to fit the canvas workspace (top 10 cells = 150px)
  const getY = (mbValue) => {
    const y = 150 - (mbValue / limitMB) * 150;
    return Math.max(0, Math.min(150, y));
  };

  // 1. Rendering the grid scale (1 cell = 10% of the V8 heap limit)
  const mbPerCell = (limitMB / 10).toFixed(0);
  ctx.font = 'normal 10px sans-serif';
  ctx.fillStyle = '#CACACA';
  ctx.textAlign = 'left';
  ctx.fillText(`1[#] ≈ ${mbPerCell} Mb`, 55, 13);

  // 2. Memory peak value line (red dashed line spanning the full width)
  if (rState.maxPeak > 0) {
    const peakY = getY(rState.maxPeak);
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, peakY);
    ctx.lineTo(180, peakY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Plotting the RAM dynamics graph (yellow line)
  if (rState.history.length > 1) {
    ctx.strokeStyle = 'yellow';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < rState.history.length; i++) {
      // The index 'i' acts directly as the X coordinate (with a step of 1px)
      if (i === 0) {
        ctx.moveTo(i, getY(rState.history[i]));
      } else {
        ctx.lineTo(i, getY(rState.history[i]));
      }
    }
    ctx.stroke();
  }

  drawRamSeparator(ctx);

  if (rState.updateTimer <= 0) {
    rState.lastDisplayed = usedMB;
    rState.updateTimer = 30;
  } else {
    rState.updateTimer--;
  }

  ctx.font = 'normal 12px sans-serif';
  ctx.fillStyle = (usedMB > 1000) ? '#ff5555' : '#CACACA';
  ctx.fillText(`RAM: ${rState.lastDisplayed.toFixed(0)}Mb`, 5, 165);

  ctx.fillStyle = '#CACACA';
  ctx.fillText(`PEAK: ${rState.maxPeak.toFixed(0)} Mb`, 90, 165);

  // 5. Logic of the Garbage Collector detector
  const currentTime = Date.now();

  if (currentTime >= rState.freezeUntil) {
    if (rState.delta < -1.0) {
      rState.lastText = `GC ${rState.delta.toFixed(1)}Mb`;
      rState.lastColor = '#55ff55';
      rState.freezeUntil = currentTime + 3000;
    } else if (rState.delta > 1.0) {
      // Buffers or samples are being actively populated.
      rState.lastText = `+${rState.delta.toFixed(1)}Mb`;
      rState.lastColor = '#CACACA';
      rState.freezeUntil = currentTime + 2000;
    } else {
      rState.lastText = ` 0.0Mb`;
      rState.lastColor = '#CACACA';
    }
  }

  // Display the detector result exactly in the center of the bottom line.
  ctx.fillStyle = rState.lastColor;
  ctx.textAlign = 'center';
  ctx.fillText(rState.lastText, 90, 176);
}

/**
 * Draws a horizontal divider line at Y = 150px separating the RAM graph from the numeric footer.
 *
 * @since 1.0.0
 *
 * @param {CanvasRenderingContext2D} ctx Active 2D canvas rendering context.
 * @return {void}
 */
function drawRamSeparator(ctx) {
  ctx.strokeStyle = '#939393';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 150);
  ctx.lineTo(180, 150);
  ctx.stroke();
}
