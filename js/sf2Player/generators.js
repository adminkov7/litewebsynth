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
 * Map of SoundFont 2 (SF2) generator indices to their string identifiers.
 *
 * @since 1.0.0
 * @type {Object<number, string>}
 */
const generators = {
  0: "startAddrOffset",
  1: "endAddrOffset",
  2: "startloopAddrsOffset",
  3: "endloopAddrsOffset",
  4: "startAddrsCoarseOffset",
  5: "modLfoToPitch",
  6: "vibLfoToPitch",
  7: "modEnvToPitch",
  8: "initialFilterFc",
  9: "initialFilterQ",
  10: "modLfoToFilterFc",
  11: "modEnvToFilterFc",
  12: "endAddrsCoarseOffset",
  13: "modLfoToVolume",
  14: "unused1",
  15: "chorusEffectsSend",
  16: "reverbEffectsSend",
  17: "pan",
  18: "unused2",
  19: "unused3",
  20: "unused4",
  21: "delayModLFO",
  22: "freqModLFO",
  23: "delayVibLFO",
  24: "freqVibLFO",
  25: "delayModEnv",         // timecents: delay until attackphase starts. default: -12000
  26: "attackModEnv",        // timecents: attack time. default: -12000
  27: "holdModEnv",          // timecents: hold time. default: -12000
  28: "decayModEnv",         // timecents: decay time. default: -12000
  29: "sustainModEnv",       // in 0.1% units: sustain level. default: 0 = full level, per mille, clamp(0, 1000),
  30: "releaseModEnv",       // timecents: decay time. default: -12000
  31: "keyNumToModEnvHold",
  32: "keyNumToModEnvDecay",
  33: "delayVolEnv",
  34: "attackVolEnv",
  35: "holdVolEnv",
  36: "decayVolEnv",
  37: "sustainVolEnv",
  38: "releaseVolEnv",
  39: "keyNumToVolEnvHold",
  40: "keyNumToVolEnvDecay",
  41: "instrument",
  42: "reserved1",
  43: "keyRange",
  44: "velRange",
  45: "startloopAddrsCoarseOffset",
  46: "keyNum",
  47: "velocity",
  48: "initialAttenuation",
  49: "reserved2",
  50: "endloopAddrsCoarseOffset",
  51: "coarseTune",
  52: "fineTune",
  53: "sampleID",
  54: "sampleModes",
  55: "reserved3",
  56: "scaleTuning",
  57: "exclusiveClass",
  58: "overridingRootKey",
  59: "unused5",
  60: "endOper"
}

/**
 * Calculates the resolved value for a specific SoundFont generator across instrument and preset zones.
 *
 * @since 1.0.0
 *
 * @param {number} index      The numeric index of the SF2 generator.
 * @param {Object} izone      The active instrument zone object.
 * @param {Object} instrument The parent instrument object containing optional global zones.
 * @param {Object} pzone      The active preset zone object.
 * @param {Object} preset     The parent preset object containing optional global zones.
 * @return {number} The combined absolute and relative generator value.
 */
const getGeneratorValue = (index, izone, instrument, pzone, preset) => {
  /*
8.5 Precedence and Absolute and Relative values.
Most SoundFont generators are available at both the Instrument and Preset Levels, as well as having a default value.
Generators at the Instrument Level are considered “absolute” and determine an actual physical value for the associated
synthesis parameter, which is used instead of the default. For example, a value of 1200 for the attackVolEnv generator
would produce an absolute time of 1200 timecents or 2 seconds of attack time for the volume envelope, instead of the
default value of -12000 timecents or 1 msec.
Generators at the Preset Level are instead considered “relative” and additive to all the default or instrument level generators
within the Preset Zone. For example, a value of 2400 timecents for the attackVolEnv generator in a preset zone containing
an instrument with two zones, one with the default attackVelEnv and one with an absolute attackVolEnv generator value of
1200 timecents would cause the default zone to actually have a value of -9600 timecents or 4 msec, and the other to have a
value of 3600 timecents or 8 seconds attack time.
  */
  const defaultValue = DEFAULT_GENERATOR_VALUES[index]
  if (typeof defaultValue !== "number") {
    throw new Error(`no default value found for generator with index ${index}`)
  }
  // save generators to dedicated variables to make typescript happy
  const izoneGenerator = izone.generators[index]
  const izoneGlobalGenerator = instrument.globalZone?.generators?.[index]

  const pzoneGenerator = pzone?.generators?.[index]
  const pzoneGlobalGenerator = preset.globalZone?.generators?.[index]
  const izoneValue =
    izoneGenerator && "value" in izoneGenerator
      ? izoneGenerator.value
      : undefined
  const izoneGlobalValue =
    izoneGlobalGenerator && "value" in izoneGlobalGenerator
      ? izoneGlobalGenerator.value
      : undefined
  const pzoneValue =
    pzoneGenerator && "value" in pzoneGenerator
      ? pzoneGenerator.value
      : undefined
  const pzoneGlobalValue =
    pzoneGlobalGenerator && "value" in pzoneGlobalGenerator
      ? pzoneGlobalGenerator.value
      : undefined
  const absoluteValue = izoneValue ?? izoneGlobalValue ?? defaultValue
  const relativeValue = pzoneValue ?? pzoneGlobalValue ?? 0
  /* if (index === 38) {
    console.log('get 38', absoluteValue, relativeValue);
  } */
  return absoluteValue + relativeValue
}

/**
 * Checks whether a default value exists for a given SoundFont generator index.
 *
 * @since 1.0.0
 *
 * @param {number|string} index The generator index to check.
 * @return {boolean} True if a default value is defined, false otherwise.
 */
const hasDefaultValue = index => {
  return DEFAULT_GENERATOR_VALUES[index] !== undefined
}

/**
 * Collects and resolves all applicable generator values for an instrument/preset zone pair.
 *
 * @since 1.0.0
 *
 * @param {Object} izone  The active instrument zone object.
 * @param {Object} pzone  The active preset zone object.
 * @param {Object} preset The parent preset object.
 * @return {Object<string, number>} Object mapping generator names to their computed values.
 */
const getGeneratorValues = (izone, pzone, preset) => {
  return Object.fromEntries(
    Array.from(
      new Set(
        [
          Object.keys(preset.globalZone?.generators ?? {}),
          Object.keys(pzone.generators),
          Object.keys(pzone.instrument.globalZone?.generators ?? {}),
          Object.keys(izone.generators)
        ].flat()
      )
    )
      .filter(hasDefaultValue)
      .map(key => [
        generators[key],
        getGeneratorValue(parseInt(key), izone, pzone.instrument, pzone, preset)
      ])
  )
}
