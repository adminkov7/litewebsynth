/**
 * Description: SoundFont Technical Specification.
 *
 * @package     LiteWebSynth
 * @category    module js
 * @author      Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @copyright   Documentation was created by the developer of this plugin.
 * @license     GPL-2.0-or-later
 */

"use strict";

/**
 * Descriptions for Generators SoundFont
 * @type {Array}
 */
var arrDocGenSF = [
  {genId:0, name: "startAddrsOffset", min: -32768, max: 32767, description: "The offset, in sample data points, beyond the Start sample header parameter to the first sample data point to be played for this instrument.For example, if Start were 7 and startAddrOffset were 2, the first sample data point played would be sample data point 9."},
  {genId:1, name: "endAddrsOffset", min: -32768, max: 32767, description: "The offset, in sample sample data points, beyond the End sample header parameter to the last sample data point to be played for this instrument. For example, if End were 17 and endAddrOffset were -2, the last sample data point played would be sample data point 15."},
  {genId:2, name: "startloopAddrsOffset", min: -32768, max: 32767, description: "The offset, in sample data points, beyond the Startloop sample header parameter to the first sample data point to be repeated in the loop for this instrument. For example, if Startloop were 10 and startloopAddrsOffset were -1, the first repeated loop sample data point would be sample data point 9."},
  {genId:3, name: "endloopAddrsOffset", min: -32768, max: 32767, description: "The offset, in sample data points, beyond the Endloop sample header parameter to the sample data point considered equivalent to the Startloop sample data point for the loop for this instrument. For xample, if Endloop were 15 and endloopAddrsOffset were 2, sample data point 17 would be considered equivalent to the Startloop sample data point, and hence sample data point 16 would effectively precede Startloop during looping."},
  {genId:4, name: "startAddrsCoarseOffset", min: -32768, max: 32767, description: "The offset, in 32768 sample data point increments beyond the Start sample header parameter and the first sample data point to be played in this instrument. This parameter is added to the startAddrsOffset parameter. For example, if Start were 5, startAddrsOffset were 3 and startAddrsCoarseOffset were 2, the first sample data point played would be sample data point 65544."},
  {genId:5, name: "modLfoToPitch", min: -12000, max: 12000, description: "This is the degree, in cents, to which a full scale excursion of the Modulation LFO will influence pitch. A positive value indicates a positive LFO excursion increases pitch; a negative value indicates a positive excursion decreases pitch. Pitch is always modified logarithmically, that is the deviation is in cents, semitones, and octaves rather than in Hz. For example, a value of 100 indicates that the pitch will first rise 1 semitone, then fall one semitone."},
  {genId:6, name: "vibLfoToPitch", min: -12000, max: 12000, description: "This is the degree, in cents, to which a full scale excursion of the Vibrato LFO will influence pitch. A positive value indicates a positive LFO excursion increases pitch; a negative value indicates a positive excursion decreases pitch. Pitch is always modified logarithmically, that is the deviation is in cents, semitones, and octaves rather than in Hz. For example, a value of 100 indicates that the pitch will first rise 1 semitone, then fall one semitone."},
  {genId:7, name: "modEnvToPitch", min: -12000, max: 12000, description: "This is the degree, in cents, to which a full scale excursion of the Modulation Envelope will influence pitch. A positive value indicates an increase in pitch; a negative value indicates a decrease in pitch. Pitch is always modified logarithmically, that is the deviation is in cents, semitones, and octaves rather than in Hz. For example, a value of 100 indicates that the pitch will rise 1 semitone at the envelope peak."},
  {genId:8, name: "initialFilterFc", min: 1500, max: 13500, description: "This is the cutoff and resonant frequency of the lowpass filter in absolute cent units. The lowpass filter is defined as a second order resonant pole pair whose pole frequency in Hz is defined by the Initial Filter Cutoff parameter. When the cutoff frequency exceeds 20kHz and the Q (resonance) of the filter is zero, the filter does not affect the signal."},
  {genId:9, name: "initialFilterQ", min: 0, max: 240, description: "This is the height above DC gain in centibels which the filter resonance exhibits at the cutoff frequency. A value of zero or less indicates the filter is not resonant; the gain at the cutoff frequency (pole angle) may be less than zero when zero is specified. The filter gain at DC is also affected by this parameter such that the gain at DC is reduced by half the specified gain"},
  {genId:10, name: "modLfoToFilterFc", min: -12000, max: 12000, description: "This is the degree, in cents, to which a full scale excursion of the Modulation LFO will influence filter cutoff frequency. A positive number indicates a positive LFO excursion increases cutoff frequency; a negative number indicates a positive excursion decreases cutoff frequency. Filter cutoff frequency is always modified logarithmically, that is the deviation is in cents, semitones, and octaves rather than in Hz."},
  {genId:11, name: "modEnvToFilterFc", min: -12000, max: 12000, description: "This is the degree, in cents, to which a full scale excursion of the Modulation Envelope will influence filter cutoff frequency. A positive number indicates an increase in cutoff frequency; a negative number indicates a decrease in filter cutoff frequency. Filter cutoff frequency is always modified logarithmically, that is the deviation is in cents, semitones, and octaves rather than in Hz."},
  {genId:12, name: "endAddrsCoarseOffset", min: -32768, max: 32768, description: "The offset, in 32768 sample data point increments beyond the End sample header parameter and the last sample data point to be played in this instrument. This parameter is added to the endAddrsOffset parameter."},
  {genId:13, name: "modLfoToVolume", min: -960, max: 960, description: "This is the degree, in centibels, to which a full scale excursion of the Modulation LFO will influence volume. A positive number indicates a positive LFO excursion increases volume; a negative number indicates a positive excursion decreases volume. Volume is always modified logarithmically, that is the deviation is in decibels rather than in linear amplitude."},
  {genId:14, name: "unused1", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:15, name: "chorusEffectsSend", min: 0, max: 1000, description: "This is the degree, in 0.1% units, to which the audio output of the note is sent to the chorus effects processor. A value of 0% or less indicates no signal is sent from this note; a value of 100% or more indicates the note is sent at full level. Note that this parameter has no effect on the amount of this signal sent to the “dry” or unprocessed portion of the output."},
  {genId:16, name: "reverbEffectsSend", min: 0, max: 1000, description: "This is the degree, in 0.1% units, to which the audio output of the note is sent to the reverb effects processor. A value of 0% or less indicates no signal is sent from this note; a value of 100% or more indicates the note is sent at full level. Note that this parameter has no effect on the amount of this signal sent to the “dry” or unprocessed portion of the output."},
  {genId:17, name: "pan", min: -500, max: 500, description: "This is the degree, in 0.1% units, to which the “dry” audio output of the note is positioned to the left or right output. A value of -50% or less indicates the signal is sent entirely to the left output and not sent to the right output; a value of +50% or more indicates the note is sent entirely to the right and not sent to the left. A value of zero places the signal centered between left and right."},
  {genId:18, name: "unused2", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:19, name: "unused3", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:20, name: "unused4", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:21, name: "delayModLFO", min: -12000, max: 5000, description: "This is the delay time, in absolute timecents, from key on until the Modulation LFO begins its upward ramp from zero value. A value of 0 indicates a 1 second delay. A negative value indicates a delay less than one second and a positive value a delay longer than one second. The most negative number (-32768) conventionally indicates no delay."},
  {genId:22, name: "freqModLFO", min: -16000, max: 4500, description: "This is the frequency, in absolute cents, of the Modulation LFO’s triangular period. A value of zero indicates a frequency of 8.176 Hz. A negative value indicates a frequency less than 8.176 Hz; a positive value a frequency greater than 8.176 Hz."},
  {genId:23, name: "delayVibLFO", min: -12000, max: 5000, description: "This is the delay time, in absolute timecents, from key on until the Vibrato LFO begins its upward ramp from zero value. A value of 0 indicates a 1 second delay. A negative value indicates a delay less than one second; a positive value a delay longer than one second. The most negative number (-32768) conventionally indicates no delay."},
  {genId:24, name: "freqVibLFO", min: -16000, max: 4500, description: "This is the frequency, in absolute cents, of the Vibrato LFO’s triangular period. A value of zero indicates a frequency of 8.176 Hz. A negative value indicates a frequency less than 8.176 Hz; a positive value a frequency greater than 8.176 Hz."},
  {genId:25, name: "delayModEnv", min: -12000, max: 5000, description: "This is the delay time, in absolute timecents, between key on and the start of the attack phase of the Modulation envelope. A value of 0 indicates a 1 second delay. A negative value indicates a delay less than one second; a positive value a delay longer than one second. The most negative number (-32768) conventionally indicates no delay."},
  {genId:26, name: "attackModEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, from the end of the Modulation Envelope Delay Time until the point at which the Modulation Envelope value reaches its peak. Note that the attack is “convex”; the curve is nominally such that when applied to a decibel or semitone parameter, the result is linear in amplitude or Hz respectively. A value of 0 indicates a 1 second attack time. A negative value indicates a time less than one second; a positive value a time longer than one second."},
  {genId:27, name: "holdModEnv", min: -12000, max: 5000, description: "This is the time, in absolute timecents, from the end of the attack phase to the entry into decay phase, during which the envelope value is held at its peak. A value of 0 indicates a 1 second hold time. A negative value indicates a time less than one second; a positive value a time longer than one second. The most negative number (-32768) conventionally indicates no hold phase."},
  {genId:28, name: "decayModEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, for a 100% change in the Modulation Envelope value during decay phase. For the Modulation Envelope, the decay phase linearly ramps toward the sustain level. If the sustain level were zero, the Modulation Envelope Decay Time would be the time spent in decay phase. A value of 0 indicates a 1 second decay time for a zero-sustain level. A negative value indicates a time less than one second; a positive value a time longer than one second."},
  {genId:29, name: "sustainModEnv", min: 0, max: 1000, description: "This is the decrease in level, expressed in 0.1% units, to which the Modulation Envelope value ramps during the decay phase. For the Modulation Envelope, the sustain level is properly expressed in percent of full scale. Because the volume envelope sustain level is expressed as an attenuation from full scale, the sustain level is analogously expressed as a decrease from full scale. A value of 0 indicates the sustain level is full level; this implies a zero duration of decay phase regardless of decay time. A positive value indicates a decay to the corresponding level."},
  {genId:30, name: "releaseModEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, for a 100% change in the Modulation Envelope value during release phase. For the Modulation Envelope, the release phase linearly ramps toward zero from the current level. If the current level were full scale, the Modulation Envelope Release Time would be the time spent in release phase until zero value were reached. A value of 0 indicates a 1 second decay time for a release from full level. A negative value indicates a time less than one second; a positive value a time longer than one second."},
  {genId:31, name: "keynumToModEnvHold", min: -12000, max: 12000, description: "This is the degree, in timecents per curNote units, to which the hold time of the Modulation Envelope is decreased by increasing MIDI key number. The hold time at key number 60 is always unchanged. The unit scaling is such that a value of 100 provides a hold time which tracks the keyboard; that is, an upward octave causes the hold time to halve."},
  {genId:32, name: "keynumToModEnvDecay", min: -12000, max: 12000, description: "This is the degree, in timecents per curNote units, to which the hold time of the Modulation Envelope is decreased by increasing MIDI key number. The hold time at key number 60 is always unchanged. The unit scaling is such that a value of 100 provides a hold time that tracks the keyboard; that is, an upward octave causes the hold time to halve."},
  {genId:33, name: "delayVolEnv", min: -12000, max: 5000, description: "This is the delay time, in absolute timecents, between key on and the start of the attack phase of the Volume envelope. A value of 0 indicates a 1 second delay. A negative value indicates a delay less than one second; a positive value a delay longer than one second. The most negative number (-32768) conventionally indicates no delay."},
  {genId:34, name: "attackVolEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, from the end of the Volume Envelope Delay Time until the point at which the Volume Envelope value reaches its peak. Note that the attack is “convex”; the curve is nominally such that when applied to the decibel volume parameter, the result is linear in amplitude. A value of 0 indicates a 1 second attack time. A negative value indicates a time less than one second; a positive value a time longer than one second. The most negative number (-32768) conventionally indicates instantaneous attack."},
  {genId:35, name: "holdVolEnv", min: -12000, max: 5000, description: "This is the time, in absolute timecents, from the end of the attack phase to the entry into decay phase, during which the Volume envelope value is held at its peak. A value of 0 indicates a 1 second hold time. A negative value indicates a time less than one second; a positive value a time longer than one second. The most negative number (-32768) conventionally indicates no hold phase."},
  {genId:36, name: "decayVolEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, for a 100% change in the Volume Envelope value during decay phase. For the Volume Envelope, the decay phase linearly ramps toward the sustain level, causing a constant dB change for each time unit. If the sustain level were -100dB, the Volume Envelope Decay Time would be the time spent in decay phase. A value of 0 indicates a 1-second decay time for a zero-sustain level. A negative value indicates a time less than one second; a positive value a time longer than one second."},
  {genId:37, name: "sustainVolEnv", min: 0, max: 1440, description: "This is the decrease in level, expressed in centibels, to which the Volume Envelope value ramps during the decay phase. For the Volume Envelope, the sustain level is best expressed in centibels of attenuation from full scale. A value of 0 indicates the sustain level is full level; this implies a zero duration of decay phase regardless of decay time. A positive value indicates a decay to the corresponding level. Values less than zero are to be interpreted as zero; conventionally 1000 indicates full attenuation."},
  {genId:38, name: "releaseVolEnv", min: -12000, max: 8000, description: "This is the time, in absolute timecents, for a 100% change in the Volume Envelope value during release phase. For the Volume Envelope, the release phase linearly ramps toward zero from the current level, causing a constant dB change for each time unit. If the current level were full scale, the Volume Envelope Release Time would be the time spent in release phase until 100dB attenuation were reached. A value of 0 indicates a 1-second decay time for a release from full level.A negative value indicates a time less than one second; a positive value a time longer than one second."},
  {genId:39, name: "keynumToVolEnvHold", min: -12000, max: 12000, description: "This is the degree, in timecents per curNote units, to which the hold time of the Volume Envelope is decreased by increasing MIDI key number. The hold time at key number 60 is always unchanged. The unit scaling is such that a value of 100 provides a hold time which tracks the keyboard; that is, an upward octave causes the hold time to halve."},
  {genId:40, name: "keynumToVolEnvDecay", min: -12000, max: 12000, description: "This is the degree, in timecents per curNote units, to which the hold time of the Volume Envelope is decreased by increasing MIDI key number. The hold time at key number 60 is always unchanged. The unit scaling is such that a value of 100 provides a hold time that tracks the keyboard; that is, an upward octave causes the hold time to halve."},
  {genId:41, name: "instrument", min: 0, max: 65535, description: "This is the index into the INST sub-chunk providing the instrument to be used for the current preset zone. A value of zero indicates the first instrument in the list. The value should never exceed two less than the size of the instrument list. The instrument enumerator is the terminal generator for PGEN zones. As such, it should only appear in the PGEN sub-chunk, and it must appear as the last generator enumerator in all but the global preset zone."},
  {genId:42, name: "reserved1", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:43, name: "keyRange", min: 0, max: 32639, description: "This is the minimum and maximum MIDI key number values for whichthis preset zone or instrument zone is active. The LS byte indicates the highest and the MS byte the lowest valid key. The keyRange enumerator is optional, but when it does appear, it must be the first generator in the zone generator list."},
  {genId:44, name: "velRange", min: 0, max: 32639, description: "This is the minimum and maximum MIDI velocity values for which this preset zone or instrument zone is active. The LS byte indicates the highest and the MS byte the lowest valid velocity. The velRange enumerator is optional, but when it does appear, it must be preceded only by keyRange in the zone generator list."},
  {genId:45, name: "startloopAddrsCoarseOffset", min: -32768, max: 32767, description: "The offset, in 32768 sample data point increments beyond the Startloop sample header parameter and the first sample data point to be repeated},in this instrument’s loop. This parameter is added to the startloopAddrsOffset parameter. For example, if Startloop were 5, startloopAddrsOffset were 3 and startAddrsCoarseOffset were 2, the first sample data point in the loop would be sample data point 65544."},
  {genId:46, name: "keynum", min: 0, max: 127, description: "This enumerator forces the MIDI key number to effectively be interpreted as the value given. This generator can only appear at the instrument level. Valid values are from 0 to 127."},
  {genId:47, name: "velocity", min: 0, max: 127, description: "This enumerator forces the MIDI velocity to effectively be interpreted as the value given. This generator can only appear at the instrument level. Valid values are from 0 to 127."},
  {genId:48, name: "initialAttenuation", min: 0, max: 1440, description: "This is the attenuation, in centibels, by which a note is attenuated belowbfull scale. A value of zero indicates no attenuation; the note will be played at full scale. For example, a value of 60 indicates the note will be played at 6 dB below full scale for the note."},
  {genId:49, name: "reserved2", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:50, name: "endloopAddrsCoarseOffset", min: -32768, max: 32768, description: "The offset, in 32768 sample data point increments beyond the Endloop sample header parameter to the sample data point considered equivalent to the Startloop sample data point for the loop for this instrument. This parameter is added to the endloopAddrsOffset parameter. For example, if Endloop were 5, endloopAddrsOffset were 3 and endAddrsCoarseOffset were 2, sample data point 65544 would be considered equivalent to the Startloop sample data point, and hence sample data point 65543 would effectively precede Startloop during looping."},
  {genId:51, name: "coarseTune", min: -120, max: 120, description: "This is a pitch offset, in semitones, which should be applied to the note. A positive value indicates the sound is reproduced at a higher pitch; a negative value indicates a lower pitch. For example, a Coarse Tune value of -4 would cause the sound to be reproduced four semitones flat."},
  {genId:52, name: "fineTune", min: -99, max: 99, description: "This is a pitch offset, in cents, which should be applied to the note. It is additive with coarseTune. A positive value indicates the sound is reproduced at a higher pitch; a negative value indicates a lower pitch. For example, a Fine Tuning value of -5 would cause the sound to be reproduced five cents flat."},
  {genId:53, name: "sampleID", min: 0, max: 65535, description: "This is the index into the SHDR sub-chunk providing the sample to be used for the current instrument zone. A value of zero indicates the first sample in the list. The value should never exceed two less than the size of the sample list. The sampleID enumerator is the terminal generator for IGEN zones. As such, it should only appear in the IGEN sub-chunk, and it must appear as the last generator enumerator in all but the global zone."},
  {genId:54, name: "sampleModes", min: 0, max: 3, description: "This enumerator indicates a value which gives a variety of Boolean flags describing the sample for the current instrument zone. The sampleModes should only appear in the IGEN sub-chunk, and should not appear in the global zone. The two LS bits of the value indicate the type of loop in the sample: 0 indicates a sound reproduced with no loop, 1 indicates a sound which loops continuously, 2 is unused but should be interpreted as indicating no loop, and 3 indicates a sound which loops for the duration of key depression then proceeds to play the remainder of the sample."},
  {genId:55, name: "reserved3", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:56, name: "scaleTuning", min: 0, max: 1200, description: "This parameter represents the degree to which MIDI key number influences pitch. A value of zero indicates that MIDI key number has no effect on pitch; a value of 100 represents the usual tempered semitone scale."},
  {genId:57, name: "exclusiveClass", min: 1, max: 1000, description: "This parameter provides the capability for a key depression in a given instrument to terminate the playback of other instruments. This is particularly useful for percussive instruments such as a hi-hat cymbal. An exclusive class value of zero indicates no exclusive class; no special action is taken. Any other value indicates that when this note is initiated, any other sounding note with the same exclusive class value should be rapidly terminated. The exclusive class generator can only appear at the instrument level. The scope of the exclusive class is the entire preset. In other words, any other instrument zone within the same preset holding a corresponding exclusive class will be terminated."},
  {genId:58, name: "overridingRootKey", min: 0, max: 127, description: "This parameter represents the MIDI key number at which the sample is to be played back at its original sample rate. If not present, or if present with a value of -1, then the sample header parameter Original Key is used in its place. If it is present in the range 0-127, then the indicated key number will cause the sample to be played back at its sample header Sample Rate. For example, if the sample were a recording of a piano middle C (Original Key = 60) at a sample rate of 22.050 kHz, and Root Key were set to 69, then playing MIDI key number 69 (A above middle C) would cause a piano note of pitch middle C to be heard."},
  {genId:59, name: "unused5", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered."},
  {genId:60, name: "endOper", min: 0, max: 0, description: "Unused, reserved. Should be ignored if encountered. Unique name provides value to end of defined list."}
];

/**
 * Descriptions for Modulators SoundFont
 * @type {Array}
 */
var arrDocModSF = [
  {name: "type", min: 0, max: 3, description: "0: Linear. Moves linearly from min to max based on direction and polarity.<br>1: Concave. Moves concavely from min to max.<br>2: Convex. Moves convexly from min to max.<br>3: Switch. Output stays min until input exceeds half max, then jumps to max."},
  {name: "palette", min: 0, max: 1, description: "0: General Sources -- synthesizer controllers (Velocity, Key Number, Pressure, Pitch Wheel) providing continuous or discrete values driven by performance.<br>1: MIDI CC Sources -- Standard MIDI Controllers (CC 0–127), like Mod Wheel (CC 1) or Volume (CC 7), mapping real-time modulation to parameters."},
  {name: "direction", min: 0, max: 1, description: "Determines the modulator's operating orientation. Affects the source value scaling and the synthesizer parameter assignments, from their min to max limits.<br>0: The controller input signal moves in the forward (positive) direction.<br>1: The controller input signal moves in the reverse (negative) direction."},
  {name: "polarity", min: 0, max: 1, description: "Defines the coordinate system for the modulator source.<br>0: Unipolar mode maps the input controller value from 0 to +1 (min to max).<br>1: Bipolar mode maps the input from -1 to +1, allowing the modulator to both decrease and increase the destination parameter value."},
  {name: "index", min: 0, max: 127, description: "0: No Source. (Disabled).<br>2: Note-on Velocity. (Impact force).<br>3: Key Num. (Num of note: 0-127).<br>10: Poly Pressure. (aftertouch).<br>13: Channel Pressure (aftertouch).<br>14: Pitch Wheel.<br>16: Pitch Wheel Sensitivity.<br>127: Link Mod. (Out of prev modulator)."}
];

var arrDocSmplSF = [
  {name: "name", min: "0", max: "20", description: "The ASCII character field <b>name</b> contains the name of the sample expressed in ASCII, with unused terminal characters filled with zero valued bytes. Sample names are case-sensitive. A unique name should always be assigned to each sample in the SoundFont compatible bank to enable identification. However, if a bank is read containing the erroneous state of samples with identical names, the samples should not be discarded. They should either be preserved as read or preferably uniquely renamed."},
  {name: "start",  min: 0, max: 4294967295, description: "The field <b>start</b> contains the index, in sample data points, from the beginning of the sample data field to the first data point of this sample.<br>The values of <b>start</b>, <b>end</b>, <b>startLoop</b>, and <b>endLoop</b> must all be within the range of the sample data field included in the SoundFont compatible bank or referenced in the sound ROM. Also, to allow a variety of hardware platforms to be able to reproduce the data, the samples have a minimum length of 48 data points, a minimum loop size of 32 data points and a minimum of 8 valid points prior to dwStartloop and after dwEndloop. Thus <b>start</b> must be less than <b>startLoop</b>-7, <b>startLoop</b> must be less than dwEndloop-31, and <b>endLoop</b> must be less than <b>end</b>-7. If these constraints are not met, the sound may optionally not be played if the hardware cannot support artifact-free playback for the parameters given."},
  {name: "end",  min: 0, max: 4294967295, description: "The field <b>end</b> contains the index, in sample data points, from the beginning of the sample data field to the first of the set of 46 zero valued data points following this sample.<br>The values of <b>start</b>, <b>end</b>, <b>startLoop</b>, and <b>endLoop</b> must all be within the range of the sample data field included in the SoundFont compatible bank or referenced in the sound ROM. Also, to allow a variety of hardware platforms to be able to reproduce the data, the samples have a minimum length of 48 data points, a minimum loop size of 32 data points and a minimum of 8 valid points prior to dwStartloop and after dwEndloop. Thus <b>start</b> must be less than <b>startLoop</b>-7, <b>startLoop</b> must be less than dwEndloop-31, and <b>endLoop</b> must be less than <b>end</b>-7. If these constraints are not met, the sound may optionally not be played if the hardware cannot support artifact-free playback for the parameters given."},
  {name: "startLoop",  min: 0, max: 4294967295, description: "The field <b>startLoop</b> contains the index, in sample data points, from the beginning of the sample data field to the first data point in the loop of this sample.<br>The values of <b>start</b>, <b>end</b>, <b>startLoop</b>, and <b>endLoop</b> must all be within the range of the sample data field included in the SoundFont compatible bank or referenced in the sound ROM. Also, to allow a variety of hardware platforms to be able to reproduce the data, the samples have a minimum length of 48 data points, a minimum loop size of 32 data points and a minimum of 8 valid points prior to dwStartloop and after dwEndloop. Thus <b>start</b> must be less than <b>startLoop</b>-7, <b>startLoop</b> must be less than dwEndloop-31, and <b>endLoop</b> must be less than <b>end</b>-7. If these constraints are not met, the sound may optionally not be played if the hardware cannot support artifact-free playback for the parameters given."},
  {name: "endLoop",  min: 0, max: 4294967295, description: "The field <b>endLoop</b> contains the index, in sample data points, from the beginning of the sample data field to the first data point following the loop of this sample. Note that this is the data point “equivalent to” the first loop data point, and that to produce portable artifact free loops, the eight proximal data points surrounding both the Startloop and Endloop points should be identical.<br>The values of <b>start</b>, <b>end</b>, <b>startLoop</b>, and <b>endLoop</b> must all be within the range of the sample data field included in the SoundFont compatible bank or referenced in the sound ROM. Also, to allow a variety of hardware platforms to be able to reproduce the data, the samples have a minimum length of 48 data points, a minimum loop size of 32 data points and a minimum of 8 valid points prior to dwStartloop and after dwEndloop. Thus <b>start</b> must be less than <b>startLoop</b>-7, <b>startLoop</b> must be less than dwEndloop-31, and <b>endLoop</b> must be less than <b>end</b>-7. If these constraints are not met, the sound may optionally not be played if the hardware cannot support artifact-free playback for the parameters given."},
  {name: "sampleRate",  min: 400, max: 50000, description: "The field <b>sampleRate</b> contains the sample rate, in hertz, at which this sample was acquired or to which it was most recently converted. Values of greater than 50000 or less than 400 may not be reproducible by some hardware platforms and should be avoided. A value of zero is illegal. If an illegal or impractical value is encountered, the nearest practical value should be used."},
  {name: "originalPitch",  min: 0, max: 127, description: "The field <b>originalPitch</b> contains the MIDI key number of the recorded pitch of the sample. For example, a recording of an instrument playing middle C (261.62 Hz) should receive a value of 60. This value is used as the default “root key” for the sample, so that in the example, a MIDI key-on command for note number 60 would reproduce the sound at its original pitch. For unpitched sounds, a conventional value of 255 should be used. Values between 128 and 254 are illegal. Whenever an illegal value or a value of 255 is encountered, the value 60 should be used."},
  {name: "pitchCorrection",  min: -99, max: 99, description: "The field <b>pitchCorrection</b> contains a pitch correction in cents that should be applied to the sample on playback. The purpose of this field is to compensate for any pitch errors during the sample recording process. The correction value is that of the correction to be applied. For example, if the sound is 4 cents sharp, a correction bringing it 4 cents flat is required; thus the value should be -4."},
  {name: "link",  min: 0, max: 65535, description: "If <b>type</b> indicates a mono sample, this is undefined and its value should be conventionally zero, but will be ignored regardless of value. If <b>type</b> indicates a left or right sample, this is the sample header index of the associated right or left stereo sample respectively. Both samples should be played entirely syncrhonously, with their pitch controlled by the right sample’s generators. All non-pitch generators should apply as normal; in particular the panning of the individual samples to left and right should be accomplished via the pan generator. Left-right pairs should always be found within the same instrument. No instrument should be designed in which it is possible to activate more than one instance of a particular stereo pair. The linked sample type is not currently fully defined in the SoundFont 2 specification, but will ultimately support a circularly linked list of samples using wSampleLink. This value is two bytes in length."},
  {name: "type",  min: 1, max: 32769, description: "The value in <b>type</b> is an enumeration with eight defined values: <br>monoSample = 1,<br>rightSample = 2,<br>leftSample = 4,<br>linkedSample = 8,<br>RomMonoSample = 32769,<br>RomRightSample = 32770,<br>RomLeftSample = 32772,<br>RomLinkedSample = 32776.<br>It can be seen that this is encoded such that bit 15 of the 16 bit value is set if the sample is in ROM, and reset if it is included in the SoundFont compatible bank. The four LS bits of the word are then exclusively set indicating mono, left, right, or linked. If the sound is flagged as a ROM sample and no valid “irom” sub-chunk is included, the file is structurally defective and should be rejected at load time."},
];

/**
 * Get Info of Params SoundFont
 * @param  {[type]} item  [description]
 * @param  {[type]} prm   [description]
 * @param  {[type]} tdId  [description]
 * @return {[type]}       [description]
 */
async function getInfoPrmSF(item, prm, value, tdId){
  let docPrm = "";
  let dataNote;

  if ("banks" === tdId){
    let div_banks = document.getElementById(tdId);
    if (div_banks){
      let itemsTd = document.getElementById(tdId).childNodes;
      itemsTd.forEach(function(item, index){
        let itm = item.firstChild;
        if(itm.innerHTML){
          if(itm.innerHTML == prm){
            item.style.backgroundColor = "#C3C3C3";
          }else{
            item.style.backgroundColor = "#E3E3E3";
          }
        }else{
          if(itm.textContent == prm){
            item.style.backgroundColor = "#C3C3C3";
          }else{
            item.style.backgroundColor = "#E3E3E3";
          }
        }
      });
    }
  }
  if ("presets" === tdId){
    let div_presets = document.getElementById(tdId);
    if (div_presets){
      let itemsTd = document.getElementById(tdId).childNodes;
      itemsTd.forEach(function(item, index){
        let itm = item.firstChild;
        if(itm.innerHTML){
          if(itm.innerHTML == prm){
            item.style.backgroundColor = "#C3C3C3";
          }else{
            item.style.backgroundColor = "#E3E3E3";
          }
        }else{
          if(itm.textContent == prm){
            item.style.backgroundColor = "#C3C3C3";
          }else{
            item.style.backgroundColor = "#E3E3E3";
          }
        }
      });
    }
  }

  let descr_ul  = document.getElementById("descr_ul");
  let img_ahdsr = document.getElementById("img_ahdsr");

  img_ahdsr.style.display = "none";

  switch(item){
    case "generators":
      let idxGen = arrDocGenSF.findIndex(item => item.name.toLowerCase() === prm.toLowerCase());
      if(-1 !== idxGen){
        let divChild = document.createElement("div");
        divChild.innerHTML = "<b>"+prm+"</b>"+" genId:"+arrDocGenSF[idxGen].genId+"<br>"+arrDocGenSF[idxGen].description;
        document.getElementById("descr_ul").innerHTML = "";
        document.getElementById("descr_ul").appendChild(divChild);
        OscConfig.drawCurve = "gen";
      }
      break;
    case "modulators":
      let idxMod = arrDocModSF.findIndex(item => item.name.toLowerCase() === prm.toLowerCase());
      if(-1 !== idxMod){
        let divChild = document.createElement("div");
        divChild.innerHTML =  "<b>"+prm+"</b>"+"<br>"+arrDocModSF[idxMod].description;
        document.getElementById("descr_ul").innerHTML = "";
        document.getElementById("descr_ul").appendChild(divChild);
        OscConfig.drawCurve = "mod";
        drawModulatorKnobs();
        // Turn on the oscilloscope
        let swOsc = OscConfig.currentMode;
        p_swX_click(swOsc);
        // Setting the names of the oscilloscope buttons sw1-sw4
        document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
          const isFirst = index === 0;
          const isLast = index === array.length - 1;

          if (!isFirst && !isLast && p.innerText) {
            p.innerText = 'm' + p.innerText.slice(1);
          }
        });
        OscConfig.drawCurve = "mod";
        OscConfig.modSrc = "modPrim";
      }
      break;
    case "sample":
      let idxSmpl = arrDocSmplSF.findIndex(item => item.name.toLowerCase() === prm.toLowerCase());
      if(-1 !== idxSmpl){
        let divChild = document.createElement("div");
        divChild.innerHTML = "<b>"+prm+"</b>"+"<br>"+arrDocSmplSF[idxSmpl].description;
        document.getElementById("descr_ul").innerHTML = "";
        document.getElementById("descr_ul").appendChild(divChild);
        OscConfig.drawCurve = "smpl";
      }
      break;
    case "banks":
      let obj = soundFont.banks;
      let filteredArray = obj[prm].presets.filter(element => element !== null);

      let presets = document.getElementById("presets");
      presets.innerHTML = "";

      filteredArray.forEach(function(item, index){
        let p1 = document.createElement("p");
        let numBank = item.header.bank;
        let numPreset = item.header.preset;
        let namePreset = item.header.name.replace("'","");
        p1.innerHTML = item.header.name;
        p1.setAttribute("style", "display:block;width:72%;margin:0;");
        p1.setAttribute("onclick", `getInfoPrmSF('presets','${namePreset}','${numPreset}', 'presets')`);

        let p2 = document.createElement("p");
        p2.innerHTML = item.header.preset;
        p2.setAttribute("style", "display:block;width:13%;margin:0;");
        p2.setAttribute("onclick", `getInfoPrmSF('presets','${namePreset}','${numPreset}', 'presets')`);

        let presetDel = document.createElement("p");
        presetDel.id = "sf2preset_del_"+numPreset;
        presetDel.title = "delete preset "+numPreset;
        presetDel.innerHTML = "x";
        presetDel.setAttribute("style", "display:block;width:15%;margin:0;cursor:pointer;text-align: center;");
        presetDel.setAttribute("onclick", `delPreset_EditorSF2(${numBank},${numPreset})`);

        let pp = document.createElement("div");
        pp.setAttribute("style", "height:14px;");
        pp.id = "sf2preset_"+index;
        pp.setAttribute("style", "display:flex;width:100%;margin:0;padding: 0 2px;cursor:pointer;height:14px;");
        pp.appendChild(p1); pp.appendChild(p2); pp.appendChild(presetDel);
        presets.appendChild(pp);
      });
      prog.value = 0;
      curBank = prm;

      document.getElementById("Preset_th1").innerHTML = "Preset";
      document.getElementById("bank_view").innerHTML = " Bank "+curBank;

      dataNote = await installSoundFonts();

      await tblTimbreSF(dataNote);

      // Installing a new bank and preset into the synthesizer (core)
      await setSynthProgNameSF(curBank);
      await synth.setProgram(curCh,curPreset);

      // await Sequencer();

      synth.send([0x20,curBank]);

      break;
    case "presets":
      curPreset    = value;
      curProg      = value;
      prog.value   = value;

      document.getElementById("prog_num").value = value;
      document.getElementById("prog_name").innerHTML = prm;

      document.getElementById("head_soundEditorGSXG").innerHTML = "SoundFonts Editor of program[" + curProg + "] " + prm;
      document.getElementById("Preset_th1").innerHTML = "Preset "+curPreset;
      document.getElementById("informPanelEditor").innerHTML = "";

      // --- SCREEN REFRESH INSTEAD OF A HARD RESET ---
      if (typeof OscConfig !== 'undefined' && ['sw1', 'sw2', 'sw3', 'sw4'].includes(OscConfig.currentMode)) {
        // If one of the AHDSR graphs is open, remain on it and force a redraw.
        if (typeof drawLoop === 'function') {
          drawLoop();
        }
      } else {
        // In other cases (or for safety), we initialize/retain the basic mode, sw0.
        p_swX_click(OscConfig.currentMode || "sw0");
      }

      dataNote = soundFont.getKeyData(curBank, curPreset, curNote);
      if(!dataNote) return;

      let preset = dataNote.preset;
      let activeZones = getActiveZones(preset, curNote);

      activeZones = getActiveZones(preset, curNote);
      synth.setProgNoteSF(curProg, curNote, activeZones);


      await tblTimbreSF(dataNote);

      // Installing a new bank and preset into the synthesizer (core)
      await setSynthProgNameSF(curBank);
      await synth.setProgram(curCh,curPreset);

      if(false == synth.playing){
        if(ctxRange){
          let lastIndex = arrNotesTrack.length-1;
          let posY = arrNotesTrack[lastIndex-(curNote-21)];
          ctxRange.strokeStyle = "black";
          ctxRange.fillStyle   = "#C3C3C3";
          ctxRange.strokeRect(2, posY, 40, 10);
          ctxRange.fillRect(2, posY, 40, 10);
        }
        kbd.setNote(1, curNote);
        synth.send([0x90+curCh,curNote,100]);
        let interval = setTimeout(() => {
          kbd.setNote(0, curNote);
          synth.send([0x80+curCh,curNote,0]);
          audioNodesDiagram();
          drawVertKbd();
          clearTimeout(interval);
        }, 500);
      }
      audioNodesDiagram();

      break;
  }
}

/**
 * Interface of SoundFonts Editor
 * @param  {[type]} id [description]
 */
function soundEditorGSXG_info(id){
  let comment = document.getElementById("descr_ul");

  switch(id){
    case "Preset_th1":
      comment.innerHTML = "Preset contains:<br><b>Sound samples:</b>These are recorded snippets of real instrument sounds.<br><b>Processing and tuning parameters:</b>Information about how these samples should be played and modified to create a finished sound.This can include:<br><b>ADSR:</b> Controlling the dynamics of the sound over time.<br><b>Effects:</b> Using different effects such as reverb or delay.";
    break;
    case "keyRange_th2":
      comment.innerHTML = "This is the minimum and maximum MIDI key number values for which this preset zone or instrument zone is active. The LS byte indicates the highest and the MS byte the lowest valid key. The keyRange enumerator is optional, but when it does appear,it must be the first generator in the zone generator list.";
    break;
    case "Generators_th3":
      comment.innerHTML = "Generators define the basic properties of a SoundFont instrument, including how and when a sample is played.<br><b>Sample Data:</b>The actual audio data, mapped to specific MIDI notes.<br><b>Loops:</b> Sections within the sample that repeat. <br><b>Key and Velocity Ranges:</b> The specific MIDI notes and velocity levels that trigger a particular sample or layer.<br><b>Envelopes (ADSR):</b> parameters that control volume or other parameters over time.";
      OscConfig.drawCurve = "gen";
      p_swX_click(OscConfig.currentMode || "sw0");
      // Setting the names of the oscilloscope buttons sw1-sw4
      document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
        const isFirst = index === 0;
        const isLast = index === array.length - 1;

        if (!isFirst && !isLast && p.innerText) {
          p.innerText = 'g' + p.innerText.slice(1);
        }
      });
    break;
    case "Modulators_th4":
      comment.innerHTML = "Each modulator consists of exactly 10 bytes (5 parameters of 2 bytes each):<br><b>sfModSrcOper</b> contains the index, palette, direction, polarity, and type, all glued together.<br><b>sfModDestOper</b> is the target generator (where the modulation is directed, e.g., Pitch, Filter Cutoff).<br><b>modAmount</b> is the modulator's influence on the target parameter (generator).<br><b>sfModAmtSrcOper</b> the second modulation source (if present, otherwise set to zero).<br><b>sfModTransOper</b> the transformation type (usually Linear).";
      OscConfig.drawCurve = "mod";
      p_swX_click(OscConfig.currentMode || "sw0");
      // Setting the names of the oscilloscope buttons sw1-sw4
      document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
        const isFirst = index === 0;
        const isLast = index === array.length - 1;

        if (!isFirst && !isLast && p.innerText) {
          p.innerText = 'm' + p.innerText.slice(1);
        }
      });
    break;
    case "Sample_th5":
      comment.innerHTML = "Samples are sounds of different content (real musical instruments, synthetic sounds, effects, voices, etc.) organized in a special way using multisampling and multi-layer technologies, which achieves maximum realism of sound and instructions for hardware (WT (Wave Table) synthesizer), determining the methods of manipulating these samples.";
      OscConfig.drawCurve = "smpl";
      p_swX_click(OscConfig.currentMode || "sw0");
      // Setting the names of the oscilloscope buttons sw1-sw4
      document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
        const isFirst = index === 0;
        const isLast = index === array.length - 1;

        if (!isFirst && !isLast && p.innerText) {
          p.innerText = 's' + p.innerText.slice(1);
        }
      });
    break;
    case "curNote_th6":
      comment.innerHTML = "This enumerator forces the MIDI key number to effectively be interpreted as the value given. This generator can only appear at the instrument level. Valid values are from 0 to 127.";
  }
}

/**
 * Draw Modulator Knobs
 * @return {[type]} [description]
 */
function drawModulatorKnobs(){
  let descr_ul = document.getElementById("descr_ul");

  let div_knobsMod = document.createElement("div");

  div_knobsMod.id = "knobsMod";

  //-------------------------------------------------------------------Source Value (X)
  let divSrcVal = document.createElement("div");
  divSrcVal.setAttribute("style", "display: flex; flex-direction: column;width:120px;");
  //------------------------

  let spanSrcVal = document.createElement("span");
  spanSrcVal.setAttribute("style", "font-size: 12px; color: black;margin-bottom: 5px;");
  spanSrcVal.innerHTML = "Source Value (X)";
  divSrcVal.appendChild(spanSrcVal);

  let inputSrcVal = document.createElement("input");
  inputSrcVal.setAttribute("style", "cursor: pointer;margin-bottom: 5px;");
  inputSrcVal.id = "mod-input-source";
  inputSrcVal.className = "slider_mod";
  inputSrcVal.type = "range"; inputSrcVal.min = "0";inputSrcVal.max = "127";inputSrcVal.value = "64";

  divSrcVal.appendChild(inputSrcVal);

  let spanCurVal = document.createElement("span");
  spanCurVal.setAttribute("style", "font-size: 12px; color: black;");
  spanCurVal.id = "span-source-val";
  spanCurVal.innerHTML = "cur Val";
  divSrcVal.appendChild(spanCurVal);

  //----------------------------------------------------------------------Destination Amount
  let divDestAmount = document.createElement("div");
  divDestAmount.setAttribute("style", "display: flex; flex-direction: column;width:120px;");
  //------------------------

  let spanDestAmount = document.createElement("span");
  spanDestAmount.setAttribute("style", "font-size: 12px; color: black;margin-bottom: 5px;");
  spanDestAmount.innerHTML = "Destination Amount";
  divDestAmount.appendChild(spanDestAmount);

  let inputDestAmount = document.createElement("input");
  inputDestAmount.setAttribute("style", "cursor: pointer;margin-bottom: 5px;");
  inputDestAmount.id = "mod-input-amount";
  inputDestAmount.className = "slider_mod";
  inputDestAmount.type = "range"; inputDestAmount.min = "-100";inputDestAmount.max = "100";inputDestAmount.value = "0";

  divDestAmount.appendChild(inputDestAmount);

  let modAmountVal = document.createElement("span");
  modAmountVal.setAttribute("style", "font-size: 12px; color: black;");
  modAmountVal.id = "span-amount-val";
  modAmountVal.innerHTML = "0%";
  divDestAmount.appendChild(modAmountVal);

  //------------------------------------------------------------------------Generator Lag
  let divGenLag = document.createElement("div");
  divGenLag.setAttribute("style", "display: flex; flex-direction: column;width:120px;");
  //------------------------

  let spanGenLag = document.createElement("span");
  spanGenLag.setAttribute("style", "font-size: 12px; color: black;margin-bottom: 5px;");
  spanGenLag.innerHTML = "Generator Lag";
  divGenLag.appendChild(spanGenLag);

  let inputModLag = document.createElement("input");
  inputModLag.setAttribute("style", "cursor: pointer;margin-bottom: 5px;");
  inputModLag.id = "mod-input-lag";
  inputModLag.className = "slider_mod";
  inputModLag.type = "range";inputModLag.min = "0";inputModLag.max = "2000";inputModLag.step="50";inputModLag.value = "64";

  divGenLag.appendChild(inputModLag);

  let modGenLag = document.createElement("span");
  modGenLag.setAttribute("style", "font-size: 12px; color: black;");
  modGenLag.id = "span-lag-val";
  modGenLag.innerHTML = "0%";
  divGenLag.appendChild(modGenLag);

  //------------------------------------------------------------------------Generator Lag
  let divOutVal = document.createElement("div");
  divOutVal.setAttribute("style", "display: flex; flex-direction: column;width:120px;");
  divOutVal.innerHTML = "Output (Y):";
  //------------------------

  let spanOutVal = document.createElement("span");
  spanOutVal.setAttribute("style", "font-size: 12px; color: black;");
  spanOutVal.id = "span-output-val";
  spanOutVal.innerHTML = "0";
  divOutVal.appendChild(spanOutVal);

  div_knobsMod.appendChild(divSrcVal);
  div_knobsMod.appendChild(divDestAmount);
  div_knobsMod.appendChild(divGenLag);
  div_knobsMod.appendChild(divOutVal);

  descr_ul.appendChild(div_knobsMod);
}
