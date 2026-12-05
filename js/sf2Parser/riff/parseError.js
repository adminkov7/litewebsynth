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
 * Error class used for all errors encountered during the parsing of the SoundFont 2 file.
 */
class ParseError extends Error {
  constructor(message, expected, received) {
    super(
      `${message}${
        expected && received
          ? `, expected ${expected}, received ${received}`
          : ``
      }`
    )
    this.err = `${message}${
        expected && received
          ? `, expected ${expected}, received ${received}`
          : ``
      }`;
    document.getElementById("inform_panel").style.color = "red";
    document.getElementById("inform_panel").innerHTML = "file .sf2 is corrupted";
  }
}
