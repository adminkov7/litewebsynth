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
 * Splits a musical note string into pitch class, accidental, and octave tokens.
 *
 * @since 1.0.0
 *
 * @param {string} note The note string (e.g., "C#4", "Bb3").
 * @return {Array<string|number|undefined>} Tuple of `[pitchClass, accidental, octave]`, or an empty array if invalid.
 */
const tokenizeNote = note => {
  if (typeof note !== "string") {
    return []
  }
  const [pc, acc = "", oct] =
    note.match(/^([a-gA-G])([#bs]*)([0-9])?$/)?.slice(1) || []
  if (!pc) {
    return []
  }
  return [pc, acc, oct ? Number(oct) : undefined]
}

/**
 * Semitone offsets for note accidental characters.
 *
 * @since 1.0.0
 * @type {Object<string, number>}
 */
const accs = { "#": 1, b: -1, s: 1 }

/**
 * Converts a note name or MIDI number into a numeric MIDI note value.
 *
 * @since 1.0.0
 *
 * @param {string|number} note The note string (e.g., "A4") or MIDI number.
 * @return {number} The corresponding MIDI note number.
 */
const toMidi = note => {
  if (typeof note === "number") {
    return note
  }
  const [pc, acc, oct] = tokenizeNote(note)
  if (!pc) {
    throw new Error('not a note: "' + note + '"')
  }
  const chroma = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[pc.toLowerCase()]
  const offset = acc?.split("").reduce((o, char) => o + accs[char], 0) || 0
  return (Number(oct) + 1) * 12 + chroma + offset
}

/**
 * Converts SoundFont timecents to seconds.
 *
 * @since 1.0.0
 *
 * @param {number} timecents The duration in timecents.
 * @return {number} The duration in seconds.
 */
const tc2s = timecents => Math.pow(2, timecents / 1200)

/**
 * Rounds a floating-point number to a specified number of decimal places.
 *
 * @since 1.0.0
 *
 * @param {number} n      The number to round.
 * @param {number} digits The number of decimal digits to keep.
 * @return {number} The rounded number.
 */
const precision = (n, digits) => {
  const factor = Math.pow(10, digits)
  return Math.round(n * factor) / factor
}
