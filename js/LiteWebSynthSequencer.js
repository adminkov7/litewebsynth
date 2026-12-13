/**
 * Multi-Track MIDI Sequencer, VexFlow Notation, and AI Audio-to-MIDI Engine for LiteWebSynth.
 *
 * Manages the interactive SVG piano roll grid, time signature and BPM rulers,
 * automated VexFlow sheet music engraving, MIDI CC curve editors, local TensorFlow /
 * Basic Pitch audio-to-MIDI transcription, procedural AI music composition, and
 * cloud audio export workflows.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * Map of target stem tracks enabled for AI audio-to-MIDI transcription or procedural generation.
 *
 * @since 1.1.2
 * @type {{Vocals: boolean, Bass: boolean, Keyboards: boolean, Drums: boolean}}
 */
const selectedImportTracks = {
  Vocals: true,
  Bass: true,
  Keyboards: true,
  Drums: true
};

/**
 * XML namespace URI used for dynamically creating SVG piano roll elements.
 *
 * @since 1.0.0
 * @type {string}
 */
const svgns = "http://www.w3.org/2000/svg";

/**
 * Parsed Standard MIDI File (SMF) object representing the active composition.
 *
 * @since 1.0.0
 * @type {Object|undefined}
 */
var midiFile;

/**
 * Collection of validation and structural warning messages detected in the active MIDI file.
 *
 * @since 1.0.0
 * @type {Array<string>}
 */
var errMidi = [];

/**
 * Horizontal zoom multiplier for the piano roll grid and timeline ruler (0.25 to 4).
 *
 * @since 1.0.0
 * @type {number}
 */
var scale = 1;

/**
 * Indicates whether the user is actively dragging the main piano roll playhead pointer.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var ptrTimeIsDragging = false;

/**
 * Initial cursor X-coordinate when a drag gesture begins on the piano roll playhead.
 *
 * @since 1.0.0
 * @type {number|null|undefined}
 */
var ptrTimeStartX;

/**
 * Initial left CSS offset (in pixels) of the piano roll playhead when dragging starts.
 *
 * @since 1.0.0
 * @type {number|null|undefined}
 */
var ptrTimeInitLeft;

/**
 * Indicates whether the user is actively dragging the VexFlow sheet music playhead pointer.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var ptrTimeStaveIsDragging = false;

/**
 * Initial cursor X-coordinate when a drag gesture begins on the VexFlow score playhead.
 *
 * @since 1.0.0
 * @type {number|null|undefined}
 */
var ptrTimeStaveStartX;

/**
 * Initial left CSS offset (in pixels) of the VexFlow score playhead when dragging starts.
 *
 * @since 1.0.0
 * @type {number|null|undefined}
 */
var ptrTimeStaveInitLeft;

/**
 * Tracks whether unsaved edits exist on the active piano roll canvas.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var changedData = false;

/**
 * Stores scroll offsets and active track selection for restoring viewport state after reload.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {number}          scrollTop  Vertical scroll offset in pixels.
 * @property {number}          scrollLeft Horizontal scroll offset in pixels.
 * @property {number|string}   [selTrackId] Selected track identifier.
 */
var changedDataParams = {
  scrollTop: 228,
  scrollLeft: 0
};

/**
 * Top timeline ruler canvas element (`#canvas_scale_part2`).
 *
 * @since 1.0.0
 * @type {HTMLCanvasElement|undefined}
 */
var cnvScale;

/**
 * Left vertical 88-key piano keyboard canvas element (`#canvas_rangeNotes_part2`).
 *
 * @since 1.0.0
 * @type {HTMLCanvasElement|undefined}
 */
var cnvRange;

/**
 * Background piano roll grid canvas element (`#canvas_body_part2`).
 *
 * @since 1.0.0
 * @type {HTMLCanvasElement|undefined}
 */
var cnvBody;

/**
 * Interactive SVG overlay element (`#svg_body_part2`) hosting note rectangles, circles, and selection boxes.
 *
 * @since 1.0.0
 * @type {SVGSVGElement|undefined}
 */
var svgBody;

/**
 * SVG `<rect>` element representing the active marquee group selection border.
 *
 * @since 1.0.0
 * @type {SVGRectElement|undefined}
 */
var groupBorder;

/**
 * Indicates whether the user is currently drawing a marquee selection rectangle on the piano roll.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var groupBorderDrawing = false;

/**
 * Starting X-coordinate (in pixels) of a marquee selection drag gesture.
 *
 * @since 1.0.0
 * @type {number|undefined}
 */
var groupBorderStartX;

/**
 * Starting Y-coordinate (in pixels) of a marquee selection drag gesture.
 *
 * @since 1.0.0
 * @type {number|undefined}
 */
var groupBorderStartY;

/**
 * Drag direction orientation (`"left"` or `"right"`) of the marquee selection box.
 *
 * @since 1.0.0
 * @type {string|undefined}
 */
var groupBorderCorner;

/**
 * Cache of SVG note elements currently highlighted inside the marquee selection box.
 *
 * @since 1.0.0
 * @type {Array<SVGElement>}
 */
var selNotesCash = [];

/**
 * 2D rendering context for the timeline ruler canvas (`cnvScale`).
 *
 * @since 1.0.0
 * @type {CanvasRenderingContext2D|undefined}
 */
var ctxScale;

/**
 * 2D rendering context for the vertical piano keyboard canvas (`cnvRange`).
 *
 * @since 1.0.0
 * @type {CanvasRenderingContext2D|undefined}
 */
var ctxRange;

/**
 * 2D rendering context for the background piano roll grid canvas (`cnvBody`).
 *
 * @since 1.0.0
 * @type {CanvasRenderingContext2D|undefined}
 */
var ctxBody;

/**
 * Reversed array of pitch names (C8 down to A0) used for top-to-bottom piano roll rendering.
 *
 * @since 1.0.0
 * @type {Array<string>}
 */
var arrRevers = [];

/**
 * Vertical Y-coordinate lookup table mapping note indices to canvas pixel rows.
 *
 * @since 1.0.0
 * @type {Array<number>}
 */
var arrNotesTrack = [];

/**
 * List of unmuted MIDI channel indices (0–15) enabled for audio playback.
 *
 * @since 1.0.0
 * @type {Array<number>}
 */
var arrChannelsPlay = [];

/**
 * Formatted measure-by-measure note strings prepared for VexFlow EasyScore rendering.
 *
 * @since 1.0.0
 * @type {Array<Array>}
 */
var arrVexFlow = [];

/**
 * Grouped note and chord objects extracted from the currently selected MIDI track.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrMusicalPart = [];

/**
 * Collection of measures and notes flagged by VexFlow duration validation.
 *
 * @since 1.0.0
 * @type {Array<Array>}
 */
var arrBadNotes = [];

/**
 * Raw MIDI event arrays indexed by track number.
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrTracksEvents = [];

/**
 * Measure boundary metadata mapping measure indices to absolute MIDI ticks and time signatures.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrMeasures = [];

/**
 * Horizontal SVG X-coordinates of rendered measures used to synchronize the score playhead.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrMeasuresStave = [];

/**
 * Filtered list of MIDI Meta Time Signature events (subtype 0x58), excluding tempo changes.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrTimeSignatureNoBPM = [];

/**
 * Combined timeline of MIDI Meta Time Signature (0x58) and Set Tempo (0x51) events.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrTimeSignature = [];

/**
 * Lookup table mapping MIDI channel numbers (0–15) to sequencer track indices.
 *
 * @since 1.0.0
 * @type {Array<number>}
 */
var arrTrkCh = [];

/**
 * Temporary buffer holding MIDI note-on offsets, durations, and velocities during live recording.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrNotesRecord = [];

/**
 * Active channel, bank, and preset combinations queued for smart SoundFont preloading.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrBanksInstr = [];

/**
 * Temporary working buffer for drawing or editing MIDI CC automation curves.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var arrDraft      = [];

/**
 * Per-track arrays of Note-On velocity values (MIDI event `0x90`, `param2`).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrVelocity   = [];

/**
 * Per-track arrays of Channel Volume automation events (MIDI CC 7).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrVolume     = [];

/**
 * Per-track arrays of Pitch Bend wheel events (MIDI status `0xE0`).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrPitchBend  = [];

/**
 * Per-track arrays of Stereo Pan position events (MIDI CC 10).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrPanpos     = [];

/**
 * Per-track arrays of Expression controller events (MIDI CC 11).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrExpression = [];

/**
 * Per-track arrays of Modulation wheel / vibrato depth events (MIDI CC 1).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrModulation = [];

/**
 * Per-track arrays of Sustain (Damper) pedal events (MIDI CC 64).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrSustain    = [];

/**
 * Per-track arrays of Sostenuto pedal events (MIDI CC 66).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrSostenuto  = [];

/**
 * Per-track arrays of Soft pedal (una corda) events (MIDI CC 67).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrSoftPedal  = [];

/**
 * Per-track arrays of Stereo Balance controller events (MIDI CC 8).
 *
 * @since 1.0.0
 * @type {Array<Array<Object>>}
 */
var arrBalance    = [];

/**
 * Cumulative duration or tick length accumulator across MIDI tracks.
 *
 * @since 1.0.0
 * @type {number}
 */
var sumLength  = 0;

/**
 * One-based index of the currently selected sequencer track, or an empty string if none is selected.
 *
 * @since 1.0.0
 * @type {number|string}
 */
var selTrackNum = "";

/**
 * Title of the active MIDI composition.
 *
 * @since 1.0.0
 * @type {string}
 */
var nameComposition = "";

/**
 * Guard flag set when interacting with track volume or pan sliders to suppress row selection.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var click_sliders = false;

/**
 * Guard flag set when toggling a track's mute speaker button to suppress row selection.
 *
 * @since 1.0.0
 * @type {boolean}
 */
var click_speaker = false;

/**
 * Active VexFlow musical clef (`"treble"`, `"bass"`, `"alto"`, `"tenor"`, `"soprano"`, `"percussion"`, or `"french"`).
 *
 * @since 1.0.0
 * @type {string}
 */
var clef = "treble";

/**
 * Current playback/recording cursor position measured in MIDI ticks during live recording.
 *
 * @since 1.0.0
 * @type {number}
 */
var rec_cur_tick = 0;

/**
 * Resets all MIDI CC and velocity automation arrays across all sequencer tracks.
 *
 * @since 1.0.0
 * @return {void}
 */
function initArrTools(){
  arrDraft      = [];
  arrVelocity   = [];
  arrVolume     = [];
  arrPitchBend  = [];
  arrPanpos     = [];
  arrExpression = [];
  arrModulation = [];
  arrSustain    = [];
  arrSostenuto  = [];
  arrSoftPedal  = [];
  arrBalance    = [];
}

/**
 * Renders the visible viewport portion of the top timeline ruler with measure numbers,
 * BPM tempo markers, time signature flags, and vertical beat grid lines.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawTimeScale() {
  var ppqn = synth.getPPQN();
  var maxTick = synth.getSongDurationTicks();
  var subwin = document.getElementById("subwin_part2");
  var scrollX = subwin ? subwin.scrollLeft : 0;
  var viewW = cnvScale.width;

  // Convert an absolute MIDI tick into a crisp viewport-relative canvas X coordinate
  const tickToViewX = (t) => Math.round((t / 12) * scale) - scrollX;
  const isVisible = (x) => x >= -150 && x <= viewW + 150;

  var measure = 0;
  var lengthBeat = 0;

  arrMeasures = [];
  arrTimeSignature = synth.getTimeSignature();

  if (0 == arrTimeSignature.length) return;

  // Draw BPM tempo markers
  ctxScale.textAlign = "center";
  ctxScale.fillStyle = "red";
  arrTimeSignature.forEach(function(item) {
    if (81 == item.subtype) {
      let vx = tickToViewX(item.tick);
      if (isVisible(vx)) ctxScale.fillText("o", vx, 17);
    }
  });

  arrTimeSignatureNoBPM = arrTimeSignature.filter(function(item) {
    return 88 == item.subtype;
  });

  if (0 == arrTimeSignatureNoBPM.length) {
    errMidi.push("no TimeSignature in beginning of track. Use the context menu in the timeScale to insert, for example: 4/4");
    document.getElementById("btn_errors").className = "btn_sequencer_blinking";
  }

  // Draw measure numbers and build full arrMeasures metadata lookup
  arrTimeSignatureNoBPM.forEach(function(item, idx) {
    let lengthMeasure = 0;
    let countSubBeats = 0;

    if (arrTimeSignatureNoBPM[idx + 1]) {
      lengthMeasure = arrTimeSignatureNoBPM[idx + 1].tick - item.tick;
    } else {
      lengthMeasure = maxTick - item.tick;
      let chunk = lengthMeasure % (ppqn * 4);
      lengthMeasure = lengthMeasure - chunk + ppqn * 8;
    }

    let vxStart = tickToViewX(item.tick);
    if (isVisible(vxStart)) {
      ctxScale.textAlign = "left";
      ctxScale.fillStyle = "black";
      ctxScale.font = "bold 12px system";
      ctxScale.fillText(measure + 1, vxStart, 9);

      if (190 < ppqn || scale > 1) {
        let txtBPM = synth.getCurrBPM(measure);
        ctxScale.font = "normal 11px arial";
        ctxScale.fillText(" bpm:" + txtBPM, vxStart + ctxScale.measureText(measure + 1).width, 8);
      }
    }
    item.measure = measure;

    // Populate full measure array for VexFlow and playhead navigation
    let txt = item.timeSignature[0] + "/" + Math.pow(2, item.timeSignature[1]);
    arrMeasures.push({ tick: item.tick, measure: measure, duration: txt });

    if (2 == item.timeSignature[1]) lengthBeat = ppqn;
    if (3 == item.timeSignature[1]) lengthBeat = ppqn / 2;
    if (4 == item.timeSignature[1]) lengthBeat = ppqn / 4;
    if (5 == item.timeSignature[1]) lengthBeat = ppqn / 8;

    countSubBeats = Math.floor(lengthMeasure / lengthBeat);
    let countSubMeasures = Math.floor(countSubBeats / item.timeSignature[0]);
    let ticksPerMeasure = lengthBeat * item.timeSignature[0];
    let offset = item.tick;

    drawTimeScaleBeats(offset, lengthMeasure, lengthBeat);

    for (let i = 1; i < countSubMeasures; i++) {
      offset = item.tick + i * ticksPerMeasure;
      let vx = tickToViewX(offset);

      if (isVisible(vx)) {
        ctxScale.textAlign = "left";
        ctxScale.fillStyle = "black";
        ctxScale.font = "bold 12px system";
        ctxScale.strokeStyle = "black";
        ctxScale.beginPath();
        ctxScale.moveTo(vx + 0.5, 15);
        ctxScale.lineTo(vx + 0.5, 10);
        ctxScale.stroke();
        ctxScale.fillText(item.measure + 1 + i, vx, 9);
      }

      arrMeasures.push({ tick: offset, measure: measure + i });
    }
    measure = measure + countSubMeasures;
  });

  synth.setScaleMeasures(arrMeasures);

  // Draw time signature flags (e.g., 4/4, 3/4)
  arrTimeSignatureNoBPM.forEach(function(item) {
    let vx = tickToViewX(item.tick);
    if (!isVisible(vx)) return;

    let txt = item.timeSignature[0] + "/" + Math.pow(2, item.timeSignature[1]);
    let txtWidth = ctxScale.measureText(txt).width;

    ctxScale.strokeStyle = "black";
    ctxScale.beginPath();
    ctxScale.moveTo(vx + 0.5, 15);
    ctxScale.lineTo(vx + 0.5, 10);
    ctxScale.stroke();

    ctxScale.fillStyle = "white";
    ctxScale.beginPath();
    ctxScale.moveTo(vx + 2, 10);
    ctxScale.lineTo(vx + txtWidth + 5, 10);
    ctxScale.lineTo(vx + txtWidth, 19);
    ctxScale.lineTo(vx + 2, 19);
    ctxScale.lineTo(vx + 2, 10);
    ctxScale.fill();

    ctxScale.fillStyle = "black";
    ctxScale.font = "normal 11px arial";
    ctxScale.fillText(txt, vx + 2, 19);
  });

  /**
   * Draws crisp vertical beat ticks and grid lines strictly within the visible tick range.
   *
   * @param {number} offset        Starting MIDI tick of the time signature section.
   * @param {number} lengthMeasure Total tick length of the time signature section.
   * @param {number} lengthBeat    Duration of a single beat in MIDI ticks.
   * @return {void}
   */
  function drawTimeScaleBeats(offset, lengthMeasure, lengthBeat) {
    ctxScale.lineWidth = 1;
    ctxScale.strokeStyle = "black";
    ctxBody.lineWidth  = 1;
    ctxBody.strokeStyle = "#B5B5B5";

    // Calculate visible tick bounds to skip off-screen beat iterations
    let minVisibleTick = ((scrollX - 50) / scale) * 12;
    let maxVisibleTick = ((scrollX + viewW + 50) / scale) * 12;

    let startI = Math.max(0, Math.floor((minVisibleTick - offset) / lengthBeat) * lengthBeat);
    let endI   = Math.min(lengthMeasure, maxVisibleTick - offset);

    for (let i = startI; i < endI; i += lengthBeat) {
      let vx = tickToViewX(offset + i);
      if (vx < 0 || vx > viewW) continue;

      // Offset by +0.5px to align 1px strokes cleanly on physical pixel boundaries
      ctxScale.beginPath();
      ctxScale.moveTo(vx + 0.5, 20);
      ctxScale.lineTo(vx + 0.5, 15);
      ctxScale.stroke();

      ctxBody.beginPath();
      ctxBody.moveTo(vx + 0.5, 0);
      ctxBody.lineTo(vx + 0.5, cnvBody.height);
      ctxBody.stroke();
    }
  }
}

/**
 * Draws the vertical 88-key piano keyboard along the left edge of the sequencer grid.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawVertKbd(){
  cnvRange = document.getElementById("canvas_rangeNotes_part2");
  ctxRange = cnvRange.getContext("2d");
  ctxRange.font = "normal 10px arial";

  arrRevers = [...synth.arrNotes].reverse();

  let y1 = 0;
  arrRevers.forEach(function(element, index) {
    if(-1 == element.indexOf("#")){
      ctxRange.strokeStyle = "black";
      ctxRange.fillStyle   = "white";

      if(-1 != element.indexOf("D") || -1 != element.indexOf("G") || -1 != element.indexOf("A")){
        ctxRange.strokeRect(2, y1, 40, 20);
        ctxRange.fillRect(2, y1, 40, 20);

        y1 = y1 + 20;
      }else{
        ctxRange.strokeRect(2, y1, 40, 15);
        ctxRange.fillRect(2, y1, 40, 15);

        y1 = y1 + 15;
      }
    }
    if (-1 != element.indexOf("C") && -1 == element.indexOf("#")) {
      ctxRange.strokeStyle = "white";
      ctxRange.fillStyle   = "black";
      ctxRange.fillText(element, 25, y1-1);
    }
  });

  y1 = 0;
  arrRevers.forEach(function(element, index) {
    if(-1 == element.indexOf("#")){
      y1 = y1 + 15;
    }else{
      ctxRange.strokeStyle = "white";
      ctxRange.fillStyle   = "black";

      if(-1 != element.indexOf("F") || -1 != element.indexOf("C#") || -1 != element.indexOf("G#")){
        y1 = y1;
      }else{
        y1 = y1 - 5;
      }

      ctxRange.strokeRect(3, y1, 25, 10);
      ctxRange.fillRect(3, y1, 25, 10);

      y1 = y1 + 5;
    }
  });
}

/**
 * Calculates total vertical pitch height, sizes the piano roll canvases and SVG overlay,
 * and invokes vertical keyboard rendering.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawRangeNotes(){
  svgBody  = document.getElementById("svg_body_part2");
  cnvBody  = document.getElementById("canvas_body_part2");
	cnvRange = document.getElementById("canvas_rangeNotes_part2");

  //Calculate heght cnvRange
  let cnvRange_height = 0;
  synth.arrNotes.forEach(function(element, index) {
    if(-1 == element.indexOf("#")){
      cnvRange_height += 17;
    }
  });
  cnvRange_height = cnvRange_height;

  cnvRange.height = cnvRange_height;
  cnvRange.style.height = cnvRange_height + "px";

  cnvBody.height = cnvRange_height;
  cnvBody.style.height = cnvRange_height + "px";

  svgBody.setAttribute("height", cnvRange_height);
  svgBody.setAttribute("style","position:absolute;top:20px;background:transparent;");

  drawVertKbd();
}

/**
 * Displays a context menu on the timeline ruler allowing the user to add, edit, or delete
 * time signatures, empty measures, and BPM tempo events.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Timeline canvas contextmenu event object.
 * @return {void}
 */
function cnvScaleMenu(e){
  var selectedNotes;
  var ppqn = synth.getPPQN();
  var posMeasure;
  var cnvScaleCoords = getCoords(cnvScale);
  var menu = document.createElement("div");
  var container = document.getElementById("win_part2");
  var oldMenuLeft = document.getElementById("menuScaleTime_left");
  var oldMenuRight = document.getElementById("menuScaleTime_right");

  if(oldMenuLeft) container.removeChild(oldMenuLeft);
  if(oldMenuRight) container.removeChild(oldMenuRight);

  let deltaOffset = 450-parseInt(cnvScaleCoords.left);
  let posX = Math.round(e.clientX-cnvScaleCoords.left-deltaOffset)+4;

  if(posX <= 560){
    menu.style.left = parseInt(posX+52) +"px";
    menu.id = "menuScaleTime_left";
  }else{
    menu.style.left = parseInt(posX-118) +"px";
    menu.id = "menuScaleTime_right";
  }
  menu.style.top = 25 +"px";
  //---------------------------------------------item1Menu
  let tickTimeSignatue;
  let item1Menu = document.createElement("label");
  item1Menu.id = "item1MenuScaleTime";
  item1Menu.innerHTML = "Add timeSignature";
  item1Menu.setAttribute("style","display:inline-block;height:20px;");

  let item1MenuInput1 = document.createElement("input");
  item1MenuInput1.type = "number";item1MenuInput1.min = "1";item1MenuInput1.max = "16";
  item1MenuInput1.value = "4";
  item1MenuInput1.id = "item1MenuInput1";
  item1MenuInput1.setAttribute("style","width:30px;padding:0;height: 18px;");
  let item1MenuSelect1 = document.createElement("select");
  item1MenuSelect1.add(new Option("4", "2"));
  item1MenuSelect1.add(new Option("8", "3"));
  item1MenuSelect1.add(new Option("16", "4"));
  item1MenuSelect1.add(new Option("32", "5"));

  item1MenuSelect1.id = "item1MenuSelect1";
  item1MenuSelect1.setAttribute("style","width:35px;padding:0;height: 18px;");
  let div_item1Menu = document.createElement("div");
  div_item1Menu.id = "div_item1Menu";
  div_item1Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
  div_item1Menu.appendChild(item1Menu);div_item1Menu.appendChild(item1MenuInput1);div_item1Menu.appendChild(item1MenuSelect1);
  menu.appendChild(div_item1Menu);

  item1Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    let offset = (parseInt(posX)+deltaOffset)*12;
    let offsetLeft = offset - offset%(ppqn/2);
    let offsetRight = offsetLeft + ppqn/2;

    offset = (offset-offsetLeft <= offsetRight-offset) ?offsetLeft :offsetRight;

    let prm1 = item1MenuInput1.value;
    let prm2 = item1MenuSelect1.value;

    let arrSignature = [prm1,prm2,24,8];
    let obj = {type: 255, subtype: 88, tick: offset, timeSignature: arrSignature};
    let endArray = true;
    let i;
    for(i=0; i<arrTimeSignature.length; i++){
      if(offset < arrTimeSignature[i].tick && "" !== prm1 && "" !== prm2){
        arrTimeSignature.splice(i, 0, obj);
        endArray = false;
        break;
      }
    }
    for(i+=1; i<arrTimeSignature.length; i++){
      if(88 == arrTimeSignature[i].subtype){
        arrTimeSignature[i].measure +=1;
      }
    }
    if(true == endArray)arrTimeSignature.push(obj);
    // Overwrite the temporary MIDI file
    if("" !== prm1 && "" !== prm2){
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }

    container.removeChild(menu);
  });
  //---------------------------------------------item2Menu
  let item2Menu = document.createElement("label");
  item2Menu.id = "item2MenuScaleTime";
  item2Menu.innerHTML = "Del timeSignature";

  for(let i=0; i<arrTimeSignature.length; i++){
    if(255 == arrTimeSignature[i].type && 88 == arrTimeSignature[i].subtype){
      tickTimeSignatue = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (tickTimeSignatue-ppqn/4)/12 && posX+deltaOffset <= (tickTimeSignatue+ppqn/4)/12){
        item2Menu.innerHTML = "Del timeSignature: (tick " +tickTimeSignatue+")";
        if(arrTimeSignature[i].timeSignature){
          div_item1Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
          item2Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;white-space: nowrap;");
          break;
        }
      }else{
        item2Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;white-space: nowrap;");
      }
    }
  }
  menu.appendChild(item2Menu);

  item2Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    let i;
    let delTimeSignature = false;
    let posTimeSignature;
    for(i=0; i<arrTimeSignature.length; i++){
      posTimeSignature = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (posTimeSignature-ppqn/4)/12 && posX+deltaOffset <= (posTimeSignature+ppqn/4)/12){
        arrTimeSignature.splice(i, 1);
        delTimeSignature = true;
        break;
      }
    }
    for(i+=1; i<arrTimeSignature.length; i++){
      if(88 == arrTimeSignature[i].subtype){
        arrTimeSignature[i].measure -=1;
      }
    }

    if(true == delTimeSignature){
      // Overwrite the temporary MIDI file
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }
    container.removeChild(menu);
  });
  //---------------------------------------------item3Menu
  let item3Menu = document.createElement("label");
  item3Menu.id = "item3MenuScaleTime";
  item3Menu.innerHTML = "Edit timeSignature";
  item3Menu.setAttribute("style","display:inline-block;height:20px;");
  let item3MenuInput1 = document.createElement("input");
  item3MenuInput1.type = "number";item3MenuInput1.min = "1";item3MenuInput1.max = "16";
  item3MenuInput1.value = "4";
  item3MenuInput1.id = "item3MenuInput1";
  item3MenuInput1.setAttribute("style","width:30px;padding:0;height: 18px;");
  let item3MenuSelect1 = document.createElement("select");
  item3MenuSelect1.add(new Option("4", "2"));
  item3MenuSelect1.add(new Option("8", "3"));
  item3MenuSelect1.add(new Option("16", "4"));
  item3MenuSelect1.add(new Option("32", "5"));

  item3MenuSelect1.id = "item3MenuSelect1";
  item3MenuSelect1.setAttribute("style","width:35px;padding:0;height: 18px;");
  let div_item3Menu = document.createElement("div");
  div_item3Menu.id = "div_item3Menu";
  div_item3Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
  div_item3Menu.appendChild(item3Menu);div_item3Menu.appendChild(item3MenuInput1);div_item3Menu.appendChild(item3MenuSelect1);

  menu.appendChild(div_item3Menu);

  item3Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    let offset = (parseInt(posX)+deltaOffset)*12;
    let offsetLeft = offset - offset%(ppqn/2);
    let offsetRight = offsetLeft + ppqn/2;

    offset = (offset-offsetLeft <= offsetRight-offset) ?offsetLeft :offsetRight;

    let prm1 = item3MenuInput1.value;
    let prm2 = item3MenuSelect1.value;

    let arrSignature = [prm1,prm2,24,8];
    let obj = {type: 255, subtype: 88, tick: offset, timeSignature: arrSignature};
    let endArray = true;
    let i;
    for(i=0; i<arrTimeSignature.length; i++){
      if(offset < arrTimeSignature[i].tick && "" !== prm1 && "" !== prm2){
        arrTimeSignature.splice(i, 0, obj);
        endArray = false;
        break;
      }
    }
    for(i+=1; i<arrTimeSignature.length; i++){
      if(88 == arrTimeSignature[i].subtype){
        arrTimeSignature[i].measure +=1;
      }
    }

    if(true == endArray)arrTimeSignature.push(obj);
    // overwrite the file
    if("" !== prm1 && "" !== prm2){
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }

    container.removeChild(menu);
  });
  //-----------------------------
  for(let i=0; i<arrTimeSignature.length; i++){
    if(255 == arrTimeSignature[i].type && 88 == arrTimeSignature[i].subtype){
      tickTimeSignatue = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (tickTimeSignatue-ppqn/4)/12 && posX+deltaOffset <= (tickTimeSignatue+ppqn/4)/12){
        item3MenuInput1.value = arrTimeSignature[i].timeSignature[0];
        item3MenuSelect1.value = arrTimeSignature[i].timeSignature[1];
        break;
      }
    }
  }
  for(let i=0; i<arrTimeSignature.length; i++){
    if(255 == arrTimeSignature[i].type && 88 == arrTimeSignature[i].subtype){
      tickTimeSignatue = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (tickTimeSignatue-ppqn/4)/12 && posX+deltaOffset <= (tickTimeSignatue+ppqn/4)/12){
        if(arrTimeSignature[i].timeSignature){
          div_item1Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
          div_item3Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
          break;
        }
      }
    }else{
      div_item3Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
    }
  }
  //---------------------------------------------item4Menu
  let tickMeasure;
  let item4Menu = document.createElement("label");
  item4Menu.id = "item4MenuScaleTime";
  item4Menu.innerHTML = "Add measure";

  posMeasure = undefined;
  for(let i=0; i<arrMeasures.length; i++){
    posMeasure = arrMeasures[i].tick;
    if(posX >= (posMeasure-ppqn/4)/12 && posX <= (posMeasure+ppqn/4)/12){
      posMeasure = posMeasure/12;
      break;
    }else{
      posMeasure = undefined;
    }
  }

  if(posMeasure){
    item4Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
  }else{
    item4Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
  }

  item4Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: ""
    };

    if("" !== selTrackNum){
      // Insert an empty measure for the selected track
      selectedNotes = svgBody.querySelectorAll(`[fill='#0073AA']`);
      selectedNotes.forEach(function(item, index){
        if("rect" == item.tagName){
          if( posMeasure <= parseInt(item.attributes.x.value)){
            item.attributes.x.value = parseInt(item.attributes.x.value)+(ppqn*4)/12;
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value)){
            item.attributes.cx.value = parseInt(item.attributes.cx.value)+(ppqn*4)/12;
          }
        }
      });
      // overwrite the file
      var data = await saveTempMidi();
      await synth.loadMIDIUrl(data);
      changedData = false;

    }else{
      // Insert an empty measure for all tracks
      let notes = svgBody.childNodes;
      Array.from(notes).forEach(function(item, index){
        if("rect" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.x.value)){
            item.attributes.x.value = parseInt(item.attributes.x.value)+(ppqn*4)/12;
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value)){
            item.attributes.cx.value = parseInt(item.attributes.cx.value)+(ppqn*4)/12;
          }
        }
      });
      // overwrite the file
      var data = await saveTempMidi();
      await synth.loadMIDIUrl(data);
      changedData = false;
    }
    container.removeChild(menu);
  });

  menu.appendChild(item4Menu);
  //---------------------------------------------item5Menu
  let item5Menu = document.createElement("label");
  item5Menu.id = "item5MenuScaleTime";
  item5Menu.innerHTML = "Del measure";

  posMeasure = undefined;
  for(let i=0; i<arrMeasures.length; i++){
    posMeasure = arrMeasures[i].tick;
    if(posX >= (posMeasure-ppqn/4)/12 && posX <= (posMeasure+ppqn/4)/12){
      posMeasure = posMeasure/12;
      break;
    }else{
      posMeasure = undefined;
    }
  }

  if(posMeasure){
    item5Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
  }else{
    item5Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
  }

  item5Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    for(let i=0; i<arrMeasures.length; i++){
      posMeasure = arrMeasures[i].tick;
      if(posX+deltaOffset >= (posMeasure-ppqn/4)/12 && posX+deltaOffset <= (posMeasure+ppqn/4)/12){
        posMeasure = posMeasure/12;
        break;
      }
    }
    if("" !== selTrackNum){
      // Delete notes for the selected measure and the selected track
      selectedNotes = svgBody.querySelectorAll(`[fill='#0073AA']`);
      selectedNotes.forEach(function(item, index){
        if("rect" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.x.value) &&
            posMeasure+(ppqn*4)/12 > parseInt(item.attributes.x.value)){
            item.remove();
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value) &&
            posMeasure+(ppqn*4)/12 > parseInt(item.attributes.cx.value)){
            item.remove();
          }
        }
      });
      // Shift the right-hand portion of all notes in the selected track one measure to the left.
      selectedNotes = svgBody.querySelectorAll(`[fill='#0073AA']`);
      selectedNotes.forEach(function(item, index){
        if("rect" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.x.value)){
            item.attributes.x.value = parseInt(item.attributes.x.value)-(ppqn*4)/12;
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value)){
            item.attributes.cx.value = parseInt(item.attributes.cx.value)-(ppqn*4)/12;
          }
        }
      });
      // overwrite the file
      var data = await saveTempMidi();
      await synth.loadMIDIUrl(data);
      changedData = false;
    }else{
      // Delete notes for the selected measure and for all tracks
      let notes = svgBody.childNodes;
      Array.from(notes).forEach(function(item, index){
        if("rect" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.x.value) &&
            posMeasure+(ppqn*4)/12 > parseInt(item.attributes.x.value)){
            item.remove();
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value) &&
            posMeasure+(ppqn*4)/12 > parseInt(item.attributes.cx.value)){
            item.remove();
          }
        }
      });
      // Shift the right-hand portion of all notes—across all tracks—one bar to the left.
      notes = svgBody.childNodes;
      Array.from(notes).forEach(function(item, index){
        if("rect" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.x.value)){
            item.attributes.x.value = parseInt(item.attributes.x.value)-(ppqn*4)/12;
          }
        }
        if("circle" == item.tagName){
          if(posMeasure <= parseInt(item.attributes.cx.value)){
            item.attributes.cx.value = parseInt(item.attributes.cx.value)-(ppqn*4)/12;
          }
        }
      });
      // overwrite the file
      var data = await saveTempMidi();
      await synth.loadMIDIUrl(data);
      changedData = false;
    }
    container.removeChild(menu);
  });
  menu.appendChild(item5Menu);
  //---------------------------------------------item6Menu
  let tickBPM;
  let item6Menu = document.createElement("label");
  item6Menu.id = "item6MenuScaleTime";
  item6Menu.for = "item6MenuInput";
  item6Menu.innerHTML = "Add BPM";
  item6Menu.setAttribute("style","display:inline-block;height:20px;width:115px;");

  let item6MenuInput = document.createElement("input");
  item6MenuInput.type = "number";item6MenuInput.min = "60";item6MenuInput.max = "160";
  item6MenuInput.id = "item6MenuInput";
  item6MenuInput.value = "60";
  item6MenuInput.setAttribute("style","width:40px;padding:0;height: 18px;");
  let div_item6Menu = document.createElement("div");
  div_item6Menu.id = "div_item6Menu";
  div_item6Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;");
  div_item6Menu.appendChild(item6Menu);div_item6Menu.appendChild(item6MenuInput);
  menu.appendChild(div_item6Menu);

  item6Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    let offset = (parseInt(posX)+deltaOffset)*12;
    let offsetLeft = offset - offset%(ppqn/2);
    let offsetRight = offsetLeft + ppqn/2;

    offset = (offset-offsetLeft <= offsetRight-offset) ?offsetLeft :offsetRight;

    let obj = {type: 255, subtype: 81, tick: offset, tempoBPM: parseInt(item6MenuInput.value)};
    let endArray = true;
    for(let i=0; i<arrTimeSignature.length; i++){
      if(offset < arrTimeSignature[i].tick && "" !== item6MenuInput.value){
        arrTimeSignature.splice(i, 0, obj);
        endArray = false;
        break;
      }
    }
    if(true == endArray) arrTimeSignature.push(obj);
    // overwrite the file
    if("" !== item6MenuInput.value){
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }

    container.removeChild(menu);
  });
  //---------------------------------------------item7Menu
  let item7Menu = document.createElement("label");
  item7Menu.id = "item7MenuScaleTime";
  item7Menu.innerHTML = "Del BPM";

  let i;
  for(i=0; i<arrTimeSignature.length; i++){
    if(255 == arrTimeSignature[i].type && 81 == arrTimeSignature[i].subtype){
      tickBPM = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (tickBPM-ppqn/4)/12 && posX+deltaOffset <= (tickBPM+ppqn/4)/12){
        item7Menu.innerHTML = "Del BPM: (tick " +tickBPM+")";
        if(arrTimeSignature[i].tempoBPM){
          div_item6Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
          item7Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;white-space: nowrap;");
          break;
        }
      }else{
        item7Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;white-space: nowrap;");
      }
    }
  }

  item7Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    if("" !== i){
      arrTimeSignature.splice(i, 1);
      // Overwrite the temporary MIDI file
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }
    container.removeChild(menu);
  });

  menu.appendChild(item7Menu);
  //---------------------------------------------item8Menu
  let item8Menu = document.createElement("label");
  item8Menu.id = "item8MenuScaleTime";
  item8Menu.for = "item8MenuInput";
  item8Menu.innerHTML = "Edit BPM";
  item8Menu.setAttribute("style","display:inline-block;height:20px;width:115px;white-space:nowrap;");

  let item8MenuInput = document.createElement("input");
  item8MenuInput.type = "number";item8MenuInput.min = "60";item8MenuInput.max = "160";
  item8MenuInput.id = "item8MenuInput";
  item8MenuInput.value = "60";
  item8MenuInput.setAttribute("style","width:40px;padding:0;height: 18px;");
  let div_item8Menu = document.createElement("div");
  div_item8Menu.id = "div_item8Menu";
  div_item8Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
  div_item8Menu.appendChild(item8Menu);div_item8Menu.appendChild(item8MenuInput);
  menu.appendChild(div_item8Menu);
  //-----------------------------
  i = "";
  for(i=0; i<arrTimeSignature.length; i++){
    if(255 == arrTimeSignature[i].type && 81 == arrTimeSignature[i].subtype){
      tickBPM = arrTimeSignature[i].tick;
      if(posX+deltaOffset >= (tickBPM-ppqn/4)/12 && posX+deltaOffset <= (tickBPM+ppqn/4)/12){
        if(arrTimeSignature[i].tempoBPM){
          div_item6Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
          div_item8Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:all;opacity: 1.0;");
          item8MenuInput.value = arrTimeSignature[i].tempoBPM;

          break;
        }
      }
    }else{
      div_item8Menu.setAttribute("style","display:flex;justify-content:space-between;align-items: center;height:20px;font-size:12px;pointer-events:none;opacity: 0.5;");
    }
  }

  item8Menu.addEventListener("click",async function(e) {
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: selTrackNum
    };
    //action...
    if("" !== item8MenuInput.value){
      arrTimeSignature[i].tempoBPM = parseInt(item8MenuInput.value);
      // Overwrite the temporary MIDI file
      let data = await saveTempMidi();
      await synth.loadMIDI(data);
      await Sequencer();
      changedData = false;
    }
    container.removeChild(menu);
  });

  container.appendChild(menu);
}

/**
 * Closes and removes any open timeline ruler context menus from the DOM.
 *
 * @since 1.0.0
 * @return {void}
 */
function cnvScaleClick(){
  var container = document.getElementById("win_part2");
  var oldMenuLeft = document.getElementById("menuScaleTime_left");
  var oldMenuRight = document.getElementById("menuScaleTime_right");

  if(oldMenuLeft) container.removeChild(oldMenuLeft);
  if(oldMenuRight) container.removeChild(oldMenuRight);
}

/**
 * Re-renders the visible viewport portion of the piano roll grid, timeline ruler,
 * and active controller automation canvas during horizontal scrolling or zooming.
 *
 * @since 2.0.1
 * @return {void}
 */
function renderViewportCanvas() {
  drawNotesStrip();
  drawTimeScale();
  if ("btn_tools" == pressBtn && btnTool) {
    drawTools(btnTool);
  }
  if (typeof updatePtrTimeTools === "function") {
    updatePtrTimeTools();
  }
}

/**
 * Attaches horizontal scroll and playhead observers to keep viewport canvases
 * and `#ptrTimeTools` synchronized.
 *
 * @since 2.0.1
 * @return {void}
 */
function initViewportScroll() {
  const subwin = document.getElementById("subwin_part2");
  if (subwin && !subwin.dataset.scrollBound) {
    subwin.addEventListener("scroll", () => {
      requestAnimationFrame(renderViewportCanvas);
    });
    subwin.dataset.scrollBound = "true";
  }

  const ptr = document.getElementById("ptrTime");
  if (ptr && !ptr.dataset.obsBound) {
    const observer = new MutationObserver(() => {
      if ("btn_tools" == pressBtn && typeof updatePtrTimeTools === "function") {
        updatePtrTimeTools();
      }
    });
    observer.observe(ptr, { attributes: true, attributeFilter: ["style"] });
    ptr.dataset.obsBound = "true";
  }
}

/**
 * Sizes the horizontal piano roll canvases to the visible viewport width and draws
 * alternating horizontal pitch lanes for natural and accidental notes.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawNotesStrip() {
  var ppqn = synth.getPPQN();
  var maxTick = synth.getSongDurationTicks();
  var subwin = document.getElementById("subwin_part2");

  // Full song width in pixels (used for the SVG overlay and native scroll range)
  var totalWidth = Math.round((maxTick + ppqn) / 12) * scale;
  // Visible viewport width (keeps canvas dimensions well within browser limits)
  var viewWidth = subwin ? subwin.clientWidth : 1000;
  if (viewWidth <= 0) viewWidth = 1000;

  cnvScale = document.getElementById("canvas_scale_part2");
  cnvScale.width = viewWidth;
  cnvScale.style.width = viewWidth + "px";
  cnvScale.style.left = "0px";

  ctxScale = cnvScale.getContext("2d");
  ctxScale.clearRect(0, 0, cnvScale.width, cnvScale.height);

  // Bind contextmenu prevention once to avoid duplicate listeners on scroll
  if (!cnvScale.dataset.ctxBound) {
    cnvScale.addEventListener("contextmenu", (e) => { e.preventDefault(); });
    cnvScale.dataset.ctxBound = "true";
  }

  cnvBody.width = viewWidth;
  cnvBody.style.width = viewWidth + "px";
  cnvBody.style.position = "sticky";
  cnvBody.style.left = "0px";

  // Keep SVG overlay at full composition width to maintain native container scrolling
  svgBody.setAttribute("width", totalWidth);
  svgBody.style.width = totalWidth + "px";

  ctxBody = cnvBody.getContext("2d");
  ctxBody.clearRect(0, 0, cnvBody.width, cnvBody.height);

  let y1 = 0;
  arrRevers.forEach(function(element, index) {
    if (-1 == element.indexOf("#")) {
      ctxBody.strokeStyle = "black";
      ctxBody.fillStyle   = "#F1F1F1";

      if (-1 != element.indexOf("D") || -1 != element.indexOf("G") || -1 != element.indexOf("A")) {
        ctxBody.strokeRect(0, y1, cnvBody.width, 15);
        ctxBody.fillRect(0, y1, cnvBody.width, 15);

        if (-1 != element.indexOf("D")) arrNotesTrack[index] = y1 + 5;
        if (-1 != element.indexOf("G")) arrNotesTrack[index] = y1 + 5;
        if (-1 != element.indexOf("A")) arrNotesTrack[index] = y1 + 5;

        y1 = y1 + 20;
      } else {
        ctxBody.strokeRect(0, y1, cnvBody.width, 15);
        ctxBody.fillRect(0, y1, cnvBody.width, 15);

        if (-1 != element.indexOf("C")) arrNotesTrack[index] = y1 + 5;
        if (-1 != element.indexOf("E")) arrNotesTrack[index] = y1;
        if (-1 != element.indexOf("F")) arrNotesTrack[index] = y1 + 5;
        if (-1 != element.indexOf("B")) arrNotesTrack[index] = y1;

        y1 = y1 + 15;
      }
    }
  });

  // Render accidental (sharp/flat) pitch lanes
  y1 = 0;
  arrRevers.forEach(function(element, index) {
    if (-1 == element.indexOf("#")) {
      y1 = y1 + 15;
    } else {
      if (-1 == element.indexOf("F") && -1 == element.indexOf("C#") && -1 == element.indexOf("G#")) {
        y1 = y1 - 5;
      }
      ctxBody.strokeStyle = "black";
      ctxBody.fillStyle   = "#E3E3E3";

      ctxBody.strokeRect(0, y1, cnvBody.width, 8);
      ctxBody.fillRect(0, y1, cnvBody.width, 8);

      arrNotesTrack[index] = y1;
      y1 = y1 + 5;
    }
  });
}

/**
 * Renders debug pitch labels onto the piano roll grid rows to verify Y-coordinate alignment.
 *
 * @since 1.0.0
 * @return {void}
 */
function testNotesStrip(){
  ctxBody.font = "normal 10px arial";
  ctxBody.strokeStyle = "white";

  arrNotesTrack.forEach(function(element, index){
  	if (element) {
  		ctxBody.fillStyle   = "#374CB6";
  		ctxBody.strokeRect(1, element, 30, 9);
	    ctxBody.fillRect(1, element, 30, 9);

	    ctxBody.fillStyle   = "white";
	    ctxBody.fillText(arrRevers[index], 3, element + 9);
  	}
  });
}

/**
 * Generates a print-ready VexFlow sheet music layout in a centered popup window
 * and invokes the browser print dialog.
 *
 * @since 1.0.0
 * @return {void}
 */
function printStave(){
  document.getElementById("popupStave").innerHTML = "";

  let newWin = popupCenter("", "", 1000, 600);

  var { Renderer, Stave, StaveTie, Beam, Formatter, Barline } = Vex.Flow;
  var vf = new Vex.Flow.Factory({renderer: {elementId: "popupStave", width: 960, height: 200}});
  var score = vf.EasyScore();

  vf.context.scale(.75,.75);
  vf.context.font = "bold 16px arial";

  var x = 0;
  var y = 60;

  if(0 == arrMeasures.length) return;

  let prevDuration = arrMeasures[0].duration;
  let prevMeasure  = 0;
  let measuresRest = 0;

  drawClef(arrMeasures[0].duration);
  vf.draw();

  for(let i=0; i < arrMeasures.length-1; i++){
    let duration = (arrMeasures[i].duration) ?arrMeasures[i].duration :prevDuration;
    let numMeasure = arrMeasures[i].measure;

    if(prevDuration !== duration && true == getMeasureVexFlow(numMeasure)){
      drawClef(duration);
      prevDuration = duration;
    }
    measuresRest = numMeasure - prevMeasure;
    for(let j=0; j < arrVexFlow.length; j++){
      if(numMeasure == arrVexFlow[j][0]){
        if(0 !== measuresRest){
          multiMeasureRest(measuresRest, Stave);
        }
        let parseNotes = arrVexFlow[j][1].split("/");
        let durationNotes = parseNotes[1];
        let ties = parseInt(durationNotes);

        let voice;
        let system;

        let arrScoreNotes = [];
        let posNumMeasure = 0;
        let notesMeasure;
        let drawingNotes;

        if(durationNotes.includes("w") && ties){
          let curMeasure = numMeasure+1;
          for(let k=0; k<ties; k++){

            drawingNotes = arrVexFlow[j];
            notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

            voice = score.voice(notesMeasure).setStrict(false);
            system = makeSystem(notesMeasure.length * 60);

            system.addStave({voices: [voice]});

            posNumMeasure = system.factory.stave.x;

            vf.context.fillStyle = "blue";
            vf.context.fillText(curMeasure, posNumMeasure, 90);
            vf.context.fillStyle = "black";

            // Format and justify the notes to getStaveWidth() pixels.
            new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

            const beams = Beam.generateBeams(notesMeasure);
            beams.forEach((b) => {
              b.setContext(vf.context).draw();
            });

            vf.draw();

            arrScoreNotes.push(notesMeasure);
            if(k==ties-1){
              let tties = [];
              for(let i=0; i<ties-1; i++){
                let keys = notesMeasure[0].keys.length;
                for(let j=0; j<=keys-1; j++){
                  let itm_tie = new StaveTie({
                    first_note: arrScoreNotes[i][0],
                    last_note: arrScoreNotes[i+1][0],
                    first_indices: [j],
                    last_indices: [j]
                  });
                  tties.push(itm_tie);
                }
              }
              tties.forEach((t) => {
                t.setContext(vf.context).draw();
              });
            }

            vf.draw();

            for(let note of notesMeasure){
              const svg = note.getSVGElement();
              if(svg){
                // listen to whatever event you want here
                svg.addEventListener('click', (ev) => {
                  toggleDescendantColors(svg, arrMeasures[i].tick);
                }, false);
              }
            }
            curMeasure++;
            prevMeasure = numMeasure+ties;
          }
        }else{
          drawingNotes = arrVexFlow[j];
          notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

          let voice = score.voice(notesMeasure).setStrict(false);
          let system = makeSystem(notesMeasure.length * 60);

          if(j < arrVexFlow.length-1){
            system.addStave({voices: [voice]});
          }else{
            system.addStave({voices: [voice]}).setEndBarType(Barline.type.END);
          }

          posNumMeasure = system.factory.stave.x;

          vf.context.fillStyle = "blue";
          vf.context.fillText(numMeasure+1, posNumMeasure, 90);
          vf.context.fillStyle = "black";

          // Format and justify the notes to getStaveWidth() pixels.
          new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

          const beams = Beam.generateBeams(notesMeasure);
          vf.draw();
          beams.forEach((b) => {
            b.setContext(vf.context).draw();
          });

          for(let note of notesMeasure){
            const svg = note.getSVGElement();
            if(svg){
              // listen to whatever event you want here
              svg.addEventListener('click', (ev) => {
                toggleDescendantColors(svg, arrMeasures[i].tick);
              }, false);
            }
          }
          prevMeasure = numMeasure+1;
        }

        if(1140 < posNumMeasure){

          vf = new Vex.Flow.Factory({renderer: {elementId: "popupStave", width: 960, height: 200}});
          score = vf.EasyScore();

          vf.context.scale(.75,.75);
          vf.context.font = "bold 16px arial";

          var x = 0;
          var y = 60;

          drawClef(duration);

          if(0 !== measuresRest){
            multiMeasureRest(measuresRest, Stave);
          }

          let parseNotes = arrVexFlow[j][1].split("/");
          let durationNotes = parseNotes[1];
          let ties = parseInt(durationNotes);

          let voice;
          let system;

          let arrScoreNotes = [];
          let posNumMeasure = 0;
          let notesMeasure;
          let drawingNotes;

          if(durationNotes.includes("w") && ties){
            let curMeasure = numMeasure+1;
            for(let k=0; k<ties; k++){

              drawingNotes = arrVexFlow[j];
              notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

              voice = score.voice(notesMeasure).setStrict(false);
              system = makeSystem(notesMeasure.length * 60);

              system.addStave({voices: [voice]});

              posNumMeasure = system.factory.stave.x;

              vf.context.fillStyle = "blue";
              vf.context.fillText(curMeasure, posNumMeasure, 90);
              vf.context.fillStyle = "black";

              // Format and justify the notes to getStaveWidth() pixels.
              new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

              const beams = Beam.generateBeams(notesMeasure);
              beams.forEach((b) => {
                b.setContext(vf.context).draw();
              });

              vf.draw();

              arrScoreNotes.push(notesMeasure);
              if(k==ties-1){
                let tties = [];
                for(let i=0; i<ties-1; i++){
                  let keys = notesMeasure[0].keys.length;
                  for(let j=0; j<=keys-1; j++){
                    let itm_tie = new StaveTie({
                      first_note: arrScoreNotes[i][0],
                      last_note: arrScoreNotes[i+1][0],
                      first_indices: [j],
                      last_indices: [j]
                    });
                    tties.push(itm_tie);
                  }
                }
                tties.forEach((t) => {
                  t.setContext(vf.context).draw();
                });
              }

              vf.draw();

              for(let note of notesMeasure){
                const svg = note.getSVGElement();
                if(svg){
                  // listen to whatever event you want here
                  svg.addEventListener('click', (ev) => {
                    toggleDescendantColors(svg, arrMeasures[i].tick);
                  }, false);
                }
              }
              curMeasure++;
              prevMeasure = numMeasure+ties;
            }
          }else{
            drawingNotes = arrVexFlow[j];
            notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

            let voice = score.voice(notesMeasure).setStrict(false);
            let system = makeSystem(notesMeasure.length * 60);

            if(j < arrVexFlow.length-1){
              system.addStave({voices: [voice]});
            }else{
              system.addStave({voices: [voice]}).setEndBarType(Barline.type.END);
            }

            posNumMeasure = system.factory.stave.x;

            vf.context.fillStyle = "blue";
            vf.context.fillText(numMeasure+1, posNumMeasure, 90);
            vf.context.fillStyle = "black";

            // Format and justify the notes to getStaveWidth() pixels.
            new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

            const beams = Beam.generateBeams(notesMeasure);
            vf.draw();
            beams.forEach((b) => {
              b.setContext(vf.context).draw();
            });

            for(let note of notesMeasure){
              const svg = note.getSVGElement();
              if(svg){
                // listen to whatever event you want here
                svg.addEventListener('click', (ev) => {
                  toggleDescendantColors(svg, arrMeasures[i].tick);
                }, false);
              }
            }
            prevMeasure = numMeasure+1;
          }
        }
      }
    }

    vf.draw();
  }

  let nameSong  = document.createElement("p");
  nameSong.setAttribute("style", "text-align:center;font-size:24px;width:960px;font-style: italic;");
  nameSong.innerHTML = document.getElementById("song_midi").value;

  let nameTrack = document.createElement("p");
  nameTrack.setAttribute("style", "text-align:center;font-size:24px;font-style: italic;");
  nameTrack.innerHTML = "trackName: "+document.getElementById(`part1_${selTrackNum}_trackName`).innerHTML;

  let partSong = document.createElement("p");
  partSong.setAttribute("style", "text-align:center;font-size:24px;font-style: italic;");
  partSong.innerHTML = "part: "+document.getElementById(`part1_${selTrackNum}_instr`).innerHTML;

  let divHeadList = document.createElement("div");
  divHeadList.id = "head_list";
  divHeadList.setAttribute("style", "display:flex;flex-direction: column;width:960px;");

  let divHeadSong = document.createElement("div");
  divHeadSong.id = "head_song";
  divHeadSong.setAttribute("style", "display:flex;justify-content: space-between;width:960px;");
  divHeadSong.appendChild(nameTrack); divHeadSong.appendChild(partSong);

  divHeadList.appendChild(nameSong);
  divHeadList.appendChild(divHeadSong);

  let popupStave = newWin.document.createElement("div");
  popupStave.innerHTML = document.getElementById("popupStave").innerHTML;
  popupStave.style.display = "block";
  popupStave.style.textAnchor = "middle";

  newWin.document.body.appendChild(divHeadList);
  newWin.document.body.appendChild(popupStave);

  newWin.print();

  function drawClef(duration){
    let system = makeSystem(80);
    system.addStave({
      voices: []
    }).addClef(clef).addTimeSignature(duration);
  }
  function makeSystem(width){
    var system = vf.System({ x: x, y: y, width: width});
    x += width;
    return system;
  }
  function multiMeasureRest(numRest){
    let stave = new Stave(x, y, 100);
    stave.setContext(vf.context).draw();
    let mRestLeft = new Vex.Flow.MultiMeasureRest(numRest,stave);
    mRestLeft.setStave(stave);
    mRestLeft.setContext(vf.context).draw();
    x += 100;
  }
}

/**
 * Opens a centered browser popup window accounting for multi-monitor offsets and system zoom.
 *
 * @since 1.0.0
 *
 * @param {string} url   Target URL to load in the popup.
 * @param {string} title Window title attribute.
 * @param {number} w     Desired window width in pixels.
 * @param {number} h     Desired window height in pixels.
 * @return {Window|null} Reference to the newly opened browser window.
 */
function popupCenter(url, title, w, h){
  // Ability to use two monitors
  const dualScreenLeft = window.screenLeft !== undefined ? window.screenLeft : window.screenX;
  const dualScreenTop = window.screenTop !== undefined ? window.screenTop : window.screenY;

  const width  = window.innerWidth || document.documentElement.clientWidth || screen.width;
  const height = window.innerHeight || document.documentElement.clientHeight || screen.height;

  const systemZoom = width / window.screen.availWidth;
  const left = (width - w) / 2 / systemZoom + dualScreenLeft;
  const top  = (height - h) / 2 / systemZoom + dualScreenTop;
  const newWindow = window.open(url, title, `scrollbars=yes, width=${w / systemZoom}, height=${h / systemZoom}, top=${top}, left=${left}`);

  if (window.focus) newWindow.focus();

  return newWindow;
}

/**
 * Calculates the required horizontal pixel width for the VexFlow SVG stave container
 * based on total measures, time signature changes, notes, and multi-measure rests.
 *
 * @since 1.0.0
 * @return {number} Total stave width in pixels.
 */
function getStaveWidth(){
  let staveWidth = 0;
  let allMeausuresCount = 0;
  let allNotesCount = 0;
  let allMultiRest = 0;

  let numCurMeasure = 0;
  let allAbsences = 0;

  // Count the number of time signature changes
  for(let i=0; i < arrMeasures.length-1; i++){
    let numMeasure = arrMeasures[i].measure;
    if(arrMeasures[i].duration && true == getMeasureVexFlow(numMeasure)){
      allMeausuresCount++;
    }
  }

  // Count the number of notes and the number of rests
  arrVexFlow.forEach(function(item, idx){
    let notesCount = item[1].split(",").length;
    allNotesCount += notesCount;

    if(item[0] == numCurMeasure){
      // numCurMeasure++;
    }else{
      numCurMeasure = item[0];
      allAbsences++;
    }
    numCurMeasure++;
  });

  staveWidth = allAbsences*100 + allMeausuresCount*50 + allNotesCount*40;

  return staveWidth;
}

/**
 * Checks whether the specified measure contains any rendered notes in arrVexFlow.
 *
 * @since 1.0.0
 *
 * @param {number} numMeasure Zero-based measure index.
 * @return {boolean} True if the measure has VexFlow note data, false otherwise.
 */
function getMeasureVexFlow(numMeasure){
  let search = false;
  arrVexFlow.forEach(function(item, idx){
    if(item[0] == numMeasure) search = true;
  });
  return search;
}

/**
 * Sets the active musical clef ('treble', 'bass', 'alto', 'tenor', 'soprano', 'percussion', or 'french'),
 * updates toolbar button states, and redraws the VexFlow score.
 *
 * @since 1.0.0
 *
 * @param {string} id Clef button identifier.
 * @return {void}
 */
function btnsStave(id){

  switch(id){
    case "treble":
      clef = "treble";
      document.getElementById("treble").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "bass":
      clef = "bass";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "alto":
      clef = "alto";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "tenor":
      clef = "tenor";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "soprano":
      clef = "soprano";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "percussion":
      clef = "percussion";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      break;
    case "french":
      clef = "french";
      document.getElementById("treble").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("bass").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("alto").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("tenor").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("soprano").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("percussion").style.boxShadow =
      "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
      document.getElementById("french").style.boxShadow =
      "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
      break;
  }
  drawVexflow();
}

/**
 * Renders interactive VexFlow musical notation for the currently selected MIDI track,
 * including beams, ties, multi-measure rests, and click-to-seek note listeners.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawVexflow(){
  document.getElementById("stave").innerHTML="";

  var { Renderer, Stave, StaveTie, Beam, Formatter, Barline } = Vex.Flow;
  var vf = new Vex.Flow.Factory({renderer: {elementId: "stave", width: getStaveWidth(), height: 155},});

  var score = vf.EasyScore();

  vf.context.scale(.6,.6);
  vf.context.font = "bold 16px arial";

  var x = 0;
  var y = 60;

  if(0 == arrMeasures.length) return;

  let prevDuration = arrMeasures[0].duration;
  let prevMeasure  = 0;
  let measuresRest = 0;

  drawClef(arrMeasures[0].duration);
  vf.draw();

  for(let i=0; i < arrMeasures.length-1; i++){
    let duration = (arrMeasures[i].duration) ?arrMeasures[i].duration :prevDuration;
    let numMeasure = arrMeasures[i].measure;
    let posNumMeasure = 0;
    let notesMeasure = [];

    if(prevDuration !== duration && true == getMeasureVexFlow(numMeasure)){
      drawClef(duration);
      prevDuration = duration;
    }
    measuresRest = numMeasure - prevMeasure;
    for(let j=0; j < arrVexFlow.length; j++){
      if(numMeasure == arrVexFlow[j][0]){
        if(0 < measuresRest){
          multiMeasureRest(measuresRest);
        }

        let parseNotes = arrVexFlow[j][1].split("/");
        let durationNotes = parseNotes[1];
        let ties = parseInt(durationNotes);

        let voice;
        let system;

        let arrScoreNotes = [];

        if(durationNotes.includes("w") && ties){
          let curMeasure = numMeasure+1;
          for(let k=0; k<ties; k++){

            let drawingNotes = arrVexFlow[j];
            notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

            voice = score.voice(notesMeasure).setStrict(false);
            system = makeSystem(notesMeasure.length * 60);

            system.addStave({voices: [voice]});

            posNumMeasure = system.factory.stave.x;

            vf.context.fillStyle = "blue";
            vf.context.fillText(curMeasure, posNumMeasure, 90);
            vf.context.fillStyle = "black";

            // Format and justify the notes to getStaveWidth() pixels.
            new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

            const beams = Beam.generateBeams(notesMeasure);
            beams.forEach((b) => {
              b.setContext(vf.context).draw();
            });

            vf.draw();

            arrScoreNotes.push(notesMeasure);
            if(k==ties-1){
              let tties = [];
              for(let i=0; i<ties-1; i++){
                let keys = notesMeasure[0].keys.length;
                for(let j=0; j<=keys-1; j++){
                  let itm_tie = new StaveTie({
                    first_note: arrScoreNotes[i][0],
                    last_note: arrScoreNotes[i+1][0],
                    first_indices: [j],
                    last_indices: [j]
                  });
                  tties.push(itm_tie);
                }
              }
              tties.forEach((t) => {
                t.setContext(vf.context).draw();
              });
            }

            vf.draw();

            for(let note of notesMeasure){
              const svg = note.getSVGElement();
              if(svg){
                // listen to whatever event you want here
                svg.addEventListener('click', (ev) => {
                  toggleDescendantColors(svg, arrMeasures[i].tick);
                }, false);
              }
            }
            curMeasure++;
            prevMeasure = numMeasure+ties;
          }
        }else{
          let drawingNotes = arrVexFlow[j];
          notesMeasure = score.notes(arrVexFlow[j][1], {clef: clef}, drawingNotes);

          let voice = score.voice(notesMeasure).setStrict(false);
          let system = makeSystem(notesMeasure.length * 60);

          if(j < arrVexFlow.length-1){
            system.addStave({voices: [voice]});
          }else{
            system.addStave({voices: [voice]}).setEndBarType(Barline.type.END);
          }

          posNumMeasure = system.factory.stave.x;

          vf.context.fillStyle = "blue";
          vf.context.fillText(numMeasure+1, posNumMeasure, 90);
          vf.context.fillStyle = "black";

          // Format and justify the notes to getStaveWidth() pixels.
          new Formatter().joinVoices([voice]).format([voice], getStaveWidth());

          const beams = Beam.generateBeams(notesMeasure);
          vf.draw();
          beams.forEach((b) => {
            b.setContext(vf.context).draw();
          });

          for(let note of notesMeasure){
            const svg = note.getSVGElement();
            if(svg){
              // listen to whatever event you want here
              svg.addEventListener('click', (ev) => {
                toggleDescendantColors(svg, arrMeasures[i].tick);
              }, false);
            }
          }
          prevMeasure = numMeasure+1;
        }
      }
    }
  }

  let svgStave = document.getElementById("stave").querySelector("svg");
  svgStave.style.textAnchor = "middle";

  //Definition of the end of the score
  let stavebarlines = document.querySelectorAll(".vf-stavebarline");
  let lastStavebarline = stavebarlines[stavebarlines.length-1];
  let item_lastStavebarline = lastStavebarline.querySelector("rect");
  let svgStaveWidth = parseInt(item_lastStavebarline.getAttribute('x'))+25;

  svgStave.setAttribute('viewBox', `0 0 ${svgStaveWidth} 225`);
  svgStave.setAttribute('width', svgStaveWidth*.6);
  svgStave.style.width = svgStaveWidth * .6 + "px";
  svgStave.style.height = "auto";

  arrMeasuresStave = [];
  let arrTxtItems = svgStave.querySelectorAll("text");
  for(let item of arrTxtItems){
    let txt  = item.innerHTML;
    let posX = item.attributes.x.value;
    arrMeasuresStave.push({measure: parseInt(txt), posX: parseInt(posX)});
  }
  synth.setStaveMeasures(arrMeasuresStave);

  // parentItem: SVGElement
  function toggleDescendantColors(parentItem, posptrTimeX){
    const isSelected = parentItem.classList.contains('selected');
    // Choose the color based on whether it’s selected or not.
    const newColor = isSelected ? 'black' : 'red';

    // Toggle the colors on all child elements.
    parentItem.querySelectorAll('*').forEach((child) => {
      child.setAttribute('fill', newColor);
      child.setAttribute('stroke', newColor);
    });

    // Update the selection state on the parent element.
    if (isSelected) {
      parentItem.classList.remove('selected');
    } else {
      parentItem.classList.add('selected');

      //Set positionX of ptrTime
      let posX = (0 == posptrTimeX) ? -2 : (posptrTimeX/12)-4;
      posX = posX * scale;
      ptrTime.style.left = posX +"px";
      subwin_part2.scrollLeft = posX-360;
    }
  }

  function drawClef(duration){
    let system = makeSystem(80);
    system.addStave({
      voices: []
    }).addClef(clef).addTimeSignature(duration);
  }
  function makeSystem(width){
    var system = vf.System({ x: x, y: y, width: width});
    x += width;
    return system;
  }
  function multiMeasureRest(numRest){
    let stave = new Stave(x, y, 100);
    stave.setContext(vf.context).draw();
    let mRestLeft = new Vex.Flow.MultiMeasureRest(numRest,stave);
    mRestLeft.setStave(stave);
    mRestLeft.setContext(vf.context).draw();
    x += 100;
  }

  //Array of notes with errors from VexFlow
  arrBadNotes = score.badNotes();
}

/**
 * Initiates horizontal drag tracking for the main piano roll playhead pointer.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Pointer mousedown event object.
 * @return {void}
 */
function ptrTimeDown(e){
  var ptrTime = document.getElementById('ptrTime');
  ptrTimeIsDragging = true;
  ptrTimeStartX = e.clientX;            // initial X-coordinate of the cursor
  ptrTimeInitLeft = ptrTime.offsetLeft; // initial X position of the element
  ptrTime.style.cursor = 'grabbing';    // changing the cursor
}

/**
 * Updates the horizontal position of the piano roll playhead pointer while dragging.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Pointer mousemove event object.
 * @return {void}
 */
function ptrTimeMove(e){
  if (!ptrTimeIsDragging) return;
  e.preventDefault();                       // prevent text selection
  const deltaX = e.clientX - ptrTimeStartX; // calculate the X offset
  if(ptrTimeInitLeft + deltaX < 0){
    ptrTime.style.left = 0;
    ptrTimeIsDragging =false;
  }else if(e.clientX > 1135){
    ptrTime.style.left = (ptrTimeInitLeft + deltaX) + 'px';
    ptrTimeIsDragging =false;
  }else{
    ptrTime.style.left = (ptrTimeInitLeft + deltaX) + 'px';
  }
}

/**
 * Finalizes drag tracking for the main piano roll playhead pointer.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Pointer mouseup event object.
 * @return {void}
 */
function ptrTimeUp(e){
  ptrTimeIsDragging = false;
  ptrTimeStartX = null;
  ptrTimeInitLeft = null;
  ptrTime.style.cursor = 'grab'; // returning the cursor
}

/**
 * Initiates horizontal drag tracking for the VexFlow musical score playhead pointer.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Stave pointer mousedown event object.
 * @return {void}
 */
function ptrTimeStaveDown(e){
  var ptrTimeStave = document.getElementById('ptrTimeStave');
  ptrTimeStaveIsDragging = true;
  ptrTimeStaveStartX = e.clientX;                 // initial X-coordinate of the cursor
  ptrTimeStaveInitLeft = ptrTimeStave.offsetLeft; // initial X position of the element
  ptrTimeStave.style.cursor = 'grabbing';         // changing the cursor
}

/**
 * Updates the horizontal position of the VexFlow musical score playhead pointer while dragging.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Stave pointer mousemove event object.
 * @return {void}
 */
function ptrTimeStaveMove(e){
  if (!ptrTimeStaveIsDragging) return;
  e.preventDefault();                            // prevent text selection
  const deltaX = e.clientX - ptrTimeStaveStartX; // calculate the X offset
  if(ptrTimeStaveInitLeft + deltaX < 0){
    ptrTimeStave.style.left = 0;
    ptrTimeStaveIsDragging =false;
  }else if(e.clientX > 1150){
    ptrTimeStave.style.left = (ptrTimeStaveInitLeft + deltaX) + 'px';
    ptrTimeStaveIsDragging =false;
  }else{
    ptrTimeStave.style.left = (ptrTimeStaveInitLeft + deltaX) + 'px';
  }
}

/**
 * Finalizes drag tracking for the VexFlow musical score playhead pointer.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Stave pointer mouseup event object.
 * @return {void}
 */
function ptrTimeStaveUp(e){
  ptrTimeStaveIsDragging = false;
  ptrTimeStaveStartX = null;
  ptrTimeStaveInitLeft = null;
  ptrTimeStave.style.cursor = 'grab'; // returning the cursor
}

/**
 * Enables click-and-drag scrubbing on the timeline playhead and seeks synthesizer playback
 * to the corresponding MIDI tick.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Playhead mousedown event object.
 * @return {void}
 */
function ptrTimeDragDrope(e) {
  ptrTime.style.cursor = "grab";

  var ptrTimeCoords  = getCoords(ptrTime);
  var svgBodyCoords  = getCoords(svgBody);
  var shiftX = e.clientX - ptrTimeCoords.left;

  var minX = svgBodyCoords.left + shiftX;
  var maxX = svgBodyCoords.left + svgBody.offsetWidth - shiftX;

  function moveAt(e) {
    var left = e.clientX - svgBodyCoords.left - shiftX;
    if (e.clientX < minX) left = 0;
    if (e.clientX > maxX) left = svgBody.offsetWidth - ptrTime.offsetWidth;
    ptrTime.style.left = left + "px";

    // Move the player slider accounting for horizontal zoom scale
    synth.locateMIDI((left * 12) / scale);
  }
  document.onmousemove = function(e) {
    moveAt(e);
  };
  document.onmouseup = function(e) {
    document.onmousemove = null;
    ptrTime.style.cursor = "pointer";
  };
}

/**
 * Populates the sequencer header fields with track count, song title, tempo BPM,
 * MIDI format type, and PPQN resolution.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawHeaderInfo(){
  let typeMidi = synth.getTypeMidi();

  if(0 == typeMidi){
    let arrTracksInfo = getTracksInfo();
    document.getElementById("tracks_count").value =  arrTracksInfo.length-1;
  }else if(1 == typeMidi || 2 == typeMidi){
    document.getElementById("tracks_count").value =  midiFile.header.getTracksCount()-1;
  }
  let copyright = synth.getCopyright();
  let metaText = synth.getMetaText();
  document.getElementById("song_midi").value = ("" !== copyright) ?copyright :metaText;
  document.getElementById("tempoBPM").value = synth.getTempoBPM();
  document.getElementById("midi_type").value = synth.getTypeMidi();
  document.getElementById("ppqn").value = synth.getPPQN();
}

/**
 * Extracts non-note metadata and controller events grouped by track for Type 0, 1, or 2 MIDI files.
 *
 * @since 1.0.0
 * @return {Array<Array<Object>>} Array of track event collections.
 */
function getTracksInfo(){
  let typeMidi = synth.getTypeMidi();
  let tracksCount = 0;
  let arrTracksInfo = [];

  if(0 === typeMidi){
    let trackEvents = getTrackEventsType0();
    let arr = [];
    for(let j=0; j<trackEvents.length; j++){
      if(trackEvents[j] && 8 !== trackEvents[j].subtype && 9 !== trackEvents[j].subtype){
        arr.push(trackEvents[j]);
      }
    }
    arrTracksInfo = arr;
  }else if(1 === typeMidi || 2 === typeMidi){
    tracksCount = midiFile.header.getTracksCount();
    for(let i=0; i<tracksCount; i++){
      let trackEvents = midiFile.getTrackEvents(i);
      let arr = [];
      for(let j=0; j<trackEvents.length; j++){
        if(trackEvents[j] && 8 !== trackEvents[j].subtype && 9 !== trackEvents[j].subtype){
          arr.push(trackEvents[j]);
        }
      }
      arrTracksInfo[i] = arr;
    }
  }

  return arrTracksInfo;
}

/**
 * Populates track rows in the left sequencer pane with track names, MIDI channels,
 * GM/GS/XG instrument labels, and maps channels to tracks.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawTrackInfo(){
  var arrTracksInfo = getTracksInfo();

  arrTrkCh = [];

  //Tracks info.
  arrTracksInfo.forEach(function(track, index){
    let bank_num;

    if(0 == index) return;

    document.getElementById("part1_" + index).setAttribute("numtrk", index);

    let lblTrackName  = document.getElementById("part1_" + index + "_trackName");
    let lblChannel    = document.getElementById("part1_" + index + "_ch");
    let lblInstrument = document.getElementById("part1_" + index + "_instr");
    let lblBank       = document.getElementById("part1_" + index + "_elemBank");
    let lblPreset     = document.getElementById("part1_" + index + "_elemPreset");

    let trackName = "Track " + index;
    lblTrackName.innerHTML = trackName;

    let trackCh = null;
    // Default is preset 0 (Standard Kit), even if there is no Program Change in the track.
    let presetNum = 0;

    track.forEach(function(item, idx) {
      // Track name
      if (3 == track[idx].subtype) {
        track[idx].data.forEach(function(val, i) {
          track[idx].data[i] = String.fromCharCode(val);
        });
        trackName = track[idx].data.join("");
        if ("" !== trackName) lblTrackName.innerHTML = trackName;
      }

      // Channel
      if (11 == track[idx].subtype || 12 == track[idx].subtype) {
        trackCh = track[idx].channel;
        arrTrkCh[trackCh] = index;
        lblChannel.innerHTML = "Channel:" + parseInt(trackCh + 1);
      }

      // Bank Select LSB (CC 32)
      if (11 == track[idx].subtype && 32 == track[idx].param1) {
        bank_num = track[idx].param2;
      }

      // Program Change
      if (12 == track[idx].subtype) {
        presetNum = track[idx].param1;
      }
    });

    // Fill in the bank, preset, and instrument name for the track.
    if (9 == trackCh) {
      if ("GM" == standMidi) {
        lblBank.innerHTML = "";
        lblPreset.innerHTML = "";
        lblInstrument.innerHTML = "Standard Drum Kit";
      } else {
        let drumBank = 128;
        let presetName = "";

        if (soundFont && soundFont.banks && soundFont.banks[drumBank] && soundFont.banks[drumBank].presets) {
          let filteredArray = soundFont.banks[drumBank].presets.filter(element => element !== null);
          let idxPreset = filteredArray.findIndex(item => item.header.preset === presetNum);
          if (-1 !== idxPreset) {
            presetName = filteredArray[idxPreset].header.name;
          } else {
            // If the requested Drum Kit is not found, we substitute the Standard Kit (preset 0)
            let stdIdx = filteredArray.findIndex(item => item.header.preset === 0);
            if (-1 !== stdIdx) presetName = filteredArray[stdIdx].header.name;
          }
        }

        if ("" !== presetName) {
          lblBank.innerHTML = "bank:" + drumBank;
          lblPreset.innerHTML = "preset:" + presetNum;
          lblInstrument.innerHTML = presetName;
        } else {
          lblBank.innerHTML = "bank:---";
          lblPreset.innerHTML = "preset:---";
          lblInstrument.innerHTML = "Standard Drum Kit";
        }
      }
    } else if (null !== trackCh) {
      if ("GM" == standMidi) {
        lblBank.innerHTML = "";
        lblPreset.innerHTML = "";
        lblInstrument.innerHTML = synth.getProgNameGM(0, presetNum) + " (prog:" + presetNum + ")";
      } else {
        let presetName = "";
        if (soundFont) {
          bank_num = (bank_num) ? bank_num : curBank;
          let obj = soundFont.banks;
          if (obj[bank_num] && obj[bank_num].presets) {
            let filteredArray = obj[bank_num].presets.filter(element => element !== null);
            let idxPreset = filteredArray.findIndex(item => item.header.preset === presetNum);
            if (-1 !== idxPreset) presetName = filteredArray[idxPreset].header.name;
          }
          lblBank.innerHTML = "bank:" + bank_num;
          lblPreset.innerHTML = "preset:" + presetNum;
          lblInstrument.innerHTML = presetName;
        }
      }
    }
  });

  synth.setTrkCh(arrTrkCh);

  //setChannelsPlay
  arrChannelsPlay = [];

  let channels = document.getElementsByClassName("lbl_ch");
  Array.from(channels).forEach(function(item, index){
    let textCh = item.textContent.split(":");
    if (textCh[1]){
      let ch = parseInt(textCh[1]-1);
      arrChannelsPlay.push(ch);
    }
  });
  synth.setChannelsPlay(arrChannelsPlay);
}

/**
 * Highlights the selected track row, loads its program/bank settings into the synthesizer,
 * triggers an audition note, and refreshes the active sequencer sub-panel.
 *
 * @since 1.0.0
 * @async
 * @param {number} id One-based track row index.
 * @return {Promise<void>}
 */
async function selTrack(id){
  var stave   = document.getElementById("stave");
  var items   = document.getElementById("win_part1").childNodes;
  var trkHTML = document.getElementById("part1_" + id).id;
  var chHTML  = document.getElementById("part1_" + id + "_ch").innerHTML;

  var num_prog = document.getElementById("part1_" + id + "_instr").innerHTML;
  var num_bank = document.getElementById("part1_" + id + "_elemBank").innerHTML;
  var num_pres = document.getElementById("part1_" + id + "_elemPreset").innerHTML;

  trkHTML = trkHTML.split("_");
  chHTML  = chHTML.split(":");

  if(click_speaker){
    click_speaker = false;
    return;
  }
  if(click_sliders){
    click_sliders = false;
    return;
  }

  if(true == changedData){
    changedDataParams = {
      scrollTop: subwin_part2.scrollTop,
      scrollLeft: subwin_part2.scrollLeft,
      selTrackId: id
    };
    var data = await saveTempMidi();
    await synth.loadMIDIUrl(data);
    changedData = false;
  }

  items.forEach(function(item, index){
    if ("part1_"+id == item.id) {
      if ("rgb(128, 128, 128)" == item.style.background){
        item.style.background = "#C1C1C1";
        curCh = "";
        selTrackNum = "";
        synth.setChannelSel("");
      }else{
        item.style.background = "#808080";
        selTrackNum = parseInt(trkHTML[1]);
        curCh  = parseInt(chHTML[1])-1;
        synth.setChannelSel(curCh);
      }
    }else{
      item.style.background = "#C1C1C1";
    }
  });

  await drawNotesSong();

  if(ctxRange){
    let lastIndex = arrNotesTrack.length-1;
    let posY = arrNotesTrack[lastIndex-(curNote-21)];
    ctxRange.strokeStyle = "black";
    ctxRange.fillStyle   = "#C3C3C3";
    ctxRange.strokeRect(2, posY, 40, 10);
    ctxRange.fillRect(2, posY, 40, 10);
  }

  //Change Prog--------------------
  if("GM" == standMidi){
    num_prog = num_prog.split(":");
    curProg  = parseInt(num_prog[1]);

    if(synth){
      let pg;
      synth.send([0xc0+curCh,curProg]);
      if(9 != curCh){
        pg=synth.program[curProg];
      }else{
        pg=synth.drummap[curNote];
      }
      ViewParam(pg);
    }

    await tblTimbreGM();
    await audioNodesDiagram();

    //SoundCheck--------------------
    synth.send([0x90+curCh,curNote,100],0);
    let interval = setTimeout(() => {
      drawVertKbd();
      synth.send([0x80+curCh,curNote,100],0);
      clearTimeout(interval);
    }, 500);
  }else{
    num_bank = num_bank.split(":");
    curBank  = !isNaN(parseInt(num_bank[1])) ? parseInt(num_bank[1]) : (9 === curCh ? 128 : 0);

    num_pres = num_pres.split(":");
    curProg  = !isNaN(parseInt(num_pres[1])) ? parseInt(num_pres[1]) : 0;
  }
  prog.value = curProg;

  ProgChange();

  //for create arrBadNotes
  drawVexflow();
  document.getElementById("stave").innerHTML="";
  if(0 === arrBadNotes.length){
    document.getElementById("btn_errors").className = "btn_sequencer";
  }else{
    document.getElementById("btn_errors").className = "btn_sequencer_blinking";
  }

  switch(pressBtn){
  case "btn_verify":
      document.getElementById("stave").className = "staveVerify";
      openVerify();
      break;
    case "btn_trackInfo":
      document.getElementById("stave").className = "staveTrack";
      openTrackInfo();
      break;
    case "btn_export":
      document.getElementById("stave").className = "staveExport";
      openExport();
      break;
    case "btn_import":
      document.getElementById("stave").className = "staveImport";
      openImport();
      break;
    case "btn_report":
      document.getElementById("stave").className = "staveReport";
      break;
    case "btn_stave":
      document.getElementById("stave").className = "staveStave";
      openStave();
      break;
    case "btn_help":
      document.getElementById("stave").className = "staveHelp";
      openHelp();
      break;
    case "btn_tools":
      document.getElementById("stave").className = "staveTools";
      openTools();
      if(btnTool) drawTools(btnTool);
      break;
    case "btn_setting":
      document.getElementById("stave").className = "staveSetting";
      openSetting();
      break;
    case "btn_about":
      document.getElementById("stave").className = "staveAbout";
      openAbout();
      break;
    case "btn_examples":
      document.getElementById("stave").className = "staveExamples";
      openExamples();
      break;
    case "btn_errors":
      document.getElementById("stave").className = "staveErrors";
      drawBadNotes();
      break;
    case "btn_rules":
      document.getElementById("stave").className = "staveRules";
      openRules();
      break;
  }
}

/**
 * Marks the track volume slider interaction flag to prevent accidental row selection.
 *
 * @since 1.0.0
 *
 * @param {string} id Volume slider DOM ID.
 * @return {void}
 */
function sliders_vol(id){
  click_sliders = true;
}

/**
 * Marks the track pan slider interaction flag to prevent accidental row selection.
 *
 * @since 1.0.0
 *
 * @param {string} id Pan slider DOM ID.
 * @return {void}
 */
function sliders_pan(id){
  click_sliders = true;
}

/**
 * Toggles mute/unmute state for a track's MIDI channel and updates active playback channels
 * in the synthesizer engine.
 *
 * @since 1.0.0
 *
 * @param {string} id Speaker icon DOM ID ('speaker_N', 'speakerOn_N', or 'speakerOff_N').
 * @return {void}
 */
function speaker_on_off(id){
  let items1  = id.split("_");
  let lbl_txt = document.getElementById("part1_"+items1[1]+"_ch").innerHTML;
  let items2 = lbl_txt.split(":");
  let ch = parseInt(items2[1]-1);

  if ("speakerOn" == items1[0] || "speaker" == items1[0]){
    document.getElementById("speaker_" + items1[1]).style.display = "none";
    document.getElementById("speakerOn_" + items1[1]).style.display = "none";
    document.getElementById("speakerOff_" + items1[1]).style.display = "block";
    //delete element from array
    let chIndex = arrChannelsPlay.indexOf(ch);
    if (chIndex !== -1) {
      arrChannelsPlay.splice(chIndex, 1);
    }
  }else{
    document.getElementById("speakerOff_" + items1[1]).style.display = "none";
    document.getElementById("speakerOn_" + items1[1]).style.display = "none";
    document.getElementById("speaker_" + items1[1]).style.display = "block";
    //insert element to array
    if (-1 != ch) {
      arrChannelsPlay.push(ch);
    }
  }

  if(true == synth.playing){
    synth.stopMIDI();
    synth.setChannelsPlay(arrChannelsPlay);
    synth.playMIDI();
  }else{
    synth.setChannelsPlay(arrChannelsPlay);
  }

  click_speaker = true;
}

/**
 * Splits a single-track Type 0 MIDI event stream into separate channel-based tracks
 * and calculates absolute playTick timestamps for each note event.
 *
 * @since 1.0.0
 * @return {Array<Array<Object>>} Array of separated track event lists.
 */
function getTrackEventsType0(){
  let bpm = synth.getTempoBPM();
  let ppqn = synth.getPPQN();

  let ch = 0;
  let arr = [];
  let trackEvents = midiFile.getEvents();

  trackEvents.forEach(function(item, index){
    if(255 == item.type &&
      2 == item.subtype || 81 == item.subtype || 84 == item.subtype || 88 == item.subtype || 89 == item.subtype){
      if(undefined == arr[0]) arr[0]=[];
      arr[0].push(item);
    }else if(8 == item.type){
      ch = item.channel;
      if(undefined == arr[ch+1]) arr[ch+1]=[];
      arr[ch+1].push(item);
    }
  });

  arr = arr.filter(Boolean);

  // Calculate of the playTick parameter
  arr.forEach(function(items, index){
    for(let i=0; i <= items.length-1; i++){
      let item = items[i];
      if(8 == item.type && 9 == item.subtype){
        item.playTick = Math.round((Math.round(item.playTime) * bpm * ppqn)/60000);
      }
      if(8 == item.type && 8 == item.subtype){
        item.playTick = Math.round((Math.round(item.playTime) * bpm * ppqn)/60000);
      }
    }
  });

  return arr;
}

/**
 * Parses all MIDI tracks to extract controller automation events, renders background and
 * active track notes onto the SVG piano roll, and builds VexFlow notation data.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawNotesSong(){
  var typeMidi    = synth.getTypeMidi();
  var ppqn        = synth.getPPQN();
  var tracksCount =  0;

  svgBody.innerHTML = "";

  // Build arrTracksEvents.
  if(false == changedData){
    arrTracksEvents = [];
    if(0 === typeMidi){
      arrTracksEvents = getTrackEventsType0();
      tracksCount = arrTracksEvents.length;
    }else if(1 === typeMidi || 2 === typeMidi){
      tracksCount = midiFile.header.getTracksCount();
      for(let i=0; i <= tracksCount-1; i++){
        arrTracksEvents[i] = midiFile.getTrackEvents(i);
      }
    }
  }

  for(let i=0; i <= tracksCount; i++){
    let offset = 0;
    let itemsPrev = [];

    if(i == parseInt(selTrackNum))continue;
    if(undefined == arrTracksEvents[i])continue;

    arrTracksEvents[i].forEach(function(item, index){

      if(1 === typeMidi){
        offset += item.delta;
      }

      if(0 < i){
        if(undefined == arrVelocity[i]) arrVelocity[i] = [];
        if(undefined == arrVolume[i]) arrVolume[i] = [];
        if(undefined == arrPitchBend[i]) arrPitchBend[i] = [];
        if(undefined == arrPanpos[i]) arrPanpos[i] = [];
        if(undefined == arrExpression[i]) arrExpression[i] = [];
        if(undefined == arrModulation[i]) arrModulation[i] = [];
        if(undefined == arrSustain[i]) arrSustain[i] = [];
        if(undefined == arrSostenuto[i]) arrSostenuto[i] = [];
        if(undefined == arrSoftPedal[i]) arrSoftPedal[i] = [];
        if(undefined == arrBalance[i]) arrBalance[i] = [];

        // for arrTools()------------------------
        if(item && 8 == item.type && 14 == item.subtype) {
          let obj = {posX:offset, param1:item.param1, param2:item.param2};
          let found = arrPitchBend[i].some(itm=>{
            return itm.posX === offset && itm.param1 === item.param1 && itm.param2 === item.param2;
          });
          if(false == found) arrPitchBend[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 1 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrModulation[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrModulation[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 7 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrVolume[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrVolume[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 8 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrBalance[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrBalance[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 10 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrPanpos[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrPanpos[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 11 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrExpression[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrExpression[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 64 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrSustain[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrSustain[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 66 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrSostenuto[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrSostenuto[i].push(obj);
        }
        if(item && 8 == item.type && 11 == item.subtype && 67 == item.param1) {
          let obj = {posX:offset, value:item.param2};
          let found = arrSoftPedal[i].some(itm=>{
            return itm.posX === offset && itm.value === item.param2
          });
          if(false == found) arrSoftPedal[i].push(obj);
        }
        //-----------------------------------------
      }
      if(0 === typeMidi){
        if(item && 8 == item.type && 9 == item.subtype) {
          itemsPrev[item.param1] = item;
        }
        if(item && 8 == item.type && 8 == item.subtype) {
          if(itemsPrev[item.param1]){
            let deltaOffset = item.playTick - itemsPrev[item.param1].playTick;
            let velocity = itemsPrev[item.param1].param2;

            drawNote(item.channel,item.param1,velocity,Math.round(itemsPrev[item.param1].playTick/12),Math.round(deltaOffset/12),"#444444");
          }else{
            inform_panel.style.color = "red";
          }
        }
      }
      if(1 === typeMidi || 2 === typeMidi){
        if(item && 8 == item.type && 9 == item.subtype) {
          itemsPrev[item.param1] = item;
          itemsPrev[item.param1].offset = (itemsPrev[item.param1].offset) ?itemsPrev[item.param1].offset :offset;
        }
        if(item && 8 == item.type && 8 == item.subtype) {
          let prevOffset  = itemsPrev[item.param1].offset;
          let deltaOffset = offset - prevOffset;
          let velocity = itemsPrev[item.param1].param2;

          if(2 === typeMidi) deltaOffset = item.delta;

          drawNote(item.channel,item.param1,velocity,Math.round(prevOffset/12),Math.round(deltaOffset/12),"#444444");
        }
      }
    });
  }

  if("" !== selTrackNum) {
    let offset = 0;
    let itemsPrev = [];
    let acordOffset = 0;

    arrMusicalPart = [];
    arrVexFlow = [];

    let keys = [];
    if(undefined == arrTracksEvents[selTrackNum]) return;

    arrTracksEvents[selTrackNum].forEach(function(item, index){

      if(1 === typeMidi){
        offset += item.delta;
      }

      if(0 === typeMidi){
        if(item && 8 == item.type && 9 == item.subtype) {
          itemsPrev[item.param1] = item;
        }
        if(item && 8 == item.type && 8 == item.subtype) {
          let deltaOffset = item.playTick - itemsPrev[item.param1].playTick;
          let velocity = itemsPrev[item.param1].param2;

          if(acordOffset !== item.playTick){
            if(0 !== keys.length) arrMusicalPart.push({ keys: keys });
            keys = [];
          }
          keys.push(synth.arrNotes[item.param1-21]+":"+deltaOffset+":"+item.playTick);
          acordOffset = item.playTick;

          drawNote(item.channel,item.param1,velocity,Math.round(itemsPrev[item.param1].playTick/12),Math.round(deltaOffset/12),"#0073AA");
        }
      }
      if(1 === typeMidi || 2 == typeMidi){
        if(8 == item.type && 9 == item.subtype) {
          itemsPrev[item.param1] = item;
          itemsPrev[item.param1].offset = (itemsPrev[item.param1].offset) ?itemsPrev[item.param1].offset :offset;
        }
        if(8 == item.type && 8 == item.subtype) {
          let prevOffset  = itemsPrev[item.param1].offset;
          let deltaOffset = offset - prevOffset;
          let velocity = itemsPrev[item.param1].param2;

          if(acordOffset !== prevOffset){
            if(0 !== keys.length){
              arrMusicalPart.push({ keys: keys});
              keys = [];
            }
          }

          keys.push(synth.arrNotes[item.param1-21]+":"+deltaOffset+":"+prevOffset);

          acordOffset = prevOffset;

          if(2 === typeMidi) deltaOffset = item.delta;

          drawNote(item.channel,item.param1,velocity,Math.round(prevOffset/12),Math.round(deltaOffset/12),"#0073AA");
        }
      }
    });

    if(0 !== keys.length) {
      arrMusicalPart.push({keys: keys});
      keys = [];
    }

    // Converting the `arrMusicalPart` array into the VexFlow format.
    arrMusicalPart.forEach(function(item, index){
      let prm1 = [];  //notes name
      let prm2 = 0;   //notes duration
      let prm3 = 0;   //notes tick On
      let prm4 = 0;   //notes width
      Array.from(item.keys).forEach(function(itm, idx){
        let arr = itm.split(":");
        prm1.push(arr[0]);
        prm2 = durationNote(parseInt(arr[1]));
        prm3 = parseInt(arr[2]);
        prm4 = parseInt(arr[1]);
      });
      arrMusicalPart[index] = {keys:prm1, duration:prm2, tick:prm3, delta:prm4};
    });

    if(0 !== arrMusicalPart.length) arrVexFlowNotes();
  }
}

/**
 * Quantizes grouped musical notes into measure-by-measure VexFlow EasyScore strings
 * and inserts appropriate rest symbols for gaps between notes.
 *
 * @since 1.0.0
 * @return {void}
 */
function arrVexFlowNotes(){
  let ppqn = synth.getPPQN();
  let minMusicalPartTick = parseInt(arrMusicalPart[0].tick);
  let maxMusicalPartTick = parseInt(arrMusicalPart.at(-1).tick) + parseInt(arrMusicalPart.at(-1).delta);

  let str = "";
  arrMusicalPart.forEach(function(item, index){
    if(1 < item.keys.length){
      str = "(" + item.keys.toString().replaceAll(",", " ") + ")";
    }else{
      str = item.keys.toString();
    }
    item.keys = str;
  });

  for(let i=0; i < arrMeasures.length; i++){
    let chunk = "";
    let notes = [];
    let numMeasure = arrMeasures[i].measure;
    let maxLength = synth.getSongDurationTicks();
    let firstNoteMeasure = false;
    let lastNoteMeasure = {};

    let measureTick = parseInt(arrMeasures[i].tick);
    let measureNextTick = (arrMeasures[i+1]) ? parseInt(arrMeasures[i+1].tick) : maxLength;

    for(let j=0; j < arrMusicalPart.length; j++){
      let noteTick = arrMusicalPart[j].tick;
      let noteDelta = (arrMusicalPart[j].delta > ppqn*4) ? ppqn*4 : arrMusicalPart[j].delta;

      if(measureTick <= arrMusicalPart[j].tick && measureNextTick > arrMusicalPart[j].tick){
        if(false == firstNoteMeasure){
          let deltaTick = arrMusicalPart[j].tick - arrMeasures[i].tick;
          let rest = getRest(deltaTick);
          if(rest) notes.push(rest);
          firstNoteMeasure = true;
          if(noteTick >= measureTick && measureNextTick && noteTick + noteDelta <= measureNextTick){
            notes.push(arrMusicalPart[j].keys + "/" + arrMusicalPart[j].duration);
            lastNoteMeasure = arrMusicalPart[j];
          }
          if(arrMusicalPart[j+1]){
            let deltaTick = arrMusicalPart[j+1].tick - (arrMusicalPart[j].tick + arrMusicalPart[j].delta);
            let rest = getRest(deltaTick);
            if(rest) notes.push(rest);
          }
        }else{
          if(noteTick >= measureTick && measureNextTick && noteTick + noteDelta <= measureNextTick){
            notes.push(arrMusicalPart[j].keys + "/" + arrMusicalPart[j].duration);
            lastNoteMeasure = arrMusicalPart[j];
          }
          if(arrMusicalPart[j+1] && measureNextTick > arrMusicalPart[j+1].tick){
            let deltaTick = arrMusicalPart[j+1].tick - (arrMusicalPart[j].tick + arrMusicalPart[j].delta);
            let rest = getRest(deltaTick);
            if(rest) notes.push(rest);
          }
        }
      }
    }
    if({} !== lastNoteMeasure){
      let deltaTick = measureNextTick - (lastNoteMeasure.tick + lastNoteMeasure.delta);
      let rest = getRest(deltaTick);
      if(rest) notes.push(rest);
      lastNoteMeasure = {};
    }
    if(0 !== notes.length) arrVexFlow.push([numMeasure, notes.toString()]);
  }

  function getRest(deltaTick){
    let ppqn = synth.getPPQN();
    let rest;

    switch(deltaTick){
      case Math.trunc(ppqn*2):  //  1/2
        if("treble" == clef)rest = "B4/2/r";
        if("bass" == clef)rest = "D3/2/r";
        if("alto" == clef)rest = "C4/2/r";
        if("tenor" == clef)rest = "A3/2/r";
        if("soprano" == clef)rest = "G4/2/r";
        if("percussion" == clef)rest = "B4/2/r";
        if("french" == clef)rest = "B4/2/r";
        break;
      case ppqn:                //  1/4
        if("treble" == clef)rest = "B4/4/r";
        if("bass" == clef)rest = "D3/4/r";
        if("alto" == clef)rest = "C4/4/r";
        if("tenor" == clef)rest = "A3/4/r";
        if("soprano" == clef)rest = "G4/4/r";
        if("percussion" == clef)rest = "B4/4/r";
        if("french" == clef)rest = "B4/4/r";
        break;
      case  Math.trunc(ppqn/2): //  1/8
        if("treble" == clef)rest = "B4/8/r";
        if("bass" == clef)rest = "D3/8/r";
        if("alto" == clef)rest = "C4/8/r";
        if("tenor" == clef)rest = "A3/8/r";
        if("soprano" == clef)rest = "G4/8/r";
        if("percussion" == clef)rest = "B4/8/r";
        if("french" == clef)rest = "B4/8/r";
        break;
      case  Math.trunc(ppqn/4): //  1/16
        if("treble" == clef)rest = "B4/16/r";
        if("bass" == clef)rest = "D3/16/r";
        if("alto" == clef)rest = "C4/16/r";
        if("tenor" == clef)rest = "A3/16/r";
        if("soprano" == clef)rest = "G4/16/r";
        if("percussion" == clef)rest = "B4/16/r";
        if("french" == clef)rest = "B4/16/r";
        break;
      case  Math.trunc(ppqn/8): //  1/32
        if("treble" == clef)rest = "B4/32/r";
        if("bass" == clef)rest = "D3/32/r";
        if("alto" == clef)rest = "C4/32/r";
        if("tenor" == clef)rest = "A3/32/r";
        if("soprano" == clef)rest = "G4/32/r";
        if("percussion" == clef)rest = "B4/32/r";
        if("french" == clef)rest = "B4/32/r";
        break;
    }
    return rest;
  }
}

/**
 * Creates an interactive SVG element (circle for channel 10 percussion, rect for melodic notes)
 * on the piano roll with drag-to-move, right-edge resize, and right-click delete handlers.
 *
 * @since 1.0.0
 *
 * @param {number} ch       MIDI channel index (0–15).
 * @param {number} note     MIDI note number (0–127).
 * @param {number} velocity Note-on velocity (0–127).
 * @param {number} offset   Horizontal start position in pixels.
 * @param {number} delta    Note duration width in pixels.
 * @param {string} color    SVG fill color string.
 * @param {number} [pos_Y]  Optional explicit vertical Y coordinate in pixels.
 * @return {void}
 */
function drawNote(ch, note, velocity, offset, delta, color, pos_Y){
  let ppqn = synth.getPPQN();
  let valTransformRect = "scale("+scale+", 1)";
  let valTransformCircle = "translate("+offset*(scale-1)+"px)";
  let posY;

  try {
    if("" !== note){
      let noteNum = Math.abs(note-108);
      posY = arrNotesTrack[noteNum];
    }else{
      posY = pos_Y;
    }

    if (posY === undefined || posY === null) {
      throw new Error(`Unable to determine posY coordinate for note: ${note}`+' offset:' + offset + ' delta:' + delta);
    }

    let numTrk;
    let part1_items = document.getElementById("win_part1").childNodes;
    for(let i=1; i<=part1_items.length; i++){
      let val = document.getElementById("part1_"+i+"_ch").innerHTML.split(":");
      let item = parseInt(val[1].trim());
      if (item && item-1 == ch){
        numTrk = i;
        break;
      }
    }

    if (9 == ch){
      let circle = document.createElementNS(svgns, "circle");
      circle.setAttribute("trk", numTrk);
      circle.setAttribute("ch", ch);
      circle.setAttribute("note", note);
      circle.setAttribute("velocity", velocity);
      circle.setAttribute("r", 4);
      circle.setAttribute("cx", offset);
      circle.setAttribute("cy", posY+ 4);
      circle.setAttribute("fill", color);
      circle.style.transform = valTransformCircle;

      circle.addEventListener("contextmenu", function(e) {
        changedData = true;
        circle.remove();
      });
      circle.addEventListener("mousedown",function(e){
        circle.style.opacity = "0.4";

        let circleCoords  = getCoords(circle);
        let svgBodyCoords = getCoords(svgBody);
        let shiftX = (e.clientX - circleCoords.left-circleCoords.width);
        let svgBodyMin = (svgBodyCoords.left + shiftX);
        let svgBodyMax = (svgBodyCoords.left + svgBodyCoords.width - circleCoords.width + shiftX);

        function moveAt(e){
          let left = (e.clientX - svgBodyCoords.left - shiftX)/scale;
          if(e.clientX < svgBodyMin) left = 0;
          if(e.clientX > svgBodyMax) left = svgBodyCoords.width - circleCoords.width;
          circle.attributes.cx.value = left;
          circle.setAttribute("fill", "green");
          changedData = true;
        }
        document.onmousemove = function(e){
          moveAt(e);
          svgBody.setAttribute("action", "note_move");
        }
        document.onmouseup = function(e){
          document.onmousemove = null;
          document.onmouseup = null;
          svgBody.setAttribute("action", "");
        }
      });
      circle.addEventListener("mouseup",function(e){
        circle.style.opacity = "1";

        let chunk = 0;
        //update leftSide position
        chunk = circle.attributes.cx.value%(Math.round(ppqn/4/12));
        circle.attributes.cx.value = circle.attributes.cx.value - chunk;
      });

      circle.style.cursor = "move";

      svgBody.appendChild(circle);
    }else{
      let action = "";
      let rect = document.createElementNS(svgns, "rect");
      rect.setAttribute("trk", numTrk);
      rect.setAttribute("ch", ch);
      rect.setAttribute("note", note);
      rect.setAttribute("velocity", velocity);
      rect.setAttribute("x", offset);
      rect.setAttribute("y", posY);
      rect.setAttribute("width", delta);
      rect.setAttribute("height", 8);
      rect.setAttribute("fill", color);
      rect.setAttribute("stroke", "black");
      rect.setAttribute("stroke-width", "1");
      rect.style.transform = valTransformRect;

      rect.addEventListener("contextmenu", function(e) {
        changedData = true;
        rect.remove();
      });
      rect.addEventListener("mousedown", function(e){
        action = rect.style.cursor;
        rect.style.opacity = "0.4";

        let rectCoords  = getCoords(rect);
        let svgBodyCoords = getCoords(svgBody);
        let shiftX = (e.clientX - rectCoords.left);
        let svgBodyMin = (svgBodyCoords.left + shiftX);
        let svgBodyMax = (svgBodyCoords.left + svgBodyCoords.width - rectCoords.width + shiftX);

        function resizeAt(e){
          let posRectLeft = rectCoords.left - svgBodyCoords.left;
          let width = (e.clientX - svgBodyCoords.left - shiftX - posRectLeft + rectCoords.width)/scale;
          rect.attributes.width.value = (width > ppqn/4/12) ?width :ppqn/4/12;
          rect.setAttribute("fill", "red");
          svgBody.setAttribute("action", "note_resize");
          changedData = true;
        }
        function moveAt(e){
          let left = (e.clientX - svgBodyCoords.left - shiftX)/scale;
          if(e.clientX < svgBodyMin) left = 0;
          if(e.clientX > svgBodyMax) left = svgBodyCoords.width - rectCoords.width;
          rect.attributes.x.value = left;
          rect.setAttribute("fill", "green");
          svgBody.setAttribute("action", "note_move");
          changedData = true;
        }
        document.onmousemove = function(e){
          if("move" == action) {
            moveAt(e);
            svgBody.setAttribute("action", "note_move");
          }
          if("ew-resize" == action) {
            resizeAt(e);
            svgBody.setAttribute("action", "note_resize");
          }
        }
        document.onmouseup = function(e){
          document.onmousemove = null;
          document.onmouseup = null;
          svgBody.setAttribute("action", "");
        }
      });
      rect.addEventListener("mouseup",function(e){
        let chunk = 0;
        action = "";
        rect.style.opacity = "1";
        //update leftSide position
        chunk = rect.attributes.x.value%(Math.round(ppqn/4/12));
        rect.attributes.x.value = rect.attributes.x.value - chunk;
        //update rect width
        let rectWidth = rect.attributes.width.value;
        let rectWidthMin = Math.round(ppqn/4/12);
        if(rectWidth < rectWidthMin)rectWidth = rectWidthMin;
        chunk = rectWidth%(rectWidthMin);
        rect.attributes.width.value = rect.attributes.width.value - chunk;
      });
      rect.addEventListener("mousemove",function(e){
        let mouseX = e.offsetX;

        let posX = parseInt(rect.attributes.x.value)*scale;
        let noteWidth = parseInt(rect.attributes.width.value)*scale;

        if (posX < mouseX && mouseX < posX + noteWidth-2){
          rect.style.cursor = "move";
        }
        if (posX+noteWidth-2 < mouseX && mouseX < posX+noteWidth+2){
          rect.style.cursor = "ew-resize";
        }
      });

      svgBody.appendChild(rect);
    }
  } catch (error) {
    stave.className = "staveErrors";
    let strHead = document.getElementById("stave").querySelector('#err_note');
    if(strHead){
      // Inserting another error
      let errNote = document.createElement("p");
      errNote.setAttribute("style", "margin:0;");
      errNote.innerHTML = error.message;

      stave.appendChild(errNote)
    }else{
      let strHead = document.createElement("p");
      strHead.innerHTML = "MIDI DrawNote errors:";
      strHead.id = "err_note";
      strHead.setAttribute("style","margin:0;font-weight:bold;font-size:14px;width:100%;height:20px;");

      stave.innerHTML = "";
      stave.appendChild(strHead);
      // Append the next validation error message
      let errNote = document.createElement("p");
      errNote.setAttribute("style", "margin:0;");
      errNote.innerHTML = error.message;

      stave.appendChild(errNote);
    }

    return;
  }
}

/**
 * Inserts a new note at the clicked piano roll grid coordinate, or pastes a previously
 * copied group of notes from localStorage when the Alt key is held.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas contextmenu event object.
 * @return {void}
 */
function insertNote(e){
  let ppqn  = synth.getPPQN();
  let svgBodyCoords = getCoords(svgBody);
  let noteNum;

  let posX = parseInt((e.clientX - svgBodyCoords.left)/scale);
  let chunkX = posX%(Math.round(ppqn/4/12));
  posX -= chunkX;

  let posY = parseInt(e.clientY - svgBodyCoords.top);
  for(let i=0; i < arrNotesTrack.length; i++){
    if( arrNotesTrack[i] < posY && posY < arrNotesTrack[i+1]){
      posY = arrNotesTrack[i];
      break;
    }
  }

  if("" === curCh || "" === selTrackNum)return;

  if(true == e.altKey){
    // Insert selNoteStorage note from localStorage
    let selNoteStorage = JSON.parse(localStorage.getItem("selNoteStorage"));

    let parser = new DOMParser();
    selNoteStorage.forEach(function(item, index){
      let itemDOM = parser.parseFromString(item, "image/svg+xml");
      let element = itemDOM.documentElement;

      selNoteStorage[index] = element;
    });

    let numTrk;
    let part1_items = document.getElementById("win_part1").childNodes;
    for(let i=1; i<=part1_items.length; i++){
      let val = document.getElementById("part1_"+i+"_ch").innerHTML.split(":");
      let item = parseInt(val[1].trim());
      if (item && item-1 == curCh){
        numTrk = i;
        break;
      }
    }

    // Definition of minX minY reference point
    let minX =("rect" == selNoteStorage[0].tagName) ?selNoteStorage[0].getAttribute("x") :selNoteStorage[0].getAttribute("cx");
    minX = parseInt(minX);
    let minY =("rect" == selNoteStorage[0].tagName) ?selNoteStorage[0].getAttribute("y") :selNoteStorage[0].getAttribute("cy");
    minY = parseInt(minY);

    //Definition of maxX value "x"/"cx" + "width/2r"
    let maxX =("rect" == selNoteStorage[0].tagName) ?selNoteStorage[0].getAttribute("x") :selNoteStorage[0].getAttribute("cx");
    maxX = parseInt(maxX);
    //Definition of maxY value "y"/"cy" + "width/2r"
    let maxY =("rect" == selNoteStorage[0].tagName) ?selNoteStorage[0].getAttribute("y") :selNoteStorage[0].getAttribute("cy");
    maxY = parseInt(maxY);

    selNoteStorage.forEach(function(item, idx){
      let curX = ("rect" == item.tagName) ?item.getAttribute("x") :item.getAttribute("cx");
      let curY = ("rect" == item.tagName) ?item.getAttribute("y") :item.getAttribute("cy");

      if(parseInt(curX) < minX) minX = parseInt(curX);
      if(parseInt(curY) < minY) minY = parseInt(curY);

      let itemWidth = ("rect" == item.tagName) ?item.getAttribute("width") :12;
      if(parseInt(curX) + parseInt(itemWidth) > maxX) maxX = parseInt(curX) + parseInt(itemWidth);
      if(parseInt(curY) > maxY) maxY = parseInt(curY);
    });
    let deltaX = posX - minX;  //posX - position of cursor //minX - min value "x"/"cx" //deltaX - aprox coord to cursor posX
    let deltaY = posY - minY;  //posY - position of cursor //minY - min value "y"/"cy" //deltaY - aprox coord to cursor posY
    let valX;
    let valY;
    // Bringing notes coordinates to a reference point
    selNoteStorage.forEach(function(item, idx){
      if(("rect" == item.tagName)){
        valX = parseInt(item.getAttribute("x"));
        valX += deltaX;
        item.setAttribute("x", valX);
        valY = parseInt(item.getAttribute("y"));
        valY += deltaY;
        item.setAttribute("y", valY);
      }
      if(("circle" == item.tagName)){
        valX = parseInt(item.getAttribute("cx"));
        valX += deltaX;
        item.setAttribute("cx", valX);
        valY = parseInt(item.getAttribute("cy"));
        valY += deltaY;
        item.setAttribute("cy", valY);
      }
      // Note number determination
      for(let i=0; i < arrNotesTrack.length; i++){
        if( arrNotesTrack[i] <= valY && valY < arrNotesTrack[i+1]){
          noteNum = arrNotesTrack.length-i;
          noteNum = noteNum + 20;
          break;
        }
      }

      let velocity = item.getAttribute("velocity");
      let offset   = (9 == curCh) ?item.getAttribute("cx") : item.getAttribute("x");
      let width    = (9 == curCh) ?item.getAttribute("r") : item.getAttribute("width");

      if("" !== curCh && noteNum && offset && width) drawNote(curCh, noteNum, velocity, offset, width, "blue");
    });

    if(svgBody.querySelector('#groupBorder')) svgBody.removeChild(groupBorder);

    groupBorder = document.createElementNS(svgns,'rect');
    groupBorder.id = "groupBorder";

    groupBorder.setAttribute('x', posX);
    groupBorder.setAttribute('y', posY);
    groupBorder.setAttribute('width', maxX-minX);
    groupBorder.setAttribute('height', maxY-minY+10);

    groupBorder.addEventListener("mousedown", groupBorderMouseDown);
    groupBorder.addEventListener("mousemove",groupBorderMouseMove);
    groupBorder.addEventListener("mouseup", groupBorderMouseUp);

    svgBody.appendChild(groupBorder);

    selectNotes(posX,posY,maxX-minX,maxY-minY+10);

    changedData = true;
    return;
  }
  //------------------------------------------------------------------------
  let delta = Math.round(ppqn/2/12);
  let color = "brown";

  for(let i=0; i < arrNotesTrack.length; i++){
    if( arrNotesTrack[i] <= posY && posY < arrNotesTrack[i+1]){
      posY = arrNotesTrack[i];
      noteNum = arrNotesTrack.length-i;
      noteNum = noteNum + 20;
      break;
    }
  }
  // Update posX position
  let chunk = posX%(Math.round(ppqn/4/12));
  let velocity = "60";
  posX = posX - chunk;

  changedData = true;
  if(undefined !== noteNum) drawNote(curCh, noteNum, velocity, posX, delta, color, posY);

}

/**
 * Returns the viewport-relative bounding rectangle dimensions and coordinates for a DOM element.
 *
 * @since 1.0.0
 *
 * @param {Element} element Target DOM or SVG element.
 * @return {{left: number, top: number, width: number, height: number}} Element bounding metrics.
 */
function getCoords(element){
  let box = element.getBoundingClientRect();
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
  }
}

/**
 * Quantizes a raw MIDI tick duration into a standard VexFlow rhythmic notation code
 * (e.g., 'w', '2.', '4', '8', '16', '32').
 *
 * @since 1.0.0
 *
 * @param {number} lengthNote Note duration in MIDI ticks.
 * @return {string|undefined} VexFlow duration string.
 */
function durationNote(lengthNote){
  let ppqn = synth.getPPQN();
  let durationNote;
  let deltaL = 0;
  let deltaR = 0;

  // Adjusting lengthNote to the bit length.
  if(ppqn*4 <= lengthNote){
    let ties = Math.round(lengthNote / (ppqn*4));
    durationNote = (1 == ties) ?"w" : ties+"w";
  }else if(ppqn*2 <= lengthNote && ppqn*4 > lengthNote){
    // 1/2 -h
    deltaL = lengthNote - ppqn*2;
    deltaR = ppqn*4 - lengthNote;
    if(0 == deltaL){
      durationNote = "2";
    }else if(ppqn == deltaL){
      durationNote = "2.";
    }else if(deltaL < deltaR){
      durationNote = "2";
    }else{
      durationNote = "w";
    }
  }else if(ppqn <= lengthNote && ppqn*2 > lengthNote){
    // 1/4 -q
    deltaL = lengthNote - ppqn;
    deltaR = ppqn*2 - lengthNote;
    if(0 == deltaL){
      durationNote = "4";
    }else if(ppqn/2 == deltaL){
      durationNote = "4.";
    }else if(deltaL < deltaR){
      durationNote = "4";
    }else{
      durationNote = "2";
    }
  } else if(ppqn/2 <= lengthNote && ppqn > lengthNote){
    // 1/8 -8
    deltaL = lengthNote - ppqn/2;
    deltaR = ppqn - lengthNote;
    if(0 == deltaL){
      durationNote = "8";
    }else if(ppqn/4 == deltaL){
      durationNote = "8.";
    }else if(deltaL < deltaR){
      durationNote = "8";
    }else{
      durationNote = "4";
    }
  }else if(ppqn/4 <= lengthNote && ppqn/2 > lengthNote){
    // 1/16 -16
    deltaL = lengthNote - ppqn/4;
    deltaR = ppqn/2 - lengthNote;
    if(0 == deltaL){
      durationNote = "16";
    }else if(ppqn/8 == deltaL){
      durationNote = "16.";
    }else if(deltaL < deltaR){
      durationNote = "16";
    }else{
      durationNote = "8";
    }
  }else if(ppqn/8 <= lengthNote && ppqn/4 > lengthNote){
    // 1/32 -32
    deltaL = lengthNote - ppqn/8;
    deltaR = ppqn/4 - lengthNote;
    if(0 == deltaL){
      durationNote = "32";
    }else if(ppqn/16 == deltaL){
      durationNote = "32.";
    }else if(deltaL < deltaR){
      durationNote = "32";
    }else{
      durationNote = "16";
    }
  }else if(ppqn/8 > lengthNote) durationNote = "32";

  if(undefined == durationNote) console.log("Invalid length Note:",lengthNote);

  return durationNote;
}

/**
 * Adjusts the horizontal zoom factor of the sequencer piano roll (0.25x to 4x)
 * and redraws the viewport grid, timeline ruler, notes, and active controller tools.
 *
 * @since 1.0.0
 *
 * @param {string} id Zoom button DOM ID ('scale+', 'scale0', or 'scale-').
 * @return {void}
 */
function btnScale(id) {
  let div_scale = document.getElementById(id);

  if ("scale+" == id) { scale = scale * 2; if (scale > 4) scale = 4; }
  if ("scale0" == id) { scale = 1; }
  if ("scale-" == id) { scale = scale / 2; if (scale < .25) scale = .25; }

  div_scale.style.background = "white";
  setTimeout(() => {
    div_scale.style.background = "#C3C3C3";
  }, 250);

  synth.setScale(scale);

  ptrTime.style.left = "-2px";
  document.getElementById("subwin_part2").scrollLeft = 0;
  initViewportScroll();

  drawNotesStrip();
  drawTimeScale();
  drawNotesSong();
  if ("btn_tools" == pressBtn) drawTools(btnTool);
}

/**
 * Renders the built-in sequencer reference tables (toolbar buttons, mouse editing shortcuts,
 * MIDI CC tools, and SoundFont setup instructions) inside the stave container.
 *
 * @since 1.0.0
 * @return {void}
 */
function viewHelp(){
  let div  = document.getElementById("stave");
  let tblHelp = document.createElement("table");
  tblHelp.id = "tbl_help";

  let row = document.createElement("tr");
  let td_1 = document.createElement("td");
  td_1.setAttribute("colspan", 2);
  td_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td_1.innerHTML = "<b>Button assignment</b>";
  row.appendChild(td_1);
  tblHelp.appendChild(row);

  let row0 = document.createElement("tr");
  let td0_1 = document.createElement("th");
  td0_1.innerHTML = "Button";
  td0_1.setAttribute("width", "18%");
  let td0_2 = document.createElement("th");
  td0_2.innerHTML = "Action";
  td0_2.setAttribute("width", "82%");
  row0.appendChild(td0_1); row0.appendChild(td0_2);
  tblHelp.appendChild(row0);

  let row1 = document.createElement("tr");
  let td1_1 = document.createElement("td");
  td1_1.innerHTML = "Save";
  let td1_2 = document.createElement("td");
  td1_2.innerHTML = "Saving data in midi format (type 1)";
  row1.appendChild(td1_1); row1.appendChild(td1_2);
  tblHelp.appendChild(row1);

  let row2 = document.createElement("tr");
  let td2_1 = document.createElement("td");
  td2_1.innerHTML = "New";
  let td2_2 = document.createElement("td");
  td2_2.innerHTML = "Creating midi data (type 1)";
  row2.appendChild(td2_1); row2.appendChild(td2_2);
  tblHelp.appendChild(row2);

  let row3 = document.createElement("tr");
  let td3_1 = document.createElement("td");
  td3_1.innerHTML = "Export";
  let td3_2 = document.createElement("td");
  td3_2.innerHTML = "Export MIDI file to selected audio format.<br>1.Register on the website <a href='https://account.api2convert.com/user/apikeys' target='_blank'>API2Convert.com</a><br>2.Save the received Master API key in the LiteWebSynth settings (Setting button)<br>3.Check the availability credits for your <b>Master API key</b><br>For reference: 1 minute of converting a MIDI file to audio format costs 1 credit.";
  row3.appendChild(td3_1); row3.appendChild(td3_2);
  tblHelp.appendChild(row3);

  let row49 = document.createElement("tr");
  let td49_1 = document.createElement("td");
  td49_1.innerHTML = "Import";
  let td49_2 = document.createElement("td");
  td49_2.innerHTML = "Import audio file (WAV or MP3) to MIDI format.<br>For more details, see the documentation for this Synthesizer.<br>To call up the documentation, press the Doc button on the front panel of the Synthesizer.";
  row49.appendChild(td49_1); row49.appendChild(td49_2);
  tblHelp.appendChild(row49);

  let row4 = document.createElement("tr");
  let td4_1 = document.createElement("td");
  td4_1.innerHTML = "+Track";
  let td4_2 = document.createElement("td");
  td4_2.innerHTML = "Add empty track before selected one track";
  row4.appendChild(td4_1); row4.appendChild(td4_2);
  tblHelp.appendChild(row4);

  let row5 = document.createElement("tr");
  let td5_1 = document.createElement("td");
  td5_1.innerHTML = "-Track";
  let td5_2 = document.createElement("td");
  td5_2.innerHTML = "Delete selected track";
  row5.appendChild(td5_1); row5.appendChild(td5_2);
  tblHelp.appendChild(row5);

  let row6 = document.createElement("tr");
  let td6_1 = document.createElement("td");
  td6_1.innerHTML = "Report";
  let td6_2 = document.createElement("td");
  td6_2.innerHTML = "Content of midi file";
  row6.appendChild(td6_1); row6.appendChild(td6_2);
  tblHelp.appendChild(row6);

  let row7 = document.createElement("tr");
  let td7_1 = document.createElement("td");
  td7_1.innerHTML = "Record";
  let td7_2 = document.createElement("td");
  td7_2.innerHTML = "Recording a new track";
  row7.appendChild(td7_1); row7.appendChild(td7_2);
  tblHelp.appendChild(row7);

  let row8 = document.createElement("tr");
  let td8_1 = document.createElement("td");
  td8_1.innerHTML = "Verify";
  let td8_2 = document.createElement("td");
  td8_2.innerHTML = "1.sets the notes of the entire song to a PPQN/4 grid.<br>2.сhecking for duplicate notes";
  row8.appendChild(td8_1); row8.appendChild(td8_2);
  tblHelp.appendChild(row8);

  let row9 = document.createElement("tr");
  let td9_1 = document.createElement("td");
  td9_1.innerHTML = "Track";
  let td9_2 = document.createElement("td");
  td9_2.innerHTML = "get/set information for adjustment on the selected track";
  row9.appendChild(td9_1); row9.appendChild(td9_2);
  tblHelp.appendChild(row9);

  let row10 = document.createElement("tr");
  let td10_1 = document.createElement("td");
  td10_1.innerHTML = "Stave";
  let td10_2 = document.createElement("td");
  td10_2.innerHTML = "getting the musical notation of the selected track";
  row10.appendChild(td10_1); row10.appendChild(td10_2);
  tblHelp.appendChild(row10);

  let row11 = document.createElement("tr");
  let td11_1 = document.createElement("td");
  td11_1.innerHTML = "Tools";
  let td11_2 = document.createElement("td");
  td11_2.innerHTML = "midi editing tools (see: Tools)<br>left mouse click & move - draw graph<br>right mouse click - clear graph";
  row11.appendChild(td11_1); row11.appendChild(td11_2);
  tblHelp.appendChild(row11);

  let row12 = document.createElement("tr");
  let td12_1 = document.createElement("td");
  td12_1.innerHTML = "Setting";
  let td12_2 = document.createElement("td");
  td12_2.innerHTML = "Save a list of SoundFonts for use by the synthesizer.<br>Saving API key for converting midi file to audio format.<br>Saving Access Token for converting audio file to midi format.";
  row12.appendChild(td12_1); row12.appendChild(td12_2);
  tblHelp.appendChild(row12);

  let row13 = document.createElement("tr");
  let td13_1 = document.createElement("td");
  td13_1.innerHTML = "Examples";
  let td13_2 = document.createElement("td");
  td13_2.innerHTML = "Examples of using MIDI file editing tools.";
  row13.appendChild(td13_1); row13.appendChild(td13_2);
  tblHelp.appendChild(row13);


  let row47 = document.createElement("tr");
  let td47_1 = document.createElement("td");
  td47_1.innerHTML = "Errors";
  let td47_2 = document.createElement("td");
  td47_2.innerHTML = "Errors in a MIDI file where the total duration of notes in a measure is not equal to the time signature of the current measure.";
  row47.appendChild(td47_1); row47.appendChild(td47_2);
  tblHelp.appendChild(row47);

  let row48 = document.createElement("tr");
  let td48_1 = document.createElement("td");
  td48_1.innerHTML = "Rules";
  let td48_2 = document.createElement("td");
  td48_2.innerHTML = "Rules for editing MIDI files.";
  row48.appendChild(td48_1); row48.appendChild(td48_2);
  tblHelp.appendChild(row48);


  let row14 = document.createElement("tr");
  let td14_1 = document.createElement("td");
  td14_1.setAttribute("colspan", 2);
  td14_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td14_1.innerHTML = "<b>Edit notes on selected track (using mouse buttons)</b>";
  row14.appendChild(td14_1);
  tblHelp.appendChild(row14);

  let row15 = document.createElement("tr");
  let td15_1 = document.createElement("td");
  td15_1.innerHTML = "<span style='color: brown'>insert</span> note";
  let td15_2 = document.createElement("td");
  td15_2.innerHTML = "Select track and right click the area of notes";
  row15.appendChild(td15_1); row15.appendChild(td15_2);
  tblHelp.appendChild(row15);

  let row16 = document.createElement("tr");
  let td16_1 = document.createElement("td");
  td16_1.innerHTML = "<span style='color: black'>delete</span> note";
  let td16_2 = document.createElement("td");
  td16_2.innerHTML = "Deselect track and right click on the note.";
  row16.appendChild(td16_1); row16.appendChild(td16_2);
  tblHelp.appendChild(row16);

  let row17 = document.createElement("tr");
  let td17_1 = document.createElement("td");
  td17_1.innerHTML = "<span style='color: green'>move</span> note";
  let td17_2 = document.createElement("td");
  td17_2.innerHTML = "Press left button mouse and move left or right";
  row17.appendChild(td17_1); row17.appendChild(td17_2);
  tblHelp.appendChild(row17);

  let row18 = document.createElement("tr");
  let td18_1 = document.createElement("td");
  td18_1.innerHTML = "<span style='color: red'>resize</span> note";
  let td18_2 = document.createElement("td");
  td18_2.innerHTML = "Press the right side of note and move to right";
  row18.appendChild(td18_1); row18.appendChild(td18_2);
  tblHelp.appendChild(row18);

  let row19 = document.createElement("tr");
  let td19_1 = document.createElement("td");
  td19_1.innerHTML = "<span style='color: blue'>group</span> notes";
  let td19_2 = document.createElement("td");
  td19_2.innerHTML = "Select a track, select group notes and slide them left/right or up/down";
  row19.appendChild(td19_1); row19.appendChild(td19_2);
  tblHelp.appendChild(row19);

  let row20 = document.createElement("tr");
  let td20_1 = document.createElement("td");
  td20_1.innerHTML = "copy/paste";
  let td20_2 = document.createElement("td");
  td20_2.innerHTML = "When you execute the <b>group notes</b> command, the selected area with notes is saved in long-term <br>memory. Therefore, you can insert these notes into any midi file, anywhere - by pointing with <br>the mouse cursor, by clicking the right mouse button while holding down the <b>alt</b> key.<br>Before inserting a group of notes, you need to select the track on which the insertion occurs.";
  row20.appendChild(td20_1); row20.appendChild(td20_2);
  tblHelp.appendChild(row20);

  let row21 = document.createElement("tr");
  let td21_1 = document.createElement("td");
  td21_1.setAttribute("colspan", 2);
  td21_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td21_1.innerHTML = "<b>Edit info on selected track</b>";
  row21.appendChild(td21_1);
  tblHelp.appendChild(row21);

  let row22 = document.createElement("tr");
  let td22_1 = document.createElement("td");
  td22_1.innerHTML = "Track";
  let td22_2 = document.createElement("td");
  td22_2.innerHTML = "edit fields: Track name, Instrument name, Channel track";
  row22.appendChild(td22_1); row22.appendChild(td22_2);
  tblHelp.appendChild(row22);

  let row23 = document.createElement("tr");
  let td23_1 = document.createElement("td");
  td23_1.setAttribute("colspan", 2);
  td23_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td23_1.innerHTML = "<b>Context menu mouse on the timeScale</b>";
  row23.appendChild(td23_1);
  tblHelp.appendChild(row23);

  let row24 = document.createElement("tr");
  let td24_1 = document.createElement("td");
  td24_1.innerHTML = "Add timeSignature";
  let td24_2 = document.createElement("td");
  td24_2.innerHTML = "Insert a new time signature at the selected location";
  row24.appendChild(td24_1); row24.appendChild(td24_2);
  tblHelp.appendChild(row24);

  let row25 = document.createElement("tr");
  let td25_1 = document.createElement("td");
  td25_1.innerHTML = "Del timeSignature";
  let td25_2 = document.createElement("td");
  td25_2.innerHTML = "Delete the time signature at the selected location";
  row25.appendChild(td25_1); row25.appendChild(td25_2);
  tblHelp.appendChild(row25);

  let row26 = document.createElement("tr");
  let td26_1 = document.createElement("td");
  td26_1.innerHTML = "Edit timeSignature";
  let td26_2 = document.createElement("td");
  td26_2.innerHTML = "Edit the time signature at the selected location";
  row26.appendChild(td26_1); row26.appendChild(td26_2);
  tblHelp.appendChild(row26);

  let row27 = document.createElement("tr");
  let td27_1 = document.createElement("td");
  td27_1.innerHTML = "Add measure";
  let td27_2 = document.createElement("td");
  td27_2.innerHTML = "Add an empty bar to the selected track, or to all tracks";
  row27.appendChild(td27_1); row27.appendChild(td27_2);
  tblHelp.appendChild(row27);

  let row28 = document.createElement("tr");
  let td28_1 = document.createElement("td");
  td28_1.innerHTML = "Del measure";
  let td28_2 = document.createElement("td");
  td28_2.innerHTML = "Delete notes from a bar, a selected track, or all tracks";
  row28.appendChild(td28_1); row28.appendChild(td28_2);
  tblHelp.appendChild(row28);

  let row29 = document.createElement("tr");
  let td29_1 = document.createElement("td");
  td29_1.innerHTML = "Add BPM";
  let td29_2 = document.createElement("td");
  td29_2.innerHTML = "Add a new BPM at the selected location";
  row29.appendChild(td29_1); row29.appendChild(td29_2);
  tblHelp.appendChild(row29);

  let row30 = document.createElement("tr");
  let td30_1 = document.createElement("td");
  td30_1.innerHTML = "Del BPM";
  let td30_2 = document.createElement("td");
  td30_2.innerHTML = "Delete BPM at the selected location";
  row30.appendChild(td30_1); row30.appendChild(td30_2);
  tblHelp.appendChild(row30);

  let row31 = document.createElement("tr");
  let td31_1 = document.createElement("td");
  td31_1.innerHTML = "Edit BPM";
  let td31_2 = document.createElement("td");
  td31_2.innerHTML = "Edit BPM at the selected location";
  row31.appendChild(td31_1); row31.appendChild(td31_2);
  tblHelp.appendChild(row31);

  //MIDI CC List for Continuous Controllers:
  //https://anotherproducer.com/online-tools-for-musicians/midi-cc-list/

  let tblHelpTools = document.createElement("table");
  tblHelpTools.id = "tbl_help_tools";

  let row32 = document.createElement("tr");
  let td32_1 = document.createElement("td");
  td32_1.setAttribute("colspan", 3);
  td32_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td32_1.innerHTML = "<b>Tools</b>";
  row32.appendChild(td32_1);
  tblHelpTools.appendChild(row32);

  let row33 = document.createElement("tr");
  let td33_1 = document.createElement("th");
  td33_1.innerHTML = "Button";
  td33_1.setAttribute("width", "18%");
  let td33_2 = document.createElement("th");
  td33_2.innerHTML = "MIDI CC#";
  td33_2.setAttribute("width", "12%");
  let td33_3 = document.createElement("th");
  td33_3.innerHTML = "Action";
  td33_3.setAttribute("width", "70%");
  row33.appendChild(td33_1); row33.appendChild(td33_2); row33.appendChild(td33_3);
  tblHelpTools.appendChild(row33);

  let row34 = document.createElement("tr");
  let td34_1 = document.createElement("td");
  td34_1.innerHTML = "Velocity";

  let td34_2 = document.createElement("td");
  td34_2.innerHTML = "MIDI Event<br>type: 8<br>subtype: 9<br>param2";

  let td34_3 = document.createElement("td");
  td34_3.innerHTML = "The rate at which a note rises or the force with which a musical key is pressed";
  row34.appendChild(td34_1); row34.appendChild(td34_2); row34.appendChild(td34_3);
  tblHelpTools.appendChild(row34);

  let row35 = document.createElement("tr");
  let td35_1 = document.createElement("td");
  td35_1.innerHTML = "Volume";
  let td35_2 = document.createElement("td");
  td35_2.innerHTML = "MIDI CC7";
  let td35_3 = document.createElement("td");
  td35_3.innerHTML = "Controls the volume of the channel.";
  row35.appendChild(td35_1); row35.appendChild(td35_2); row35.appendChild(td35_3);
  tblHelpTools.appendChild(row35);

  let row36 = document.createElement("tr");
  let td36_1 = document.createElement("td");
  td36_1.innerHTML = "Pitch Bend";
  let td36_2 = document.createElement("td");
  td36_2.innerHTML = "MIDI Event<br>type: 8<br>subtype: 14<br>param2";
  let td36_3 = document.createElement("td");
  td36_3.innerHTML = "(Pitch Wheel Change) Change the pitch up/down. The change range is 2 semitones up/down";
  row36.appendChild(td36_1); row36.appendChild(td36_2); row36.appendChild(td36_3);
  tblHelpTools.appendChild(row36);

  let row37 = document.createElement("tr");
  let td37_1 = document.createElement("td");
  td37_1.innerHTML = "Panpos";
  let td37_2 = document.createElement("td");
  td37_2.innerHTML = "MIDI CC10";
  let td37_3 = document.createElement("td");
  td37_3.innerHTML = "Controls left & right balance, generally for mono patches. A value of 64 equals the center.";
  row37.appendChild(td37_1); row37.appendChild(td37_2); row37.appendChild(td37_3);
  tblHelpTools.appendChild(row37);

  let row38 = document.createElement("tr");
  let td38_1 = document.createElement("td");
  td38_1.innerHTML = "Expression";
  let td38_2 = document.createElement("td");
  td38_2.innerHTML = "MIDI CC11";
  let td38_3 = document.createElement("td");
  td38_3.innerHTML = "Set expression level. Val range is 0-127. Both Expression and channel volume are control the channel volume, but Expression is mainly used as note's articulation.";
  row38.appendChild(td38_1); row38.appendChild(td38_2); row38.appendChild(td38_3);
  tblHelpTools.appendChild(row38);

  let row39 = document.createElement("tr");
  let td39_1 = document.createElement("td");
  td39_1.innerHTML = "Modulation";
  let td39_2 = document.createElement("td");
  td39_2.innerHTML = "MIDI CC1";
  let td39_3 = document.createElement("td");
  td39_3.innerHTML = "Set modulation (vibrato) depth. Val range is 0-127. +- 100 cent depth if val=127.";
  row39.appendChild(td39_1); row39.appendChild(td39_2); row39.appendChild(td39_3);
  tblHelpTools.appendChild(row39);

  let row40 = document.createElement("tr");
  let td40_1 = document.createElement("td");
  td40_1.innerHTML = "SoftPedal";
  let td40_2 = document.createElement("td");
  td40_2.innerHTML = "MIDI CC67";
  let td40_3 = document.createElement("td");
  td40_3.innerHTML = "On/off switch. Lowers the volume of notes played.";
  row40.appendChild(td40_1); row40.appendChild(td40_2); row40.appendChild(td40_3);
  tblHelpTools.appendChild(row40);

  let row41 = document.createElement("tr");
  let td41_1 = document.createElement("td");
  td41_1.innerHTML = "Sostenuto";
  let td41_2 = document.createElement("td");
  td41_2.innerHTML = "MIDI CC66";
  let td41_3 = document.createElement("td");
  td41_3.innerHTML = "On/off switch – Like the Sustain controller (CC 64), However, it only holds notes that were “On” when the pedal was pressed. People use it to “hold” chords” and play melodies over the held chord.";
  row41.appendChild(td41_1); row41.appendChild(td41_2); row41.appendChild(td41_3);
  tblHelpTools.appendChild(row41);

  let row42 = document.createElement("tr");
  let td42_1 = document.createElement("td");
  td42_1.innerHTML = "Sustain";
  let td42_2 = document.createElement("td");
  td42_2.innerHTML = "MIDI CC64";
  let td42_3 = document.createElement("td");
  td42_3.innerHTML = "Set sustain pedal state. While sustain is on, generated notes in that channel are sustained even corresponding noteOff() is called. Note that val is judged as 'on' if val>=64. Usually use 0 and 127 as a value.";
  row42.appendChild(td42_1); row42.appendChild(td42_2); row42.appendChild(td42_3);
  tblHelpTools.appendChild(row42);

  let row43 = document.createElement("tr");
  let td43_1 = document.createElement("td");
  td43_1.innerHTML = "Balance";
  let td43_2 = document.createElement("td");
  td43_2.innerHTML = "MIDI CC8";
  let td43_3 = document.createElement("td");
  td43_3.innerHTML = "Controls left & right balance, generally for stereo patches. A value of 64 equals the center.";
  row43.appendChild(td43_1); row43.appendChild(td43_2); row43.appendChild(td43_3);
  tblHelpTools.appendChild(row43);

  let tblCommonCtrl = document.createElement("table");
  tblCommonCtrl.id = "tbl_common_ctrl";

  let row44 = document.createElement("tr");
  let td44_1 = document.createElement("td");
  td44_1.setAttribute("colspan", 2);
  td44_1.setAttribute("style", "text-align: center;background: #E3E3E3");
  td44_1.innerHTML = "<b>Common control</b>";
  row44.appendChild(td44_1);
  tblCommonCtrl.appendChild(row44);

  let row45 = document.createElement("tr");
  let td45_1 = document.createElement("th");
  td45_1.innerHTML = "Item";
  td45_1.setAttribute("width", "30%");
  let td45_2 = document.createElement("th");
  td45_2.innerHTML = "Action";
  td45_2.setAttribute("width", "70%");
  row45.appendChild(td45_1); row45.appendChild(td45_2);
  tblCommonCtrl.appendChild(row45);

  let row46 = document.createElement("tr");
  let td46_1 = document.createElement("td");
  td46_1.innerHTML = "Use SoundFonts2";
  td46_1.setAttribute("style","width:80px;");
  let td46_2 = document.createElement("td");
  td46_2.innerHTML = "1.Click the button <b>Settings</b>.<br>2.You will see two tables: <b>Sound Fonts GS</b> and <b>Sound Fonts XG</b><br>3.These tables can be filled with files *.sf2 - If the administrator of the site where this plugin is installed has kindly provided you with his files .sf2 - standards GS, XG.<br>4.You can use your *.sf2 files by clicking the button <b>Add</b><br>5.Set the selector of the selected files in each table and click the button <b>Save</b><br>6.Selectors will appear in the upper right corner of the synth. <b>GS</b> и <b>XG</b>. Use them.";
  td46_2.setAttribute("style","width:80px;");
  row46.appendChild(td46_1); row46.appendChild(td46_2);
  tblCommonCtrl.appendChild(row46);

  let row50 = document.createElement("tr");
  let td50_1 = document.createElement("td");
  td50_1.innerHTML = "Recommended procedure for <br>preparing the LiteWebSynth <br>synthesizer for operation";
  td50_1.setAttribute("style","width:80px;");
  let td50_2 = document.createElement("td");
  td50_2.innerHTML = "1. Set up access to your soundFonts of GS and XG standards.<br>2. If you don't have *.sf2 files, download them from the developer's website of LiteWebSynth <a href='https://adminkov.bcr.by/support/' target='_blank'>download sf2</a> files<br>3. Unzip them into a separate directory.<br>4. Click button <b>Setting</b> into Sequencer. In the Sound Fonts GS and Sound Fonts XG <br>table, use the button <b>Add item</b> -to add each soundFonts to its own table.<br>4. Mark them with a mouse click and press the button <b>Save Setting</b><br>5. Your sf2 will have the status - local. The administrator of the website where the LiteWebSynth plugin is installed can offer you their soundFonts. In this case, they will have the status - remote.";
  td50_2.setAttribute("style","width:80px;");
  row50.appendChild(td50_1); row50.appendChild(td50_2);
  tblCommonCtrl.appendChild(row50);


  div.appendChild(tblHelp);
  div.appendChild(tblHelpTools);
  div.appendChild(tblCommonCtrl);
}

/**
 * Inserts a new empty MIDI track before the currently selected track and reloads the sequencer.
 *
 * @since 1.0.0
 * @return {void}
 */
function addTrack(){

  btnTool = "";

  if("" == selTrackNum) return;
  midiFile.addTrack(selTrackNum);
  let src = midiFile.getContent();
  synth.loadMIDI(src);
  Sequencer();
}

/**
 * Deletes the currently selected MIDI track from the SMF structure and reloads the sequencer.
 *
 * @since 1.0.0
 * @return {void}
 */
function delTrack(){

  btnTool = "";

  if("" == selTrackNum) return;
  midiFile.delTrack(selTrackNum);
  let src = midiFile.getContent();
  synth.loadMIDI(src);
  Sequencer();
}

/**
 * Dynamically imports the Spotify Basic Pitch inference module and resolves the TensorFlow model weights.
 *
 * @since 1.1.2
 * @async
 * @param {string} modelJsonUrl URL to the Basic Pitch model.json manifest.
 * @return {Promise<Object>} Initialized BasicPitch model instance.
 */
async function initializePitchEngine(modelJsonUrl) {
  console.log("Loading AI models...");

  const { BasicPitch: BasicPitchClass } = await import('./spotify/inference.js');

  console.log("Loading and parsing AI model weights");
  const bpInstance = new BasicPitchClass(modelJsonUrl);

  // CRITICAL STEP: Wait for the Spotify model's internal promise to fully resolve!
  if (bpInstance.model && typeof bpInstance.model.then === 'function') {
    bpInstance.model = await bpInstance.model;
  }

  return bpInstance;
}

/**
 * Resamples and downmixes an AudioBuffer to a 22,050 Hz mono AudioBuffer using OfflineAudioContext,
 * optionally isolating a specific channel for stereo transcription.
 *
 * @since 1.1.2
 * @async
 * @param {AudioBuffer} inputBuffer    Source decoded audio buffer.
 * @param {number|null} [channelIndex] Optional channel index (0 for left, 1 for right) to isolate.
 * @return {Promise<AudioBuffer>} Resampled 22,050 Hz mono AudioBuffer.
 */
async function fastConvertToMono22050(inputBuffer, channelIndex = null) {
  const targetSampleRate = 22050; // A strict standard for the Basic Pitch model

  // 1. We calculate the length of the new buffer in samples based on the duration of the sound.
  const numberOfChannels = 1; // Exactly 1 channel (mono) is required
  const totalSamples = Math.ceil(inputBuffer.duration * targetSampleRate);

  // 2. Creating a background audio context for rapid in-memory rendering.
  const offlineCtx = new OfflineAudioContext(
    numberOfChannels,
    totalSamples,
    targetSampleRate
  );

  // 3. We create a virtual sound source and pass our source buffer to it.
  const bufferSource = offlineCtx.createBufferSource();
  bufferSource.buffer = inputBuffer;

  // 4. If a specific channel is specified (stereo mode), we isolate it.
  if (channelIndex !== null && inputBuffer.numberOfChannels >= 2) {
    // Creating a channel separation node.
    const splitter = offlineCtx.createChannelSplitter(inputBuffer.numberOfChannels);
    // Create a union node in mono.
    const merger = offlineCtx.createChannelMerger(1);

    // Connect the source to the splitter.
    bufferSource.connect(splitter);
    // Take the desired channel (channelIndex) and connect it to the single input of the mono mixer.
    splitter.connect(merger, channelIndex, 0);
    // We are sending a clean, isolated channel for final rendering.
    merger.connect(offlineCtx.destination);
  } else {
    // If the file is mono or no channel is specified, the standard mixing scheme is used.
    bufferSource.connect(offlineCtx.destination);
  }

  // 5. We initiate playback within a virtual context
  bufferSource.start(0);

  // 6. We perform instantaneous background rendering and return the finished mono buffer.
  return await offlineCtx.startRendering();
}

/**
 * Reads a local WAV or MP3 File object into memory and decodes it via Web Audio API.
 *
 * @since 1.1.2
 * @async
 * @param {File} fileObject Local audio file selected by the user.
 * @return {Promise<AudioBuffer>} Decoded AudioBuffer.
 */
async function loadAndDecodeAudio(fileObject) {
  if (!fileObject || !(fileObject instanceof File)) {
    throw new Error("No valid file provided for conversion");
  }

  logImportMessage(`Reading a local file: ${fileObject.name}...`, "info");

  // 1. Fast reading of a file from the hard drive into an ArrayBuffer
  const arrayBuffer = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Error reading a local file from the disk"));
    reader.readAsArrayBuffer(fileObject);
  });

  logImportMessage("Decoding audio data in browser...", "info");

  // 2. Hardware decoding (MP3, WAV, etc.) into an AudioBuffer
  const audioCtx = window.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  return await audioCtx.decodeAudioData(arrayBuffer);
}

/**
 * Splits a long AudioBuffer into fixed-duration chunks to prevent memory exhaustion during AI inference.
 *
 * @since 1.1.2
 *
 * @param {AudioBuffer} fullBuffer       Complete decoded audio buffer.
 * @param {number}      chunkDurationSec Maximum duration of each chunk in seconds.
 * @return {Array<AudioBuffer>} Array of sliced AudioBuffer chunks.
 */
function splitBufferIntoChunks(fullBuffer, chunkDurationSec) {
  const sampleRate = fullBuffer.sampleRate;
  const numberOfChannels = fullBuffer.numberOfChannels;
  const totalSamples = fullBuffer.length;

  // Calculating how many samples a single chunk can hold
  const samplesPerChunk = Math.floor(chunkDurationSec * sampleRate);

  const chunks = [];
  let currentOffset = 0;

  // We slice the buffer in a loop until we reach the end of the track.
  while (currentOffset < totalSamples) {
    // Determine the length of the current piece (the last chunk may be shorter than the others).
    const remainingSamples = totalSamples - currentOffset;
    const chunkLength = Math.min(samplesPerChunk, remainingSamples);

    // Create a new empty virtual audio buffer for the current chunk.
    const audioCtx = window.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const chunkBuffer = audioCtx.createBuffer(numberOfChannels, chunkLength, sampleRate);

    // Copying data for each audio channel without manually sorting through bytes
    for (let channel = 0; channel < numberOfChannels; channel++) {
      const channelData = chunkBuffer.getChannelData(channel);
      fullBuffer.copyFromChannel(channelData, channel, currentOffset);
    }

    chunks.push(chunkBuffer);
    currentOffset += chunkLength;
  }

  logImportMessage(`File has been split into ${chunks.length} chunk(s).`, "info");
  return chunks;
}

/**
 * Averages frame, onset, and contour probability matrices from left and right stereo channels.
 *
 * @since 1.1.2
 *
 * @param {Object} outLeft  Basic Pitch inference output matrices for the left channel.
 * @param {Object} outRight Basic Pitch inference output matrices for the right channel.
 * @return {Object} Merged probability matrices.
 */
function mergeModelOutputs(outLeft, outRight) {
  const merged = {};
  const keys = ['frames', 'onsets', 'contours'];

  keys.forEach(key => {
    if (!outLeft[key] || !outRight[key]) return;

    const leftMatrix = outLeft[key];
    const rightMatrix = outRight[key];

    // In Basic Pitch, the matrices are two-dimensional—[time][note]—or consist of one-dimensional arrays of frames.
    // We need to create an identical structure and average the probabilities.
    if (Array.isArray(leftMatrix)) {
      merged[key] = leftMatrix.map((row, i) => {
        if (row instanceof Float32Array) {
          const newRow = new Float32Array(row.length);
          for (let j = 0; j < row.length; j++) {
            // Arithmetic mean of the neural network's confidence
            newRow[j] = (row[j] + rightMatrix[i][j]) / 2;
          }
          return newRow;
        }
        return row;
      });
    }
  });

  return merged;
}

/**
 * Procedurally composes a 90-bar multi-track MIDI song (verse-chorus ABABAB structure with fade-out)
 * based on selected musical style and active instrument tracks, and provides a download link.
 *
 * @since 1.1.2
 * @async
 * @param {string} selectedStyle    Musical genre preset ('classic', 'rock', 'pop', or 'folk').
 * @param {string} inferenceMode    Note density step mode ('fast' or 'hq').
 * @param {string} separationEngine Bassline articulation variation identifier.
 * @param {Object} targetTracks     Map of enabled track flags ({vocals, bass, keyboards, drums}).
 * @return {Promise<void>}
 */
async function runAiMusicComposer(selectedStyle, inferenceMode, separationEngine, targetTracks) {
  try {
    const style = selectedStyle || "classic";
    const mode = inferenceMode || "hq";
    const engine = separationEngine || "htdemucs";

    const activeTracks = {
      vocals: targetTracks?.vocals ?? true,
      bass: targetTracks?.bass ?? true,
      keyboards: targetTracks?.keyboards ?? true,
      drums: targetTracks?.drums ?? true
    };

    const progressDiv = document.getElementById("progressDivAudio");
    const progressBar = document.getElementById("progressBarAudio");
    const percentTxt = document.getElementById("percentAudio");
    const percentFilledTxt = document.getElementById("percentAudio-filled");

    if (progressDiv) progressDiv.style.visibility = "visible";
    logImportMessage(`AI Composing Song ...`, "info");
    logImportMessage(`AI Verse-Chorus Structure...`, "info");

    const ppqn = 480;
    const smf = new JZZ.MIDI.SMF(1, ppqn); // Format 1
    const trk0 = new JZZ.MIDI.SMF.MTrk();
    smf.push(trk0);

    if (typeof trk0.smfSeqName === "function") {
        trk0.smfSeqName(`LiteWebSynth AI Song - ${style.toUpperCase()}`);
    }

    const currentYear = new Date().getFullYear();
    if (typeof trk0.smfCopyright === "function") {
      trk0.smfCopyright(`(C) ${currentYear} Created by AI`);
    }

    if (typeof trk0.smfTimeSignature === "function") {
      trk0.smfTimeSignature(4, 4);
    }

    let bpm = 120;
    if (style === "rock" || style === "pop") bpm = 140;
    else if (style === "classic" || style === "folk") bpm = 120;

    const mpqn = Math.round(60000000 / bpm);
    trk0.smfTempo(mpqn);

    const trackObjects = {};
    let scale = new Array(0, 2, 4, 5, 7, 9, 11);
    let rootNote = 60;
    let patchKeys = 0, patchBass = 32, patchLead = 54;

    if (style === "classic") {
      scale = new Array(0, 2, 3, 5, 7, 8, 11); rootNote = 57;
      patchKeys = 0; patchBass = 42; patchLead = 40;
    } else if (style === "rock") {
      scale = new Array(0, 3, 5, 7, 10); rootNote = 52;
      patchKeys = 18; patchBass = 34; patchLead = 19;
    } else if (style === "pop") {
      scale = new Array(0, 2, 4, 5, 7, 9, 11); rootNote = 60;
      patchKeys = 81; patchBass = 38; patchLead = 80;
    } else if (style === "folk") {
      scale = new Array(0, 2, 4, 7, 9); rootNote = 55;
      patchKeys = 24; patchBass = 32; patchLead = 73;
    }

    if (activeTracks.keyboards) {
      trackObjects.keyboards = new JZZ.MIDI.SMF.MTrk();
      smf.push(trackObjects.keyboards);
      trackObjects.keyboards.ch(0).program(patchKeys);
    }
    if (activeTracks.bass) {
      trackObjects.bass = new JZZ.MIDI.SMF.MTrk();
      smf.push(trackObjects.bass);
      trackObjects.bass.ch(1).program(patchBass);
    }
    if (activeTracks.vocals) {
      trackObjects.vocals = new JZZ.MIDI.SMF.MTrk();
      smf.push(trackObjects.vocals);
      trackObjects.vocals.ch(2).program(patchLead);
    }
    if (activeTracks.drums) {
      trackObjects.drums = new JZZ.MIDI.SMF.MTrk();
      smf.push(trackObjects.drums);
      trackObjects.drums.ch(9).program(0);
    }

    const totalBars = 90;
    const totalBeats = totalBars * 4;
    const beatStep = (mode === "fast") ? 2 : 1;
    let currentTick = 0;

    const verseProgression = new Array(0, 5, 3, 4).sort(() => Math.random() - 0.5);
    const chorusProgression = new Array(3, 4, 0, 5).sort(() => Math.random() - 0.5);

    const chorusMelodyPattern = new Array();
    for(let i = 0; i < 16; i++) {
        chorusMelodyPattern.push(scale[Math.floor(Math.random() * scale.length)]);
    }
    // --- MUSICAL FORM GENERATION CYCLE (90 BARS: VERSE / CHORUS) ---
    for (let beat = 0; beat < totalBeats; beat += beatStep) {

      // Dynamically update your progress bar in the UI
      let pct = Math.floor((beat / totalBeats) * 100);
      if (progressBar) progressBar.value = pct;
      if (percentTxt) percentTxt.innerHTML = `Processed: ${pct}%`;
      if (percentFilledTxt) percentFilledTxt.innerHTML = `Processed: ${pct}%`;
      if (progressDiv) progressDiv.style.setProperty('--p', pct + '%');

      // Calculate the current beat (from 0 to 89)
      let currentBar = Math.floor(beat / 4);

      // We determine the musical form of the song (an ABABAB alternation, with each section lasting 15 bars)
      let isChorus = false;
      if ((currentBar >= 15 && currentBar < 30) ||
          (currentBar >= 45 && currentBar < 60) ||
          (currentBar >= 75 && currentBar < 90)) {
          isChorus = true;
      }

      // Choosing a chord progression based on the section of the song.
      let currentProg = isChorus ? chorusProgression : verseProgression;
      let chordIdx = currentProg[Math.floor(beat / 4) % currentProg.length];
      let chordRoot = rootNote + scale[chordIdx % scale.length];

      // 1. KEYBOARDS TRACK (Harmonic texture)
      if (activeTracks.keyboards && trackObjects.keyboards) {
        let n1 = chordRoot;
        let n2 = chordRoot + (style === "classic" || style === "rock" ? 3 : 4);
        let n3 = chordRoot + 7;
        let duration = ppqn * beatStep - 20;

        let keysVelocity = isChorus ? 88 : 72;

        trackObjects.keyboards.tick(currentTick).ch(0).noteOn(n1, keysVelocity).noteOn(n2, keysVelocity - 4).noteOn(n3, keysVelocity - 2);
        trackObjects.keyboards.tick(currentTick + duration).ch(0).noteOff(n1).noteOff(n2).noteOff(n3);
      }

      // 2. BASS TRACK (Bass foundation)
      if (activeTracks.bass && trackObjects.bass) {
        let bassNote = chordRoot - 12;
        let duration = ppqn * beatStep - 10;

        if (isChorus) {
          if (beat % 2 === 1) bassNote += 7; // A leap of a fifth in the chorus
          trackObjects.bass.tick(currentTick).ch(1).noteOn(bassNote, 100);
        } else {
          if (engine === "kim_vocal_2" && beat % 2 === 1) bassNote += 5;
          trackObjects.bass.tick(currentTick).ch(1).noteOn(bassNote, 85);
        }
        trackObjects.bass.tick(currentTick + duration).ch(1).noteOff(bassNote);
      }

      // 3. VOCALS / LEAD TRACK (Requirement: "Liveliness" and melodic structure)
      if (activeTracks.vocals && trackObjects.vocals) {
        if (isChorus) {
          // CHORUS STRUCTURE: Uses a strict, fixed pattern of notes (a hook)
          let patternIdx = beat % chorusMelodyPattern.length;
          let leadNote = rootNote + 12 + chorusMelodyPattern[patternIdx];
          let duration = ppqn * 0.5 - 15;

          trackObjects.vocals.tick(currentTick).ch(2).noteOn(leadNote, 95);
          trackObjects.vocals.tick(currentTick + duration).ch(2).noteOff(leadNote);

          let leadNote2 = rootNote + 12 + chorusMelodyPattern[(patternIdx + 1) % chorusMelodyPattern.length];
          trackObjects.vocals.tick(currentTick + (ppqn * 0.5)).ch(2).noteOn(leadNote2, 90);
          trackObjects.vocals.tick(currentTick + (ppqn * 0.5) + duration).ch(2).noteOff(leadNote2);
        } else {
          // VERSE PATTERN: A genuine "spark of life," an improvisational quality
          let randomType = Math.random();
          if (randomType > 0.4) {
            let randomOffset = scale[Math.floor(Math.random() * scale.length)];
            let leadNote = rootNote + 12 + randomOffset;
            let randomVelocity = Math.floor(Math.random() * (85 - 70 + 1)) + 70;
            let duration = ppqn - 30;

            trackObjects.vocals.tick(currentTick).ch(2).noteOn(leadNote, randomVelocity);
            trackObjects.vocals.tick(currentTick + duration).ch(2).noteOff(leadNote);
          }
        }
      }

      // 4. DRUMS TRACK (Drum arrangement on channel 10)
      if (activeTracks.drums && trackObjects.drums) {
        let currentBeatInBar = beat % 4;

        if (currentBeatInBar === 0) {
          trackObjects.drums.tick(currentTick).ch(9).noteOn(36, 105);
          trackObjects.drums.tick(currentTick + 120).ch(9).noteOff(36);
        } else if (currentBeatInBar === 2) {
          trackObjects.drums.tick(currentTick).ch(9).noteOn(38, 95);
          trackObjects.drums.tick(currentTick + 120).ch(9).noteOff(38);
        }

        if (isChorus && (style === "rock" || style === "pop" || style === "folk")) {
          trackObjects.drums.tick(currentTick).ch(9).noteOn(42, 75);
          trackObjects.drums.tick(currentTick + 60).ch(9).noteOff(42);

          trackObjects.drums.tick(currentTick + (ppqn * 0.5)).ch(9).noteOn(42, 65);
          trackObjects.drums.tick(currentTick + (ppqn * 0.5) + 60).ch(9).noteOff(42);
        } else if (!isChorus && (style === "rock" || style === "pop")) {
          trackObjects.drums.tick(currentTick).ch(9).noteOn(42, 60);
          trackObjects.drums.tick(currentTick + 60).ch(9).noteOff(42);
        }
      }

      // Move the time pointer forward by a specified grid step.
      currentTick += ppqn * beatStep;

      // Offloading the WordPress browser execution thread
      if (beat % 16 === 0) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }
    // --- ARTISTIC FINALE: A 2-bar studio fade-out following 90 bars of the song ---
    if (activeTracks.keyboards && trackObjects.keyboards) {
      let fn1 = rootNote;
      let fn2 = rootNote + (style === "classic" || style === "rock" ? 3 : 4);
      let fn3 = rootNote + 7;

      let fadeSteps = 8;
      let fadeDuration = (ppqn * 8) / fadeSteps;

      for (let step = 0; step < fadeSteps; step++) {
        let currentVelocity = Math.floor(80 * (1 - step / fadeSteps));
        let stepTick = currentTick + (step * fadeDuration);

        if (currentVelocity > 10) {
          trackObjects.keyboards.tick(stepTick).ch(0).noteOn(fn1, currentVelocity).noteOn(fn2, currentVelocity).noteOn(fn3, currentVelocity);
        } else {
          trackObjects.keyboards.tick(stepTick).ch(0).noteOff(fn1).noteOff(fn2).noteOff(fn3);
        }
      }

      if (activeTracks.bass && trackObjects.bass) {
        trackObjects.bass.tick(currentTick).ch(1).noteOn(rootNote - 12, 45);
        trackObjects.bass.tick(currentTick + (ppqn * 8) - 20).ch(1).noteOff(rootNote - 12);
      }

      currentTick += ppqn * 8; // Moving the timeline to the finale
    }

    // --- CLOSING DYNAMIC TRACKS AND EXPORTING TO A SYNTHESIZER ---
    trk0.tick(currentTick).smfEndOfTrack();

    if (activeTracks.keyboards && trackObjects.keyboards) trackObjects.keyboards.tick(currentTick).smfEndOfTrack();
    if (activeTracks.bass && trackObjects.bass) trackObjects.bass.tick(currentTick).smfEndOfTrack();
    if (activeTracks.vocals && trackObjects.vocals) trackObjects.vocals.tick(currentTick).smfEndOfTrack();
    if (activeTracks.drums && trackObjects.drums) trackObjects.drums.tick(currentTick).smfEndOfTrack();

    const midiDump = smf.dump();

    let binary = "";
    for (let i = 0; i < midiDump.length; i++) {
      binary += String.fromCharCode(midiDump.charCodeAt(i));
    }
    const base64Midi = window.btoa(binary);
    const dataUri = 'data:audio/midi;base64,' + base64Midi;

    logImportMessage("AI Generation complete.", "success");
    logImportMessage("AI Formatted as Song.", "success");

    // RENDERING A DOWNLOAD LINK WITH A DIALOG BOX ("Save As")
    const messagesContainer = document.getElementById("messagesImportAudio");
    if (messagesContainer) {
      const fileName = `lws_ai_${style}_song.mid`;

      const downloadContainer = document.createElement("div");
      downloadContainer.id = "lws-download-container";
      downloadContainer.setAttribute("style", "text-align: center; margin: 8px 0 8px 0; font-size:14px;");

      downloadContainer.innerHTML = `
        <a href="#" id="lws-ai-download-link" style="color: #0066cc; text-decoration: underline; font-weight: normal;">
         download: "${fileName}"
        </a>
      `;

      const oldContainer = document.getElementById("lws-download-container");
      if (oldContainer) oldContainer.remove();

      messagesContainer.appendChild(downloadContainer);

      // Attach an asynchronous click event
      document.getElementById("lws-ai-download-link").addEventListener("click", async (e) => {
        e.preventDefault();

        const byteCharacters = window.atob(base64Midi);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const midiBlob = new Blob([byteArray], { type: "audio/midi" });

        const success = await lwsSaveBlobToFile(midiBlob, fileName);
        if (success) {
          logImportMessage("Song saved successfully!", "success");
        }
      });
    }

    if (progressBar) progressBar.value = 100;
    setTimeout(() => {
      if (progressDiv) progressDiv.style.visibility = "hidden";
    }, 1000);

  } catch (error) {
    console.error("AI Music Composer Error: ", error);
    logImportMessage(`AI Error: ${error.message}`, "error");
    let pDiv = document.getElementById("progressDivAudio");
    if (pDiv) pDiv.style.visibility = "hidden";
  }
}

/**
 * Orchestrates local WAV/MP3-to-MIDI transcription via Basic Pitch (or delegates to AI composition
 * when 'Created by AI' is checked) and builds a downloadable Type 1 multi-track MIDI file.
 *
 * @since 1.1.2
 * @async
 * @return {Promise<void>}
 */
async function audioConvert() {
  // === AI ENTERS THE STAGE (Preference gathering and generation) ===
  let aiCheckbox = document.getElementById('chb_ai_gen');
  if (aiCheckbox && aiCheckbox.checked) {
      // 1. Assembling the selected style of music (radio buttons)
      let selectedStyle = document.querySelector("input[name='lws_preset']:checked")?.value || "classic";

      // 2. Configuring the inference mode (Monophonic / Polyphonic)
      let inferenceMode = document.querySelector("input[name='inferenceMode']:checked")?.value || "Monophonic";

      // 3. Selecting the segmentation engine type (Fast / HQ)
      let separationEngine = document.querySelector("input[name='separationEngine']:checked")?.value || "Fast";

      // 4. Compiling a map of active target tracks
      let targetTracks = {
          Vocals: document.getElementById("targetTrack1")?.checked || false,
          Bass: document.getElementById("targetTrack2")?.checked || false,
          Keyboards: document.getElementById("targetTrack3")?.checked || false,
          Drums: document.getElementById("targetTrack4")?.checked || false
      };

      // If nothing at all is selected, we activate Keyboards by default.
      if (!targetTracks.Vocals && !targetTracks.Bass && !targetTracks.Keyboards && !targetTracks.Drums) {
          targetTracks.Keyboards = true;
      }

      document.getElementById("messagesImportAudio").innerHTML = "";
      document.getElementById("progressDivAudio").style.visibility = "visible";
      logImportMessage(`AI: Initialize composer. Style [${selectedStyle.toUpperCase()}]...`, "info");

      // Launching the generator while passing all collected interface parameters
      await runAiMusicComposer(selectedStyle, inferenceMode, separationEngine, targetTracks);
      return; // We completely block interaction with standard files.
  }
  // ========================================================

  let audioMidiParams = {
    onsetThreshold: parseFloat(document.getElementById('lws-onset').value),
    frameThreshold: parseFloat(document.getElementById('lws-frame').value),
    minimumNoteLengthMs: parseInt(document.getElementById('lws-len').value, 10),
    velocityGate: parseFloat(document.getElementById('lws-gate').value),
    minNoteHz: parseFloat(document.getElementById('lws-lcut').value),
    maxNoteHz: parseFloat(document.getElementById('lws-hcut').value)
  };

  try {
    // 1. Checking for the presence of a selected file in the input
    let fileInput = document.getElementById("lws-file-input");
    if (!fileInput || fileInput.files.length === 0) {
      alert("Please select audio file first.");
      return;
    }

    document.getElementById("messagesImportAudio").innerHTML = "";
    document.getElementById("progressDivAudio").style.visibility = "visible";

    // Retrieving a local file
    let fileToConvert = fileInput.files[0];
    logImportMessage(`Start file conversion: ${fileToConvert.name}...`, "info");

    let originalFileName = fileToConvert.name.replace(/\.[^/.]+$/, "");
    let outputMidiName = `${originalFileName}.mid`;

    let progressBar = document.getElementById("progressBarAudio");

    // 3. Decoding a local file into an AudioBuffer
    let fullAudioBuffer = await loadAndDecodeAudio(fileToConvert);

    // 4. Split a large audio file into 3-minute chunks (180 seconds)
    let chunks = splitBufferIntoChunks(fullAudioBuffer, 180);
    let allMidiNotes = [];

    let userMinLenInFrames = Math.round(audioMidiParams.minimumNoteLengthMs / 11.6);

    // We import BOTH functions simultaneously from your local toMidi.js
    let { outputToNotesPoly, noteFramesToTime } = await import('./spotify/toMidi.js');

    // 5.MAIN CHUNK PROCESSING CYCLE
    for (let i = 0; i < chunks.length; i++) {
      const currentChunk = chunks[i];
      const isStereo = currentChunk.numberOfChannels >= 2;

      logImportMessage(`Chunk processing ${i + 1} from ${chunks.length} [${isStereo ? 'Stereo' : 'Mono'} mode]...`, "info");

      let processedMatrices;

      if (isStereo) {
        // Separate channel processing and averaging of results
        const leftRaw = (await fastConvertToMono22050(currentChunk, 0)).getChannelData(0);
        const rightRaw = (await fastConvertToMono22050(currentChunk, 1)).getChannelData(0);

        const leftOut = await runLocalBasicPitchInference(leftRaw, bpInstance, progressBar);
        const rightOut = await runLocalBasicPitchInference(rightRaw, bpInstance, progressBar);

        processedMatrices = mergeModelOutputs(leftOut, rightOut);
      } else {
        // Mono processing
        const monoRaw = (await fastConvertToMono22050(currentChunk)).getChannelData(0);
        processedMatrices = await runLocalBasicPitchInference(monoRaw, bpInstance, progressBar);
      }

      // Sheet music generation
      const { frames, onsets } = processedMatrices;
      const rawNotes = await outputToNotesPoly(
        frames, onsets, audioMidiParams.onsetThreshold, audioMidiParams.frameThreshold,
        userMinLenInFrames, true, audioMidiParams.maxNoteHz, audioMidiParams.minNoteHz
      );

      // Timings and filtering
      let chunkMidiNotes = noteFramesToTime(rawNotes)
        .filter(note => note.amplitude >= audioMidiParams.velocityGate);

      // Adding to the general list
      allMidiNotes.push(...bpInstance.adjustNoteStart(chunkMidiNotes, i * 180));
    }
    logImportMessage("Creating a Multitrack MIDI...", "info");

    // 1. We query the checkboxes for the target tracks from your HTML interface
    let activeTracks = [];
    if (document.getElementById("targetTrack1")?.checked) activeTracks.push({ name: "Vocals", channel: 0, minPitch: 55, maxPitch: 127 });
    if (document.getElementById("targetTrack2")?.checked) activeTracks.push({ name: "Bass", channel: 1, minPitch: 0, maxPitch: 50 });
    if (document.getElementById("targetTrack3")?.checked) activeTracks.push({ name: "Keyboards", channel: 2, minPitch: 40, maxPitch: 90 });
    if (document.getElementById("targetTrack4")?.checked) activeTracks.push({ name: "Drums", channel: 9, minPitch: 0, maxPitch: 127 });

    if (activeTracks.length === 0) {
        logImportMessage("Warning: No target track selected.", "warning");
        activeTracks.push({ name: "Default Track", channel: 0, minPitch: 0, maxPitch: 127 });
    }

    // 2. Initialization of an SMF (type 1) and a conductor track (trk0) according to your standards
    let inputPPQN = 480;
    let inputTempoBPM = 120;
    let inputCopyright = "LiteWebSynth AI Triumph 2026";

    let smf = new JZZ.MIDI.SMF(1, inputPPQN);

    // We are creating trk0 with meta-parameters according to your schema.
    let trk0 = new JZZ.MIDI.SMF.MTrk();
    trk0.smfCopyright(inputCopyright).smfBPM(inputTempoBPM);
    trk0.tick(0).smfTimeSignature("4/4");
    trk0.tick(0).smfBPM(inputTempoBPM);
    trk0.tick(0).smfEndOfTrack();
    smf.push(trk0);

    let ppq = inputPPQN;
    let secondsPerBeat = 60 / inputTempoBPM;

    // 3. We create separate MIDI tracks (trk) for each selected stem.
    activeTracks.forEach((trackConfig) => {
      let trk = new JZZ.MIDI.SMF.MTrk();

      // At the zero tick, we explicitly set the name, channel, and instrument (Program Change).
      trk.tick(0).smfSeqName(trackConfig.name);

      // Selecting standard General MIDI instruments at the start
      let gmProgram = 0; // Default to Acoustic Grand Piano
      if (trackConfig.name === "Vocals")    gmProgram = 52; // Choir Aahs (or synth vocal)
      if (trackConfig.name === "Bass")      gmProgram = 33; // Electric Bass (finger)
      if (trackConfig.name === "Keyboards") gmProgram = 4;  // Electric Piano 1 (Rhodes)
      if (trackConfig.name === "Drums")     gmProgram = 0;  // Standard Drum Kit on channel 10 (index 9)

      // CRITICAL STEP: Explicitly send a tool-change command to the appropriate channel
      trk.ch(trackConfig.channel).program(gmProgram);

      // We filter the AI-generated notes for this track based on their frequency range and the `pitch_midi` property.
      let trackNotes = allMidiNotes.filter(note => note.pitch_midi >= trackConfig.minPitch && note.pitch_midi <= trackConfig.maxPitch);

      logImportMessage(`AI: recorded notes - ${trackNotes.length} on Ch: ${trackConfig.channel}`, "info");
      logImportMessage(`Track created: Ch: ${trackConfig.channel}, Prog: ${gmProgram})`, "success");

      trackNotes.forEach(note => {
        // Calculate the absolute start position and the duration in ticks
        let notePosX = Math.round((note.startTimeSeconds / secondsPerBeat) * ppq);
        let noteDur = Math.round((note.durationSeconds / secondsPerBeat) * ppq);
        let noteVel = Math.round((note.amplitude || 0.7) * 127);

        let safeDur = Math.max(1, noteDur);

        // Using your method chain: explicitly bind the channel .ch() to each note
        trk.ch(trackConfig.channel).tick(notePosX).note(note.pitch_midi, noteVel, safeDur);
      });

      // Ending the track at the end of the audio file
      let totalDurationTicks = Math.round((fullAudioBuffer.duration / secondsPerBeat) * ppq);
      trk.tick(totalDurationTicks).smfEndOfTrack();

      smf.push(trk);
    });


    // 4. Conversion to a Blob (ensures the browser responds correctly to a click)
    let str = smf.dump();
    let b64 = JZZ.lib.toBase64(str);

    // Decoding base64 into a binary array
    let byteCharacters = atob(b64);
    let byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    let byteArray = new Uint8Array(byteNumbers);
    let blob = new Blob([byteArray], {type: "audio/midi"});
    let blobUrl = URL.createObjectURL(blob);

    // 5. We render a standard text link for manual download
    let linkContainer = document.getElementById("lws-download-container");
    if (!linkContainer) {
      linkContainer = document.createElement("div");
      linkContainer.id = "lws-download-container";
      linkContainer.setAttribute("style", "text-align: center;margin: 8px 0 8px 0;font-size:14px;");

      let progressBar = document.getElementById("progressBarAudio");
      if (progressBar) {
        progressBar.parentNode.insertBefore(linkContainer, progressBar.nextSibling);
      }
    }

    // We output a link with an ID to intercept the click. We set the `href` to `blobUrl` as a fallback.
    linkContainer.innerHTML = `
      <a id="lws-midi-trigger" href="${blobUrl}"
       download="${outputMidiName}"
       style="color: #0066cc; text-decoration: underline; font-weight: normal;">
       download: "${outputMidiName}"
      </a>
    `;

    // === INTERCEPTING A CLICK TO TRIGGER A DIALOG BOX ===
    document.getElementById("lws-midi-trigger").addEventListener("click", async (e) => {
      // Prevent default browser navigation across all browsers,
      // as lwsSaveBlobToFile handles Firefox/Safari via a fallback link
      e.preventDefault();

      // We invoke a unified save function in a single line.
      // It will automatically recognize that this is a MIDI file based on the '.mid' extension and apply the appropriate settings.
      const success = await lwsSaveBlobToFile(blob, outputMidiName);

      if (success) {
        logImportMessage("File saved successfully!", "success");
      } else {
        // The code will reach this point only if the user has clicked "Cancel"
        // or a critical error occurred
        console.log('The file was not saved (cancellation or failure)');
      }
    });

    progressBar.value = 0;
    document.getElementById("percentAudio").innerHTML = "Processed: 0%";
    document.getElementById("percentAudio-filled").innerHTML = "Processed: 0%";

    document.getElementById("progressDivAudio").style.visibility = "hidden";
    logImportMessage(`Conversion complete. Tracks: ${activeTracks.length}`, "success");
    document.getElementById("messagesImportAudio").appendChild(linkContainer);

    document.getElementById("import_fileLabel").innerHTML = "IMPORT WAV/MP3";
    document.getElementById("icon_download_audio").innerHTML = "⇪";
    document.getElementById("lws-file-input").value = "";

  } catch (error) {
    logImportMessage(`Error: ${error.message}`, "error");
    console.error(error);
  }
  let msgCell = document.getElementById("messagesImportAudio");
  msgCell.scrollTo(0, msgCell.scrollHeight);
}

/**
 * Collects audio export settings (format, channels, codec, sample rate, bit depth, bitrate)
 * and submits the active MIDI composition to the WordPress AJAX API2Convert endpoint.
 *
 * @since 1.1.0
 * @async
 * @return {Promise<void>}
 */
async function midiConvert(){
  var fileName = document.getElementById("file_name_midi").value;
  var fileSize = document.getElementById("file_size_midi").value;
  var responseConvert = document.getElementById("responseConvert");

  var formatAudio     = document.querySelectorAll("[name='formatAudio']:checked")[0].value;
  var modeAudio       = document.querySelectorAll("[name='modeAudio']:checked")[0].value;
  var codecAudio      = document.querySelectorAll("[name='codecAudio']:checked")[0].value;
  var frequencyAudio  = document.querySelectorAll("[name='frequencyAudio']:checked")[0].value;
  var resolutionAudio = document.querySelectorAll("[name='resolutionAudio']:checked")[0].value;
  var bitrateAudio    = document.querySelectorAll("[name='bitrateAudio']:checked")[0].value;

  responseConvert.innerHTML = "<b>STEP 1: Update MIDI file:</b><br>"

  var masterAPIkey = localStorage.getItem("masterAPIkey");

  if(null == masterAPIkey || "" == masterAPIkey){
    openSetting("btn_setting");
    return;
  }

  var fileMidi = await fileMidiConvert();

  if(-1 !== fileName.indexOf(".")){
    var arr = fileName.split(".");
    fileName = arr[0] + ".mid";
  }else{
    fileName += ".mid";
  }

  responseConvert.innerHTML += "fileName: "+fileName+"<br>fileSize: "+fileSize+"<br>";
  var progressBar = createProgressBar(responseConvert);
  responseConvert.appendChild(progressBar);

  var formData = new FormData();

  formData.append("action", "LiteWebSynth_export");
  formData.append("nonce", LiteWebSynthData.nonce);

  formData.append("masterAPIkey", masterAPIkey);
  formData.append("fileMidi", fileMidi);
  formData.append("fileName", fileName);
  formData.append("fileSize", fileSize);
  formData.append("formatAudio", formatAudio);
  formData.append("modeAudio", modeAudio);
  formData.append("codecAudio", codecAudio);
  formData.append("frequencyAudio", frequencyAudio);
  formData.append("resolutionAudio", resolutionAudio);
  formData.append("bitrateAudio", bitrateAudio);

  let response = await fetch(LiteWebSynthData.url_ajax, {
    method: "POST",
    body: formData
  });

  let result = await response.text();

  if(result){
    if(progressBar) responseConvert.removeChild(progressBar);
    responseConvert.innerHTML += result;
    responseConvert.scrollTo(0, responseConvert.scrollHeight);
  }else{
    if(progressBar) responseConvert.removeChild(progressBar);
    responseConvert.innerHTML = result;
  }
}

/**
 * Creates and appends an animated wave loading indicator to the audio export status panel.
 *
 * @since 1.1.0
 *
 * @param {HTMLElement} responseConvert Container element for conversion status messages.
 * @return {HTMLElement} Progress bar wrapper element.
 */
function createProgressBar(responseConvert){
  let divProgress = document.createElement("div");
  divProgress.id="progress_connection";

  let div_sk_wave = document.createElement("div");
  div_sk_wave.innerHTML = "wait: ";
  div_sk_wave.setAttribute("class", "sk-wave");

  let div_sk_rect1 = document.createElement("div");
  div_sk_rect1.setAttribute("class", "sk-rect sk-rect-1");
  let div_sk_rect2 = document.createElement("div");
  div_sk_rect2.setAttribute("class", "sk-rect sk-rect-2");
  let div_sk_rect3 = document.createElement("div");
  div_sk_rect3.setAttribute("class", "sk-rect sk-rect-3");
  let div_sk_rect4 = document.createElement("div");
  div_sk_rect4.setAttribute("class", "sk-rect sk-rect-4");
  let div_sk_rect5 = document.createElement("div");
  div_sk_rect5.setAttribute("class", "sk-rect sk-rect-5");

  div_sk_wave.appendChild(div_sk_rect1);
  div_sk_wave.appendChild(div_sk_rect2);
  div_sk_wave.appendChild(div_sk_rect3);
  div_sk_wave.appendChild(div_sk_rect4);
  div_sk_wave.appendChild(div_sk_rect5);

  divProgress.appendChild(div_sk_wave);

  return divProgress;
}

/**
 * Updates the selectedImportTracks state map when a target stem checkbox is toggled.
 *
 * @since 1.1.2
 *
 * @param {string} trackName Name of the target stem ('Vocals', 'Bass', 'Keyboards', or 'Drums').
 * @return {void}
 */
function changeParamsMidiTd(trackName) {
  if (!trackName) return;

  // Locate the checkbox by its name (Value)
  const checkbox = document.querySelector(`input[value="${trackName}"]`);

  if (checkbox) {
    // Enter true (if enabled) or false (if disabled)
    selectedImportTracks[trackName] = checkbox.checked;

    console.log(`Track ${trackName} has been modified. Current status:`, selectedImportTracks);
  }
}

/**
 * Renders the Audio-to-MIDI Import UI table with drag-and-drop file validation (20-minute limit),
 * stem checkboxes, inference mode selectors, and the advanced MIDI tuning panel.
 *
 * @since 1.1.2
 * @return {void}
 */
function importAudio(){
  let div  = document.getElementById("stave");

  let tblImport = document.createElement("table");
  tblImport.id  = "tbl_import";

  let tr1 = document.createElement("tr");
  tblImport.appendChild(tr1);

  let th0 = document.createElement("th");
  th0.setAttribute("style","padding:0;");
  th0.innerHTML = "Upload file";
  tr1.appendChild(th0);

  let th1 = document.createElement("th");
  th1.setAttribute("style","padding:0;");
  th1.innerHTML = "Target Tracks";
  tr1.appendChild(th1);

  let th2 = document.createElement("th");
  th2.setAttribute("style","padding:0;");
  th2.innerHTML = "Inference Mode";
  tr1.appendChild(th2);

  let th3 = document.createElement("th");
  th3.setAttribute("style","padding:0;");
  th3.innerHTML = "Separation Engine";
  tr1.appendChild(th3);

  let th4 = document.createElement("th");
  th4.setAttribute("style","padding:0;display: flex;");

  let btn_importAudio = document.createElement('button');
  btn_importAudio.innerHTML = "Request";
  btn_importAudio.className = "btn_sequencer_import";
  btn_importAudio.id = "btn_request_audioConvert";
  btn_importAudio.setAttribute("style", "height:22px;margin-top: -2px;");
  btn_importAudio.setAttribute("onclick", "audioConvert();");

  let progressImportAudio = document.createElement('div');
  let initialPercent = 0;

  progressImportAudio.innerHTML = `
    <!-- Forcefully pass the starting percentage into a CSS variable --p -->
    <div id="progressDivAudio" class="loader6 progress-wrapperAudio" style="--p: ${initialPercent}%;">

      <!-- 1. The progress bar slider itself -->
      <progress id="progressBarAudio" max="100" value="${initialPercent}"></progress>

      <!-- 2. Text layers -->
      <label id="percentAudio" class="text-base">Processed: ${initialPercent}%</label>
      <label id="percentAudio-filled" class="text-filled">Processed: ${initialPercent}%</label>
    </div>
  `;
  th4.appendChild(btn_importAudio); th4.appendChild(progressImportAudio);
  tr1.appendChild(th4);

  let tr2 = document.createElement("tr");
  tblImport.appendChild(tr2);

  let td0 = document.createElement("td");
  td0.setAttribute("style","padding:5px;width:120px;");
  td0.id = "uploadFile";

  let td1 = document.createElement("td");
  td1.setAttribute("style","padding:5px;width:100px;vertical-align:middle;");
  td1.id = "targetTrack";

  let td2 = document.createElement("td");
  td2.setAttribute("style","padding:5px;width:120px;vertical-align:middle;");
  td2.id = "inferenceMode";

  let td3 = document.createElement("td");
  td3.setAttribute("style","padding:5px;width:155px;vertical-align:middle;");
  td3.id = "separationEngine";

  let td4 = document.createElement("td");
  td4.setAttribute("style","padding:5px;width:270px;height:160px;display:flex;flex-direction: column;border: none;");
  let divMsg = document.createElement('div');
  divMsg.id = "messagesImportAudio";
  divMsg.setAttribute("style","width:265px;overflow-y: auto;overflow-x: hidden;");
  td4.appendChild(divMsg);
  //---------------------------------------------
  // 1.CLEARING THE CELL: If td0 already existed, forcibly erase all its previous content
  td0.innerHTML = '';

  // 2. We create a single container, `div0`, with fixed dimensions to accommodate the table.
  let div0 = document.createElement("div");
  div0.style.cssText = 'width: 110px; height: 75px; display: flex; flex-direction: column; box-sizing: border-box;';

  // 3. Creating an interactive button area (label)
  const uploadZone = document.createElement('label');
  uploadZone.id = 'lws-drop-zone'; // Assign an ID for future effects
  uploadZone.style.cssText = `
    flex-grow: 1;
    border: 1px dashed #2c313c;
    background: #C3C3C3;
    border-radius: 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s;
    box-sizing: border-box;
  `;

  // 4. Creating an arrow icon (black)
  const icon = document.createElement('div');
  icon.id = "icon_download_audio";
  icon.innerText = '⇪';
  icon.style.cssText = 'font-size: 24px; color: #000000; margin-bottom: 4px; font-weight: bold;';

  // 5. Creating a text label (black, with an ID)
  const uploadText = document.createElement('div');
  uploadText.id = 'import_fileLabel';
  uploadText.innerText = 'IMPORT WAV/MP3';
  uploadText.style.cssText = 'font-size: 11px; color: #000000; font-weight: bold; text-align: center; padding: 0 5px;';

  // 6. Creating a hidden input for file selection
  const fileInput = document.createElement('input');
  fileInput.id = 'lws-file-input'; // This ID is required for handling the file selection event.
  fileInput.type = 'file';
  fileInput.accept = 'audio/*';
  fileInput.style.display = 'none';

  // 7. ASSEMBLY: Connect the elements strictly in a sequence, without duplication.
  uploadZone.append(icon, uploadText, fileInput); // Place the icon, text, and input inside a label.

  let divAI = document.createElement("div");
  divAI.style.cssText = 'width: 110px;height: 75px;display: flex;box-sizing: border-box;align-content: center;flex-wrap: wrap;flex-grow: 1;border: 1px dashed rgb(44, 49, 60);background: rgb(195, 195, 195);border-radius: 4px;margin-top: 4px';

  let chkAI = document.createElement("input");
  chkAI.id ="chb_ai_gen";
  chkAI.type = "checkbox";
  let lblAI = document.createElement("label");

  lblAI.setAttribute("for", "chb_ai_gen");
  lblAI.innerHTML = "Created by AI";
  divAI.appendChild(chkAI); divAI.appendChild(lblAI);


  div0.append(uploadZone);
  td0.appendChild(div0);
  td0.appendChild(divAI);

  // 8. Attach the cell to the row (as in your original layout)
  tr2.appendChild(td0);

  // Attaching a listener to a dynamically created input
  fileInput.addEventListener("change", function(e) {
    const file = e.target.files[0]; // We take the selected file itself
    if (!file) return;

    let tuningPanel = document.getElementById("midi-tuning-panel");
    if(!tuningPanel) createMidiTuningPanel();

    const btnRequest = document.getElementById("btn_request_audioConvert");

    // 1. We create a temporary audio tag to check the duration (max 20 minutes = 1200 seconds)
    const audioUrl = URL.createObjectURL(file);
    const audioVerify = new Audio(audioUrl);

    // Change the button text to the verification status
    uploadText.innerText = "CHECKING...";
    uploadText.style.color = "#ff9900"; // Temporarily painting it orange

    audioVerify.onloadedmetadata = () => {
      URL.revokeObjectURL(audioUrl); // Immediately free up RAM

      if (audioVerify.duration > 20 * 60) {
        uploadText.innerText = "ERR: OVER 20 MIN";
        uploadText.style.color = "#ff3333";
        this.value = ""; // Reset the input so the file doesn't get stuck
        if (btnRequest) btnRequest.disabled = true;
        return;
      }

      // 2. The file is valid — we format it and truncate the name to fit the cell width (110px)
      const maxChars = 12;
      let displayName = file.name;
      if (displayName.length > maxChars) {
        // Cut off the beginning and the end, joining the remaining parts with an ellipsis (for example: "track_sm...mp3")
        displayName = displayName.substring(0, 5) + "..." + displayName.substring(displayName.length - 4);
      }

      // 3. Display the filename on the button
      uploadText.innerText = displayName.toUpperCase();
      uploadText.style.color = "#205B5C";
      icon.innerText = "✓"; // Replacing the arrow with a checkmark of success
      icon.style.color = "#205B5C";

      // 4. Click the "Request" button on the import panel.
      if (btnRequest) {
        btnRequest.disabled = false;
        btnRequest.style.cursor = "pointer";
      }

      // We save the file to the global browser window.
      // The cyclical partitioning function will remove it from here when "Request" is pressed.
      window.lwsSelectedAudioFile = file;
    };

    // Handler for cases where the file is corrupt or not an audio file
    audioVerify.onerror = () => {
      uploadText.innerText = "BAD AUDIO";
      uploadText.style.color = "#ff3333";
      if (btnRequest) btnRequest.disabled = true;
      URL.revokeObjectURL(audioUrl);
    };
  });

  // --- ADDING DRAG & DROP SUPPORT FOR THE UPLOAD AREA ---
  window.addEventListener("dragover", e => e.preventDefault(), false);
  window.addEventListener("drop", e => e.preventDefault(), false);

  // 1. We prevent the browser from opening the file when we simply move the mouse over the area.
  uploadZone.addEventListener("dragover", function(e) {
    e.preventDefault(); // Overrides Chrome's default behavior
    e.stopPropagation();
    uploadZone.style.backgroundColor = "#B5B5B5"; // We make the area visually darker, indicating that a file can be dropped there.
  });

  // 2. Restore the original color if the user changes their mind and moves the mouse away from the file.
  uploadZone.addEventListener("dragleave", function(e) {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.style.backgroundColor = "#C3C3C3";
  });

  // 3. We capture the moment when the user releases the mouse and drops a file into a cell.
  uploadZone.addEventListener("drop", function(e) {
    e.preventDefault(); // Prevents files from opening in a new Chrome tab
    e.stopPropagation();
    uploadZone.style.backgroundColor = "#C3C3C3";

    // Retrieving files from a drag-and-drop event (DataTransfer)
    const dt = e.dataTransfer;
    const files = dt.files;

    if (files.length > 0) {
      const file = files[0]; // Take the first dragged-and-dropped file

      // We verify that it is indeed an audio file, and not an image or an archive.
      if (!file.type.startsWith("audio/")) {
        uploadText.innerText = "NOT AUDIO!";
        uploadText.style.color = "#ff3333";
        return;
      }

      // SEND THE FILE TO THE EXISTING VALIDATION LOGIC
      // We create an artificial event that simulates a choice via a conduit,
      // to ensure your elegant listener—which includes a 20-minute check and name shortening—works as intended:

      const mockEvent = {
        target: {
          files: [file]
        }
      };

      triggerFileValidation(file);
    }
  });

  // An auxiliary, isolated validation function (the code you wrote for the click)
  function triggerFileValidation(file) {
    const btnRequest = document.getElementById("btn_request_audioConvert");
    const audioUrl = URL.createObjectURL(file);
    const audioVerify = new Audio(audioUrl);

    uploadText.innerText = "CHECKING...";
    uploadText.style.color = "#ff9900";

    audioVerify.onloadedmetadata = () => {
      URL.revokeObjectURL(audioUrl);

      if (audioVerify.duration > 20 * 60) {
        uploadText.innerText = "ERR: OVER 20 MIN";
        uploadText.style.color = "#ff3333";
        if (btnRequest) btnRequest.disabled = true;
        return;
      }

      const maxChars = 12;
      let displayName = file.name;
      if (displayName.length > maxChars) {
        displayName = displayName.substring(0, 5) + "..." + displayName.substring(displayName.length - 4);
      }

      uploadText.innerText = displayName.toUpperCase();
      uploadText.style.color = "#205B5C";
      icon.innerText = "✓";
      icon.style.color = "#205B5C";

      uploadZone.style.pointerEvents = "none";

      if (btnRequest) {
        btnRequest.disabled = false;
        btnRequest.style.cursor = "pointer";
      }

      window.lwsSelectedAudioFile = file; // Saving to global memory for partitioning
    };

    audioVerify.onerror = () => {
      uploadText.innerText = "BAD AUDIO";
      uploadText.style.color = "#ff3333";
      if (btnRequest) btnRequest.disabled = true;
      URL.revokeObjectURL(audioUrl);
    };
  }

  //---------------------------------------------
  let in1 = document.createElement("input");
  in1.setAttribute("style", "margin:0;padding:0;");
  in1.setAttribute("name", "targetTrack");
  in1.setAttribute("value", "Vocals");
  in1.setAttribute("type", "checkbox");
  in1.setAttribute("onclick", "changeParamsMidiTd(value)");
  in1.checked = false;
  in1.id = "targetTrack1";

  let lbl1 = document.createElement("label");
  lbl1.setAttribute("style", "margin-left:5px;");
  lbl1.setAttribute("for", "targetTrack1");
  lbl1.innerHTML = "Vocals";

  let div1 = document.createElement("div");
  div1.setAttribute("style", "height: 20px;");
  div1.appendChild(in1);
  div1.appendChild(lbl1);
  td1.appendChild(div1);

  //---------------------------------------------
  let in2 = document.createElement("input");
  in2.setAttribute("style", "margin:0;padding:0;");
  in2.setAttribute("name", "targetTrack");
  in2.setAttribute("value", "Bass");
  in2.setAttribute("type", "checkbox");
  in2.setAttribute("onclick", "changeParamsMidiTd(value)");
  in2.checked = false;
  in2.id = "targetTrack2";

  let lbl2 = document.createElement("label");
  lbl2.setAttribute("style", "margin-left:5px;");
  lbl2.setAttribute("for", "targetTrack2");
  lbl2.innerHTML = "Bass";

  let div2 = document.createElement("div");
  div2.setAttribute("style", "height: 20px;");
  div2.appendChild(in2);
  div2.appendChild(lbl2);
  td1.appendChild(div2);

  //---------------------------------------------
  let in3 = document.createElement("input");
  in3.setAttribute("style", "margin:0;padding:0;");
  in3.setAttribute("name", "targetTrack");
  in3.setAttribute("value", "Keyboards");
  in3.setAttribute("type", "checkbox");
  in3.setAttribute("onclick", "changeParamsMidiTd(value)");
  in3.checked = false;
  in3.id = "targetTrack3";

  let lbl3 = document.createElement("label");
  lbl3.setAttribute("style", "margin-left:5px;");
  lbl3.setAttribute("for", "targetTrack3");
  lbl3.innerHTML = "Keyboards";

  let div3 = document.createElement("div");
  div3.setAttribute("style", "height: 20px;");
  div3.appendChild(in3);
  div3.appendChild(lbl3);
  td1.appendChild(div3);

  //---------------------------------------------
  let in4 = document.createElement("input");
  in4.setAttribute("style", "margin:0;padding:0;");
  in4.setAttribute("name", "targetTrack");
  in4.setAttribute("value", "Drums");
  in4.setAttribute("type", "checkbox");
  in4.setAttribute("onclick", "changeParamsMidiTd(value)");
  in4.checked = false;
  in4.id = "targetTrack4";

  let lbl4 = document.createElement("label");
  lbl4.setAttribute("style", "margin-left:5px;");
  lbl4.setAttribute("for", "targetTrack4");
  lbl4.innerHTML = "Drums";

  let div4 = document.createElement("div");
  div4.setAttribute("style", "height: 20px;");
  div4.appendChild(in4);
  div4.appendChild(lbl4);
  td1.appendChild(div4);

  tr2.appendChild(td1);

  //----------------------------------------------
  let in5 = document.createElement("input");
  in5.setAttribute("style", "margin:0;padding:0;");
  in5.setAttribute("name", "inferenceMode");
  in5.setAttribute("type", "radio");
  in5.setAttribute("value", "Monophonic");
  in5.setAttribute("onclick", "changeParamsMidiTd(value)");
  in5.checked = true;
  in5.id = "inferenceMode1";

  let lbl5 = document.createElement("label");
  lbl5.setAttribute("style", "margin-left:5px;");
  lbl5.setAttribute("for", "inferenceMode1");
  lbl5.innerHTML = "Monophonic";

  let div5 = document.createElement("div");
  div5.setAttribute("style", "height: 20px;");
  div5.appendChild(in5);
  div5.appendChild(lbl5);
  td2.appendChild(div5);

  //----------------------------------------------
  let in6 = document.createElement("input");
  in6.setAttribute("style", "margin:0;padding:0;");
  in6.setAttribute("name", "inferenceMode");
  in6.setAttribute("type", "radio");
  in6.setAttribute("value", "Polyphonic");
  in6.setAttribute("onclick", "changeParamsMidiTd(value)");
  in6.checked = false;
  in6.id = "inferenceMode2";

  let lbl6 = document.createElement("label");
  lbl6.setAttribute("style", "margin-left:5px;");
  lbl6.setAttribute("for", "inferenceMode2");
  lbl6.innerHTML = "Polyphonic";

  let div6 = document.createElement("div");
  div6.setAttribute("style", "height: 20px;");
  div6.appendChild(in6);
  div6.appendChild(lbl6);
  td2.appendChild(div6);

  tr2.appendChild(td2);

  //----------------------------------------------
  let in7 = document.createElement("input");
  in7.setAttribute("style", "margin:0;padding:0;");
  in7.setAttribute("name", "separationEngine");
  in7.setAttribute("type", "radio");
  in7.setAttribute("value", "Fast");
  in7.setAttribute("onclick", "changeParamsMidiTd(value)");
  in7.checked = true;
  in7.id = "separationEngine1";

  let lbl7 = document.createElement("label");
  lbl7.setAttribute("style", "margin-left:5px;");
  lbl7.setAttribute("for", "separationEngine1");
  lbl7.innerHTML = "Fast (Draft)";

  let div7 = document.createElement("div");
  div7.setAttribute("style", "height: 20px;");
  div7.appendChild(in7);
  div7.appendChild(lbl7);
  td3.appendChild(div7);

  //----------------------------------------------
  let in8 = document.createElement("input");
  in8.setAttribute("style", "margin:0;padding:0;");
  in8.setAttribute("name", "separationEngine");
  in8.setAttribute("type", "radio");
  in8.setAttribute("value", "HQ");
  in8.setAttribute("onclick", "changeParamsMidiTd(value)");
  in8.checked = false;
  in8.id = "separationEngine2";

  let lbl8 = document.createElement("label");
  lbl8.setAttribute("style", "margin-left:5px;");
  lbl8.setAttribute("for", "separationEngine2");
  lbl8.innerHTML = "HQ (High Quality)";

  let div8 = document.createElement("div");
  div8.setAttribute("style", "height: 20px;");
  div8.appendChild(in8);
  div8.appendChild(lbl8);
  td3.appendChild(div8);


  tr2.appendChild(td3);
  tr2.appendChild(td4);

  div.appendChild(tblImport);

  let tuningPanel = document.getElementById("lws-midi-tuning-panel");
  if(!tuningPanel) createMidiTuningPanel();
}

/**
 * Builds the interactive 6-slider MIDI transcription tuning panel (Onset Attack, Sustain Tail,
 * Min Length, Velocity Gate, Low Cut, High Cut) and genre preset radio controls.
 *
 * @since 1.1.2
 * @return {void}
 */
function createMidiTuningPanel() {
  const parent = document.getElementById('messagesImportAudio');
  if (!parent) return;

  parent.innerHTML = '';

  const panel = document.createElement('div');
  panel.id = 'lws-midi-tuning-panel';
  panel.style.width = '260px';
  panel.style.height = '150px';
  panel.style.display = 'grid';
  panel.style.gridTemplateColumns = '1fr 1fr';
  panel.style.gap = '2px 12px';
  panel.style.fontFamily = 'sans-serif';
  panel.style.fontSize = '10px';
  panel.style.boxSizing = 'border-box';
  panel.style.padding = '4px 6px';
  panel.style.overflow = 'hidden';
  panel.style.lineHeight = '1.1';
  panel.style.userSelect = 'none';

  // ADDING A GROUP HEADING
  const mainTitle = document.createElement('div');
  mainTitle.innerText = 'MIDI ADVANCED TUNING';
  mainTitle.style.cssText = 'grid-column: 1 / span 2; text-align: center; font-weight: bold; color: #777; letter-spacing: 1px; font-size: 10px; margin-top: 2px;';
  panel.appendChild(mainTitle);

  const slidersConfig = [
    { id: 'lws-onset', name: 'Onset Attack', min: 0.1,  max: 0.9,   step: 0.05, val: 0.5,   unit: '' },
    { id: 'lws-frame', name: 'Sustain Tail', min: 0.1,  max: 0.6,   step: 0.05, val: 0.3,   unit: '' },
    { id: 'lws-len',   name: 'Min Length',  min: 20,   max: 300,   step: 10,   val: 60,    unit: ' ms' },
    { id: 'lws-gate',  name: 'Velocity Gate',min: 0.0,  max: 0.5,   step: 0.05, val: 0.0,   unit: '' },
    { id: 'lws-lcut',  name: 'Low Cut',     min: 20,   max: 300,   step: 10,   val: 30,    unit: ' Hz' },
    { id: 'lws-hcut',  name: 'High Cut',    min: 1000, max: 15000, step: 500,  val: 11000, unit: ' kHz' }
  ];

  slidersConfig.forEach(cfg => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.flexDirection = 'column';
    row.style.justifyContent = 'center';
    row.style.height = '22px';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.color = '#777';

    const title = document.createElement('span');
    title.setAttribute("style", "color:black;display:flex;space-between:space-between;font-size:12px");
    title.innerText = cfg.name;

    const label = document.createElement('b');
    const shortId = cfg.id.replace('lws-', '');
    label.id = 'lbl-' + shortId;
    label.setAttribute("style", "color:blue;font-size:12px");

    if (cfg.unit === ' kHz') {
      label.innerText = (cfg.val / 1000).toFixed(1) + cfg.unit;
    } else {
      label.innerText = (cfg.step % 1 !== 0 ? cfg.val.toFixed(2) : cfg.val) + cfg.unit;
    }

    header.appendChild(title);
    header.appendChild(label);

    const input = document.createElement('input');
    input.type = 'range';
    input.id = cfg.id;
    input.min = cfg.min;
    input.max = cfg.max;
    input.step = cfg.step;
    input.value = cfg.val;
    input.className = 'slider_mod';

    input.addEventListener('input', function() {
      const v = parseFloat(this.value);
      if (cfg.unit === ' kHz') {
        label.innerText = (v / 1000).toFixed(1) + cfg.unit;
      } else if (cfg.step % 1 !== 0) {
        label.innerText = v.toFixed(2) + cfg.unit;
      } else {
        label.innerText = this.value + cfg.unit;
      }
    });

    row.appendChild(header);
    row.appendChild(input);
    panel.appendChild(row);
  });

  let presets = document.createElement("span");
  presets.setAttribute("style", "grid-column: 1 / span 2;font-size:11px;width 100%;background-color:transparent; color:black;text-align: center;");
  presets.innerHTML = "presets";
  panel.appendChild(presets);

  // CREATE A CONTAINER FOR RADIO BUTTONS
  const presetsRow = document.createElement('div');
  presetsRow.style.cssText = 'grid-column: 1 / span 2; display: flex; justify-content: space-between; align-items: center; font-size: 12px; border-top: 1px solid #eee;';
  panel.appendChild(presetsRow);
  // Data for button configuration
  const presetsData = [
    { id: 'p-classic', val: 'classic', text: 'Classic', chk: true },
    { id: 'p-rock',    val: 'rock',    text: 'Rock',    chk: false },
    { id: 'p-pop',     val: 'pop',     text: 'Pop',     chk: false },
    { id: 'p-folk',    val: 'folk',    text: 'Folk',    chk: false }
  ];

  // We use a loop to create each radio button along with its text.
  presetsData.forEach(p => {
    const label = document.createElement('label');
    label.style.cssText = 'display: flex; align-items: center; gap: 2px; cursor: pointer; color: #444; font-weight: bold;font-size:12px;';

    const r = document.createElement('input');
    r.type = 'radio';
    r.name = 'lws_preset';
    r.value = p.val;
    r.id = p.id;
    r.checked = p.chk;
    r.style.cssText = 'margin: 0; padding: 0; cursor: pointer; width: 10px; height: 10px;font-size:12px;';

    const txt = document.createElement('span');
    txt.innerText = p.text;

    label.appendChild(r);
    label.appendChild(txt);
    presetsRow.appendChild(label);
  });
  // 1. A map of preset values, adapted for slider ranges
  const lwsPresetsConfig = {
    classic: { onset: 0.50, frame: 0.30, len: 60,  gate: 0.00, lcut: 30,  hcut: 4000 },
    rock:    { onset: 0.60, frame: 0.35, len: 80,  gate: 0.10, lcut: 70,  hcut: 3500 },
    pop:     { onset: 0.35, frame: 0.20, len: 20,  gate: 0.05, lcut: 40,  hcut: 6000 },
    folk:    { onset: 0.40, frame: 0.45, len: 60,  gate: 0.00, lcut: 60,  hcut: 5000 }
  };

  // 2. Listening for radio button toggles
  presetsRow.addEventListener('change', function(e) {
    if (e.target.name !== 'lws_preset') return;

    const preset = lwsPresetsConfig[e.target.value];
    if (!preset) return;

    // An array of mappings between preset keys, slider IDs, and their configurations
    const links = [
      { key: 'onset', id: 'lws-onset', short: 'onset', hz: false },
      { key: 'frame', id: 'lws-frame', short: 'frame', hz: false },
      { key: 'len',   id: 'lws-len',   short: 'len',   hz: ' ms' },
      { key: 'gate',  id: 'lws-gate',  short: 'gate',  hz: false },
      { key: 'lcut',  id: 'lws-lcut',  short: 'lcut',  hz: ' Hz' },
      { key: 'hcut',  id: 'lws-hcut',  short: 'hcut',  hz: ' kHz' }
    ];

    links.forEach(link => {
      const input = document.getElementById(link.id);
      const label = document.getElementById('lbl-' + link.short);
      if (!input || !label) return;

      const val = preset[link.key];
      input.value = val; // Move the slider thumb

      // We update the text-based number alongside it, while maintaining the plugin's logic.
      if (link.hz === ' kHz') {
        label.innerText = (val / 1000).toFixed(1) + link.hz;
      } else if (link.hz) {
        label.innerText = val + link.hz;
      } else if (link.id === 'lws-onset' || link.id === 'lws-frame' || link.id === 'lws-gate') {
        label.innerText = val.toFixed(2);
      } else {
        label.innerText = val;
      }

      // Programmatic event invocation to update the plugin's global variables
      input.dispatchEvent(new Event('input'));
    });
  });

  parent.appendChild(panel);
}

/**
 * Appends a color-coded status message to the audio import log container.
 *
 * @since 1.1.2
 *
 * @param {string} text            Message text or HTML string to display.
 * @param {string} [type='info']   Visual severity type ('info', 'success', or 'error').
 * @return {void}
 */
function logImportMessage(text, type = 'info') {
  let msgCell = document.getElementById("messagesImportAudio");
  let msg = document.createElement('p');

  msg.setAttribute("style", "font-size:14px;width:250px;margin:0;");
  msg.innerHTML = text;

  if (type === 'error') {
    msg.style.color = "#ff3333"; // Red for errors
  } else if (type === 'success') {
    msg.style.color = "#205B5C"; // Dark turquoise for success
  } else {
    msg.style.color = "#828463"; // Default gray-olive color for info statuses
  }

  msgCell.appendChild(msg);
}

/**
 * Runs local Basic Pitch neural network evaluation on a 22,050 Hz mono Float32Array
 * and updates the transcription progress bar.
 *
 * @since 1.1.2
 * @async
 * @param {Float32Array} audioData   Mono audio samples at 22,050 Hz.
 * @param {Object}       bpInstance  Initialized BasicPitch engine instance.
 * @param {HTMLElement}  progressBar HTML progress element to update.
 * @return {Promise<{frames: Array, onsets: Array, contours: Array}>} Raw inference matrices.
 */
async function runLocalBasicPitchInference(audioData, bpInstance, progressBar) {
  const frames   = [];
  const onsets   = [];
  const contours = [];

  console.log("Length of the sample array passed to the AI:", audioData.length);
  // We check that the array contains at least some audio data (i.e., not all zeros).
  const hasAudioContent = audioData.some(sample => sample !== 0);
  console.log("The audio data contains sound:", hasAudioContent);

  await bpInstance.evaluateModel(
    audioData,
    (framesTmp, onsetsTmp, contoursTmp) => {
      frames.push(...framesTmp);
      onsets.push(...onsetsTmp);
      contours.push(...contoursTmp);
    },
    (pct) => {
      const currentPct = Math.round(pct * 100);
      if (progressBar) {
        progressBar.value = currentPct;

        let fullText = `AI: Transcribing: ${currentPct}%`;
        document.getElementById('percentAudio').textContent = fullText;
        document.getElementById('percentAudio-filled').textContent = fullText;

        // Move the boundary for the letter color change along with the bar
        const wrapper = document.querySelector('.progress-wrapperAudio');
        wrapper.style.setProperty('--p', `${currentPct}%`);
      }
    }
  );

  console.log("Final assembled matrices before toMidi:", { framesLength: frames.length, onsetsLength: onsets.length });
  return { frames, onsets, contours };
}

/**
 * Filters overlapping polyphonic notes so only the highest-velocity note plays at any given time.
 *
 * @since 1.1.2
 *
 * @param {Array<Object>} notes Array of detected note objects with start_time, duration, and velocity.
 * @return {Array<Object>} Monophonic filtered note array.
 */
function filterMonophonicNotes(notes) {
  // We sort the notes by the time they appear
  notes.sort((a, b) => a.start_time - b.start_time);

  const filtered = [];
  let lastNote = null;

  for (const currentNote of notes) {
    if (!lastNote) {
      filtered.push(currentNote);
      lastNote = currentNote;
      continue;
    }

    const lastEventEnd = lastNote.start_time + lastNote.duration;

    // If notes overlap in time
    if (currentNote.start_time < lastEventEnd) {
      // We keep the one with the higher dynamic volume (velocity).
      if (currentNote.velocity > lastNote.velocity) {
        // We replace the previous note with the current, stronger one.
        filtered[filtered.length - 1] = currentNote;
        lastNote = currentNote;
      }
    } else {
      filtered.push(currentNote);
      lastNote = currentNote;
    }
  }
  return filtered;
}

/**
 * Renders the MIDI-to-Audio Export configuration table (Format, Mode, Codec, Frequency,
 * Resolution, Bitrate) inside the sequencer panel.
 *
 * @since 1.1.0
 * @return {void}
 */
function exportMid(){
  let div  = document.getElementById("stave");

  let masterAPIkey = localStorage.getItem("masterAPIkey");
  if("" == masterAPIkey){
    let msg = document.createElement("label");
    msg.setAttribute("style","display:flex;width:100%;font-size:22px;font-weight: bold;background-color: #E3E3E3;color:red;justify-content: center;align-items: center;");
    msg.innerHTML = "Click the Setting button and save the resulting 'Master API key'";
    div.className = "staveError";

    div.appendChild(msg);

    return;
  }

  let tblExport = document.createElement("table");
  tblExport.id  = "tbl_export";

  let tr1 = document.createElement("tr");
  tblExport.appendChild(tr1);

  let th1 = document.createElement("th");
  th1.setAttribute("style","padding:0;");
  th1.innerHTML = "Format";
  tr1.appendChild(th1);

  let th2 = document.createElement("th");
  th2.setAttribute("style","padding:0;");
  th2.innerHTML = "Mode";
  tr1.appendChild(th2);

  let th3 = document.createElement("th");
  th3.setAttribute("style","padding:0;");
  th3.innerHTML = "Codec";
  tr1.appendChild(th3);

  let th4 = document.createElement("th");
  th4.setAttribute("style","padding:0;");
  th4.innerHTML = "Frequency";
  tr1.appendChild(th4);

  let th5 = document.createElement("th");
  th5.setAttribute("style","padding:0;");
  th5.innerHTML = "Resolution";
  tr1.appendChild(th5);

  let th6 = document.createElement("th");
  th6.setAttribute("style","padding:0;");
  th6.innerHTML = "Bitrate";
  tr1.appendChild(th6);

  let th7 = document.createElement("th");
  th7.setAttribute("style","padding:0;display: flex;");
  th7.innerHTML = "<button class='btn_sequencer_export' id='btn_request_midiConvert' onclick='midiConvert();'>Request</button>";
  tr1.appendChild(th7);

  let imgLogoExport = new Image(140, 20);
  imgLogoExport.src = online_convert.src;
  imgLogoExport.setAttribute("style","cursor:pointer;");

  imgLogoExport.onclick = () => {
    window.open("https://audio.online-convert.com/", "_blank");
  };
  th7.appendChild(imgLogoExport);

  let tr2 = document.createElement("tr");
  tblExport.appendChild(tr2);

  let td1 = document.createElement("td");
  td1.setAttribute("style","padding:5px;width:70px;");
  td1.id = "format";
  //---------------------------------------------
  let in1 = document.createElement("input");
  in1.setAttribute("name", "formatAudio");
  in1.setAttribute("type", "radio");
  in1.setAttribute("value", "mp3");
  in1.setAttribute("onclick", "changeParamsAudioTd(value)");
  in1.checked = true;
  in1.id = "convert1";

  let lbl1 = document.createElement("label");
  lbl1.setAttribute("style", "margin-left:5px;");
  lbl1.setAttribute("for", "convert1");
  lbl1.innerHTML = "MP3";

  let div1 = document.createElement("div");
  div1.setAttribute("style", "height: 20px;");
  div1.appendChild(in1);
  div1.appendChild(lbl1);
  td1.appendChild(div1);
  //---------------------------------------------
  let in2 = document.createElement("input");
  in2.setAttribute("name", "formatAudio");
  in2.setAttribute("type", "radio");
  in2.setAttribute("value", "wav");
  in2.setAttribute("onclick", "changeParamsAudioTd(value)");
  in2.id = "convert2";

  let lbl2 = document.createElement("label");
  lbl2.setAttribute("style", "margin-left:5px;");
  lbl2.setAttribute("for", "convert2");
  lbl2.innerHTML = "WAV";

  let div2 = document.createElement("div");
  div2.setAttribute("style", "height: 20px;");
  div2.appendChild(in2);
  div2.appendChild(lbl2);
  td1.appendChild(div2);
  //---------------------------------------------
  let in3 = document.createElement("input");
  in3.setAttribute("name", "formatAudio");
  in3.setAttribute("type", "radio");
  in3.setAttribute("value", "wma");
  in3.setAttribute("onclick", "changeParamsAudioTd(value)");
  in3.id = "convert3";

  let lbl3 = document.createElement("label");
  lbl3.setAttribute("style", "margin-left:5px;");
  lbl3.setAttribute("for", "convert3");
  lbl3.innerHTML = "WMA";

  let div3 = document.createElement("div");
  div3.setAttribute("style", "height: 20px;");
  div3.appendChild(in3);
  div3.appendChild(lbl3);
  td1.appendChild(div3);
  //---------------------------------------------
  let in4 = document.createElement("input");
  in4.setAttribute("name", "formatAudio");
  in4.setAttribute("type", "radio");
  in4.setAttribute("value", "m4a");
  in4.setAttribute("onclick", "changeParamsAudioTd(value)");
  in4.id = "convert4";

  let lbl4 = document.createElement("label");
  lbl4.setAttribute("style", "margin-left:5px;");
  lbl4.setAttribute("for", "convert4");
  lbl4.innerHTML = "M4A";

  let div4 = document.createElement("div");
  div4.setAttribute("style", "height: 20px;");
  div4.appendChild(in4);
  div4.appendChild(lbl4);
  td1.appendChild(div4);
  //---------------------------------------------
  let in5 = document.createElement("input");
  in5.setAttribute("name", "formatAudio");
  in5.setAttribute("type", "radio");
  in5.setAttribute("value", "aac");
  in5.setAttribute("onclick", "changeParamsAudioTd(value)");
  in5.id = "convert5";

  let lbl5 = document.createElement("label");
  lbl5.setAttribute("style", "margin-left:5px;");
  lbl5.setAttribute("for", "convert5");
  lbl5.innerHTML = "AAC";

  let div5 = document.createElement("div");
  div5.setAttribute("style", "height: 20px;");
  div5.appendChild(in5);
  div5.appendChild(lbl5);
  td1.appendChild(div5);
  //---------------------------------------------
  let in6 = document.createElement("input");
  in6.setAttribute("name", "formatAudio");
  in6.setAttribute("type", "radio");
  in6.setAttribute("value", "flac");
  in6.setAttribute("onclick", "changeParamsAudioTd(value)");
  in6.id = "convert6";

  let lbl6 = document.createElement("label");
  lbl6.setAttribute("style", "margin-left:5px;");
  lbl6.setAttribute("for", "convert6");
  lbl6.innerHTML = "FLAC";

  let div6 = document.createElement("div");
  div6.setAttribute("style", "height: 20px;");
  div6.appendChild(in6);
  div6.appendChild(lbl6);
  td1.appendChild(div6);
  //=============================================

  tr2.appendChild(td1);

  let td2 = document.createElement("td");
  td2.setAttribute("style","padding:5px;width:80px;");
  td2.id = "mode";
  tr2.appendChild(td2);

  let in21 = document.createElement("input");
  in21.setAttribute("name", "modeAudio");
  in21.setAttribute("type", "radio");
  in21.setAttribute("value", "mono");
  in21.checked = true;
  in21.id = "mode1";

  let lbl21 = document.createElement("label");
  lbl21.setAttribute("style", "margin-left:5px;");
  lbl21.setAttribute("for", "mode1");
  lbl21.innerHTML = "mono";

  let div21 = document.createElement("div");
  div21.setAttribute("style", "height: 20px;");
  div21.appendChild(in21);
  div21.appendChild(lbl21);
  td2.appendChild(div21);
  //--------------------------------------------
  let in22 = document.createElement("input");
  in22.setAttribute("name", "modeAudio");
  in22.setAttribute("type", "radio");
  in22.setAttribute("value", "stereo");
  in22.id = "mode2";

  let lbl22 = document.createElement("label");
  lbl22.setAttribute("style", "margin-left:5px;");
  lbl22.setAttribute("for", "mode2");
  lbl22.innerHTML = "stereo";

  let div22 = document.createElement("div");
  div22.setAttribute("style", "height: 20px;");
  div22.appendChild(in22);
  div22.appendChild(lbl22);
  td2.appendChild(div22);
  //===============================================
  let td3 = document.createElement("td");
  td3.setAttribute("style","padding:5px;width:80px;");
  td3.id = "codecs";
  tr2.appendChild(td3);

  let in31 = document.createElement("input");
  in31.setAttribute("name", "codecAudio");
  in31.setAttribute("type", "radio");
  in31.setAttribute("value", "");
  in31.checked = true;
  in31.id = "codec1";

  let lbl31 = document.createElement("label");
  lbl31.setAttribute("style", "margin-left:5px;");
  lbl31.setAttribute("for", "codec1");
  lbl31.id = "lbl_codec1";
  lbl31.innerHTML = "";

  let div31 = document.createElement("div");
  div31.setAttribute("style", "height: 20px;");
  div31.appendChild(in31);
  div31.appendChild(lbl31);
  td3.appendChild(div31);
  //--------------------------------------------
  let in32 = document.createElement("input");
  in32.setAttribute("name", "codecAudio");
  in32.setAttribute("type", "radio");
  in32.setAttribute("value", "");
  in32.id = "codec2";

  let lbl32 = document.createElement("label");
  lbl32.setAttribute("style", "margin-left:5px;");
  lbl32.setAttribute("for", "codec2");
  lbl32.id = "lbl_codec2";
  lbl32.innerHTML = "";

  let div32 = document.createElement("div");
  div32.setAttribute("style", "height: 20px;");
  div32.appendChild(in32);
  div32.appendChild(lbl32);
  td3.appendChild(div32);
  //--------------------------------------------
  let in33 = document.createElement("input");
  in33.setAttribute("name", "codecAudio");
  in33.setAttribute("type", "radio");
  in33.setAttribute("value", "");
  in33.id = "codec3";

  let lbl33 = document.createElement("label");
  lbl33.setAttribute("style", "margin-left:5px;");
  lbl33.setAttribute("for", "codec3");
  lbl33.id = "lbl_codec3";
  lbl33.innerHTML = "";

  let div33 = document.createElement("div");
  div33.setAttribute("style", "height: 20px;");
  div33.appendChild(in33);
  div33.appendChild(lbl33);
  td3.appendChild(div33);
  //============================================
  let td4 = document.createElement("td");
  td4.setAttribute("style","padding:5px;width:105px;");
  td4.id = "frequency";
  tr2.appendChild(td4);

  let in41 = document.createElement("input");
  in41.setAttribute("name", "frequencyAudio");
  in41.setAttribute("type", "radio");
  in41.setAttribute("value", 8000);
  in41.checked = true;
  in41.id = "frequency1";

  let lbl41 = document.createElement("label");
  lbl41.setAttribute("style", "margin-left:5px;");
  lbl41.setAttribute("for", "frequency1");
  lbl41.innerHTML = "8000 Hz";

  let div41 = document.createElement("div");
  div41.setAttribute("style", "height: 20px;");
  div41.appendChild(in41);
  div41.appendChild(lbl41);
  td4.appendChild(div41);
  //--------------------------------------------
  let in42 = document.createElement("input");
  in42.setAttribute("name", "frequencyAudio");
  in42.setAttribute("type", "radio");
  in42.setAttribute("value", 16000);
  in42.id = "frequency2";

  let lbl42 = document.createElement("label");
  lbl42.setAttribute("style", "margin-left:5px;");
  lbl42.setAttribute("for", "frequency2");
  lbl42.innerHTML = "16000 Hz";

  let div42 = document.createElement("div");
  div42.setAttribute("style", "height: 20px;");
  div42.appendChild(in42);
  div42.appendChild(lbl42);
  td4.appendChild(div42);
  //--------------------------------------------
  let in43 = document.createElement("input");
  in43.setAttribute("name", "frequencyAudio");
  in43.setAttribute("type", "radio");
  in43.setAttribute("value", 22050);
  in43.id = "frequency3";

  let lbl43 = document.createElement("label");
  lbl43.setAttribute("style", "margin-left:5px;");
  lbl43.setAttribute("for", "frequency3");
  lbl43.innerHTML = "22050 Hz";

  let div43 = document.createElement("div");
  div43.setAttribute("style", "height: 20px;");
  div43.appendChild(in43);
  div43.appendChild(lbl43);
  td4.appendChild(div43);
  //--------------------------------------------
  let in44 = document.createElement("input");
  in44.setAttribute("name", "frequencyAudio");
  in44.setAttribute("type", "radio");
  in44.setAttribute("value", 24000);
  in44.id = "frequency4";

  let lbl44 = document.createElement("label");
  lbl44.setAttribute("style", "margin-left:5px;");
  lbl44.setAttribute("for", "frequency4");
  lbl44.innerHTML = "24000 Hz";

  let div44 = document.createElement("div");
  div44.setAttribute("style", "height: 20px;");
  div44.appendChild(in44);
  div44.appendChild(lbl44);
  td4.appendChild(div44);
  //--------------------------------------------
  let in45 = document.createElement("input");
  in45.setAttribute("name", "frequencyAudio");
  in45.setAttribute("type", "radio");
  in45.setAttribute("value", 32000);
  in45.id = "frequency5";

  let lbl45 = document.createElement("label");
  lbl45.setAttribute("style", "margin-left:5px;");
  lbl45.setAttribute("for", "frequency5");
  lbl45.innerHTML = "32000 Hz";

  let div45 = document.createElement("div");
  div45.setAttribute("style", "height: 20px;");
  div45.appendChild(in45);
  div45.appendChild(lbl45);
  td4.appendChild(div45);
  //--------------------------------------------
  let in46 = document.createElement("input");
  in46.setAttribute("name", "frequencyAudio");
  in46.setAttribute("type", "radio");
  in46.setAttribute("value", 48000);
  in46.id = "frequency6";

  let lbl46 = document.createElement("label");
  lbl46.setAttribute("style", "margin-left:5px;");
  lbl46.setAttribute("for", "frequency6");
  lbl46.innerHTML = "48000 Hz";

  let div46 = document.createElement("div");
  div46.setAttribute("style", "height: 20px;");
  div46.appendChild(in46);
  div46.appendChild(lbl46);
  td4.appendChild(div46);
  //==============================================
  let td5 = document.createElement("td");
  td5.setAttribute("style","padding:5px;width:100px;");
  td5.id = "resolution";
  tr2.appendChild(td5);

  let in51 = document.createElement("input");
  in51.setAttribute("name", "resolutionAudio");
  in51.setAttribute("type", "radio");
  in51.setAttribute("value", "8");
  in51.checked = true;
  in51.id = "resolution1";

  let lbl51 = document.createElement("label");
  lbl51.setAttribute("style", "margin-left:5px;");
  lbl51.setAttribute("for", "resolution1");
  lbl51.id = "lbl_resolution1";
  lbl51.innerHTML = "8 Bit";

  let div51 = document.createElement("div");
  div51.setAttribute("style", "height: 20px;");
  div51.appendChild(in51);
  div51.appendChild(lbl51);
  td5.appendChild(div51);
  //--------------------------------------------
  let in52 = document.createElement("input");
  in52.setAttribute("name", "resolutionAudio");
  in52.setAttribute("type", "radio");
  in52.setAttribute("value", "16");
  in52.id = "resolution2";

  let lbl52 = document.createElement("label");
  lbl52.setAttribute("style", "margin-left:5px;");
  lbl52.setAttribute("for", "resolution2");
  lbl52.id = "lbl_resolution2";
  lbl52.innerHTML = "16 Bit";

  let div52 = document.createElement("div");
  div52.setAttribute("style", "height: 20px;");
  div52.appendChild(in52);
  div52.appendChild(lbl52);
  td5.appendChild(div52);
  //--------------------------------------------
  let in53 = document.createElement("input");
  in53.setAttribute("name", "resolutionAudio");
  in53.setAttribute("type", "radio");
  in53.setAttribute("value", "24");
  in53.id = "resolution3";

  let lbl53 = document.createElement("label");
  lbl53.setAttribute("style", "margin-left:5px;");
  lbl53.setAttribute("for", "resolution3");
  lbl53.id = "lbl_resolution3";
  lbl53.innerHTML = "24 Bit";

  let div53 = document.createElement("div");
  div53.setAttribute("style", "height: 20px;");
  div53.appendChild(in53);
  div53.appendChild(lbl53);
  td5.appendChild(div53);
  //--------------------------------------------
  let in54 = document.createElement("input");
  in54.setAttribute("name", "resolutionAudio");
  in54.setAttribute("type", "radio");
  in54.setAttribute("value", "32");
  in54.id = "resolution4";

  let lbl54 = document.createElement("label");
  lbl54.setAttribute("style", "margin-left:5px;");
  lbl54.setAttribute("for", "resolution4");
  lbl54.id = "lbl_resolution4";
  lbl54.innerHTML = "32 Bit";

  let div54 = document.createElement("div");
  div54.setAttribute("style", "height: 20px;");
  div54.appendChild(in54);
  div54.appendChild(lbl54);
  td5.appendChild(div54);
  //==============================================

  let td6 = document.createElement("td");
  td6.setAttribute("style","padding:5px;width:110px;");
  td6.id = "bitrates";
  tr2.appendChild(td6);

  let in61 = document.createElement("input");
  in61.setAttribute("name", "bitrateAudio");
  in61.setAttribute("type", "radio");
  in61.setAttribute("value", 24);
  in61.checked = true;
  in61.id = "bitrate1";

  let lbl61 = document.createElement("label");
  lbl61.setAttribute("style", "margin-left:5px;");
  lbl61.setAttribute("for", "bitrate1");
  lbl61.innerHTML = "24 kb/sec";

  let div61 = document.createElement("div");
  div61.setAttribute("style", "height: 20px;");
  div61.appendChild(in61);
  div61.appendChild(lbl61);
  td6.appendChild(div61);
  //--------------------------------------------
  let in62 = document.createElement("input");
  in62.setAttribute("name", "bitrateAudio");
  in62.setAttribute("type", "radio");
  in62.setAttribute("value", 48);
  in62.id = "bitrate2";

  let lbl62 = document.createElement("label");
  lbl62.setAttribute("style", "margin-left:5px;");
  lbl62.setAttribute("for", "bitrate2");
  lbl62.innerHTML = "48 kb/sec";

  let div62 = document.createElement("div");
  div62.setAttribute("style", "height: 20px;");
  div62.appendChild(in62);
  div62.appendChild(lbl62);
  td6.appendChild(div62);
  //--------------------------------------------
  let in63 = document.createElement("input");
  in63.setAttribute("name", "bitrateAudio");
  in63.setAttribute("type", "radio");
  in63.setAttribute("value", 96);
  in63.id = "bitrate3";

  let lbl63 = document.createElement("label");
  lbl63.setAttribute("style", "margin-left:5px;");
  lbl63.setAttribute("for", "bitrate3");
  lbl63.innerHTML = "96 kb/sec";

  let div63 = document.createElement("div");
  div63.setAttribute("style", "height: 20px;");
  div63.appendChild(in63);
  div63.appendChild(lbl63);
  td6.appendChild(div63);
  //--------------------------------------------
  let in64 = document.createElement("input");
  in64.setAttribute("name", "bitrateAudio");
  in64.setAttribute("type", "radio");
  in64.setAttribute("value", 128);
  in64.id = "bitrate4";

  let lbl64 = document.createElement("label");
  lbl64.setAttribute("style", "margin-left:5px;");
  lbl64.setAttribute("for", "bitrate4");
  lbl64.innerHTML = "128 kb/sec";

  let div64 = document.createElement("div");
  div64.setAttribute("style", "height: 20px;");
  div64.appendChild(in64);
  div64.appendChild(lbl64);
  td6.appendChild(div64);
  //--------------------------------------------
  let in65 = document.createElement("input");
  in65.setAttribute("name", "bitrateAudio");
  in65.setAttribute("type", "radio");
  in65.setAttribute("value", 192);
  in65.id = "bitrate5";

  let lbl65 = document.createElement("label");
  lbl65.setAttribute("style", "margin-left:5px;");
  lbl65.setAttribute("for", "bitrate5");
  lbl65.innerHTML = "192 kb/sec";

  let div65 = document.createElement("div");
  div65.setAttribute("style", "height: 20px;");
  div65.appendChild(in65);
  div65.appendChild(lbl65);
  td6.appendChild(div65);
  //--------------------------------------------
  let in66 = document.createElement("input");
  in66.setAttribute("name", "bitrateAudio");
  in66.setAttribute("type", "radio");
  in66.setAttribute("value", 256);
  in66.id = "bitrate6";

  let lbl66 = document.createElement("label");
  lbl66.setAttribute("style", "margin-left:5px;");
  lbl66.setAttribute("for", "bitrate6");
  lbl66.innerHTML = "256 kb/sec";

  let div66 = document.createElement("div");
  div66.setAttribute("style", "height: 20px;");
  div66.appendChild(in66);
  div66.appendChild(lbl66);
  td6.appendChild(div66);
  //=============================================
  let td7 = document.createElement("td");
  let div7 = document.createElement("div");
  div7.setAttribute("style", "display: block;max-height: 160px;height: 160px;overflow-y: auto;padding:2px;background: #E3E3E3;line-height: 1.3;");
  div7.id = "responseConvert";
  div7.innerHTML = ""
  td7.appendChild(div7);
  tr2.appendChild(td7);

  div.appendChild(tblExport);
  //Resetting to default state
  changeParamsAudioTd("mp3");
}

/**
 * Enables, disables, and populates available codecs, bit depths, and bitrates
 * based on the selected output audio format ('mp3', 'wav', 'wma', 'm4a', 'aac', or 'flac').
 *
 * @since 1.1.0
 *
 * @param {string} value Selected audio format identifier.
 * @return {void}
 */
function changeParamsAudioTd(value){
  let itemCodecs = document.getElementById("codecs");
  let itemResolution = document.getElementById("resolution");
  let itemBitrates = document.getElementById("bitrates");

  if("wav" == value || "flac" == value){
    itemResolution.style.opacity = "1.0";
    document.getElementById("resolution1").value = 8;
    document.getElementById("lbl_resolution1").innerHTML = "8 Bit";
    document.getElementById("resolution2").value = 16;
    document.getElementById("lbl_resolution2").innerHTML = "16 Bit";
    document.getElementById("resolution3").value = 24;
    document.getElementById("lbl_resolution3").innerHTML = "24 Bit";
    document.getElementById("resolution4").value = 32;
    document.getElementById("lbl_resolution4").innerHTML = "32 Bit";
  }else{
    itemResolution.style.opacity = "0.1";
    document.getElementById("resolution1").value = "";
    document.getElementById("lbl_resolution1").innerHTML = "";
    document.getElementById("resolution2").value = "";
    document.getElementById("lbl_resolution2").innerHTML = "";
    document.getElementById("resolution3").value = "";
    document.getElementById("lbl_resolution3").innerHTML = "";
    document.getElementById("resolution4").value = "";
    document.getElementById("lbl_resolution4").innerHTML = "";
  }
  if("wav" == value || "flac" == value){
    itemBitrates.style.opacity = "0.1";
  }else{
    itemBitrates.style.opacity = "1.0";
  }
  if("wma" == value || "m4a" == value){
    itemCodecs.style.opacity = "1.0";
  }else{
    itemCodecs.style.opacity = "0.1";
    document.getElementById("codec1").value = "";
    document.getElementById("lbl_codec1").innerHTML = "";
    document.getElementById("codec2").value = "";
    document.getElementById("lbl_codec2").innerHTML = "";
    document.getElementById("codec3").value = "";
    document.getElementById("lbl_codec3").innerHTML = "";
  }
  if("wma" == value){
    document.getElementById("codec1").value = "wma1";
    document.getElementById("lbl_codec1").innerHTML = "wma1";
    document.getElementById("codec2").value = "wma2";
    document.getElementById("lbl_codec2").innerHTML = "wma2";
    document.getElementById("codec3").value = "copy";
    document.getElementById("lbl_codec3").innerHTML = "copy";
  }
  if("m4a" == value){
    document.getElementById("codec1").value = "aac";
    document.getElementById("lbl_codec1").innerHTML = "aac";
    document.getElementById("codec2").value = "alac";
    document.getElementById("lbl_codec2").innerHTML = "alac";
    document.getElementById("codec3").value = "copy";
    document.getElementById("lbl_codec3").innerHTML = "copy";
  }
}

/**
 * Starts the live recording timer display and advances the piano roll playhead
 * synchronously with the active time signature and tempo BPM.
 *
 * @since 1.0.0
 * @return {void}
 */
function timerRecord(){
  let stave = document.getElementById("stave");
  let container = document.createElement("div");
  let timerRec = document.createElement("label");
  let timerTick = document.createElement("label");
  let timerMeasure = document.createElement("label");
  let timerSignature = document.createElement("label");

  container.setAttribute("style", "display:flex;justify-content:space-around;font-size:20px;width:600px;");

  timerRec.id = "timerRec";
  timerRec.setAttribute("style", "display:block;");
  timerRec.innerHTML = "time: 00:00";

  timerTick.id = "timerTick";
  timerTick.setAttribute("style", "display:block;");
  timerTick.innerHTML = "tick: 000";

  timerMeasure.id = "timerMeasure";
  timerMeasure.setAttribute("style", "display:block;");
  timerMeasure.innerHTML = "measure: 00";

  timerSignature.id = "timerSignature";
  timerSignature.setAttribute("style", "display:block;");
  timerSignature.innerHTML = "timeSignature: 0/0";

  container.appendChild(timerRec);
  container.appendChild(timerTick);
  container.appendChild(timerMeasure);
  container.appendChild(timerSignature);

  stave.appendChild(container);

  let maxTick  = synth.getSongDurationTicks();
  let tempoBPM = synth.getTempoBPM();
  let ppqn = synth.getPPQN();

  let rec_cur_measure = 1;
  let lengthBeat;
  let interval;

  let numerator;
  let denominator;

  arrTimeSignature = synth.getTimeSignature();

  arrTimeSignature.forEach(function(item, idx) {
    if(255 == item.type && 88 == item.subtype){
      if (2 == item.timeSignature[1]) lengthBeat = ppqn;
      if (3 == item.timeSignature[1]) lengthBeat = ppqn/2;
      if (4 == item.timeSignature[1]) lengthBeat = ppqn/4;
      if (5 == item.timeSignature[1]) lengthBeat = ppqn/8;

      numerator = item.timeSignature[0];
      denominator = item.timeSignature[1];
    }
  });

  timerSignature.innerHTML = "timeSignature: "+numerator+"/"+Math.pow(2, denominator);

  interval = Math.round((lengthBeat*60/ppqn/tempoBPM)*1000);

  // Start minutes/seconds recording timer
  timerRec.started = new Date;
  timerRec.update = ms => timerRec.innerHTML = "<b>time</b>: "+new Date(ms).toISOString().split(/T|\./)[1];

  let timeRecord = setInterval(() => {
    timerRec.update(new Date - timerRec.started);

    rec_cur_tick += lengthBeat/8;
    timerTick.innerHTML="<b>ticks</b>:"+rec_cur_tick;

    rec_cur_measure = Math.trunc(rec_cur_tick/(lengthBeat*numerator));
    timerMeasure.innerHTML = "<b>measure</b>:"+rec_cur_measure;

    //Current position of the sequencer pointer
    ptrTime.style.left=Math.trunc(rec_cur_tick/12)-8+"px";
    let box = ptrTime.getBoundingClientRect();
    if(1140 < box.left) subwin_part2.scrollLeft += 680;

    if("btn_record" !== pressBtn) clearInterval(timeRecord);
    if(rec_cur_tick > maxTick) {
      clearInterval(timeRecord);
      openRecord("btn_record");
    }
  }, interval/8);
}

/**
 * Quantizes all notes across every track to a PPQN/4 grid, removes duplicate overlapping
 * notes at identical ticks, and logs a verification report.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function verifyNotes(){
  let stave = document.getElementById("stave");
  let ppqn = synth.getPPQN();
  let arrNotes = document.getElementById("svg_body_part2");
  let tracksCount = document.getElementById("tracks_count").value;
  let arrNotesTrk = [];
  let arrIndex = [];
  let dublicates = [];
  let chunk = 0;
  let oldPosX = 0;
  let newPosX = 0;
  let posX = 0;
  let _posX = 0;
  let txt;
  let measure;

  function sleep1(ms, i, tracksCount) {
    document.getElementById("process").innerHTML = "Track:<br>" +i+" of "+tracksCount;
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  function sleep2(ms, i, notesCount) {
    document.getElementById("process").innerHTML = "Note:<br>" +i+" of "+notesCount;
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  arrNotes = document.getElementById("svg_body_part2");

  for(let i=1; i <= tracksCount; i++){
    if(pressBtn == "") break;

    await sleep1(500, i, tracksCount);
    arrNotesTrk = arrNotes.querySelectorAll(`[trk="${i}"]`);

    //Sets the arrNotes of the entire song to a PPQN/4 grid.
    arrNotesTrk.forEach(function(note, idx){
      if(pressBtn !== ""){ //if user off this command
        oldPosX = 0;
        newPosX = 0;
        chunk = 0;
        if("rect" == note.tagName) {
          oldPosX = parseInt(note.getAttribute("x"));
          chunk = oldPosX%(Math.round(ppqn/4/12));
          if(0 !== chunk){
            newPosX = oldPosX - chunk;
            note.setAttribute("x", newPosX);
            changedData = true;
          }
        }
        if("circle" == note.tagName) {
          oldPosX = parseInt(note.getAttribute("cx"));
          chunk = oldPosX%(Math.round(ppqn/4/12));
          if(0 !== chunk){
            newPosX = oldPosX - chunk;
            note.setAttribute("cx", newPosX);
            changedData = true;
          }
        }
        if(0 !== chunk) {
          for(let i=0; i < arrMeasures.length; i++){
            if(arrMeasures[i+1]){
              if(arrMeasures[i].tick <= newPosX*12 && arrMeasures[i+1].tick > newPosX*12){
                measure = arrMeasures[i].measure+1;
                break;
              }
            }else{
              if(arrMeasures[i].tick <= posX*12){
                measure = arrMeasures[i].measure+1;
                break;
              }
            }
          }
          txt = document.createElement("p");
          txt.setAttribute("style", "font-size:12px;height:16px;margin:0;");
          let chNum = parseInt(note.getAttribute("ch"))+1;
          let noteNum = parseInt(note.getAttribute("note"));
          let noteName = synth.arrNotes[noteNum];
          txt.innerHTML = "Element is placed in a grid node PPQN/4="+ppqn/4+
          " oldPosX="+oldPosX+"px newPosX="+newPosX+
          "px shift=-"+chunk+"px " +
          " note["+noteNum+"]="+noteName+" ch="+chNum+" measure="+measure;
          stave.appendChild(txt);
        }
      }else{
        document.getElementById("stave").innerHTML = "";
      }
    });
  }

  //Checking for duplicate arrNotes.
  arrNotes = document.getElementById("svg_body_part2").childNodes;

  for(let i=0; i < arrNotes.length; i++){
    if(pressBtn == "") break;

    if("rect" == arrNotes[i].tagName) posX = arrNotes[i].getAttribute("x");
    if("circle" == arrNotes[i].tagName) posX = arrNotes[i].getAttribute("cx");
    let ch = arrNotes[i].getAttribute("ch");
    let noteNum = arrNotes[i].getAttribute("note");

    await sleep2(10, i, arrNotes.length);

    Array.from(arrNotes).forEach((_note, idx) => {
      let _ch = _note.getAttribute("ch");
      let _noteNum = _note.getAttribute("note");
      if("rect" == _note.tagName) _posX = _note.getAttribute("x");
      if("circle" == _note.tagName) _posX = _note.getAttribute("cx");

      if(ch ==_ch && noteNum == _noteNum && posX == _posX && i !== idx){
        if(false == arrIndex.includes(i) && false == arrIndex.includes(idx)){
          dublicates.push(_note);
          arrIndex.push(i);
          arrIndex.push(idx);
          document.getElementById("svg_body_part2").removeChild(_note);
          changedData = true;
        }
      }
    });
  }

  if(pressBtn == "") return;

  if(0 < dublicates.length){
    dublicates.forEach((item, index) => {
      if("rect" == item.tagName) posX = item.getAttribute("x");
      if("circle" == item.tagName) posX = item.getAttribute("cx");
      for(let i=0; i < arrMeasures.length; i++){
        if(pressBtn == "") break;

        if(arrMeasures[i+1]){
          if(arrMeasures[i].tick <= posX*12 && arrMeasures[i+1].tick > posX*12){
            measure = arrMeasures[i].measure+1;
            break;
          }
        }else{
          if(arrMeasures[i].tick <= posX*12){
            measure = arrMeasures[i].measure+1;
            break;
          }
        }
      }
      txt = document.createElement("p");
      txt.setAttribute("style", "font-size:12px;height:16px;margin:0;");
      let noteNum = parseInt(item.getAttribute("note"));
      let noteName = synth.arrNotes[noteNum];
      let chNum = parseInt(item.getAttribute("ch"))+1;
      txt.innerHTML = "Duplicate removed: note["+noteNum+"]="+noteName+" channel="+chNum+" measure="+measure;
      stave.appendChild(txt);
    });
  }else{
    txt = document.createElement("p");
    txt.setAttribute("style", "font-size:12px;height:16px;margin:0;");
    txt.innerHTML = "No errors were found in the midi file.";
    stave.appendChild(txt);
  }
  if(true == changedData){
    var data = await saveTempMidi();
    await synth.loadMIDIUrl(data);
    changedData = false;
  }
  //progressVerify off
  let progressVerify = document.getElementById("progress_main");
  document.getElementById("sequencer_subfooter2").removeChild(progressVerify);
}

/**
 * Handles right-click context menu events on the SVG piano roll canvas to insert new notes.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas contextmenu event object.
 * @return {void}
 */
function svgBodyContextMenu(e){
  e.preventDefault();
  insertNote(e);
}

/**
 * Begins drawing a rectangular marquee selection box on the SVG piano roll canvas.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas mousedown event object.
 * @return {void}
 */
function svgBodyMouseDown(e){
  if(1 !== e.which)return;
  if("" == selTrackNum)return;

  if(svgBody.querySelector('#groupBorder')) svgBody.removeChild(groupBorder);

  if(!svgBody.querySelector('#groupBorder')){
    groupBorder = document.createElementNS(svgns,'rect');
    groupBorder.id = "groupBorder";

    groupBorderDrawing = true;
    groupBorderStartX = e.offsetX;
    groupBorderStartY = e.offsetY;
    groupBorder.setAttribute('x', groupBorderStartX);
    groupBorder.setAttribute('y', groupBorderStartY);
    groupBorder.setAttribute('width', 0);
    groupBorder.setAttribute('height', 0);

    groupBorder.removeEventListener("mousedown", groupBorderMouseDown);
    groupBorder.addEventListener("mousedown", groupBorderMouseDown);

    groupBorder.removeEventListener("mousemove",groupBorderMouseMove);
    groupBorder.addEventListener("mousemove",groupBorderMouseMove);

    groupBorder.removeEventListener("mouseup", groupBorderMouseUp);
    groupBorder.addEventListener("mouseup", groupBorderMouseUp);

    svgBody.appendChild(groupBorder);
  }
}

/**
 * Resizes the rectangular marquee selection box as the user drags across the SVG canvas.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas mousemove event object.
 * @return {void}
 */
function svgBodyMouseMove(e){
  if (true == groupBorderDrawing){
    groupBorderCorner = "left";
    let width = e.offsetX - groupBorderStartX;
    let height = e.offsetY - groupBorderStartY;

    if (width < 0) {
      groupBorder.setAttribute('x', e.offsetX);
      width = Math.abs(width);
      groupBorderCorner = "right";
    }
    if (height < 0) {
      groupBorder.setAttribute('y', e.offsetY);
      height = Math.abs(height);
      groupBorderCorner = "right";
    }

    groupBorder.setAttribute('width', width);
    groupBorder.setAttribute('height', height);
  }
}

/**
 * Finalizes marquee selection drawing and selects all track notes enclosed within the rectangle.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas mouseup event object.
 * @return {void}
 */
function svgBodyMouseUp(e){
  if (2 == e.button)return;
  if (!groupBorder)return;

  groupBorderDrawing = false;

  let x = parseInt(groupBorder.getAttribute("x"));
  let y = parseInt(groupBorder.getAttribute("y"));
  let w = parseInt(groupBorder.getAttribute("width"));
  let h = parseInt(groupBorder.getAttribute("height"));

  selectNotes(x,y,w,h);
}

/**
 * Cancels active marquee selection drawing when the pointer leaves the SVG piano roll area.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e SVG canvas mouseleave event object.
 * @return {void}
 */
function svgBodyMouseLeave(e){
  groupBorderDrawing = false;
}

/**
 * Highlights all notes on the active track falling inside the specified bounding box
 * and serializes them to localStorage for cross-track or cross-file copy/paste.
 *
 * @since 1.0.0
 *
 * @param {number} x Selection box left X coordinate in pixels.
 * @param {number} y Selection box top Y coordinate in pixels.
 * @param {number} w Selection box width in pixels.
 * @param {number} h Selection box height in pixels.
 * @return {void}
 */
function selectNotes(x,y,w,h){
  let allNotes = document.querySelector("#svg_body_part2");
  let selAllNotes = allNotes.querySelectorAll(`[trk='${selTrackNum}']`);
  let posX;
  let posY;

  selNotesCash = [];
  let selNoteStorage = [];

  selAllNotes.forEach(function(note, idx){
    if (9 == curCh){
      posX = note.attributes.cx.value;
      posY = note.attributes.cy.value;
    }else{
      posX = note.attributes.x.value;
      posY = note.attributes.y.value;
    }

    if(x <= posX && x+w >= posX && y <= posY && y+h >= posY){
      note.attributes.fill.value = "blue";
      selNotesCash.push(note);
      selNoteStorage.push(note.outerHTML);
    }else{
      note.attributes.fill.value = "#0073AA";
    }
  });

  if(0 !== selNoteStorage.length) {
    //Save selNoteStorage to localStorage
    localStorage.removeItem("selNoteStorage");
    localStorage.setItem("selNoteStorage",JSON.stringify(selNoteStorage));
  }
}

/**
 * Enables dragging a selected group of notes horizontally (time) and vertically (pitch),
 * snapping them to the PPQN/4 grid and piano rows upon release.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Selection border mousedown event object.
 * @return {void}
 */
function groupBorderMouseDown(e){
  let ppqn = synth.getPPQN();
  let svgBodyCoords = getCoords(svgBody);
  let groupBorderCoords = getCoords(groupBorder);
  let groupBorderShiftX = (e.clientX - groupBorderCoords.left);
  let groupBorderShiftY = (e.clientY - groupBorderCoords.top);
  let groupBorderLeftLast = (e.clientX - svgBodyCoords.left - groupBorderShiftX);
  let groupBorderTopLast = (e.clientY - svgBodyCoords.top - groupBorderShiftY);

  function moveAt(e){
    let groupBorderLeft = (e.clientX - svgBodyCoords.left - groupBorderShiftX);
    let groupBorderTop  = (e.clientY - svgBodyCoords.top - groupBorderShiftY);
    groupBorder.attributes.x.value = groupBorderLeft;
    groupBorder.attributes.y.value = groupBorderTop;
    groupBorder.attributes.width.value = groupBorderCoords.width;
    groupBorder.attributes.height.value = groupBorderCoords.height;

    let deltaX = groupBorderLeft - groupBorderLeftLast;
    let deltaY = groupBorderTopLast - groupBorderTop;

    selNotesCash.forEach(function(note, idx){
      if (9 == curCh){
        let cx = parseInt(note.attributes.cx.value);
        cx += deltaX;
        let cy = parseInt(note.attributes.cy.value);
        cy -= deltaY;

        note.attributes.cx.value = cx;
        note.attributes.cy.value = cy;
      }else{
        let x = parseInt(note.attributes.x.value);
        x += deltaX;
        let y = parseInt(note.attributes.y.value);
        y -= deltaY;

        note.attributes.x.value = x;
        note.attributes.y.value = y;
      }
    });
    groupBorderLeftLast = groupBorderLeft;
    groupBorderTopLast = groupBorderTop;
  }
  //Snapping notes to sequencer grid nodes
  function selNotesCashUpdate(){
    selNotesCash.forEach(function(note, idx){
      //along the X axis
      if(9 == curCh){
        let notePosX = parseInt(note.attributes.cx.value);
        let chunk = notePosX%(Math.round(ppqn/4/12));
        note.attributes.cx.value = notePosX - chunk;
      }else{
        let notePosX = parseInt(note.attributes.x.value);
        let chunk = notePosX%(Math.round(ppqn/4/12));
        note.attributes.x.value = notePosX - chunk;
      }
      //along the Y axis
      let notePosY;
      if(9 == curCh){
        notePosY = parseInt(note.attributes.cy.value);
      }else{
        notePosY = parseInt(note.attributes.y.value);
      }
      for(let i=1; i<arrNotesTrack.length; i++){
        if(notePosY >= arrNotesTrack[i] && notePosY < arrNotesTrack[i+1]){
          if(9 == curCh){
            let curPosY = arrNotesTrack.length - i;
            note.attributes.cy.value = arrNotesTrack[i]+4;
            note.attributes.note.value = curPosY + 20;
            break;
          }else{
            let curPosY = arrNotesTrack.length - i;
            note.attributes.y.value = arrNotesTrack[i];
            note.attributes.note.value = curPosY + 20;
            break;
          }
        }
      }
    });
    changedData = true;
  }
  document.onmousemove = function(e){
    if(groupBorder) moveAt(e);
  }
  document.onmouseup = function(e){
    document.onmousemove = null;
    document.onmouseup = null;

    groupBorder.onmousedown = null;
    groupBorder.onmousemove = null;
    groupBorder.onmouseup = null;

    selNotesCashUpdate();
  }
}

/**
 * Updates the cursor to a move icon when hovering inside the active group selection border.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Selection border mousemove event object.
 * @return {void}
 */
function groupBorderMouseMove(e){
  let mouseX = e.offsetX;
  let posX = parseInt(groupBorder.attributes.x.value);
  let groupBorderWidth = parseInt(groupBorder.attributes.width.value);

  if (posX < mouseX && mouseX < posX + groupBorderWidth){
    groupBorder.style.cursor = "move";
  }
}

/**
 * Removes the group selection rectangle from the SVG canvas on mouse release.
 *
 * @since 1.0.0
 *
 * @param {MouseEvent} e Selection border mouseup event object.
 * @return {void}
 */
function groupBorderMouseUp(e){
  if("left" == groupBorderCorner){
    if(svgBody.querySelector('#groupBorder')) svgBody.removeChild(groupBorder);
  }else{
    groupBorderCorner = "left";
  }
}
