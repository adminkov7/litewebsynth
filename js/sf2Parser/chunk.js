/**
 * Description: This is a SoundFont2 parser.
 *
 * @package     webSynth
 * @category    module js
 * @author      Mrtenz <https://github.com/Mrtenz/soundfont2>
 * @copyright   soundfont2
 * @license     GPL-2.0-or-later
 */

class SF2Chunk extends RIFFChunk {
  constructor(chunk) {
    super(chunk.id, chunk.length, chunk.buffer, chunk.subChunks)
    this.subChunks = chunk.subChunks.map(subChunk => new SF2Chunk(subChunk))
  }

  getMetaData() {
    if (this.id !== "LIST") {
      throw new ParseError("Unexpected chunk ID", `'LIST'`, `'${this.id}'`)
    }

    const info = this.subChunks.reduce((target, chunk) => {
      if (chunk.id === "ifil" || chunk.id === "iver") {
        if (chunk.length !== SF_VERSION_LENGTH) {
          throw new ParseError(`Invalid size for the '${chunk.id}' sub-chunk`)
        }
        target[chunk.id] = `${chunk.getInt16()}.${chunk.getInt16(2)}`
      } else {
        target[chunk.id] = chunk.getString()
      }
      return target
    }, {})

    if (!info.ifil) throw new ParseError(`Missing required 'ifil' sub-chunk`)
    if (!info.INAM) throw new ParseError(`Missing required 'INAM' sub-chunk`)

    return {
      version: info.ifil,
      soundEngine: info.isng || "EMU8000",
      name: info.INAM,
      rom: info.irom,
      romVersion: info.iver,
      creationDate: info.ICRD,
      author: info.IENG,
      product: info.IPRD,
      copyright: info.ICOP,
      comments: info.ICMT,
      createdBy: info.ISFT
    }
  }

  /**
   * ОПТИМИЗИРОВАННЫЙ МЕТОД: Больше не возвращает гигабайты памяти!
   * Вместо этого он находит и возвращает абсолютное смещение чанка smpl в исходном файле.
   */
  getSampleData() {
    if (this.id !== "LIST") {
      throw new ParseError("Unexpected chunk ID", `'LIST'`, `'${this.id}'`)
    }

    const sampleChunk = this.subChunks[0]
    if (sampleChunk.id !== "smpl") {
      throw new ParseError("Invalid chunk signature", `'smpl'`, `'${sampleChunk.id}'`)
    }

    // Возвращаем объект со смещением чанка относительно начала файла
    // Свойство byteOffset указывает, где в оригинальном ArrayBuffer/Uint8Array начинаются данные звуков
    return {
      globalOffset: sampleChunk.buffer.byteOffset
    }
  }

  getPresetData() {
    if (this.id !== "LIST") {
      throw new ParseError("Unexpected chunk ID", `'LIST'`, `'${this.id}'`)
    }

    return {
      presetHeaders: getPresetHeaders(this.subChunks[0]),
      presetZones: getZones(this.subChunks[1], "pbag"),
      presetModulators: getModulators(this.subChunks[2], "pmod"),
      presetGenerators: getGenerators(this.subChunks[3], "pgen"),
      instrumentHeaders: getInstrumentHeaders(this.subChunks[4]),
      instrumentZones: getZones(this.subChunks[5], "ibag"),
      instrumentModulators: getModulators(this.subChunks[6], "imod"),
      instrumentGenerators: getGenerators(this.subChunks[7], "igen"),
      sampleHeaders: getSampleHeaders(this.subChunks[8])
    }
  }
}
