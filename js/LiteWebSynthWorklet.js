/**
 * WebAudio SoundFont2 DSP AudioWorklet Processor for LiteWebSynth.
 *
 * Executes real-time sample playback, linear pitch interpolation, sample loop
 * boundaries, DAHDSR volume envelopes, and stereo panning inside the dedicated
 * high-priority audio rendering thread.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     felixroos <https://github.com/felixroos/sfumato>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * Converts SoundFont timecents to seconds.
 *
 * @since 1.1.3
 * @param {number} timecents Duration in timecents.
 * @return {number} Duration in seconds.
 */
function tc2s(timecents) {
	return Math.pow(2, timecents / 1200);
}

/**
 * Custom AudioWorkletProcessor handling SoundFont2 polyphonic voice synthesis.
 *
 * @since 1.1.3
 * @extends {AudioWorkletProcessor}
 */
class LiteWebSynthProcessor extends AudioWorkletProcessor {
	/**
	 * Initializes internal sample cache, active voice list, and message port listener.
	 *
	 * @since 1.1.3
	 */
	constructor() {
		super();

		/**
		 * Shift in cents for channels 0..15
		 *
		 * @type {Float32Array}
		 */
		this.channelBend = new Float32Array(16);

		/**
		 * Cached Int16Array PCM sample buffers keyed by unique sample identifier.
		 *
		 * @type {Map<string, Int16Array>}
		 */
		this.samples = new Map();

		/**
		 * Active sounding SoundFont voices.
		 *
		 * @type {Array<Object>}
		 */
		this.voices = [];

		this.port.onmessage = (event) => {
			const data = event.data;
			if (!data || !data.cmd) return;

			switch (data.cmd) {
				case "Ping":
					this.port.postMessage({ cmd: "Pong", sampleRate: sampleRate });
					break;

				case "LoadSample":
					if (data.sampleKey && data.int16) {
						this.samples.set(data.sampleKey, data.int16);
					}
					break;

				case "ClearSamples":
					this.samples.clear();
					break;

				case "NoteOn":
					this._startVoice(data.voice);
					break;

				case "NoteOff":
					this._releaseVoice(data.voiceId);
					break;

				case "AllSoundOff":
					this.voices.length = 0;
					this.channelBend.fill(0);
					break;

				case "PitchBend":
			    if (data.ch >= 0 && data.ch < 16) {
		        this.channelBend[data.ch] = data.cents || 0;
		        const bendFactor = Math.pow(2, this.channelBend[data.ch] / 1200);
		        for (let i = 0; i < this.voices.length; i++) {
	            const v = this.voices[i];
	            if (v.ch === data.ch) {
                v.step = v.baseStep * bendFactor;
	            }
		        }
			    }
			    break;
			}
		};
	}

	/**
	 * Creates and schedules a new SoundFont2 voice from zone and MIDI parameters.
	 *
	 * @since 1.1.3
	 * @param {Object} opt Voice synthesis parameters.
	 * @return {void}
	 */
	_startVoice(opt) {
		const pcm = this.samples.get(opt.sampleKey);
		if (!pcm || pcm.length === 0) return;

		const optVol = opt.vol !== undefined ? opt.vol : 0.787;
		const optExp = opt.exp !== undefined ? opt.exp : 1.0;

		const initialAttenuation = opt.initialAttenuation !== undefined ? opt.initialAttenuation : 0;
		const attenuationGain = Math.pow(10, -initialAttenuation / 2000);

		let midiVel = opt.vel !== undefined ? opt.vel : 100;
		if (midiVel < 1) midiVel = 1;
		if (midiVel > 127) midiVel = 127;

		const velocityGain = Math.pow(midiVel / 127, 2);
		let peakVolume = attenuationGain * velocityGain * optVol * optExp;
		if (peakVolume > 1.0) peakVolume = 1.0;
		if (peakVolume < 0) peakVolume = 0;

		const origPitch = opt.originalPitch !== undefined ? opt.originalPitch : 60;
		const overKey = opt.overridingRootKey !== undefined ? opt.overridingRootKey : -1;
		const rootKey = overKey !== -1 ? overKey : origPitch;

		const pitCorr = opt.pitchCorrection !== undefined ? opt.pitchCorrection : 0;
		const fTune = opt.fineTune !== undefined ? opt.fineTune : 0;

		const baseDetune = 100 * rootKey + pitCorr - fTune;
		const cents = opt.midi * 100 - baseDetune;
		const playbackRate = Math.pow(2, cents / 1200);

		const sRate = opt.sampleRate !== undefined ? opt.sampleRate : 44100;

		const sModes = opt.sampleModes !== undefined ? opt.sampleModes : 0;
		const sLoop = opt.startLoop !== undefined ? opt.startLoop : 0;
		const eLoop = opt.endLoop !== undefined ? opt.endLoop : 0;

		const sOffset = opt.startloopAddrsOffset !== undefined ? opt.startloopAddrsOffset : 0;
		const cOffset = opt.startloopAddrsCoarseOffset !== undefined ? opt.startloopAddrsCoarseOffset : 0;
		const eOffset = opt.endloopAddrsOffset !== undefined ? opt.endloopAddrsOffset : 0;
		const ecOffset = opt.endloopAddrsCoarseOffset !== undefined ? opt.endloopAddrsCoarseOffset : 0;

		const loopStart = sLoop + sOffset + (cOffset * 32768);
		const loopEnd = Math.min(eLoop + eOffset + (ecOffset * 32768), pcm.length);
		const hasLoop = (sModes === 1 || sModes === 3) && loopEnd > loopStart;

		// Stereo equal-power / linear pan (-1 .. +1)
		const pan = Math.max(-1, Math.min(1, (opt.pan !== undefined ? opt.pan : 0) / 1000));
		const panAngle = (pan + 1) * 0.25 * Math.PI;
		const gainL = Math.cos(panAngle);
		const gainR = Math.sin(panAngle);

		// DAHDSR envelope durations in audio frames (samples)
		const dFrames = Math.max(0, Math.round(tc2s(opt.delayVolEnv !== undefined ? opt.delayVolEnv : -12000) * sampleRate));
		const aFrames = Math.max(1, Math.round(tc2s(opt.attackVolEnv !== undefined ? opt.attackVolEnv : -12000) * sampleRate));
		const hFrames = Math.max(0, Math.round(tc2s(opt.holdVolEnv !== undefined ? opt.holdVolEnv : -12000) * sampleRate));
		const dcFrames = Math.max(1, Math.round(tc2s(opt.decayVolEnv !== undefined ? opt.decayVolEnv : -12000) * sampleRate));

		const sustainVol = opt.sustainVolEnv !== undefined ? opt.sustainVolEnv : 0;
		const sustainGain = peakVolume * Math.pow(10, -sustainVol / 2000);

		const rVol = opt.releaseVolEnv !== undefined ? opt.releaseVolEnv : -12000;
		let rSec = tc2s(rVol);
		if (rSec > 2.0) rSec = 2.0;
		if (rSec < 0.001) rSec = 0.001;
		const rFrames = Math.max(1, Math.round(rSec * sampleRate));

		// Polyphony guard (limit to 64 active voices)
		if (this.voices.length >= 64) {
			this.voices.shift();
		}

		const ch = opt.ch !== undefined ? opt.ch : 0;
		const baseStep = (playbackRate * sRate) / sampleRate;
		const bendFactor = Math.pow(2, (this.channelBend[ch] || 0) / 1200);
		const step = baseStep * bendFactor;

		this.voices.push({
			ch: ch,
			baseStep: baseStep,
			voiceId: opt.voiceId,
			pcm: pcm,
			pos: 0,
			step: step,
			loop: hasLoop,
			loopStart: loopStart,
			loopEnd: loopEnd,
			loopLen: loopEnd - loopStart,
			isSampleMode3: sModes === 3,
			gainL: gainL,
			gainR: gainR,
			peakVolume: peakVolume,
			sustainGain: sustainGain,
			// Envelope state: 0=delay, 1=attack, 2=hold, 3=decay, 4=sustain, 5=release
			stage: dFrames > 0 ? 0 : 1,
			stagePos: 0,
			dFrames: dFrames,
			aFrames: aFrames,
			hFrames: hFrames,
			dcFrames: dcFrames,
			rFrames: rFrames,
			envGain: 0,
			releaseStartGain: 0
		});
	}

	/**
	 * Transitions all voices matching voiceId into the release envelope stage.
	 *
	 * @since 1.1.3
	 * @param {number|string} voiceId Identifier of the note group to release.
	 * @return {void}
	 */
	_releaseVoice(voiceId) {
		for (let i = 0; i < this.voices.length; i++) {
			const v = this.voices[i];
			if (v.voiceId === voiceId && v.stage !== 5) {
				if (v.isSampleMode3) {
					v.loop = false;
				}
				if (v.envGain < 0.0001) {
					v.envGain = 0;
					v.stage = 6; // Finished
				} else {
					v.releaseStartGain = v.envGain;
					v.stage = 5;
					v.stagePos = 0;
				}
			}
		}
	}

	/**
	 * Generates 128-sample stereo audio blocks on the real-time audio thread.
	 *
	 * @since 1.1.3
	 *
	 * @param {Array<Array<Float32Array>>} inputs  Input audio buffers (unused).
	 * @param {Array<Array<Float32Array>>} outputs Output stereo audio buffers [left, right].
	 * @return {boolean} Returns true to keep the processor alive.
	 */
	process(inputs, outputs) {
		const output = outputs[0];
		if (!output || output.length === 0) return true;

		const outL = output[0];
		const outR = output[1] || output[0];
		const blockSize = outL.length;

		// Clear output block
		outL.fill(0);
		if (outR !== outL) outR.fill(0);

		if (this.voices.length === 0) return true;

		const inv32768 = 1 / 32768;

		for (let vIdx = this.voices.length - 1; vIdx >= 0; vIdx--) {
			const v = this.voices[vIdx];
			const pcm = v.pcm;
			const pcmLen = pcm.length;

			for (let i = 0; i < blockSize; i++) {
				// 1. Check sample bounds & loop wrap
				if (v.loop && v.pos >= v.loopEnd) {
					v.pos = v.loopStart + ((v.pos - v.loopStart) % v.loopLen);
				}
				const idx0 = v.pos | 0;
				if (idx0 >= pcmLen) {
					v.stage = 6;
					break;
				}

				// 2. Advance DAHDSR envelope
				switch (v.stage) {
					case 0: // Delay
						v.envGain = 0;
						if (++v.stagePos >= v.dFrames) {
							v.stage = 1;
							v.stagePos = 0;
						}
						break;
					case 1: // Attack (linear ramp to peakVolume)
						v.envGain = v.peakVolume * (v.stagePos / v.aFrames);
						if (++v.stagePos >= v.aFrames) {
							v.envGain = v.peakVolume;
							v.stage = v.hFrames > 0 ? 2 : 3;
							v.stagePos = 0;
						}
						break;
					case 2: // Hold
						v.envGain = v.peakVolume;
						if (++v.stagePos >= v.hFrames) {
							v.stage = 3;
							v.stagePos = 0;
						}
						break;
					case 3: // Decay (linear ramp to sustainGain)
						v.envGain = v.peakVolume + (v.sustainGain - v.peakVolume) * (v.stagePos / v.dcFrames);
						if (++v.stagePos >= v.dcFrames) {
							v.envGain = v.sustainGain;
							v.stage = 4;
						}
						break;
					case 4: // Sustain
						v.envGain = v.sustainGain;
						break;
					case 5: // Release (smooth fade to zero)
						v.envGain = v.releaseStartGain * (1 - v.stagePos / v.rFrames);
						if (++v.stagePos >= v.rFrames || v.envGain <= 0.0001) {
							v.envGain = 0;
							v.stage = 6;
						}
						break;
				}

				if (v.stage === 6) break;

				// 3. Linear sample interpolation
				const frac = v.pos - idx0;
				const s0 = pcm[idx0];
				const s1 = (idx0 + 1 < pcmLen) ? pcm[idx0 + 1] : s0;
				const sampleVal = (s0 + (s1 - s0) * frac) * inv32768 * v.envGain;

				outL[i] += sampleVal * v.gainL;
				if (outR !== outL) {
					outR[i] += sampleVal * v.gainR;
				}

				v.pos += v.step;
			}

			if (v.stage === 6) {
				this.voices.splice(vIdx, 1);
			}
		}

		return true;
	}
}

registerProcessor("litewebsynth-processor", LiteWebSynthProcessor);
