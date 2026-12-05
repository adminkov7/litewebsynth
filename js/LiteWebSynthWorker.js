/**
 * WebAudio Synthesizer Clock & MIDI Parser Web Worker for LiteWebSynth.
 *
 * Runs an isolated background interval timer for the MIDI lookahead scheduler
 * and performs off-main-thread Standard MIDI File (SMF) binary parsing.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * Active interval timer identifier.
 *
 * @since 1.1.3
 * @type {number|null}
 */
let timerId = null;

/**
 * Reads an unsigned 16-bit big-endian integer from a byte array.
 *
 * @since 1.1.3
 *
 * @param {Uint8Array} s Byte array buffer.
 * @param {number}     i Starting byte offset.
 * @return {number} Parsed 16-bit unsigned integer.
 */
function Get2(s, i) {
  return (s[i] << 8) + s[i + 1];
}

/**
 * Reads an unsigned 24-bit big-endian integer from a byte array.
 *
 * @since 1.1.3
 *
 * @param {Uint8Array} s Byte array buffer.
 * @param {number}     i Starting byte offset.
 * @return {number} Parsed 24-bit unsigned integer.
 */
function Get3(s, i) {
  return (s[i] << 16) + (s[i + 1] << 8) + s[i + 2];
}

/**
 * Reads an unsigned 32-bit big-endian integer from a byte array.
 *
 * @since 1.1.3
 *
 * @param {Uint8Array} s Byte array buffer.
 * @param {number}     i Starting byte offset.
 * @return {number} Parsed 32-bit unsigned integer.
 */
function Get4(s, i) {
  return (s[i] << 24) + (s[i + 1] << 16) + (s[i + 2] << 8) + s[i + 3];
}

/**
 * Decodes an ASCII string of a specified length from a byte array.
 *
 * @since 1.1.3
 *
 * @param {Uint8Array} s   Byte array buffer.
 * @param {number}     i   Starting byte offset.
 * @param {number}     len Number of bytes to read.
 * @return {string} Decoded string.
 */
function GetStr(s, i, len) {
  return String.fromCharCode.apply(null, s.slice(i, i + len));
}

/**
 * Extracts a slice of bytes from a Uint8Array as a standard JavaScript Array.
 *
 * @since 1.1.3
 *
 * @param {Uint8Array} s   Byte array buffer.
 * @param {number}     i   Starting byte offset.
 * @param {number}     len Number of bytes to extract.
 * @return {Array<number>} Extracted byte values.
 */
function GetParams(s, i, len) {
  return Array.from(s.slice(i, i + len));
}

/**
 * Parses a Standard MIDI File (SMF Format 0, 1, or 2) binary buffer into timed
 * playback events, tempo maps, time signatures, and free channel lists.
 *
 * @since 1.1.3
 *
 * @param {ArrayBuffer} data Raw binary MIDI file data.
 * @return {Object|null} Parsed song payload or null if header is invalid.
 */
function parseMIDIBuffer(data) {
  const timeSignature = [];
  const channels = new Array(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15);

  let datalen = 0;
  let datastart = 0;
  let runst = 0x90;

  /**
   * Parses a Standard MIDI File variable-length quantity (VLQ) delta-time value.
   *
   * @param {Uint8Array} s Byte array buffer.
   * @param {number}     i Starting byte offset.
   * @return {number} Decoded variable-length integer value.
   */
  function Delta(s, i) {
    let v = 0;
    let d;
    datalen = 1;

    while (s[i] !== undefined && ((d = s[i]) & 0x80)) {
      v = (v << 7) + (d & 0x7f);
      ++datalen;
      ++i;
    }

    d = s[i];
    if (d === undefined) {
      return 0;
    }

    return (v << 7) + d;
  }

  /**
   * Parses a single MIDI track event and appends it to the song structure.
   *
   * @param {Object}        song Target song object storing parsed events and metadata.
   * @param {number}        tick Current cumulative MIDI tick timestamp.
   * @param {Uint8Array}    s    Track byte array buffer.
   * @param {number}        i    Current byte offset within the track buffer.
   * @return {number} Returns 1 if End-of-Track (0x2F) meta event is encountered, otherwise 0.
   */
  function Msg(song, tick, s, i) {
    let v = s[i];
    datalen = 1;
    if ((v & 0x80) === 0) {
      v = runst;
      datalen = 0;
    }
    runst = v;
    switch (v & 0xf0) {
      case 0xc0:
      case 0xd0: {
        const ch = v & 0xf0 >> 4;
        const idx = channels.indexOf(ch);
        if (-1 !== idx) channels.splice(idx, 1);
        song.ev.push({ t: tick, m: [v, s[i + datalen]] });
        datalen += 1;
        break;
      }
      case 0xf0:
        switch (v) {
          case 0xf0:
          case 0xf7: {
            const len = Delta(s, i + 1);
            datastart = 1 + datalen;
            const exd = Array.from(s.slice(i + datastart, i + datastart + len));
            exd.unshift(0xf0);
            song.ev.push({ t: tick, m: exd });
            datalen += len + 1;
            break;
          }
          case 0xff: {
            const len = Delta(s, i + 2);
            datastart = 2 + datalen;
            datalen = len + datalen + 2;
            switch (s[i + 1]) {
              case 0x01:
                song.metatext += GetStr(s, i + datastart, datalen - 3);
                break;
              case 0x02:
                song.copyright += GetStr(s, i + datastart, datalen - 3);
                break;
              case 0x03:
                break;
              case 0x2f:
                return 1;
              case 0x51: {
                const val = Math.floor(60000000 / Get3(s, i + 3));
                song.ev.push({ t: tick, m: [0xff51, val] });
                if (undefined === song.tempoBPM) song.tempoBPM = val;
                timeSignature.push({ type: 0xff, subtype: 0x51, tick: tick, tempoBPM: val });
                break;
              }
              case 0x58:
                timeSignature.push({ type: 0xff, subtype: 0x58, tick: tick, timeSignature: GetParams(s, i + datastart, datalen - 3) });
                break;
            }
            break;
          }
        }
        break;
      default:
        song.ev.push({ t: tick, m: [v, s[i + datalen], s[i + datalen + 1]] });
        datalen += 2;
    }
    return 0;
  }

  const s = new Uint8Array(data);
  let idx = 0;
  const hd = s.slice(0, 4);
  if (hd.toString() !== "77,84,104,100") { // MThd
    return null;
  }

  let len = Get4(s, 4);
  const typeMidi = Get2(s, 8);
  const numtrk = Get2(s, 10);
  const ppqn = Get2(s, 12);

  let maxTick = 0;
  const tb = ppqn * 4;
  idx = len + 8;
  const song = { copyright: "", metatext: "", text: "", tempo: "", timebase: tb, ev: [] };

  for (let tr = 0; tr < numtrk; ++tr) {
    const trkHd = s.slice(idx, idx + 4);
    len = Get4(s, idx + 4);

    if (trkHd.toString() === "77,84,114,107") { // MTrk
      let tick = 0;
      let j = 0;

      for (;;) {
        if (j >= len || (idx + 8 + j) >= s.length) {
          break;
        }

        tick += Delta(s, idx + 8 + j);

        if (Number.isNaN(datalen) || Number.isNaN(j) || Number.isNaN(tick)) {
          break;
        }

        j += datalen;

        if (j >= len || (idx + 8 + j) >= s.length) {
          break;
        }

        const e = Msg(song, tick, s, idx + 8 + j);
        j += datalen;

        if (e) break;
      }

      if (tick > maxTick) maxTick = tick;
    }
    idx += len + 8;
  }

  // Swap array elements
  for (let i = 0; i < timeSignature.length; i++) {
    if (timeSignature[i + 1] &&
      timeSignature[i].tick === timeSignature[i + 1].tick &&
      81 === timeSignature[i].subtype &&
      88 === timeSignature[i + 1].subtype) {
      [timeSignature[i], timeSignature[i + 1]] = [timeSignature[i + 1], timeSignature[i]];
    }
  }
  // Delete duplicate record
  for (let i = 0; i < timeSignature.length; i++) {
    if (timeSignature[i + 1] &&
      timeSignature[i].tick === timeSignature[i + 1].tick &&
      timeSignature[i].subtype === timeSignature[i + 1].subtype) {
      timeSignature.splice(i, 1);
      break;
    }
  }

  song.ev.sort((x, y) => x.t - y.t);

  return {
    song: song,
    typeMidi: typeMidi,
    ppqn: ppqn,
    maxTick: maxTick,
    timeSignature: timeSignature,
    channelsFree: channels
  };
}

/**
 * Handles control and parsing commands from the main synthesizer thread.
 *
 * @since 1.1.3
 *
 * @param {MessageEvent} e Incoming message event.
 * @return {void}
 */
self.onmessage = function(e) {
  if (e.data === "Start" && !timerId) {
    timerId = setInterval(() => {
      self.postMessage("Tick");
    }, 25);
  } else if (e.data === "Stop" && timerId) {
    clearInterval(timerId);
    timerId = null;
  } else if (e.data && e.data.type === "ParseMIDI") {
    const parsed = parseMIDIBuffer(e.data.buffer);
    self.postMessage({
      type: "MIDIParsed",
      payload: parsed
    });
  } else if (e.data && e.data.type === "SaveSF2") {
    saveSoundFontInWorker(e.data.payload)
      .then((savedId) => {
        self.postMessage({ type: "SF2Saved", requestId: e.data.requestId, savedId: savedId });
      })
      .catch((err) => {
        self.postMessage({ type: "SF2SaveError", requestId: e.data.requestId, error: err.message });
      });
  }
};

/**
 * Extracts lightweight SoundFont headers and saves the full 1.3+ GB SoundFont Blob
 * into IndexedDB in the background worker thread without freezing the UI.
 *
 * @since 1.1.3
 * @async
 * @param {Object} payload { name, blob, existingId, dbConfig }
 * @return {Promise<number|string>} Saved record ID.
 */
async function saveSoundFontInWorker(payload) {
  const { name, blob, existingId, dbConfig } = payload;
  const cleanFileName = name.substring(name.lastIndexOf("/") + 1);

  // 1. Fast lookup of the LIST sdta section in a single pass over the first 64 KB (0.1 ms instead of a series of awaits)
  const scanSize = Math.min(65536, blob.size);
  const headBuf = await blob.slice(0, scanSize).arrayBuffer();
  const view = new DataView(headBuf);

  const riffId = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (riffId !== "RIFF") {
    throw new Error("Invalid RIFF header in SoundFont");
  }

  let sdtaListStart = 0;
  let sdtaLength = 0;
  let offset = 12;

  while (offset + 12 <= headBuf.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
    const size = view.getUint32(offset + 4, true);

    if (id === "LIST") {
      const listType = String.fromCharCode(
        view.getUint8(offset + 8),
        view.getUint8(offset + 9),
        view.getUint8(offset + 10),
        view.getUint8(offset + 11)
      );
      if (listType === "sdta") {
        sdtaListStart = offset;
        sdtaLength = size;
        break;
      }
    }
    offset += 8 + size + (size % 2);
  }

  // Fallback option if INFO exceeds 64 KB
  if (sdtaListStart === 0) {
    offset = 12;
    while (offset < blob.size) {
      if (blob.size - offset < 8) break;
      const chunkHead = await blob.slice(offset, offset + 12).arrayBuffer();
      const cView = new DataView(chunkHead);
      const id = String.fromCharCode(cView.getUint8(0), cView.getUint8(1), cView.getUint8(2), cView.getUint8(3));
      const size = cView.getUint32(4, true);
      if (id === "LIST") {
        const listType = String.fromCharCode(cView.getUint8(8), cView.getUint8(9), cView.getUint8(10), cView.getUint8(11));
        if (listType === "sdta") {
          sdtaListStart = offset;
          sdtaLength = size;
          break;
        }
      }
      offset += 8 + size + (size % 2);
    }
  }

  if (sdtaListStart === 0) {
    throw new Error("Section LIST sdta not found in SoundFont");
  }

  const fakeSdtaHeader = new Uint8Array([
    76, 73, 83, 84,     // 'LIST'
    16, 0, 0, 0,        // LIST chunk size = 16 bytes
    115, 100, 116, 97,  // 'sdta'
    115, 109, 112, 108, // 'smpl'
    4, 0, 0, 0,         // Size of subchunk smpl = 4 bytes
    0, 0, 0, 0          // Empty audio data (4 bytes)
  ]);

  const lightBlob = new Blob([
    blob.slice(0, sdtaListStart),
    fakeSdtaHeader,
    blob.slice(sdtaListStart + 8 + sdtaLength)
  ], { type: "application/x-soundfont" });

  const allBuffer = await lightBlob.arrayBuffer();
  const structureUint8Array = new Uint8Array(allBuffer);

  // 2. Open IndexedDB directly within a worker and save a gigabyte-sized Blob in the background
  const db = await new Promise((resolve, reject) => {
    const req = self.indexedDB.open(dbConfig.name, dbConfig.version);
    req.onsuccess = (ev) => resolve(ev.target.result);
    req.onerror = (ev) => reject(ev.target.error);
  });

  let targetId = existingId;
  if (targetId === null || targetId === undefined) {
    targetId = await new Promise((resolve) => {
      const tx = db.transaction([dbConfig.store_sf2], "readonly");
      const index = tx.objectStore(dbConfig.store_sf2).index(dbConfig.idx_sf2);
      const req = index.getKey(cleanFileName);
      req.onsuccess = (ev) => resolve(ev.target.result || null);
      req.onerror = () => resolve(null);
    });
  }

  const isUpdate = targetId !== null && targetId !== undefined;

  const savedId = await new Promise((resolve, reject) => {
    const tx = db.transaction([dbConfig.store_sf2], "readwrite");
    const store = tx.objectStore(dbConfig.store_sf2);

    const soundFontRecord = {
      name: cleanFileName,
      size: blob.size,
      addedAt: new Date().toISOString(),
      is_modified: isUpdate ? 1 : 0,
      fileObj: blob,
      structure: structureUint8Array
    };

    if (isUpdate) {
      soundFontRecord.id = targetId;
    }

    const req = store.put(soundFontRecord);
    req.onsuccess = (ev) => resolve(ev.target.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });

  db.close();
  return savedId;
}
