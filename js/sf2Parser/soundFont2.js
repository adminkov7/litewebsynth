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

class SoundFont2 {
  static from(file) {
    return new SoundFont2(file)
  }

  /**
   * Accepts a chunk structure object and a File or Blob
   * @param {Object} chunk
   * @param {File|Blob} fileObj
   */
  constructor(chunk, fileObj) {
    // We store a reference to the file (`sourceFile` for legacy code, `fileObj` for the player)
    this.sourceFile = fileObj;
    this.fileObj = fileObj;

    // Protection: if, at Step 6, we passed the structure as an `sf2StructureChunk` directly
    this.chunk = chunk;

    // Extract the sub-elements (checking to see if the structure is nested)
    const subChunks = chunk.subChunks || [];

    if (subChunks.length !== 3) {
      throw new ParseError("Invalid sfbk structure", "3 chunks", `${subChunks.length} chunks`);
    }

    this.metaData = subChunks[0].getMetaData();
    this.sampleData = subChunks[1].getSampleData(); // Now, only { globalOffset } is stored here.
    this.presetData = subChunks[2].getPresetData();

    // Sets up lazy getters for getAudioData()
    this.samples = this.getSamples();
    this.instruments = this.getInstruments();
    this.presets = this.getPresets();
    this.banks = this.getBanks();
  }

  getKeyData(
    memoizedBankNumber = 0,
    memoizedPresetNumber = 0,
    memoizedKeyNumber
  ) {
    return memoize((keyNumber, bankNumber, presetNumber) => {
      const bank = this.banks[bankNumber]
      if (bank) {
        const preset = bank.presets[presetNumber]
        if (preset) {
          const presetZones = preset.zones.filter(zone =>
            this.isKeyInRange(zone, keyNumber)
          )
          if (presetZones.length > 0) {
            for (const presetZone of presetZones) {
              const instrument = presetZone.instrument
              const instrumentZones = instrument.zones.filter(zone =>
                this.isKeyInRange(zone, keyNumber)
              )
              if (instrumentZones.length > 0) {
                for (const instrumentZone of instrumentZones) {
                  const sample = instrumentZone.sample

                  // Collect base generators from zones
                  let generators = {
                    ...presetZone.generators,
                    ...instrumentZone.generators
                  }
                  const modulators = {
                    ...presetZone.modulators,
                    ...instrumentZone.modulators
                  }

                  // =========================================================================
                  // CENTRAL ARCHITECTURAL INTERCEPTOR (Global patch for all MIDI sources)
                  // Injects window.lwsEditorChanges state right into the synthesized note metadata
                  // =========================================================================
                  if (typeof lwsEditorChanges !== 'undefined' && lwsEditorChanges && Object.keys(lwsEditorChanges).length > 0) {

                    // Official SoundFont 2.04 Generator ID mapping for core engine lookups
                    const sfGeneratorMap = {
                      'startAddrsOffset': 0, 'endAddrsOffset': 1, 'startloopAddrsOffset': 2, 'endloopAddrsOffset': 3,
                      'modEnvToPitch': 7, 'modEnvToFilterFc': 11, 'initialFilterFc': 8, 'initialFilterQ': 9,
                      'delayModEnv': 21, 'attackModEnv': 22, 'holdModEnv': 23, 'decayModEnv': 24, 'sustainModEnv': 25, 'releaseModEnv': 26,
                      'delayVolEnv': 33, 'attackVolEnv': 34, 'holdVolEnv': 35, 'decayVolEnv': 36,
                      'sustainVolEnv': 37, 'releaseVolEnv': 38, // releaseVolEnv ID is 38
                      'initialAttenuation': 48, 'coarseTune': 51, 'fineTune': 52, 'sampleID': 53
                    };

                    // Find and match all accumulated draft changes for the active preset
                    for (let changeKey in lwsEditorChanges) {
                      const change = lwsEditorChanges[changeKey];

                      if (Number(change.preset) === Number(presetNumber)) {
                        const officialGenId = sfGeneratorMap[change.name];

                        if (officialGenId !== undefined) {
                          // Determine if this specific presetZone matches the modified zone index
                          // We check if presetZone is the target zone by matching its index in the array
                          const currentZoneIndex = preset.zones.indexOf(presetZone);

                          if (currentZoneIndex === Number(change.zone)) {
                            // 1. Patch the flat generators layout that the note payload carries
                            if (!generators[officialGenId]) {
                              generators[officialGenId] = { id: officialGenId, name: change.name };
                            }
                            generators[officialGenId].amount = Number(change.value);
                            generators[officialGenId].value = Number(change.value);

                            // 2. Patch text properties for UI templates rendering fallbacks
                            generators[change.name] = Number(change.value);

                            // 3. Deeper synchronization: Force-patch the root zone memory nodes properties
                            presetZone.generators[change.name] = Number(change.value);
                            if (presetZone.generators[officialGenId]) {
                              presetZone.generators[officialGenId].amount = Number(change.value);
                              presetZone.generators[officialGenId].value = Number(change.value);
                            }
                            if (presetZone[change.name] !== undefined) {
                              presetZone[change.name] = Number(change.value);
                            }

                            console.log(`[LWS-CORE-PATCH] Note key ${keyNumber}: Patched generator ID ${officialGenId} (${change.name}) = ${change.value}`);
                          }
                        }
                      }
                    }
                  }
                  // =========================================================================

                  return {
                    keyNumber,
                    preset,
                    instrument,
                    sample,
                    generators,
                    modulators
                  }
                }
              }
            }
          }
        }
      }
      return null
    })(memoizedKeyNumber, memoizedBankNumber, memoizedPresetNumber)
  }

  isKeyInRange(zone, keyNumber) {
    return (
      zone.keyRange === undefined ||
      (zone.keyRange.lo <= keyNumber && zone.keyRange.hi >= keyNumber)
    )
  }

  getBanks() {
    return this.presets.reduce((target, preset) => {
      const bankNumber = preset.header.bank
      if (!target[bankNumber]) {
        target[bankNumber] = { presets: [] }
      }
      target[bankNumber].presets[preset.header.preset] = preset
      return target
    }, [])
  }

  getPresets() {
    const { presetHeaders, presetZones, presetGenerators, presetModulators } = this.presetData
    const presets = getItemsInZone(
      presetHeaders, presetZones, presetModulators, presetGenerators,
      this.instruments, GeneratorType.Instrument
    )

    return presets
      .filter(preset => preset.header.name !== "EOP")
      .map(preset => {
        return {
          header: preset.header,
          globalZone: preset.globalZone,
          zones: preset.zones.map(zone => {
            return {
              keyRange: zone.keyRange,
              generators: zone.generators,
              modulators: zone.modulators,
              instrument: zone.reference
            }
          })
        }
      })
  }

  getInstruments() {
    const { instrumentHeaders, instrumentZones, instrumentModulators, instrumentGenerators } = this.presetData
    const instruments = getItemsInZone(
      instrumentHeaders, instrumentZones, instrumentModulators, instrumentGenerators,
      this.samples, GeneratorType.SampleId
    )

    return instruments
      .filter(instrument => instrument.header.name !== "EOI")
      .map(instrument => {
        return {
          header: instrument.header,
          globalZone: instrument.globalZone,
          zones: instrument.zones.map(zone => {
            return {
              keyRange: zone.keyRange,
              generators: zone.generators,
              modulators: zone.modulators,
              sample: zone.reference
            }
          })
        }
      })
  }

  /**
   * Optimized method: RAM usage is zero!
   */
  getSamples() {
    const self = this;
    const smplOffset = this.sampleData.globalOffset; // Let’s find out where the sound block is located within the file.

    return this.presetData.sampleHeaders
      .filter(sample => sample.name !== "EOS")
      .map(header => {
        if (header.name !== "EOS" && header.sampleRate <= 0) {
          throw new Error(`Illegal sample rate of ${header.sampleRate} hz in sample '${header.name}'`)
        }

        if (header.originalPitch >= 128 && header.originalPitch <= 254) {
          header.originalPitch = 60
        }

        header.startLoop -= header.start
        header.endLoop -= header.start

        // We calculate the absolute boundaries of the sample within the File/Blob object:
        // Start = Offset of the 'smpl' block + offset of the specific sample (multiplied by 2, since the data is 16-bit)
        const startByte = smplOffset + (header.start * 2);
        const endByte = smplOffset + (header.end * 2);

        return {
          header,
          // A method for lazy-loading a note from disk on demand
          getAudioData: async function() {
            // Extract a portion from the File/Blob object stored in the constructor.
            const blobSlice = self.sourceFile.slice(startByte, endByte);
            const buffer = await blobSlice.arrayBuffer();
            return new Int16Array(buffer);
          }
        }
      })
  }

  // ==========================================
  // NEW METHODS FOR A SMART PRELOADING SYSTEM
  // ==========================================

  /**
   * Instantly unloads all samples from RAM.
   * Called before loading a new list of instruments.
   */
  unloadAllSamples() {
    //LiteWebSynth: Clearing RAM from old samples...
    this.samples.forEach(sample => {
      if (sample.data) {
        sample.data = null; // We zero out the binary array; the garbage collector will clear the memory.
      }
    });
  }

  /**
   * Accepts an array of objects [{channel, bank, preset}, ...] and proactively caches them.
   * @param {Array<{channel: number, bank: number, instr: preset}>} activeInstruments
   */
  async preloadActiveInstruments(activeInstruments) {
    //LiteWebSynth: Starting proactive smart loading of tools...

    // 1. Filter out duplicate instruments based on bank and preset
    const uniqueInstruments = [];
    const seen = new Set();

    for (const item of activeInstruments) {
      const key = `${item.bank}_${item.instr}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueInstruments.push({ bank: item.bank, instr: item.instr });
      }
    }

    // 2. We iterate through the unique instruments and load the samples.
    for (const { bank, instr } of uniqueInstruments) {
      const bankObj = this.banks[bank];
      if (!bankObj) continue;

      const preset = bankObj.presets[instr];
      if (!preset) continue;

      // We collect the loading promises for the current preset so that we can download them in parallel.
      const loadPromises = [];

      for (const zone of preset.zones) {
        const instrument = zone.instrument;
        if (instrument && instrument.zones) {
          for (const instZone of instrument.zones) {
            const sample = instZone.sample;

            // If a sample is found, has not yet been loaded, and possesses a lazy-loading method
            if (sample && !sample.data && typeof sample.getAudioData === 'function') {
              // Initiate an asynchronous extraction from the Blob and save it directly into the sample object.
              const promise = sample.getAudioData().then(binaryData => {
                sample.data = binaryData;
              });
              loadPromises.push(promise);
            }
          }
        }
      }
      await Promise.all(loadPromises);
      console.log(`LiteWebSynth Cache: Instrument [banr: ${bank}, preset: ${instr}] (${preset.header.name}) загружен.`);
    }
    let msg = this.displaySoundFontMemory();
    if(msg) console.log(msg);
  }
  /**
  * Calculates how many megabytes are occupied by active samples in RAM,
  * and displays the result on the information panel.
  */
  displaySoundFontMemory() {
    const informPanel = document.getElementById("inform_panel");

    if (!soundFont || !soundFont.samples) {
      informPanel.innerHTML = "SoundFont RAM: 0.00 MB (No active samples)";
      return;
    }

    let totalBytes = 0;

    // We iterate through all the samples in the structure
    soundFont.samples.forEach(sample => {
      // If the sample is currently loaded into RAM and has a binary buffer
      if (sample.data && sample.data.byteLength) {
        totalBytes += sample.data.byteLength; // Sum the buffer weight in bytes
      }
    });

    // Convert bytes to megabytes
    const megabytes = totalBytes / (1024 * 1024);
    const sizeStr = megabytes.toFixed(2) + " MB";

    // Displaying information on the plugin's front panel
    informPanel.style.color = "#A0A378";
    informPanel.innerHTML = `SoundFont loaded RAM: ${sizeStr}`;
  }
}
