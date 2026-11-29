/**
 * Description: Manage SoundFontsDB storage on the user's local computer.
 * Designed to store selected sound fonts in ArrayBuffer format.
 *
 * @package     LiteWebSynth
 * @category    module js
 * @author      Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @copyright   2024 Oleg Klenitsky
 * @license     GPL-2.0-or-later
 */

var SoundFontsDB; // Global variable for the database

/**
 * Downloads 11 MIDI benchmark files from the cloud server and stores them
 * directly into the monolithic IndexedDB table ('mid_files').
 *
 * Architectural Steps:
 * 1. Downloads the primary calibration file ('ws.mid') and preloads it into the synth.
 * 2. Saves 'ws.mid' into LWS_DB.store_mid, combining metadata and binary ArrayBuffer in one record.
 * 3. Iterates through the remaining 10 test files, downloads their binary bodies,
 *    and bulk-imports them into the same monolithic store ('mid_files').
 *
 * @async
 * @function lwsDownloadBenchmarksToIndexedDB
 * @throws {Error} If the cloud server responds with an HTTP error status or fetch fails.
 * @returns {Promise<void>} Resolves when all 11 files are successfully cached in the DB.
 */
async function lwsDownloadBenchmarksToIndexedDB() {
  const baseUrl = 'https://adminkov.bcr.by/lws-benchmarks/';
  const updatePanel = (text) => { if (LWS_UI && LWS_UI.informPanel) LWS_UI.informPanel.textContent = text; };

  const remainingBenchmarkFiles = [
    "balance.mid",
    "expression.mid",
    "modulation.mid",
    "panpos.mid",
    "pitchbend.mid",
    "softpedal.mid",
    "sostenuto.mid",
    "sustain.mid",
    "velocity.mid",
    "volume.mid"
  ];

  try {
    // --- STEP 0: ARCHITECTURAL CHECK ---
    const alreadyDownloaded = await new Promise((resolve) => {
      const tx = SoundFontsDB.transaction([LWS_DB.store_mid], 'readonly');
      const store = tx.objectStore(LWS_DB.store_mid);

      // FIXED: Requesting index via identical centralized variable LWS_DB.idx_mid ('mid_idx')
      const index = store.index(LWS_DB.idx_mid);

      const getReq = index.get('ws.mid');
      getReq.onsuccess = () => resolve(!!getReq.result);
      getReq.onerror = () => resolve(false);
    });

    if (alreadyDownloaded) {
      console.log("%c[LWS-CLOUD] All 11 benchmarks are already cached in IndexedDB. Skipping cloud download.", "color: #A0A378; font-weight: bold;");
      return;
    }

    updatePanel("Downloading the ws.mid calibration test");
    console.log("[LWS-CLOUD] Downloading the ws.mid calibration test");

    const resWs = await fetch(`${baseUrl}ws.mid`);
    if (!resWs.ok) throw new Error('Failed to download ws.mid');
    const wsBuffer = await resWs.arrayBuffer();

    if (typeof synth !== 'undefined' && synth.loadMIDI) {
      await synth.loadMIDI(wsBuffer);
    }

    await new Promise((resolve, reject) => {
      const tx = SoundFontsDB.transaction([LWS_DB.store_mid], 'readwrite');
      const store = tx.objectStore(LWS_DB.store_mid);

      store.put({
        name: 'ws.mid',
        type: 'calibration',
        fileData: wsBuffer
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    console.log("[LWS-CLOUD] The ws.mid file is saved in IndexedDB.");
    updatePanel("Loading 10 test MIDI files");

    for (const file of remainingBenchmarkFiles) {
      try {
        console.log(`[LWS-CLOUD] Loading test: ${file}...`);
        const res = await fetch(`${baseUrl}${file}`);
        if (!res.ok) throw new Error(`Server response status: ${res.status}`);

        const buffer = await res.arrayBuffer();

        await new Promise((resolve, reject) => {
          const tx = SoundFontsDB.transaction([LWS_DB.store_mid], 'readwrite');
          const store = tx.objectStore(LWS_DB.store_mid);

          store.put({
            name: file,
            type: 'benchmark',
            fileData: buffer
          });

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });

        console.log(`[LWS-CLOUD] Test ${file} successfully imported.`);
      } catch (e) {
        console.error(`Background file download error ${file}:`, e);
      }
    }

    updatePanel("All benchmarks uploaded to IndexedDB");
    console.log("%c[LWS-CLOUD] Import of 11 files into mid_files is now complete.", "color: #00ff00; font-weight: bold;");

  } catch (err) {
    console.error("[LWS-CLOUD] Critical error downloading benchmarks:", err);
    updatePanel("Failed to download tests from the cloud.");
  }
}

/**
 * Initializes the simplified IndexedDB storage structure (Version 2)
 * with object stores and unique indexes for SoundFont and MIDI files.
 *
 * @since  1.0.0
 * @return {Promise<IDBDatabase>} Resolves with the active IndexedDB database connection.
 */
function initSoundFontsDB() {
  return new Promise((resolve, reject) => {
    console.log(`[LWS-DB] Opening database: ${LWS_DB.name}, version: ${LWS_DB.version}`);

    const request = indexedDB.open(LWS_DB.name, LWS_DB.version);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      console.log("[LWS-DB] Upgrade needed. Rebuilding object stores...");

      // SOUNDFONTS STORE
      if (!db.objectStoreNames.contains(LWS_DB.store_sf2)) {
        const sf2Store = db.createObjectStore(LWS_DB.store_sf2, { keyPath: 'id', autoIncrement: true });
        // FIXED: Using your final index constant 'sf2_idx'
        sf2Store.createIndex(LWS_DB.idx_sf2, 'name', { unique: true });
        console.log(`[LWS-DB] Created new store: ${LWS_DB.store_sf2} with index: ${LWS_DB.idx_sf2}`);
      }

      // MIDI STORE
      if (!db.objectStoreNames.contains(LWS_DB.store_mid)) {
        const midiStore = db.createObjectStore(LWS_DB.store_mid, { keyPath: 'id', autoIncrement: true });
        // FIXED: Using your final index constant 'mid_idx'
        midiStore.createIndex(LWS_DB.idx_mid, 'name', { unique: true });
        console.log(`[LWS-DB] Created new store: ${LWS_DB.store_mid} with index: ${LWS_DB.idx_mid}`);
      }
    };

    request.onsuccess = (event) => {
      SoundFontsDB = event.target.result;
      console.log("[LWS-DB] Database connection established and ready for use.");
      resolve(SoundFontsDB);
    };

    request.onerror = (event) => {
      console.error("[LWS-DB] Critical database connection error:", event.target.error);
      reject(event.target.error);
    };
  });
}

/**
 * Retrieves the binary ArrayBuffer of a test MIDI file from IndexedDB by its name.
 *
 * @since  1.0.0
 * @param  {string} midiName File name of the MIDI test (for example, 'sustain.mid').
 * @return {Promise<ArrayBuffer>} Resolves with the raw MIDI file buffer.
 */
window.getMidiTest = function(midiName) {
    return new Promise((resolve, reject) => {
        // 1. Opening a transaction for the 'mid_files' table
        const tx = SoundFontsDB.transaction([LWS_DB.store_mid], "readonly");
        const store = tx.objectStore(LWS_DB.store_mid);

        // 2. ENABLING THE INDEX: You must search by name, not by ID
        const index = store.index(LWS_DB.idx_mid);

        // 3. We perform a search by the text-based filename (for example: "sostenuto.mid")
        const req = index.get(midiName);

        req.onsuccess = () => {
            if (req.result) {
                // If the record is found, we extract the binary data from the fileData field.
                // If necessary, we unpack from a Blob or return an ArrayBuffer.
                const data = req.result.fileData;
                resolve(data);
            } else {
                reject(new Error(`Test "${midiName}" not found in repository`));
            }
        };

        req.onerror = (e) => {
            console.error(`[LWS-DB-ERROR] Error reading MIDI test ${midiName}:`, e.target.error);
            reject(e.target.error);
        };
    });
};

/**
 * Retrieves a list of all stored MIDI benchmark records from the 'mid_idx' index.
 *
 * @since  1.0.0
 * @return {Promise<Array<Object>>} Resolves with an array of MIDI test records sorted by name.
 */
window.getMidiTestsList = function() {
    return new Promise((resolve, reject) => {
        // 1. Open a transaction STRICTLY for the 'mid_files' table.
        const tx = SoundFontsDB.transaction([LWS_DB.store_mid], "readonly");
        const store = tx.objectStore(LWS_DB.store_mid);

        // 2. We are attaching your unique index 'mid_idx'
        const index = store.index(LWS_DB.idx_mid);

        // 3. We request all files, sorted by index (by name)
        const req = index.getAll();

        req.onsuccess = () => resolve(req.result);
        req.onerror = (e) => reject(e.target.error);
    });
};

/**
 * Deletes a SoundFont record from the monolithic IndexedDB store ('sf2_files')
 * by its file name using a fast index lookup.
 *
 * @since  1.0.0
 * @param  {string} fileName The name of the SoundFont file to delete.
 * @return {void}
 */
function delSoundFontsFromDB(fileName) {
  console.log(`[LWS-DB] Initiating deletion for SoundFont: "${fileName}"`);

  // Open only one transaction for the single unified store
  const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
  const store = transaction.objectStore(LWS_DB.store_sf2);

  // Access the fast index 'sf2_idx' to avoid looping via slow openCursor()
  const index = store.index(LWS_DB.idx_sf2);
  const getReq = index.get(fileName);

  getReq.onsuccess = function(e) {
    const record = e.target.result;

    if (record && record.id) {
      // Deleting by ID removes the entire monolithic object at once (meta, structure, and heavy Blob)
      store.delete(record.id);
      console.log(`[LWS-SUCCESS] SoundFont "${fileName}" (ID: ${record.id}) successfully removed from DB.`);
    } else {
      console.warn(`[LWS-DB] Deletion aborted: SoundFont "${fileName}" not found in store.`);
    }
  };

  transaction.oncomplete = function() {
    console.log(`[LWS-DB] Deletion transaction completed for: "${fileName}"`);
  };

  transaction.onerror = function(event) {
    console.error(`[LWS-DB] Error during SoundFont deletion transaction:`, event.target.error);
  };
}

/**
 * Finds the 'smpl' chunk and creates a lightweight copy of the SoundFont
 * (1-3 MB) with a valid 24-byte dummy audio section while preserving header structure.
 *
 * @since  1.0.0
 * @async
 * @throws {Error} If the RIFF header is invalid or the 'LIST sdta' section is missing.
 * @param  {Blob} fullBlob Full binary SoundFont Blob.
 * @return {Promise<{lightBlob: Blob, smplGlobalOffset: number}>} Lightweight Blob and absolute sample offset.
 */
async function prepareLightweightBlob(fullBlob) {
  const headerSlice = fullBlob.slice(0, 12);
  const headerBuf = await headerSlice.arrayBuffer();
  const view = new DataView(headerBuf);

  const riffId = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (riffId !== "RIFF") {
    throw new Error("Invalid format RIFF");
  }

  let sdtaListStart = 0;
  let sdtaLength = 0;
  let offset = 12;

  // We search for the LIST sdta section throughout the entire file by jumping [from one location to another].
  while (offset < fullBlob.size) {
    if (fullBlob.size - offset < 8) break;

    const chunkHead = fullBlob.slice(offset, offset + 8);
    const headBuf = await chunkHead.arrayBuffer();
    if (headBuf.byteLength < 8) break;

    const headView = new DataView(headBuf);
    const id = String.fromCharCode(headView.getUint8(0), headView.getUint8(1), headView.getUint8(2), headView.getUint8(3));
    const size = headView.getUint32(4, true);

    if (id === "LIST") {
      const typeSlice = fullBlob.slice(offset + 8, offset + 12);
      const typeBuf = await typeSlice.arrayBuffer();
      const typeView = new DataView(typeBuf);
      const listType = String.fromCharCode(typeView.getUint8(0), typeView.getUint8(1), typeView.getUint8(2), typeView.getUint8(3));

      if (listType === "sdta") {
        sdtaListStart = offset;
        sdtaLength = size;
        break;
      }
    }
    offset += 8 + size + (size % 2);
  }

  if (sdtaListStart === 0) {
    throw new Error("Section LIST sdta not found in SoundFont");
  }

  // We create a fake, yet 100% structurally valid, LIST sdta smpl section (exactly 24 bytes).
  const fakeSdtaHeader = new Uint8Array([
    76, 73, 83, 84,     // 'LIST'
    16, 0, 0, 0,        // LIST chunk size = 16 bytes
    115, 100, 116, 97,  // 'sdta'
    115, 109, 112, 108, // 'smpl'
    4, 0, 0, 0,         // Size of subchain smpl = 4 bytes
    0, 0, 0, 0          // Empty audio data (4 bytes)
  ]);

  // We put together a lightweight file. The resulting file is 1–3 MB in size.
  const lightBlob = new Blob([
    fullBlob.slice(0, sdtaListStart),                // Part 1: INFO chunk
    fakeSdtaHeader,                                  // Part 2: Our micro audio dummy plug
    fullBlob.slice(sdtaListStart + 8 + sdtaLength)   // Part 3: pdta chunk (presets)
  ], { type: "application/x-soundfont" });

  return {
    lightBlob,
    smplGlobalOffset: sdtaListStart + 12 + 8 // Absolute displacement of sounds in the original file
  };
}

/**
 * Retrieves a SoundFont record (both binary structure and file Blob)
 * from the monolithic 'sf2_files' store by its file name using the 'sf2_idx' index.
 *
 * @since  1.0.0
 * @param  {string} fileName The name of the SoundFont file to look up.
 * @param  {string} standard The MIDI standard context ('GM', 'GS', or 'XG').
 * @return {Promise<Object|null>} The populated LWS_SF2 state object or null if not found.
 */
function getLocalSoundFonts(fileName, standard) {
  return new Promise((resolve, reject) => {
    console.log(`[LWS-DB] Fetching SoundFont: "${fileName}" for standard [${standard}]`);

    // FIXED: Opening transaction strictly for the new monolithic 'sf2_files' store
    const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readonly');
    const store = transaction.objectStore(LWS_DB.store_sf2);

    // FIXED: Using centralized index configuration LWS_DB.idx_sf2 ('sf2_idx')
    const index = store.index(LWS_DB.idx_sf2);
    const request = index.get(fileName);

    request.onsuccess = function(e) {
      const record = e.target.result;

      if (!record) {
        console.warn(`[LWS-DB] SoundFont "${fileName}" not found in database.`);
        resolve(null);
        return;
      }

      console.log(`[LWS-SUCCESS] SoundFont "${fileName}" retrieved from DB.`);

      LWS_SF2.fileObjStruct = record.structure;
      LWS_SF2.fileObj       = record.fileObj;
      LWS_SF2.fileObjId     = record.id;
      LWS_SF2.fileObjName   = fileName;

      resolve(LWS_SF2);
    };

    request.onerror = function(event) {
      console.error(`[LWS-DB] Error fetching SoundFont "${fileName}":`, event.target.error);
      reject(event.target.error);
    };
  });
}

/**
 * Loads a SoundFont file from IndexedDB if cached, or downloads it in 15 MB HTTP Range chunks,
 * extracts its lightweight header structure, caches it in IndexedDB, and returns the parsed assets.
 *
 * @since  1.0.0
 * @async
 * @throws {Error} If the server does not support Range/Content-Length headers or chunk download fails.
 * @param  {string} fileName The name of the SoundFont file to load or download.
 * @param  {string} standard The MIDI standard directory ('GM', 'GS', or 'XG').
 * @return {Promise<{fileObjStruct: Uint8Array, fileObj: Blob}>} Parsed binary header view and full SoundFont Blob.
 */
async function getRemoteSoundFonts(fileName, standard) {
  const informPanel = document.getElementById("inform_panel");

  let localResult = null;
  try {
    localResult = await getLocalSoundFonts(fileName, standard);
  } catch (dbError) {
    console.log(`Info: File not found in local database. Proceed to download.`);
  }

  if (localResult) {
    console.log(`File ${fileName} loaded from IndexedDB.`);
    return localResult;
  }

  try {
    console.log(`File ${fileName} not found in IndexedDB. Starting torrent download...`);

    loaderSoundFonts();

    await new Promise(resolve => setTimeout(resolve, 50));

    const sf2Url = `${LiteWebSynthData.url}soundFonts/${standard}/${fileName}`;

    const headResponse = await fetch(sf2Url, { method: 'HEAD' });
    const contentLength = headResponse.headers.get('content-length');

    if (!contentLength) {
      throw new Error("Server does not support reading the file size. Partial uploads are not possible.");
    }

    const totalBytes = parseInt(contentLength, 10);
    const chunkSize = 15 * 1024 * 1024;

    let chunks = [];
    let startByte = 0;
    let receivedBytes = 0;

    while (startByte < totalBytes) {
      let endByte = Math.min(startByte + chunkSize - 1, totalBytes - 1);

      let success = false;
      let attempts = 3;
      let lastError = null;
      let buffer = null;

      while (attempts > 0 && !success) {
        try {
          const response = await fetch(sf2Url, {
            headers: { 'Range': `bytes=${startByte}-${endByte}` }
          });

          if (!response.ok && response.status !== 206) {
            throw new Error(`Server response code: ${response.status}`);
          }

          buffer = await response.arrayBuffer();
          success = true;
        } catch (fetchError) {
          attempts--;
          lastError = fetchError;
          if (attempts > 0) {
            informPanel.innerHTML = `<span style="color: #e67e22;">Network failure. Trying again in 2 seconds... (${attempts})</span>`;
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
      }

      if (!success) {
        throw new Error(`Failed to download segment ${startByte}-${endByte} after 3 attempts. Error: ${lastError.message}`);
      }

      chunks.push(new Uint8Array(buffer));

      startByte += chunkSize;
      receivedBytes += buffer.byteLength;

      let currentLoaded = Math.min(startByte, totalBytes);
      const valPercent  = Math.round((currentLoaded / totalBytes) * 100);

      updateSF2Progress("Received:", valPercent);
    }

    informPanel.innerHTML = "Assembling a file from fragments...";
    if (typeof updateSF2Progress === 'function') updateSF2Progress("Assembling file", 0);
    await new Promise(resolve => setTimeout(resolve, 150));

    const soundFontBlob = new Blob(chunks, { type: 'application/octet-stream' });

    chunks = [];
    if (globalThis.gc) globalThis.gc();

    if (typeof updateSF2Progress === 'function') updateSF2Progress("Assembling file", 100);
    await new Promise(resolve => setTimeout(resolve, 300));

    // --- ARCHITECTURAL MOVE: EXTRACT LIGHTWEIGHT STRUCTURE BEFORE SAVING TO DB ---
    informPanel.innerHTML = "Optimizing file for parser...";
    await new Promise(resolve => setTimeout(resolve, 150));

    const { lightBlob, smplGlobalOffset } = await prepareLightweightBlob(soundFontBlob);

    const allBuffer = await lightBlob.arrayBuffer();
    const uint8View = new Uint8Array(allBuffer); // Valid binary headers extracted!

    // 2. FIXED: Saving to Monolithic Store LWS_DB.store_sf2 ('sf2_files')
    informPanel.innerHTML = "Saving SoundFonts to SoundFontsDB";
    if (typeof updateSF2Progress === 'function') updateSF2Progress("Saving to IndexedDB", 50);
    await new Promise(resolve => setTimeout(resolve, 150));

    await new Promise((resolve, reject) => {
      try {
        // Open transaction strictly for the single monolithic store
        const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
        const store = transaction.objectStore(LWS_DB.store_sf2);

        const record = {
          name: fileName,
          size: soundFontBlob.size,
          addedAt: new Date().toISOString(),
          is_modified: 0,
          fileObj: soundFontBlob,
          structure: uint8View
        };

        const putRequest = store.put(record);

        putRequest.onsuccess = function() {
          if (typeof updateSF2Progress === 'function') updateSF2Progress("Done", 100);
          resolve();
        };

        putRequest.onerror = function(event) {
          reject(new Error(`Error writing record to store: ${event.target.error}`));
        };

        transaction.onerror = function(event) {
          reject(new Error(`General transaction error: ${event.target.error}`));
        };

      } catch (err) {
        reject(err);
      }
    });

    console.log(`File ${fileName} successfully saved to IndexedDB.`);

    // 3. PARSING STRUCTURE FOR IMMEDIATE LIVE LAUNCH
    informPanel.innerHTML = "Reading SoundFont structure...";
    await new Promise(resolve => setTimeout(resolve, 150));

    const parsedBuffer = parseBuffer(uint8View);
    const sf2StructureChunk = new SF2Chunk(parsedBuffer);

    if (sf2StructureChunk.subChunks && sf2StructureChunk.subChunks[1]) {
      sf2StructureChunk.subChunks[1].getSampleData = function() {
        return { globalOffset: smplGlobalOffset };
      };
    }

    informPanel.innerHTML = "Done! Launching the synthesizer...";
    await new Promise(resolve => setTimeout(resolve, 500));
    informPanel.innerHTML = "";

    // Return the fresh structure object directly to initializeLiteWebSynth
    return {
      fileObjStruct: uint8View, // Return the raw binary array to perfectly feed getLocalSoundFonts structure
      fileObj: soundFontBlob
    };

  } catch (error) {
    console.error("Ошибка в getRemoteSoundFonts:", error);
    informPanel.innerHTML = `<span style="color:red;">Error: ${error.message}</span>`;
    throw error;
  }
}

/**
 * Yields control briefly to allow the browser to unfreeze the UI and repaint DOM updates.
 *
 * @since  1.0.0
 * @return {Promise<void>} Resolves after a 50ms timeout.
 */
const uiRefresh = () => new Promise(resolve => setTimeout(resolve, 50));

/**
 * Disables main toolbar controls and renders the dual-layer SoundFont download progress bar
 * inside the information panel.
 *
 * @since  1.0.0
 * @return {void}
 */
function loaderSoundFonts() {
  ["editorBtn", "graphBtn", "sequencerBtn"].forEach(id => {
    document.getElementById(id)?.setAttribute("disabled", true);
  });

  document.getElementById("inform_panel").innerHTML = `
    <div class="loader6 progress-wrapperSF2">
      <!-- 1. First comes the progress bar (bottom layer) -->
      <progress id="progressBarSF2" max="100" value="0"></progress>

      <!-- 2. Then comes the texts (top layer, they will lie strictly ON TOP of the strip) -->
      <label id="percent" class="text-base">Received: 0%</label>
      <label id="percent-filled" class="text-filled">Received: 0%</label>
    </div>
  `;
}

/**
 * Updates the visual progress bar value, percentage labels, and CSS fill boundary
 * during SoundFont downloading and assembly.
 *
 * @since  1.0.0
 * @param  {string}        text  Status label prefix (for example, 'Received:').
 * @param  {number|string} value Completion percentage (0-100) or empty string to display text only.
 * @return {void}
 */
function updateSF2Progress(text, value) {
  const progressBar = document.getElementById('progressBarSF2');
  if (!progressBar) return;

  // 1. Set the length of the strip (0-100)
  progressBar.value = ("" !== value) ?value : 100;

  // 2. Combine the text and the percentage (for example: "Received: 45%")
  const fullText = ("" !== value) ?`${text} ${value}%` :`${text}`;

  // 3. Updating both layers of text
  document.getElementById('percent').textContent = fullText;
  document.getElementById('percent-filled').textContent = fullText;

  // 4. Move the boundary for the letter color change along with the bar
  const wrapper = document.querySelector('.progress-wrapperSF2');
  wrapper?.style.setProperty('--p', `${value}%`);
}

/**
 * Retrieves a list of all locally stored SoundFonts with their names and byte sizes.
 *
 * @since  1.0.0
 * @return {Promise<Array<{fileName: string, byteLength: number}>>} Array of stored SoundFont metadata objects.
 */
window.getSoundFontsList = function() {
  return new Promise((resolve, reject) => {
    if (!window.SoundFontsDB) return reject(new Error("DB not initialized"));
    const tx = SoundFontsDB.transaction([LWS_DB.store_1], "readonly");
    tx.objectStore(LWS_DB.store_1).getAll().onsuccess = (e) =>
        resolve(e.target.result.map(i => ({fileName: i.name, byteLength: i.size})));
  });
};
