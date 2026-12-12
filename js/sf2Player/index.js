/**
 * Description: This library is able to play soundfonts (sf2 files) with the Web Audio API.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     felixroos <https://github.com/felixroos/sfumato>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

/**
 * Reference to the currently active AudioBufferSourceNode.
 *
 * @since 1.0.0
 * @type {AudioBufferSourceNode|undefined}
 */
var bufNode;

/**
 * Reference to the currently active GainNode controlling note volume.
 *
 * @since 1.0.0
 * @type {GainNode|undefined}
 */
var volNode;

/**
 * Reference to the currently active StereoPannerNode controlling note panning.
 *
 * @since 1.0.0
 * @type {StereoPannerNode|undefined}
 */
var panNode;

/**
 * Active fallback AudioBufferSourceNode entries for real-time Pitch Bend updates.
 *
 * @since 2.0.0
 * @type {Array<{ch: number, source: AudioBufferSourceNode}>}
 */
var fallbackSources = [];

/**
 * Configures pitch, looping, panning, and volume envelope on an audio source node and starts playback.
 *
 * @since 1.0.0
 *
 * @param {AudioContext}            ctx     The Web Audio API AudioContext instance.
 * @param {AudioBufferSourceNode}   source  The buffer source node to configure and play.
 * @param {AudioNode}               out     The destination audio node.
 * @param {Object}                  options Synthesis and SoundFont generator parameters.
 * @return {Function} Callback function `(end)` to release and stop the playing note.
 */
function applyOptions(ctx, source, out, options) {
  var time = options.time !== undefined ? options.time : ctx.currentTime;
  var optVol = options.vol !== undefined ? options.vol : 0.787;
  var optExp = options.exp !== undefined ? options.exp : 1.0;

  // 1. Read the sample's base volume (Initial Attenuation) from the bank.
  var initialAttenuation = options.initialAttenuation !== undefined ? options.initialAttenuation : 0;
  // Convert the bank's decibel values into a linear coefficient (according to the SF2 specification)
  var attenuationGain = Math.pow(10, -initialAttenuation / 2000);

  // 2. Processing MIDI Velocity (1 - 127)
  var midiVel = options.vel !== undefined ? options.vel : 100;
  if (midiVel < 1) midiVel = 1;
  if (midiVel > 127) midiVel = 127;

  // We use a standard quadratic curve for dynamics (Velocity Curve).
  // It provides an ideal balance between a quiet and a loud press.
  var velocityGain = Math.pow(midiVel / 127, 2);

  // 3. Final precise calculation of note volume without clipping
  var peakVolume = attenuationGain * velocityGain * optVol * optExp;

  // Web Audio API limit: a single zone must not exceed 1.0
  if (peakVolume > 1.0) peakVolume = 1.0;
  if (peakVolume < 0) peakVolume = 0;

  // Calculating Pitch (Playback Rate)
  var origPitch = options.originalPitch !== undefined ? options.originalPitch : 60;
  var overKey = options.overridingRootKey !== undefined ? options.overridingRootKey : -1;
  var rootKey = overKey !== -1 ? overKey : origPitch;

  var pitCorr = options.pitchCorrection !== undefined ? options.pitchCorrection : 0;
  var fTune = options.fineTune !== undefined ? options.fineTune : 0;

  var baseDetune = 100 * rootKey + pitCorr - fTune;
  var cents = options.midi * 100 - baseDetune;
  source.playbackRate.value = Math.pow(2, cents / 1200);

  var ch = options.ch !== undefined ? options.ch : 0;
  if (source.detune) {
    source.detune.value = (typeof synth !== "undefined" && synth.bend && synth.bend[ch] !== undefined)
      ? synth.bend[ch]
      : 0;
  }

  var fbEntry = { ch: ch, source: source };
  fallbackSources.push(fbEntry);
  source.onended = function() {
    var idx = fallbackSources.indexOf(fbEntry);
    if (idx !== -1) fallbackSources.splice(idx, 1);
  };

  // Setting up sample loops
  var sModes = options.sampleModes !== undefined ? options.sampleModes : 0;
  var sLoop = options.startLoop !== undefined ? options.startLoop : 0;
  var eLoop = options.endLoop !== undefined ? options.endLoop : 0;
  var sRate = options.sampleRate !== undefined ? options.sampleRate : 44100;

  var sOffset = options.startloopAddrsOffset !== undefined ? options.startloopAddrsOffset : 0;
  var cOffset = options.startloopAddrsCoarseOffset !== undefined ? options.startloopAddrsCoarseOffset : 0;
  var eOffset = options.endloopAddrsOffset !== undefined ? options.endloopAddrsOffset : 0;
  var ecOffset = options.endloopAddrsCoarseOffset !== undefined ? options.endloopAddrsCoarseOffset : 0;

  var locStart = sLoop + sOffset + (cOffset * 32768);
  var locEnd = eLoop + eOffset + (ecOffset * 32768);

  if ((sModes === 1 || sModes === 3) && locEnd > locStart) {
    source.loopStart = locStart / sRate;
    source.loopEnd = Math.min(locEnd, source.buffer.length) / sRate;
    source.loop = true;
  }
  if (sModes === 3) source.isSampleMode3 = true;

  // Creating nodes and applying a full DAHDSR envelope
  var volume = ctx.createGain();
  var panner = ctx.createStereoPanner();
  panner.pan.value = (options.pan !== undefined ? options.pan : 0) / 1000;

  // Extracting SoundFont time parameters (in timecents; default is -12000 = ~0 sec)
  var delayVol = options.delayVolEnv !== undefined ? options.delayVolEnv : -12000;
  var attackVol = options.attackVolEnv !== undefined ? options.attackVolEnv : -12000;
  var holdVol = options.holdVolEnv !== undefined ? options.holdVolEnv : -12000;
  var decayVol = options.decayVolEnv !== undefined ? options.decayVolEnv : -12000;

  // Sustain level (in decibels of attenuation; 0 = full level, 1000 = silence)
  var sustainVol = options.sustainVolEnv !== undefined ? options.sustainVolEnv : 0;

  // Converting time-cents into seconds
  var dSec = tc2s(delayVol);
  var aSec = tc2s(attackVol);
  var hSec = tc2s(holdVol);
  var dcSec = tc2s(decayVol);

  // Convert SoundFont centibels (cB) into a linear coefficient (by dividing by 2000, per the SF2 specification)
  var sustainGain = peakVolume * Math.pow(10, -sustainVol / 2000);

  // Scheduling points on the Web Audio API timeline
  var t0 = time;
  var tDelay = t0 + dSec;
  var tAttack = tDelay + aSec;
  var tHold = tAttack + hSec;
  var tDecay = tHold + dcSec;

  // Delay stage (silence at the start)
  volume.gain.setValueAtTime(0, t0);
  if (dSec > 0) volume.gain.setValueAtTime(0, tDelay);

  // Attack stage (rise to the maximum peakVolume, taking Velocity into account)
  volume.gain.linearRampToValueAtTime(peakVolume, tAttack);

  // Hold stage (sustaining maximum volume)
  volume.gain.setValueAtTime(peakVolume, tHold);

  // Decay stage (volume drop from the peak to the sustain level)
  volume.gain.linearRampToValueAtTime(sustainGain, tDecay);

  // Node switching
  source.connect(volume);
  volume.connect(panner);
  panner.connect(out);
  source.start(t0);

  bufNode = source;
  volNode = volume;
  panNode = panner;

  return function(end) {
    if (end === undefined) end = ctx.currentTime;

    if (source.isSampleMode3) source.loop = false;

    // Reading the Release time from a SoundFont
    var rVol = options.releaseVolEnv !== undefined ? options.releaseVolEnv : -12000;
    var rSec = tc2s(rVol);

    // Keeping it within reasonable limits
    if (rSec > 2.0) rSec = 2.0;
    if (rSec < 0.001) rSec = 0.001;

    // We read the current volume. If Decay has already turned off the box,
    // currentGain will be equal to zero, and we will instantly close the note without a click.
    var currentGain = volume.gain.value;
    if (currentGain < 0.0001) {
        currentGain = 0.0001;
        rSec = 0.001;
    }

    // Gently fade out the remaining sound exponentially
    volume.gain.cancelScheduledValues(end);
    volume.gain.setValueAtTime(currentGain, end);
    volume.gain.exponentialRampToValueAtTime(0.0001, end + rSec);

    // We completely stop the audio nodes.
    volume.gain.setValueAtTime(0, end + rSec);
    source.stop(end + rSec);
  };
}

/**
 * Converts 16-bit PCM sample data into a Web Audio API AudioBufferSourceNode and starts it.
 *
 * @since 1.0.0
 *
 * @param {AudioContext} ctx     The Web Audio API AudioContext instance.
 * @param {Object}       sample  The SoundFont sample object containing `header` and `data` (Int16Array).
 * @param {AudioNode}    out     The destination audio node.
 * @param {Object}       options Optional playback and generator parameters.
 * @return {Function} Callback function `(end)` to release and stop the playing note.
 */
function getBufferSourceFromSample(ctx, sample, out, options = {}) {
  const { header, data: int16 } = sample

  // Safeguard: if the sample is empty, create a micro-silence to prevent the synthesizer from crashing.
  if (!int16 || int16.length === 0) {
    const emptyBuffer = ctx.createBuffer(1, 1, header.sampleRate || 44100);
    const source = ctx.createBufferSource();
    source.buffer = emptyBuffer;
    return applyOptions(ctx, source, out, { ...header, ...options });
  }

  // Convert a 16-bit Int16Array to a 32-bit Float32Array for the Web Audio API
  const float32 = new Float32Array(int16.length)
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768
  }

  const buffer = ctx.createBuffer(1, float32.length, header.sampleRate)
  const channelData = buffer.getChannelData(0)
  channelData.set(float32)

  const source = ctx.createBufferSource()
  source.buffer = buffer

  // Combine static sample headers with dynamic zone parameters
  options = { ...header, ...options }

  return applyOptions(ctx, source, out, options)
}

/**
 * Determines whether a preset or instrument zone covers a given MIDI note number.
 *
 * @since 1.0.0
 *
 * @param {Object} zone The preset or instrument zone object.
 * @param {number} midi The MIDI note number (0–127).
 * @return {boolean} True if the MIDI note falls within the zone's key range.
 */
const isActiveZone = (zone, midi) =>
  !zone.keyRange || (zone.keyRange.lo <= midi && midi <= zone.keyRange.hi)

/**
 * Retrieves all active instrument zones with merged generator values for a specific MIDI note.
 *
 * @since 1.0.0
 *
 * @param {Object} preset The SoundFont preset object.
 * @param {number} midi   The MIDI note number (0–127).
 * @return {Array<Object>} List of active instrument zones with a `mergedGenerators` property.
 */
const getActiveZones = (preset, midi) => {
  // console.log('preset', preset);
  const activeZones = preset.zones
    .filter(pzone => isActiveZone(pzone, midi) && pzone.instrument)
    .map(pzone => {
      return pzone.instrument.zones
        .filter(izone => isActiveZone(izone, midi))
        .map(izone => {
          const mergedGenerators = getGeneratorValues(izone, pzone, preset)
          // console.log('generators', mergedGenerators);
          return {
            ...izone,
            mergedGenerators: mergedGenerators
          }
        })
    })
    .flat()
  // console.log('activeZones', activeZones);
  return activeZones
}

let lwsWorkletVoiceSeq = 0;

/**
 * Asynchronously loads sample data for active zones and starts playing a preset note.
 * Routes synthesis through the AudioWorkletProcessor when active, with automatic
 * fallback to main-thread AudioBufferSourceNode playback.
 *
 * @since 1.1.3
 *
 * @param {AudioContext} ctx    The Web Audio API AudioContext instance.
 * @param {Object}       preset The SoundFont preset object.
 * @param {number}       midi   The MIDI note number (0–127).
 * @param {number}       vel    The MIDI note velocity (1–127).
 * @param {number}       vol    Channel or master volume multiplier.
 * @param {number}       exp    Expression controller multiplier.
 * @param {AudioNode}    out    The destination audio node.
 * @param {number}       time   Optional scheduled start time in seconds. Defaults to `ctx.currentTime`.
 * @return {Promise<Function>} Promise resolving to a release callback `(end)` for stopping the note.
 */
const startPresetNote = async (ctx, preset, midi, vel, vol, exp, out, time = ctx.currentTime, ch = 0) => {
  const zones = getActiveZones(preset, midi);

  // 1. Lazy loading of a PCM Int16Array from a Blob
  for (const zone of zones) {
    if (zone.sample && !zone.sample.data) {
      if (typeof zone.sample.getAudioData === 'function') {
        zone.sample.data = await zone.sample.getAudioData();
      }
    }
  }

  // 2. AudioWorklet branch (the main high-performance pipeline)
  const workletNode = (typeof synth !== "undefined" && synth.sf2WorkletNode) ? synth.sf2WorkletNode : null;

  if (workletNode) {
    const voiceId = ++lwsWorkletVoiceSeq;

    for (const zone of zones) {
      if (!zone.sample || !zone.sample.data || zone.sample.data.length === 0) continue;

      const hdr = zone.sample.header || {};
      const sampleKey = `${hdr.name || "smpl"}_${hdr.start || 0}_${hdr.end || 0}`;

      // Send a PCM Int16Array to the AudioWorklet only once per sample
      if (!zone.sample._workletCached) {
        workletNode.port.postMessage({
          cmd: "LoadSample",
          sampleKey: sampleKey,
          int16: zone.sample.data
        });
        zone.sample._workletCached = true;
      }

      workletNode.port.postMessage({
        cmd: "NoteOn",
        voice: {
          ...hdr,
          ...zone.mergedGenerators,
          voiceId: voiceId,
          ch: ch,
          sampleKey: sampleKey,
          midi: midi,
          vel: vel,
          vol: vol,
          exp: exp
        }
      });
    }

    return (end = ctx.currentTime) => {
      workletNode.port.postMessage({ cmd: "NoteOff", voiceId: voiceId });
    };
  }

  // 3. Fallback path (if AudioWorklet is unavailable, for example when using HTTP)
  const releases = zones.map(zone =>
    getBufferSourceFromSample(ctx, zone.sample, out, {
      ...zone.mergedGenerators,
      midi,
      vel,
      vol,
      exp,
      time,
      ch,
    })
  );

  return (end = ctx.currentTime) => {
    releases.forEach(release => release(end));
    synth.setAudioNodesSF(bufNode, volNode, panNode);
  };
};
