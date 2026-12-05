/**
 * Description: This is a SoundFont2 parser.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     Mrtenz <https://github.com/Mrtenz/soundfont2>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

/**
 * Get all instrument headers from a `inst` sub-chunk.
 *
 * @param {SF2Chunk} chunk - The input chunk
 */
const getInstrumentHeaders = chunk => {
  if (chunk.id !== "inst") {
    throw new ParseError("Unexpected chunk ID", `'inst'`, `'${chunk.id}'`)
  }

  if (chunk.length % SF_INSTRUMENT_HEADER_SIZE) {
    throw new ParseError(`Invalid size for the 'inst' sub-chunk`)
  }

  return chunk.iterate(iterator => {
    return {
      name: iterator.getString(),
      bagIndex: iterator.getInt16()
    }
  })
}
