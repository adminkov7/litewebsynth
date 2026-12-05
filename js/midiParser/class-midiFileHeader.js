/**
 * Description: Read and edit a MIDI header chunk in a given ArrayBuffer
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     nfroidure <https://github.com/nfroidure/midifile/tree/master/src>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

// Static constants
const HEADER_LENGTH = 14;
const FRAMES_PER_SECONDS = 1;
const TICKS_PER_BEAT = 2;

class MIDIFileHeader {
  /**
   * Read and edit a MIDI header chunk in a given ArrayBuffer
   * @param  {[type]} buffer [description]
   * @return {[type]}        [description]
   */
  constructor (buffer) {
    let a;
    // No buffer creating him
    if (!buffer) {
      a = new Uint8Array(HEADER_LENGTH);
      // Adding the header id (MThd)
      a[0] = 0x4d;
      a[1] = 0x54;
      a[2] = 0x68;
      a[3] = 0x64;
      // Adding the header chunk size
      a[4] = 0x00;
      a[5] = 0x00;
      a[6] = 0x00;
      a[7] = 0x06;
      // Adding the file format (1 here cause it's the most commonly used)
      a[8] = 0x00;
      a[9] = 0x01;
      // Adding the track count (1 cause it's a new file)
      a[10] = 0x00;
      a[11] = 0x01;
      // Adding the time division (192 ticks per beat)
      a[12] = 0x00;
      a[13] = 0xc0;
      // saving the buffer
      this.datas = new DataView(a.buffer, 0, HEADER_LENGTH);
      // Parsing the given buffer
    } else {
      if (!(buffer instanceof ArrayBuffer)) {
        // throw Error('Invalid buffer received.');
        errMidi.push("Invalid buffer received.')");
        document.getElementById("btn_errors").className = "btn_sequencer_blinking";
        return;
      }
      this.datas = new DataView(buffer, 0, HEADER_LENGTH);
      // Reading MIDI header chunk
      if (
        !(
          'M' === String.fromCharCode(this.datas.getUint8(0)) &&
          'T' === String.fromCharCode(this.datas.getUint8(1)) &&
          'h' === String.fromCharCode(this.datas.getUint8(2)) &&
          'd' === String.fromCharCode(this.datas.getUint8(3))
        )
      ) {
        // throw new Error('Invalid MIDIFileHeader : MThd prefix not found');
      errMidi.push("Invalid MIDIFileHeader : MThd prefix not found");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
      }
      // Reading chunk length
      if (6 !== this.datas.getUint32(4)) {
        // throw new Error('Invalid MIDIFileHeader : Chunk length must be 6');
        errMidi.push("Invalid MIDIFileHeader : Chunk length must be 6");
        document.getElementById("btn_errors").className = "btn_sequencer_blinking";
        return;
      }
    }
  }

  static get HEADER_LENGTH() {
    return HEADER_LENGTH;
  }

  static get FRAMES_PER_SECONDS() {
    return FRAMES_PER_SECONDS;
  }

  static get TICKS_PER_BEAT() {
    return TICKS_PER_BEAT;
  }

  /**
   * Get MIDI file format
   * @return {[type]} [description]
   */
  getFormat() {
    const format = this.datas.getUint16(8);
    if (0 !== format && 1 !== format && 2 !== format) {
      // throw new Error(
      //   'Invalid MIDI file : MIDI format (' +
      //     format +
      //     '),' +
      //     ' format can be 0, 1 or 2 only.'
      // );
      errMidi.push("Invalid MIDI file : MIDI format ("+format+"),"+" format can be 0, 1 or 2 only.");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
    }
    return format;
  }
  /**
   * Set MIDI file format
   * @param {[type]} format [description]
   */
  setFormat(format) {
    if (0 !== format && 1 !== format && 2 !== format) {
      // throw new Error(
      //   'Invalid MIDI format given (' +
      //     format +
      //     '),' +
      //     ' format can be 0, 1 or 2 only.'
      // );
      errMidi.push("Invalid MIDI file : MIDI format given ("+format+"),"+" format can be 0, 1 or 2 only.");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
    }
    this.datas.setUint16(8, format);
  }
  /**
   * Get Number of tracks
   * @return {[type]} [description]
   */
  getTracksCount() {
    return this.datas.getUint16(10);
  }
  /**
   * Set Number of tracks
   * @param {[type]} n [description]
   */
  setTracksCount(n) {
    return this.datas.setUint16(10, n);
  }
  /**
   * 1Tick compute
   * @param  {integers}      tempo  Microseconds per beat
   * @return {real numbers}         Microseconds per tik
   */
  getTickResolution(tempo) {
    // Frames per seconds
    if (this.datas.getUint16(12) & 0x8000) {
      return 1000000 / (this.getSMPTEFrames() * this.getTicksPerFrame());
      // Ticks per beat
    }
    // Default MIDI tempo is 120bpm, 500ms per beat
    tempo = tempo || 500000;
    return tempo / this.getTicksPerBeat();
  }
  /**
   * Time division type
   * @return {[type]} [description]
   */
  getTimeDivision() {
    if (this.datas.getUint16(12) & 0x8000) {
      return FRAMES_PER_SECONDS;
    }
    return TICKS_PER_BEAT;
  }
  /**
   * Get Ticks per beat
   * @return {[type]} [description]
   */
  getTicksPerBeat() {
    var divisionWord = this.datas.getUint16(12);
    if (divisionWord & 0x8000) {
      // throw new Error('Time division is not expressed as ticks per beat.');
      errMidi.push("Time division is not expressed as ticks per beat.");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
    }
    return divisionWord;
  }
  /**
   * Set Ticks per beat
   * @param {[type]} ticksPerBeat [description]
   */
  setTicksPerBeat(ticksPerBeat) {
    this.datas.setUint16(12, ticksPerBeat & 0x7fff);
  }
  /**
   * Frames per seconds
   * @return {[type]} [description]
   */
  getSMPTEFrames() {
    const divisionWord = this.datas.getUint16(12);
    let smpteFrames;

    if (!(divisionWord & 0x8000)) {
      return null;
      //throw new Error('Time division is not expressed as frames per seconds.');
    }
    smpteFrames = divisionWord & 0x7f00;
    if (-1 === [24, 25, 29, 30].indexOf(smpteFrames)) {
      return null;
      //throw new Error('Invalid SMPTE frames value (' + smpteFrames + ').');
    }
    return 29 === smpteFrames ? 29.97 : smpteFrames;
  }
  /**
   * [getTicksPerFrame description]
   * @return {[type]} [description]
   */
  getTicksPerFrame() {
    const divisionWord = this.datas.getUint16(12);

    if (!(divisionWord & 0x8000)) {
      errMidi.push("Time division is not expressed as frames per seconds.");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return null;
      //throw new Error('Time division is not expressed as frames per seconds.');
    }
    return divisionWord & 0x00ff;
  }
  /**
   * [setSMTPEDivision description]
   * @param {[type]} smpteFrames   [description]
   * @param {[type]} ticksPerFrame [description]
   */
  setSMTPEDivision(smpteFrames, ticksPerFrame) {
    if (29.97 === smpteFrames) {
      smpteFrames = 29;
    }
    if (-1 === [24, 25, 29, 30].indexOf(smpteFrames)) {
      errMidi.push("Invalid SMPTE frames value given (" + smpteFrames + ").");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
      // throw new Error('Invalid SMPTE frames value given (' + smpteFrames + ').');
    }
    if (0 > ticksPerFrame || 0xff < ticksPerFrame) {
      errMidi.push("Invalid ticks per frame value given (" + smpteFrames + ").");
      document.getElementById("btn_errors").className = "btn_sequencer_blinking";
      return;
      // throw new Error(
      //   'Invalid ticks per frame value given (' + smpteFrames + ').'
      // );
    }
    this.datas.setUint8(12, 0x80 | smpteFrames);
    this.datas.setUint8(13, ticksPerFrame);
  }
}
