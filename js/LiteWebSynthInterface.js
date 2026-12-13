/**
 * WebAudio Interface and UI Controller for LiteWebSynth.
 *
 * Manages application startup, MIDI device routing, GM/GS/XG SoundFont switching,
 * multi-track sequencer views, oscilloscope controls, and file import/export workflows.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * IndexedDB configuration schema for SoundFonts and MIDI files.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {string} name      Database name ('SoundFontsDB').
 * @property {number} version   Database schema version.
 * @property {string} store_sf2 Object store name for SF2 SoundFont binaries.
 * @property {string} store_mid Object store name for MIDI binaries.
 * @property {string} idx_sf2   Index name for querying SoundFonts.
 * @property {string} idx_mid   Index name for querying MIDI files.
 */
var LWS_DB = {
  name       : 'SoundFontsDB',
  version    : 2,
  store_sf2  : 'sf2_files',
  store_mid  : 'mid_files',
  idx_sf2    : 'sf2_idx',   // Index name for SoundFonts
  idx_mid    : 'mid_idx'    // Index name for MIDI files (strict!)
};

/**
 * Active SoundFont (SF2) file state container.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {Object|null}      fileObjStruct Parsed SF2 internal data structure.
 * @property {Blob|File|null}   fileObj       Raw SF2 binary file object.
 * @property {number|string|null} fileObjId   Database record identifier.
 * @property {string|null}      fileObjName   Filename of the active SoundFont.
 */
var LWS_SF2 = {
  fileObjStruct: null,
  fileObj: null,
  fileObjId: null,
  fileObjName: null
};

/**
 * Active Basic Pitch AI transcription engine instance.
 *
 * @since 1.1.2
 * @type {Object|null}
 */
var bpInstance = null;

/**
 * Current MIDI synthesis standard ('GM', 'GS', or 'XG').
 *
 * @since 1.0.0
 * @type {string}
 */
var standMidi = "GM";

var audiograph_node_click = "";
var audiograph_node = "";
var viewOscillograph = false;

var curBank;
var curPreset;
var curProg;
var curOct;
var curNote;
var curVel;
var curCh;

var midiPort     = [];
var currentPort  = -1;
var canvas_osc;
var synth;
var tblGM;
var kbd;

var pressBtn = "";

var oscillograph_click = false;
var audiograph_click   = false;
var audiograph_move    = false;
var canvas_audiograph  = false;
var sh_mousedown       = false;
var sh_mouseup         = false;
var vol_change_event   = false;
var rev_change_event   = false;

var compThreshold_change_event = false;
var compKnee_change_event      = false;
var compRatio_change_event     = false;
var compAttack_change_event    = false;
var compRelease_change_event   = false;

var conv_duration_change_event = false;
var conv_decay_change_event    = false;

var cnv_vert_kbd_mousedown  = false;
var cnv_vert_kbd_mouseup    = false;
var cnv_vert_kbd_mousemove  = false;
var cnv_vert_kbd_is_pressed = false;

var prog_change_event       = false;
var oct_change_event        = false;
var ch_change_event         = false;
var qlt_change_event        = false;
var sus_change_event        = false;
var loop_change_event       = false;
var prog_num_input_event    = false;

var arrReport = [];

/**
 * Initializes the IndexedDB database, verifies SoundFont settings, and launches
 * the main application interface once the window finishes loading.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
window.onload = async () => {
  console.log("[LWS Start] Step 1: Open the SoundFontsDB database...");
  try {
    // 1. WAIT until the database opens and is assigned to the SoundFontsDB variable
    const dbResult = await initSoundFontsDB();
    console.log("[LWS Start] Step 2:", dbResult); // It will output "SoundFontsDB successfully loaded".

    // 2. Initiating standards check.
    checkStandardSF();

    // 3. Once the database is ready for use, we call InitApp().
    console.log("[LWS Start] Step 3: Start the main interface InitApp()...");
    InitApp();

  } catch (error) {
    console.error("[LWS Start] Critical error while starting the application:", error);
    const panel = document.getElementById("inform_panel");
    if (panel) {
      panel.textContent = "Database initialization error.";
    }
  }
};

/**
 * Safely initializes the SoundFontsDB IndexedDB connection and starts the main UI.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function LWS_StartApplication() {
  console.log("[LWS Start] Opening the SoundFontsDB database...");
  try {
    // 1. We wait for initSoundFontsDB() from the file sf2SynthDB.js to finish executing.
    await initSoundFontsDB();
    console.log("[LWS Start] The database is ready. Launching the main interface...");

    // 2. We call the InitApp() function.
    InitApp();

  } catch (error) {
    console.error("[LWS Start] Critical error: application not running!", error);
    const panel = document.getElementById("inform_panel");
    if (panel) panel.textContent = "Database initialization error.";
  }
}

/**
 * Initializes DOM references, synthesizer parameters, and binds all UI event listeners
 * for knobs, sliders, virtual keyboards, and audio graph canvases.
 *
 * @since 1.0.0
 * @return {void}
 */
function InitApp(){
  InitMidi();

  canvas_osc  = document.getElementById("canvas_osc");
  synth       = document.getElementById("tinysynth");
  tblGM       = document.getElementById("soundeditorGM");
  kbd         = document.getElementById("kbd");

  var srcMidi  = synth.getMidiSrc();
  midiFile     = new MIDIFile(srcMidi);

  kbd.addEventListener("change", KeyIn);

  // Sync vertical keyboard canvas highlights with the main horizontal keyboard (kbd)
  const activeVertNotes = new Set();
  const origSetNote = kbd.setNote.bind(kbd);

  /**
   * Intercepts horizontal keyboard note state updates to mirror active keys
   * onto the vertical piano roll keyboard canvas.
   *
   * @since 2.0.1
   *
   * @param {number} on   Key state flag (1 for pressed, 0 for released).
   * @param {number} note MIDI note number (21–108).
   * @return {void}
   */
  kbd.setNote = function(on, note) {
    origSetNote(on, note);

    if (on) {
      activeVertNotes.add(note);
    } else {
      activeVertNotes.delete(note);
    }

    if (typeof drawVertKbd === "function") drawVertKbd();
    if (!ctxRange || typeof arrNotesTrack === "undefined" || arrNotesTrack.length === 0) return;

    const lastIdx = arrNotesTrack.length - 1;
    ctxRange.strokeStyle = "black";
    ctxRange.fillStyle   = "#C3C3C3";

    activeVertNotes.forEach(function(n) {
      let posY = arrNotesTrack[lastIdx - (n - 21)];
      if (posY !== undefined) {
        ctxRange.strokeRect(2, posY, 40, 10);
        ctxRange.fillRect(2, posY, 40, 10);
      }
    });
  };

  var inform_panel = document.getElementById("inform_panel");
  var audiograph   = document.getElementById("audiograph");
  var prog_num     = document.getElementById("prog_num");
  var scaleX       = document.getElementById("scaleX");
  var scaleY       = document.getElementById("scaleY");
  var prog         = document.getElementById("prog");
  var vol          = document.getElementById("vol");
  var rev          = document.getElementById("rev");

  var comp_threshold = document.getElementById("comp_threshold");
  var comp_knee      = document.getElementById("comp_knee");
  var comp_ratio     = document.getElementById("comp_ratio");
  var comp_attack    = document.getElementById("comp_attack");
  var comp_release   = document.getElementById("comp_release");

  var conv_duration = document.getElementById("conv_duration");
  var conv_decay   = document.getElementById("conv_decay");
  var oct          = document.getElementById("oct");
  var ch           = document.getElementById("ch");
  var qlt          = document.getElementById("qlt");
  var sus          = document.getElementById("sus");
  var loop         = document.getElementById("loop");
  var sh           = document.getElementById("shotBtn");
  var cnv_vert_kbd = document.getElementById("canvas_rangeNotes_part2");

  sh.innerHTML = "C4";
  curNote      = 60;
  curProg      = 0;
  curOct       = 0;
  curCh        = 0;

  synth.ready().then(()=>{

    /**
     * Triggers noteOn, highlights the key, and updates timbre parameters based on
     * vertical keyboard mouse coordinates.
     *
     * @since 2.0.1
     *
     * @param {MouseEvent} e Mouse event from the vertical keyboard canvas.
     * @return {void}
     */
    function triggerVertKbdNote(e) {
      let cnvRangeNotesCoords = getCoords(cnv_vert_kbd);
      let posY = parseInt(e.clientY - cnvRangeNotesCoords.top);
      let curPosY;

      for (let i = 0; i < arrNotesTrack.length; i++) {
        if (arrNotesTrack[i] <= posY && posY < arrNotesTrack[i + 1]) {
          posY = arrNotesTrack[i];
          curPosY = arrNotesTrack.length - i;
          break;
        }
      }
      if (undefined == curPosY) return;

      let newNote = curPosY + 20;

      // Ignore redundant move events while the pointer remains on the same key
      if (cnv_vert_kbd_is_pressed && newNote === curNote) {
        return;
      }

      // Send noteOff for the previous key when sliding across keys
      if (cnv_vert_kbd_is_pressed && curNote !== undefined) {
        synth.send([0x80 + curCh, curNote, 0]);
        kbd.setNote(0, curNote);
        drawVertKbd();
      }

      curNote = newNote;

      ctxRange.strokeStyle = "black";
      ctxRange.fillStyle   = "#C3C3C3";
      ctxRange.strokeRect(2, posY, 40, 10);
      ctxRange.fillRect(2, posY, 40, 10);

      let keyNum = synth.arrNotes[curNote - 21];
      document.getElementById("shotBtn").innerHTML = (keyNum) ? keyNum : "--";

      if (9 == curCh) {
        prog.value = curNote;
        ProgChange();
        let prog_num = curNote;
        document.getElementById("prog_num").value = prog_num;
        let prog_name = synth.getProgNameGM(1, curNote - 35);
        document.getElementById("prog_name").innerHTML = prog_name;

        document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor of program[" + prog_num + "] " + prog_name;

        var w = synth.drummap[curNote - 35];
        if (undefined == w) {
          document.getElementById("prog1").style.visibility = "hidden";
          document.getElementById("prog2").style.visibility = "hidden";
          document.getElementById("prog3").style.visibility = "hidden";
          document.getElementById("prog4").style.visibility = "hidden";
          document.getElementById("oscs").style.visibility = "hidden";
          document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor";
          return;
        }
        document.getElementById("oscs").style.visibility = "visible";

        ViewParam(w);
        EnableRow();
        audioNodesDiagram();
      } else {
        if ("GM" == standMidi) {
          audioNodesDiagram();
        } else {
          let dataNote = soundFont.getKeyData(curBank, curProg, curNote);
          if (null == dataNote) {
            document.getElementById("inform_panel").style.color = "red";
            document.getElementById("inform_panel").innerHTML = "Out of keyRange";
            return;
          }
          let activeZones = getActiveZones(dataNote.preset, curNote);
          synth.setProgNoteSF(curBank, curProg, curNote, activeZones);

          tblTimbreSF(dataNote);
          audioNodesDiagram();
        }
      }

      // Send noteOn and sync both keyboards
      synth.send([0x90 + curCh, curNote, 100]);
      kbd.setNote(1, curNote);
    }

    /**
     * Stops sound playback and clears the highlight when the mouse button is released
     * or the pointer leaves the vertical keyboard canvas.
     *
     * @since 2.0.1
     *
     * @return {void}
     */
    function releaseVertKbdNote() {
      if (!cnv_vert_kbd_is_pressed) return;
      cnv_vert_kbd_is_pressed = false;
      synth.send([0x80 + curCh, curNote, 0]);
      audioNodesDiagram();
      kbd.setNote(0, curNote);
      drawVertKbd();
    }

    if (false == cnv_vert_kbd_mousedown) {
      cnv_vert_kbd.addEventListener("mousedown", function(e) {
        if (e.button !== 0) return; // Handle left mouse button only
        curNote = undefined; // Reset so re-clicking the same key triggers noteOn
        triggerVertKbdNote(e);
        cnv_vert_kbd_is_pressed = true;
      });
      cnv_vert_kbd_mousedown = true;
    }

    if (false == cnv_vert_kbd_mousemove) {
      cnv_vert_kbd.addEventListener("mousemove", function(e) {
        // Verify press flag and active left mouse button state (e.buttons === 1)
        if (!cnv_vert_kbd_is_pressed || (e.buttons & 1) !== 1) {
          if (cnv_vert_kbd_is_pressed) releaseVertKbdNote();
          return;
        }
        triggerVertKbdNote(e);
      });

      // Stop note playback when the cursor leaves the canvas bounds
      cnv_vert_kbd.addEventListener("mouseleave", releaseVertKbdNote);
      cnv_vert_kbd_mousemove = true;
    }

    if (false == cnv_vert_kbd_mouseup) {
      // Listen on window to prevent stuck notes if mouseup occurs outside the canvas
      window.addEventListener("mouseup", releaseVertKbdNote);
      cnv_vert_kbd_mouseup = true;
    }

    if (false == sh_mousedown) {
      sh.addEventListener("mousedown",function(e) {
        audiograph_node_click = "";
        //noteOn...
        kbd.setNote(1, curNote);
        audioNodesDiagram();
        synth.send([0x90+curCh,curNote,100]);

        if(ctxRange){
          let lastIndex = arrNotesTrack.length-1;
          let posY = arrNotesTrack[lastIndex-(curNote-21)];
          ctxRange.strokeStyle = "black";
          ctxRange.fillStyle   = "#C3C3C3";
          ctxRange.strokeRect(2, posY, 40, 10);
          ctxRange.fillRect(2, posY, 40, 10);
        }
        sh_mousedown = true;
      });
    }
    if (false == sh_mouseup) {
      sh.addEventListener("mouseup",function(e) {
        //noteOff...
        kbd.setNote(0, curNote);
        drawVertKbd();
        synth.send([0x80+curCh,curNote,100]);
      });
      sh_mouseup = true;
    }
    if (false == vol_change_event) {
      vol.addEventListener("change",function(e) {
        if(typeof(synth)!="undefined"){
          synth.masterVol=parseFloat(parseFloat(e.target.value).toFixed(2));
        }
        if(false == synth.playing){
          synth.send([0x90+curCh,curNote,100],0.5);
        }
      });
      vol_change_event = true;
    }
    if (false == rev_change_event) {
      rev.addEventListener("change",function(e) {
        if(typeof(synth)!="undefined"){
          synth.reverbLev=parseFloat(parseFloat(e.target.value).toFixed(2));
        }
        if(false == synth.playing){
          synth.send([0x90+curCh,curNote,100],0.5);
        }
      });
      rev_change_event = true;
    }
    if (false == compThreshold_change_event) {
      comp_threshold.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          // A single `parseFloat` is sufficient; round to 1 decimal place for decibels (e.g., -14.5).
          synth.compThreshold = parseFloat(parseFloat(e.target.value).toFixed(1));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      compThreshold_change_event = true;
    }

    if (false == compKnee_change_event) {
      comp_knee.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          synth.compKnee = parseFloat(parseFloat(e.target.value).toFixed(1));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      compKnee_change_event = true;
    }

    if (false == compRatio_change_event) {
      comp_ratio.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          synth.compRatio = parseFloat(parseFloat(e.target.value).toFixed(1));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      compRatio_change_event = true;
    }

    if (false == compAttack_change_event) {
      comp_attack.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          // Round to 3 decimal places (toFixed(3)) so as not to lose thousandths of a second (0.003).
          synth.compAttack = parseFloat(parseFloat(e.target.value).toFixed(3));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      compAttack_change_event = true;
    }

    if (false == compRelease_change_event) {
      comp_release.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          // Round to 2 decimal places (e.g., 0.15 or 0.25).
          synth.compRelease = parseFloat(parseFloat(e.target.value).toFixed(2));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      compRelease_change_event = true;
    }

    if (false == conv_duration_change_event) {
      conv_duration.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          // Round to 2 decimal places (e.g., 0.15 or 0.25).
          synth.convDuration = parseFloat(Number(e.target.value).toFixed(2));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      conv_duration_change_event = true;
    }

    if (false == conv_decay_change_event) {
      conv_decay.addEventListener("change", function(e) {
        if (typeof(synth) != "undefined") {
          synth.convDecay = parseFloat(Number(e.target.value).toFixed(2));
        }
        if (false == synth.playing) {
          synth.send([0x90 + curCh, curNote, 100], 0.5);
        }
      });
      conv_decay_change_event = true;
    }

    if (false == prog_change_event) {
      prog.addEventListener("change",function(e) {
        curProg = e.target.value;
        ProgChange();

        if(ctxRange){
          let lastIndex = arrNotesTrack.length-1;
          let posY = arrNotesTrack[lastIndex-(curNote-21)];
          ctxRange.strokeStyle = "black";
          ctxRange.fillStyle   = "#C3C3C3";
          ctxRange.strokeRect(2, posY, 40, 10);
          ctxRange.fillRect(2, posY, 40, 10);
        }

        if("GM" == standMidi){
          tblTimbreGM();
        }else{
          //Controls in the Track window -> Instruments (prog: Num)
          let progName = synth.getProgNameSF(curBank, curProg);
          document.getElementById("prog_num").value = curProg;
          document.getElementById("prog_name").innerHTML = progName;
          document.getElementById("Preset_th1").innerHTML = "Preset "+curProg;
          document.getElementById("informPanelEditor").innerHTML = "";

          let presets = document.getElementById("presets");
          if(presets){
            let itemsTd = presets.childNodes;
            if(itemsTd){
              itemsTd.forEach(function(item, index){
                let itm = item.firstChild;
                if(itm.innerHTML){
                  if(itm.innerHTML == progName){
                    item.style.backgroundColor = "#C3C3C3";
                  }else{
                    item.style.backgroundColor = "#E3E3E3";
                  }
                }else{
                  if(itm.textContent == progName){
                    item.style.backgroundColor = "#E3E3E3";
                  }else{
                    item.style.backgroundColor = "#C3C3C3";
                  }
                }
              });
            }
          }
          let numBank = 0;
          let dataNote = soundFont.getKeyData(numBank, curProg, curNote);

          if(null !== dataNote){
            let activeZones = getActiveZones(dataNote.preset, curNote);
            synth.setProgNoteSF(curBank, curProg, curNote, activeZones);

            btns_oscGS_XG(activeZones.length);
            tblTimbreSF(dataNote);
            audioNodesDiagram();

            // Play a note from the loaded SoundFont
            if(false == synth.playing){
              kbd.setNote(1, curNote);
              synth.send([0x90+curCh,curNote,100]);
              let interval = setTimeout(() => {
                drawVertKbd();
                kbd.setNote(0, curNote);
                synth.send([0x80+curCh,curNote,0]);
                audioNodesDiagram();
                clearTimeout(interval);
              }, 500);
            }
          }
        }
        // --- SMART SCREEN UPDATE INSTEAD OF A HARD RESET ---
        if (typeof OscConfig !== 'undefined' && ['sw1', 'sw2', 'sw3', 'sw4'].includes(OscConfig.currentMode)) {
          // If one of the AHDSR graphs is open, remain on it and force a redraw.
          if (typeof drawLoop === 'function') {
            drawLoop();
          }
        } else {
          // In all other cases, we initialize/retain the base mode sw0.
          p_swX_click(OscConfig.currentMode || "sw0");
        }
      });
      prog_change_event = true;
    }
    if (false == oct_change_event) {
      oct.addEventListener("change",function(e) {
        curOct = e.target.value;
        sh.innerHTML=synth.arrNotes[(curNote-21)];
        if(false == synth.playing){
          if(ctxRange){
            let lastIndex = arrNotesTrack.length-1;
            let posY = arrNotesTrack[lastIndex];
            ctxRange.strokeStyle = "black";
            ctxRange.fillStyle   = "#C3C3C3";
            ctxRange.strokeRect(2, posY, 40, 10);
            ctxRange.fillRect(2, posY, 40, 10);
          }
          kbd.setNote(1, curNote);
          synth.send([0x90+curCh,curNote,100],0);
          let interval = setTimeout(() => {
            kbd.setNote(0, curNote);
            drawVertKbd();
            synth.send([0x80+curCh,curNote],0);
            audioNodesDiagram();
            clearTimeout(interval);
          }, 500);
        }
      });
      oct_change_event = true;
    }
    if (false == ch_change_event) {
      ch.addEventListener("change",function(e) {
        curCh = e.target.value - 1;
        if(false == synth.playing){
          if(ctxRange){
            let lastIndex = arrNotesTrack.length-1;
            let posY = arrNotesTrack[lastIndex-curNote];
            ctxRange.strokeStyle = "black";
            ctxRange.fillStyle   = "#C3C3C3";
            ctxRange.strokeRect(2, posY, 40, 10);
            ctxRange.fillRect(2, posY, 40, 10);
          }

          if(curCh==9){
            ProgChange();
            var w=synth.drummap[curNote-35];
            if(undefined == w){
              document.getElementById("prog1").style.visibility = "hidden";
              document.getElementById("prog2").style.visibility = "hidden";
              document.getElementById("prog3").style.visibility = "hidden";
              document.getElementById("prog4").style.visibility = "hidden";
              document.getElementById("oscs").style.visibility = "hidden";
              document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor";
              return;
            }
            document.getElementById("soundeditorGM").style.display = "table";
            document.getElementById("soundEditorGSXG").style.display = "none";

            document.getElementById("oscs").style.visibility = "visible";

            ViewParam(w);
            EnableRow();
            audioNodesDiagram();
          }else{
            if("GM" == standMidi){
              document.getElementById("soundeditorGM").style.display = "table";
              document.getElementById("soundEditorGSXG").style.display = "none";

              audioNodesDiagram();
            }else{
              document.getElementById("soundeditorGM").style.display = "none";
              document.getElementById("soundEditorGSXG").style.display = "table";

              let dataNote = soundFont.getKeyData(curBank, curProg, curNote);
              let activeZones = getActiveZones(dataNote.preset, curNote);

              synth.setProgNoteSF(curBank, curProg, curNote, activeZones);

              tblTimbreSF(dataNote);
              audioNodesDiagram();
            }
            kbd.setNote(1, curNote);
            synth.send([0x90+curCh,curNote,100],0);
            let interval = setTimeout(() => {
              kbd.setNote(0, curNote);
              drawVertKbd();
              synth.send([0x80+curCh,curNote,100],0);
              clearTimeout(interval);
            }, 500);
          }
        }
      });
      ch_change_event = true;
    }
    if (false == qlt_change_event) {
      qlt.addEventListener("change",function(e) {
        SetQuality(e.target.value);
        tblTimbreGM();
      });
      qlt_change_event = true;
    }
    if (false == sus_change_event) {
      sus.addEventListener("change",function(e) {
        if (0 == e.target.value) {
            Sustain(false);
          }else{
            Sustain(true);
        }
      });
      sus_change_event = true;
    }
    if (false == loop_change_event) {
      loop.addEventListener("change",function(e) {
        if(typeof(synth)!="undefined"){
          synth.loop=e.target.checked;
        }
      });
      loop_change_event = true;
    }
    if (false == prog_num_input_event) {
      prog_num.addEventListener("input",function(e) {
        curProg = e.target.value;
        ProgChange();
        document.getElementById("prog_name").innerHTML = synth.getProgNameGM(0, curProg);
      });
      prog_num_input_event = true;
    }
    if (false == audiograph_move) {
      audiograph.addEventListener("mousemove",function(e) {
        audiograph_check_pos(e);
      });
      audiograph_move = true;
    }
    if (false == audiograph_click) {
      audiograph.addEventListener("click",function(e) {
        audiograph_node_click = audiograph_node;
        audioNodesDiagram();
      });
      audiograph_click = true;
    }

    synth.analysVol = 4;
    document.getElementById("prog").value = "0";
    document.getElementById("prog_num").value = "0";
    document.getElementById("prog_name").innerHTML = synth.getProgNameGM(0, 0);

    // First Start.
  }).then(() => {
    ProgChange();
    tblTimbreGM();
    if(false == oscillograph_click){
      initLiteWebSynthOsc(canvas_osc, synth, tblGM);
    }
    oscillograph_click = true;
  });
}

/**
 * Adjusts the horizontal timebase / FFT resolution of the oscilloscope.
 *
 * Updates the AnalyserNode FFT size in live mode or redraws the waveform in
 * static SoundFont sample inspection mode.
 *
 * @since 1.0.0
 *
 * @param {number|string} index Step index from 0 (4096 FFT) to 7 (32 FFT).
 * @return {void}
 */
function setOscillographScaleX(index) {
    const val = parseInt(index);
    if (val >= 0 && val <= 7) {
        OscConfig.scaleX = val;

        // 1. LIVE SOUND MODE
        if (OscConfig.isPowerOn && OscConfig.currentMode === 'sw0') {
            const synth = OscConfig.synth;
            const analyzer = synth && synth.getAnalyzerMain ? synth.getAnalyzerMain() : null;
            if (analyzer) {
                const fftSizes = { 0: 4096, 1: 2048, 2: 1024, 3: 512, 4: 256, 5: 128, 6: 64, 7: 32 };
                analyzer.fftSize = fftSizes[val] || 1024;
            }
        }

        // 2. SOUNDFONT SAMPLE MODE
        else if (OscConfig.isPowerOn && OscConfig.drawCurve === 'smpl') {
            // Calculate the current row number from the mode (e.g., "sw2" -> 2)
            const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10) || 1;
            drawaSmplesGSXG(lineNumber);
        }
    }
}

/**
 * Adjusts the vertical amplitude sensitivity of the oscilloscope.
 *
 * @since 1.0.0
 *
 * @param {number|string} step Sensitivity step ranging from -4 to 4.
 * @return {void}
 */
function setOscillographScaleY(step) {
  const val = parseInt(step);
  if (val >= -4 && val <= 4) {
    OscConfig.scaleY = val;

    // Adding an update ONLY for the static mode of a SoundFont sample.
    if (OscConfig.isPowerOn && OscConfig.drawCurve === 'smpl') {
      const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10) || 1;
      drawaSmplesGSXG(lineNumber);
    }
  }
}

/**
 * Checks localStorage for selected GS and XG SoundFonts and updates the visibility
 * of the corresponding front-panel standard switches.
 *
 * @since 1.0.0
 * @return {void}
 */
function checkStandardSF(){
  let itemsGS = localStorage.getItem("soundFontsGS");
  let itemsXG = localStorage.getItem("soundFontsXG");
  let itemCheckedGS;
  let itemCheckedXG;

  document.getElementById("GS").style.visibility = "hidden";
  document.getElementById("p_GS").style.visibility = "hidden";

  document.getElementById("XG").style.visibility = "hidden";
  document.getElementById("p_XG").style.visibility = "hidden";

  let checkedGS = false;
  if("" !== itemsGS && null !== itemsGS){
    let tbody = document.createElement("tbody");
    tbody.innerHTML = itemsGS;
    itemCheckedGS = tbody.querySelector(`input[name=soundFontsGS]:checked`);
    if(itemCheckedGS) {
      checkedGS = true;
      document.getElementById("GS").setAttribute("soundfonts", itemCheckedGS.value);
    }else{
      document.getElementById("GS").setAttribute("soundfonts", "");
    }
  }
  if(true == checkedGS){
    document.getElementById("GS").style.visibility = "visible";
    document.getElementById("p_GS").style.visibility = "visible";
  }else{
    document.getElementById("GS").style.visibility = "hidden";
    document.getElementById("p_GS").style.visibility = "hidden";
  }

  let checkedXG = false;
  if("" !== itemsXG && null !== itemsXG){
    let tbody = document.createElement("tbody");
    tbody.innerHTML = itemsXG;
    itemCheckedXG = tbody.querySelector(`input[name=soundFontsXG]:checked`);
    if(itemCheckedXG) {
      checkedXG = true;
      document.getElementById("XG").setAttribute("soundfonts", itemCheckedXG.value);
    }else{
      document.getElementById("XG").setAttribute("soundfonts", "");
    }
  }
  if(true == checkedXG){
    document.getElementById("XG").style.visibility = "visible";
    document.getElementById("p_XG").style.visibility = "visible";
  }else{
    document.getElementById("XG").style.visibility = "hidden";
    document.getElementById("p_XG").style.visibility = "hidden";
  }
}

/**
 * Creates an interactive SVG rectangle element on the piano roll canvas representing
 * a newly recorded MIDI note with drag-to-move and resize capabilities.
 *
 * @since 1.0.0
 *
 * @param {number} noteNum MIDI note number (0–127).
 * @return {void}
 */
function addRecNewNote(noteNum){
  let ppqn = synth.getPPQN();
  let valTransform = "scale("+scale+", 1)";
  let ch = document.getElementById("part1_" + selTrackNum + "_ch").innerHTML;
  ch = ch.split(":");
  ch = parseInt(ch[1]-1);

  let posY = arrNotesTrack[Math.abs(noteNum-88)];

  let action = "";
  changedData = true;

  let rect = document.createElementNS(svgns, "rect");
  rect.setAttribute("trk", selTrackNum);
  rect.setAttribute("ch", ch);
  rect.setAttribute("note", noteNum);
  rect.setAttribute("velocity", arrNotesRecord[noteNum].velocity);
  rect.setAttribute("x", arrNotesRecord[noteNum].offset/12);
  rect.setAttribute("y", posY);
  rect.setAttribute("width", arrNotesRecord[noteNum].delta/12);
  rect.setAttribute("height", 8);
  rect.setAttribute("fill", "#0073AA");
  rect.style.transform = valTransform;

  rect.addEventListener("contextmenu", function(e) {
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
    }
    function moveAt(e){
      let left = (e.clientX - svgBodyCoords.left - shiftX)/scale;
      if(e.clientX < svgBodyMin) left = 0;
      if(e.clientX > svgBodyMax) left = svgBodyCoords.width - rectCoords.width;
      rect.attributes.x.value = left;
      rect.setAttribute("fill", "green");
      svgBody.setAttribute("action", "note_move");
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

/**
 * Processes incoming hardware Web MIDI messages, triggers synthesizer noteOn/noteOff
 * events, updates keyboard visuals, and records notes when recording mode is active.
 *
 * @since 1.0.0
 *
 * @param {MIDIMessageEvent} e Web MIDI API message event object.
 * @return {void}
 */
function MidiIn(e){
  let ppqn = synth.getPPQN();

  curNote = e.data[1];
  curVel  = e.data[2];

  audiograph_node_click = "";

  if(synth){
    if(0 == e.data[2]){
      //noteOff.
      synth.send([0x80+curCh,curNote+curOct*12,0]);
      drawVertKbd();
      kbd.setNote(0, curNote+curOct*12);
      audioNodesDiagram();
    }else{
      //noteOn.
      synth.send([0x90+curCh,curNote+curOct*12,curVel]);
      kbd.setNote(1, curNote+curOct*12);
      if(ctxRange){
        let lastIndex = arrNotesTrack.length-1;
        let posY = arrNotesTrack[lastIndex-(curNote-21)-curOct*12];
        ctxRange.strokeStyle = "black";
        ctxRange.fillStyle   = "#C3C3C3";
        ctxRange.strokeRect(2, posY, 40, 10);
        ctxRange.fillRect(2, posY, 40, 10);
      }
    }

    e.data[0] = e.data[0] + curCh;
    e.data[1] = e.data[1] + curOct * 12;

    if("btn_record" == pressBtn && "" !== selTrackNum) {
      let numNote = e.data[1];
      //noteOn.
      if(0 !== e.data[2]){
        arrNotesRecord[numNote] = {"offset":(rec_cur_tick-ppqn/4), "delta":0, "velocity":e.data[2]};
      }else{
      //noteOff.
        arrNotesRecord[numNote].delta = (rec_cur_tick-ppqn/4) - arrNotesRecord[numNote].offset;
        addRecNewNote(numNote);
      }
    }
    document.getElementById("shotBtn").innerHTML=synth.arrNotes[curNote-21];
  }
}

/**
 * Binds the active 'midimessage' event listener to the selected hardware MIDI input port.
 *
 * @since 1.0.0
 *
 * @param {number} n Index of the MIDI input port in the midiPort array.
 * @return {void}
 */
function SelectMidi(n){
  document.getElementById("sel_kbd").selectedIndex = n+1;
  if(currentPort >= 0)
    midiPort[currentPort].removeEventListener("midimessage", MidiIn);
  currentPort = n;
  if(currentPort >= 0){
    midiPort[currentPort].addEventListener("midimessage", MidiIn);
  }
}

/**
 * Requests Web MIDI API hardware access and loads the default calibration MIDI track
 * ('ws.mid') from IndexedDB or triggers background cloud benchmark deployment.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function InitMidi() {
  console.log("[LWS-INIT] Running InitMidi() function...");

  if(navigator.requestMIDIAccess){
    navigator.requestMIDIAccess().then(
      function(access){
        console.log("MIDI ready.");
        setTimeout(function(){
          var it=access.inputs.values();
          for(var i=it.next();!i.done;i=it.next()){
            var e=document.createElement("option");
            e.innerHTML=i.value.name;
            document.getElementById("sel_kbd").appendChild(e);
            midiPort.push(i.value);
          }
          if(midiPort.length>0)
            SelectMidi(0);
        },10);
      },
      function(){
        console.log("MIDI is not available.");
      }
    );
  }

  try {
    // Use fast index lookup on the monolithic LWS_DB.store_mid ('mid_files').
    const cachedRecord = await new Promise((resolve) => {
      try {
        const tx = SoundFontsDB.transaction([LWS_DB.store_mid], 'readonly');
        const store = tx.objectStore(LWS_DB.store_mid);
        const index = store.index(LWS_DB.idx_mid);
        const req = index.get('ws.mid');

        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });

    // Verify record exists and contains valid monolithic fileData (ArrayBuffer).
    if (cachedRecord && cachedRecord.fileData) {
      console.log("[LWS-INIT] Calibration track 'ws.mid' found in monolithic storage. No network required.");

      // Set the src payload into your active synth engine using the correct field name.
      setSynthSource(cachedRecord.fileData);

      const midiFileNameElement = document.getElementById("file_name_midi");
      const midiFileSizeElement = document.getElementById("file_size_midi");

      if (midiFileNameElement) midiFileNameElement.value = 'ws.mid';
      if (midiFileSizeElement) midiFileSizeElement.value = formatBytes(cachedRecord.fileData.byteLength);
    } else {
      // Monolithic store is empty on the user's LocalHost -> Trigger cloud deployment background task.
      console.log("%c[LWS-INIT] Monolithic MIDI storage is empty. Launching cloud benchmark deployment...", "color: #00bcd4;");
      lwsDownloadBenchmarksToIndexedDB();
    }
  } catch (error) {
    console.error("[LWS-INIT] Critical failure during calibration track initialization:", error);
  }
}

/**
 * Converts a raw MIDI ArrayBuffer into an Object URL and assigns it to the synthesizer element.
 *
 * @since 1.0.0
 *
 * @param {ArrayBuffer} arrayBuffer Raw binary MIDI file data.
 * @return {void}
 */
function setSynthSource(arrayBuffer) {
  try {
    const synth = document.getElementById('tinysynth');
    if (!synth) {
      console.error("[InitMidi] Element #tinysynth not found on page!");
      return;
    }

    // Creating a Blob from an ArrayBuffer (audio/MIDI type).
    const blob = new Blob([arrayBuffer], { type: 'audio/midi' });

    // Generating a temporary blob:http URL.
    const blobUrl = URL.createObjectURL(blob);

    // Assign to the src of an existing element.
    synth.src = blobUrl;
    console.log("[InitMidi] The #tinysynth element was successfully initialized with the ws.mid file via a Blob URL.");
  } catch (e) {
    console.error("[InitMidi] Error setting src for #tinysynth:", e);
  }
}

/**
 * Scans all MIDI tracks in GS or XG mode and builds a list of required channel,
 * bank, and preset combinations for smart SoundFont preloading.
 *
 * @since 1.0.0
 * @return {Array<Object>|undefined} Array of objects containing {channel, bank, preset}, or undefined in GM mode.
 */
function createArrBankPreset(){

  if("GS" == standMidi || "XG" == standMidi){
    arrBanksInstr = [];
    let tracksInfo = getTracksInfo();

    let obj, ch; let bnk; let prst;

    tracksInfo.forEach(function(item, index){
      obj = item.find(prm => 9 == prm.channel);
      if(undefined !== obj){
        arrBanksInstr.push({channel: 9, bank: 128, preset: 0});
      }
      obj = item.find(prm => 11 == prm.subtype && 32 == prm.param1);
      if(undefined !== obj){
        ch  = obj.channel;
        bnk = obj.param2;
        obj = item.find(prm => 12 == prm.subtype);
        if(undefined !== obj){
          prst = obj.param1;
          arrBanksInstr.push({channel: ch, bank: bnk, preset: prst});
        }
      }else{
        obj = item.find(prm => 12 == prm.subtype);
        if(undefined !== obj){
          ch   = obj.channel;
          bnk  = 0;
          prst = obj.param1;
          arrBanksInstr.push({channel: ch, bank: bnk, preset: prst});
        }
      }
    });
    console.log("arrBanksInstr", arrBanksInstr);
    return arrBanksInstr;
  }
}

/**
 * Unloads unused SoundFont samples from RAM and preloads only the instruments
 * required by the active MIDI file.
 *
 * @since 1.0.0
 * @async
 * @param {Array<Object>} arrBanksInstr List of active channel, bank, and preset mappings.
 * @return {Promise<void>}
 */
async function applySmartPreload(arrBanksInstr) {
  // We check whether a SoundFont has been loaded at all and whether its object has been created.
  if (!soundFont) {
    console.warn("LiteWebSynth: SoundFont2 object is not initialized yet.");
    return;
  }

  // 1. Display a visual loading indicator on the panel, if needed
  const informPanel = document.getElementById("inform_panel");
  if (informPanel) informPanel.innerHTML = "Smart loading instruments...";

  try {
    // 2. Fully unload old, unnecessary samples to free up RAM
    soundFont.unloadAllSamples();

    // 3. We are formatting the array to match the property names expected by the parser.
    // (Since the properties are called bank and instr, and in the parser we wrote bank and instr,
    //  we’re just mapping them for reliability)
    const formattedActiveList = arrBanksInstr.map(item => ({
      channel: item.channel,
      bank: item.bank,
      instr: item.preset
    }));

    // 4. We pass the array to the method created within soundFont2.js
    // The `await` call will cause JavaScript to wait until the samples have fully loaded from the disk.
    await soundFont.preloadActiveInstruments(formattedActiveList);

  } catch (error) {
    console.error("LiteWebSynth: Error during smart sample preloading:", error);
    if (informPanel) informPanel.innerHTML = "Preload error!";
  }
}

/**
* Loads a binary MIDI buffer into the synthesizer engine, resets sequencer state
* variables, and initializes the multi-track sequencer view.
* @since 1.0.0
* @param {ArrayBuffer} arrBuffer Raw binary MIDI file data.
* @return {void}
*/
async function loadMidiAdd(arrBuffer){
  await synth.loadMIDI(arrBuffer);
  midiFile = new MIDIFile(arrBuffer);

  //Reset other prm
  scale = 1;
  changedData = false;
  stave.innerHTML = "";
  selTrackNum = "";
  pressBtn    = "";
  arrMeasures = [];
  arrVexFlow  = [];
  arrReport = [];
  errMidi = [];

  resetOscillographState();
  initArrTools();
  resetAllBtns();

  Sequencer();
}

/**
 * Triggers the hidden file input dialog to load a local .mid file from the user's device.
 *
 * @since 1.0.0
 * @return {void}
 */
function loadMidi(){
  let midiInput = document.getElementById('file_mid');

  midiInput.click();

  midiInput.onchange = async (e) => {
    let fileObject = e.target.files[0];

    document.getElementById("inform_panel").innerHTML = "["+fileObject.name + "] file loaded";
    document.getElementById("sequencerBtn").removeAttribute("disabled");

    document.getElementById("file_name_midi").value = fileObject.name;
    document.getElementById("file_size_midi").value = formatBytes(fileObject.size);

    document.getElementById("subwin_part2").scrollLeft = 0;
    document.getElementById("sequencer_subfooter2").scrollLeft = 0;

    document.getElementById("ptrTime").style.left = "0px";
    document.getElementById("ptrTimeStave").style.left = "0px";
    document.getElementById("ptrTimeStave").style.display = "none";
    document.getElementById("btnsStave").style.display = "none";

    // If the user closed the window without selecting a file.
    if (!fileObject) return;

    try {
      // 5. Read the selected file into an ArrayBuffer.
      let arrayBuffer = await new Promise((resolve, reject) => {
        let reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Error reading local MIDI file."));
        reader.readAsArrayBuffer(fileObject);
      });

      console.log("MIDI file successfully read!", arrayBuffer);

      if(0 !== arrayBuffer.length){
        loadMidiAdd(arrayBuffer);
      }

    } catch (error) {
      console.log(error.message);
    }
  };
}

/**
* Resets the visual pressed state of all sequencer toolbar buttons and clears the stave container.
* @since 1.0.0
* @return {void}
*/
function resetAllBtns(){
  document.getElementById("btn_verify").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_trackInfo").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_stave").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_tools").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_help").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_export").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_import").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_record").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_report").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_setting").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_about").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_examples").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_errors").style.boxShadow =
  "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
  document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

  pressBtn = "";

  document.getElementById("stave").innerHTML = "";
  document.getElementById("stave").style.background = "#C3C3C3";
  document.getElementById("btnsStave").style.display = "none";
  document.getElementById("ptrTimeStave").style.display = "none";
}

/**
 * Handles note events triggered by the on-screen virtual MIDI keyboard.
 *
 * @since 1.0.0
 *
 * @param {Object} e Virtual keyboard change event containing note state and pitch.
 * @return {void}
 */
function KeyIn(e){
  audiograph_node_click = "";
  audioNodesDiagram();

  curNote=e.note[1];
  let keyName = synth.arrNotes[curNote-21];
  document.getElementById("shotBtn").innerHTML = (keyName) ? keyName :"--";

  if(e.note[0])
    synth.send([0x90+curCh,curNote,100]);
  else
    synth.send([0x80+curCh,curNote,0]);
  if(curCh==9){
    var w=synth.drummap[curNote-35];
    ViewParam(w);
  }

  if(e.note[0]){
    //noteOn.
    if(ctxRange){
      let lastIndex = arrNotesTrack.length-1;
      let posY = arrNotesTrack[lastIndex-(curNote-21)];
      ctxRange.strokeStyle = "black";
      ctxRange.fillStyle   = "#C3C3C3";
      ctxRange.strokeRect(2, posY, 40, 10);
      ctxRange.fillRect(2, posY, 40, 10);
    }
  }else{
    //noteOff.
    kbd.setNote(0, curNote);
    drawVertKbd();
  }
}

/**
* Serializes the active program's oscillator parameters into the patch text field
* and updates the Load/Delete patch button states based on localStorage availability.
* @since 1.0.0
* @param {Object} pg Synthesizer program or drum map object containing oscillator definitions.
* @return {void}
*/
function ViewDef(pg){
  let str = "";
  let progNum = document.getElementById("prog_num");
  let patch_load = document.getElementById("patch_load");
  let patch_del  = document.getElementById("patch_del");

  pg.p.forEach(function(item, index){
    str += JSON.stringify(item)+";";
  });
  str = str.slice(0, -1);

  document.getElementById("patch").value = str;

  str = localStorage.getItem("Prog_"+progNum.value+"_patch");
  if(null !== str){
    patch_load.style.color="green";
    if(undefined !== patch_load.attributes.disabled) patch_load.removeAttribute("disabled");
    patch_del.style.color="green";
    if(undefined !== patch_del.attributes.disabled) patch_del.removeAttribute("disabled");
  }else{
    patch_load.style.color="red";
    patch_load.setAttribute("disabled","");
    patch_del.style.color="red";
    patch_del.setAttribute("disabled","");
  }
}

/**
* Toggles the visibility of oscillator switch buttons (sw1–sw4) in GS/XG mode
* based on the number of active instrument zones.
* @since 1.0.0
* @param {number} count Number of active SoundFont zones (1 to 4).
* @return {void}
*/
function btns_oscGS_XG(count){
  for(var i=1;i<=4;++i){
    if(i <= count){
      document.getElementById("sw"+i).style.visibility = "visible";
      document.getElementById("p_sw"+i).style.visibility = "visible";
    }else{
      document.getElementById("sw"+i).style.visibility = "hidden";
      document.getElementById("p_sw"+i).style.visibility = "hidden";
    }
  }
}

/**
* Enables or disables oscillator parameter rows (1–4) in the GM Timbre Editor
* and applies color-coding to each oscillator channel.
* @since 1.0.0
* @return {void}
*/
function EnableRow(){
  var oscs=document.getElementById("oscs").selectedIndex+1;
  var ids=["g","w","v","t","f","a","h","d","s","r","p","q","k"];

  for(var i=1;i<=4;++i){
    if(i<=oscs){
      document.getElementById("prog"+i).style.visibility = "visible";
    }else{
      document.getElementById("prog"+i).style.visibility = "hidden";
    }
    for(var id=0;id<ids.length;++id){
      document.getElementById(ids[id]+i).disabled = (oscs>=i) ?false :true;
      if (oscs>=i) {
        document.getElementById("sw"+i).style.visibility="visible";
        document.getElementById("p_sw"+i).style.visibility="visible";
      }else{
        document.getElementById("sw"+i).style.visibility="hidden";
        document.getElementById("p_sw"+i).style.visibility="hidden";
      }
      switch(i){
        case 1:
          document.getElementById(ids[id]+i).style.color="red";
          break;
        case 2:
          document.getElementById(ids[id]+i).style.color="blue";
          break;
        case 3:
          document.getElementById(ids[id]+i).style.color="green";
          break;
        case 4:
          document.getElementById(ids[id]+i).style.color="brown";
          break;
      }
    }
  }
}

/**
* Reads oscillator parameters from the GM Timbre Editor UI, updates the active
* synthesizer program, triggers a preview note, and refreshes the audio node diagram.
* @since 1.0.0
* @async
* @return {Promise}
*/
async function tblTimbreGM(){
  var td_osc_num = document.getElementsByClassName("osc_num");
  var prog;

  for (let i = 0; i < 3; i++) {
    td_osc_num[i].innerHTML = "";
  }

  if(curCh==9){
    prog=synth.drummap[curNote-35];
  }else{
    prog=synth.program[curProg];
  }

  if(!prog)return;

  var oscs=document.getElementById("oscs").selectedIndex+1;

  EnableRow();

  prog.p = [];
  for(var i=0;i<oscs;++i) {
    prog.p.push({g:0,w:"sine",v:0,t:0,f:0,a:0,h:0,d:0,s:0,r:0,p:0,q:0,k:0});
  }
  for(var i=0;i<oscs;++i){
    prog.p[i].g=GetVal("g"+(i+1));
    prog.p[i].w=document.getElementById("w"+(i+1)).value;
    prog.p[i].v=GetVal("v"+(i+1));
    prog.p[i].t=GetVal("t"+(i+1));
    prog.p[i].f=GetVal("f"+(i+1));
    prog.p[i].a=GetVal("a"+(i+1));
    prog.p[i].h=GetVal("h"+(i+1));
    prog.p[i].d=GetVal("d"+(i+1));
    prog.p[i].s=GetVal("s"+(i+1));
    prog.p[i].r=GetVal("r"+(i+1));
    prog.p[i].p=GetVal("p"+(i+1));
    prog.p[i].q=GetVal("q"+(i+1));
    prog.p[i].k=GetVal("k"+(i+1));
  }

  if(false == synth.playing){
    kbd.setNote(1, curNote);
    synth.send([0x90+curCh,curNote,100]);
    let interval = setTimeout(() => {
      drawVertKbd();
      kbd.setNote(0, curNote);
      synth.send([0x80+curCh,curNote,0]);
      clearTimeout(interval);
    }, 500);
  }

  document.getElementById("descr_ul").innerHTML = "1. The number of pairs (generator->amplifier) - no more than 4. <br>2. Arranging the sequence of pairs (generator->amplifier) - in a chain - is conveniently carried out by looking at the Graph table.<br>3. Carrying out fine tuning of the sound - it is convenient to carry out by looking at the oscilloscope (modes g1-g4)<br>4. Custom sound settings for the selected instrument - Patch can be saved in LocalStorage";
  await audioNodesProgName()
  await audioNodesDiagram();
}

/**
* Populates the GM Timbre Editor input fields with parameters from the given program object.
* @since 1.0.0
* @param {Object} pg Synthesizer program object containing an array of oscillator parameters (p).
* @return {void}
*/
function ViewParam(pg){
  if(!pg || !pg.p)
    return;

  var oscs=pg.p.length;
  document.getElementById("oscs").selectedIndex=oscs-1;

  var o=document.getElementById("prog2").firstChild;
  while(o=o.nextSibling){
    if(o.firstChild)
      o.firstChild.disabled=(oscs>=2)?false:true;
  }
  o=document.getElementById("prog3").firstChild;
  while(o=o.nextSibling){
    if(o.firstChild)
      o.firstChild.disabled=(oscs>=3)?false:true;
  }
  o=document.getElementById("prog4").firstChild;
  while(o=o.nextSibling){
    if(o.firstChild)
      o.firstChild.disabled=(oscs>=4)?false:true;
  }
  for(var i=0;i<oscs;++i){
    document.getElementById("g"+(i+1)).value=pg.p[i].g;
    document.getElementById("w"+(i+1)).value=pg.p[i].w;
    document.getElementById("v"+(i+1)).value=pg.p[i].v;
    document.getElementById("t"+(i+1)).value=pg.p[i].t;
    document.getElementById("f"+(i+1)).value=pg.p[i].f;
    document.getElementById("a"+(i+1)).value=pg.p[i].a;
    document.getElementById("h"+(i+1)).value=pg.p[i].h;
    document.getElementById("d"+(i+1)).value=pg.p[i].d;
    document.getElementById("s"+(i+1)).value=pg.p[i].s;
    document.getElementById("r"+(i+1)).value=pg.p[i].r;
    document.getElementById("p"+(i+1)).value=pg.p[i].p;
    document.getElementById("q"+(i+1)).value=pg.p[i].q;
    document.getElementById("k"+(i+1)).value=pg.p[i].k;
  }
  ViewDef(pg);
}

/**
* Updates the UI labels, bank/preset highlights, and synthesizer program state
* whenever the active MIDI program or drum note changes.
* @since 1.0.0
* @async
* @return {Promise}
*/
async function ProgChange(){
  let prog_name = "";

  if(9 == curCh){
    prog_name = synth.getProgNameGM(1, curNote-35);
    if(prog_name){
      document.getElementById("prog_num").value = curNote;
      document.getElementById("prog_name").innerHTML = prog_name;
      document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor of program[" + curNote + "] " + prog_name;
    }else{
      document.getElementById("prog_num").value = curNote;
      document.getElementById("prog_name").innerHTML ="undefined";
      document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor";
      return;
    }
  }else{
    if("GM" == standMidi){
      prog_name = synth.getProgNameGM(0, curProg);
      if(prog_name){
        document.getElementById("prog_num").value = curProg;
        document.getElementById("prog_name").innerHTML = prog_name;
        document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor of program[" + curProg + "] " + prog_name;
      }else{
        document.getElementById("prog_num").value = curProg;
        document.getElementById("prog_name").innerHTML ="undefined";
        document.getElementById("head_soundeditorGM").innerHTML = "Timbre Editor";
        return;
      }
    }else{
      let banks = document.getElementById("banks");
      if(banks){
        let itemsBanks = banks.childNodes;
        itemsBanks.forEach(function(item, index){
          let itm = item.children[0];
          if(itm.innerHTML == curBank){
            item.style.backgroundColor = "#C3C3C3";
          }else{
            item.style.backgroundColor = "#E3E3E3";
          }
        });
      }
      prog_name = synth.getProgNameSF(curBank, curProg);
      if(prog_name){
        document.getElementById("prog_num").value = curNote;
        document.getElementById("prog_name").innerHTML = prog_name;
        document.getElementById("head_soundEditorGSXG").innerHTML = "SoundFonts Editor of program[" + curProg + "] " + prog_name;
        document.getElementById("Preset_th1").innerHTML = "Preset " + curProg;
        document.getElementById("informPanelEditor").innerHTML = "";

        await getInfoPrmSF('banks',curBank,'', 'banks');

        let presets = document.getElementById("presets");
        if(presets){
          let itemsPresets = document.getElementById("presets").childNodes;
          itemsPresets.forEach(function(item, index){
            let itm = item.children[0];
            let itmIdx = item.children[1];
            if(itm.innerHTML == prog_name){
              item.style.backgroundColor = "#C3C3C3";
              getInfoPrmSF('presets',prog_name,itmIdx.innerHTML, 'presets');
              document.getElementById("presets").scrollTop = 14 * index;
            }else{
              item.style.backgroundColor = "#E3E3E3";
            }
          });
        }
      }else{
        console.log("program: "+prog_name+" not found");
        return;
      }
    }
  }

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
}

/**
* Sets the synthesizer's audio rendering quality level and refreshes the timbre editor view.
* @since 1.0.0
* @param {number} n Quality level index.
* @return {void}
*/
function SetQuality(n){
  var pg;
  synth.quality=n;
  if(curCh==9)
    pg=synth.drummap[curNote];
  else
    pg=synth.program[curProg];
  ViewParam(pg);
}

/**
* Retrieves the numeric value of an input element by ID, defaulting to 0 if NaN.
* @since 1.0.0
* @param {string} id DOM element ID.
* @return {number} Parsed numeric value or 0.
*/
function GetVal(id){
  var s=+document.getElementById(id).value;
  if(isNaN(s))
    s=0;
  return s;
}

/**
* Opens the external English HTML documentation for LiteWebSynth in a new browser tab.
* @since 1.0.0
* @return {void}
*/
function OpenDoc(){
  let urlDoc = LiteWebSynthData.url+'doc/doc_en/litewebsynth_en.html';
  window.open(urlDoc, '_blank');
}

/**
* Toggles the visibility of the on-screen virtual MIDI keyboard.
* @since 1.0.0
* @return {void}
*/
function OpenKbd(){
  var kbd = document.getElementById("kbd");

  if( "none" == kbd.style.display) {
    kbd.style.display = "block";
  }else{
    kbd.style.display = "none";
  }
}

/**
* Saves the API2Convert master API key and GS/XG SoundFont table states to localStorage.
* @since 1.0.0
* @return {void}
*/
function saveSettings(){
  var masterAPIkey = document.getElementById("masterAPIkey");
  var soundFontsGS = document.querySelector("#tblSoundFontsGS tbody");
  var soundFontsXG = document.querySelector("#tblSoundFontsXG tbody");

  if (soundFontsGS) localStorage.setItem("soundFontsGS", soundFontsGS.innerHTML);

  if (soundFontsXG) localStorage.setItem("soundFontsXG", soundFontsXG.innerHTML);

  if(masterAPIkey) localStorage.setItem("masterAPIkey", masterAPIkey.value);

  checkStandardSF();
}

/**
* Toggles the "About" tab in the sequencer panel, displaying third-party library credits.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_about').
* @return {void}
*/
function openAbout(id){
  var stave = document.getElementById("stave");

  stave.className = "staveAbout";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_about").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    let lbl1 = document.createElement("label");
    lbl1.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl1.innerHTML = "The developer of the <a href='https://wordpress.org/plugins/LiteWebSynth/' target='_blank'>LiteWebSynth</a> synthesizer plugin uses third-party modules with his own modifications:";
    stave.appendChild(lbl1);

    let lbl2 = document.createElement("label");
    lbl2.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl2.innerHTML = "1. Controls on the front panel of the synthesizer <a href='https://g200kg.github.io/webaudio-controls/docs/detailspecs.html' target='_blank'>webaudio-controls</a>"
    stave.appendChild(lbl2);

    let lbl3 = document.createElement("label");
    lbl3.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl3.innerHTML = "2. Midi synthesizer core with a GM tone map <a href='https://g200kg.github.io/webaudio-tinysynth/soundedit.html' target='_blank'>WebAudio-TinySynth</a>"
    stave.appendChild(lbl3);

    let lbl4 = document.createElement("label");
    lbl4.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl4.innerHTML = "3. Access to online-convert.com computing resources through their API <a href='https://audio.online-convert.com/' target='_blank'>api2convert.com</a>"
    stave.appendChild(lbl4);

    let lbl5 = document.createElement("label");
    lbl5.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl5.innerHTML = "4. Software for write midi files <a href='https://github.com/jazz-soft/JZZ-midi-SMF' target='_blank'>JZZ-midi-SMF</a>"
    stave.appendChild(lbl5);

    let lbl6 = document.createElement("label");
    lbl6.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl6.innerHTML = "5. Software for reading and check MIDI files structure <a href='https://github.com/nfroidure/midifile' target='_blank'>midifile</a>"
    stave.appendChild(lbl6);

    let lbl7 = document.createElement("label");
    lbl7.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl7.innerHTML = "6. Software for reading and check SoundFonts files structure <a href='https://github.com/Mrtenz/soundfont2' target='_blank'>soundfont2</a>"
    stave.appendChild(lbl7);

    let lbl8 = document.createElement("label");
    lbl8.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl8.innerHTML = "7. Software for rendering music notation <a href='https://www.vexflow.com' target='_blank'>VexFlow</a>"
    stave.appendChild(lbl8);

    let lbl9 = document.createElement("label");
    lbl9.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl9.innerHTML = "8. Software for play soundfonts (sf2 files) <a href='https://github.com/felixroos/sfumato' target='_blank'>sfumato</a>"
    stave.appendChild(lbl9);

    let lbl10 = document.createElement("label");
    lbl10.setAttribute("style", "font-weight:normal;margin:0;line-height: 16px;");
    lbl10.innerHTML = "9. You can send comments and suggestions regarding the <a href='https://adminkov.bcr.by/midi/' target='_blank'>LiteWebSynth</a> plugin to the address: klenitskiy.oleg@mail.ru"
    stave.appendChild(lbl10);
  }
}

/**
* Toggles the "Examples" tab in the sequencer panel, listing built-in test MIDI files.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_examples').
* @return {void}
*/
function openExamples(id){
  let tbl = document.createElement("table");
  let tr;
  let th;
  let td;

  stave.className = "staveExamples";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
  }else{
    document.getElementById("btn_examples").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    tbl.id = "midi_examples";

    tr = document.createElement("tr");
    th = document.createElement("th");
    th.innerHTML = "Tools";
    tr.appendChild(th);
    th = document.createElement("th");
    th.innerHTML = "Description";
    tr.appendChild(th);
    th = document.createElement("th");
    th.innerHTML = "Upload";
    tr.appendChild(th);
    tbl.appendChild(tr);

    let btn10 = document.createElement("button");
    btn10.id  = "midi_1";
    btn10.className = "btn_sequencer_examples";
    btn10.setAttribute("style", "height:20px;");
    btn10.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Balance";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Balance in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn10);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn5 = document.createElement("button");
    btn5.id  = "midi_2";
    btn5.className = "btn_sequencer_examples";
    btn5.setAttribute("style", "height:20px;");
    btn5.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Expression";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Expression in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn5);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn6 = document.createElement("button");
    btn6.id  = "midi_3";
    btn6.className = "btn_sequencer_examples";
    btn6.setAttribute("style", "height:20px;");
    btn6.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Modulation";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Modulation in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn6);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn4 = document.createElement("button");
    btn4.id  = "midi_4";
    btn4.className = "btn_sequencer_examples";
    btn4.setAttribute("style", "height:20px;");
    btn4.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Panpos";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Panpos in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn4);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn3 = document.createElement("button");
    btn3.id  = "midi_5";
    btn3.className = "btn_sequencer_examples";
    btn3.setAttribute("style", "height:20px;");
    btn3.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "PitchBend";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using PitchBend in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn3);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn7 = document.createElement("button");
    btn7.id  = "midi_6";
    btn7.className = "btn_sequencer_examples";
    btn7.setAttribute("style", "height:20px;");
    btn7.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "SoftPedal";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using SoftPedal in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn7);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn8 = document.createElement("button");
    btn8.id  = "midi_7";
    btn8.className = "btn_sequencer_examples";
    btn8.setAttribute("style", "height:20px;");
    btn8.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Sostenuto";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Sostenuto in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn8);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn9 = document.createElement("button");
    btn9.id  = "midi_8";
    btn9.className = "btn_sequencer_examples";
    btn9.setAttribute("style", "height:20px;");
    btn9.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Sustain";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Sustain in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn9);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn1 = document.createElement("button");
    btn1.id  = "midi_9";
    btn1.className = "btn_sequencer_examples";
    btn1.setAttribute("style", "height:20px;");
    btn1.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Velocity";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Velocity in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn1);
    tr.appendChild(td);
    tbl.appendChild(tr);

    let btn2 = document.createElement("button");
    btn2.id  = "midi_10";
    btn2.className = "btn_sequencer_examples";
    btn2.setAttribute("style", "height:20px;");
    btn2.innerText = "file.mid";
    tr = document.createElement("tr");
    td = document.createElement("td");
    td.innerHTML = "Volume";
    td.setAttribute("style", "width:16%;height:20px;padding-left:5px;");
    tr.appendChild(td);
    td = document.createElement("td");
    td.innerHTML = "Example of using Volume in a MIDI file. Adjusting parameter - Tools button";
    tr.appendChild(td);
    td = document.createElement("td");
    td.setAttribute("style", "width:10%;height:20px;text-align:center;");
    td.appendChild(btn2);
    tr.appendChild(td);
    tbl.appendChild(tr);

    stave.appendChild(tbl);
  }
  initMidiTestsInterface();
}

/**
* Retrieves benchmark MIDI test files from IndexedDB, sorts them alphabetically,
* and binds click handlers to the example table buttons.
* @since 1.1.1
* @async
* @return {Promise}
*/
async function initMidiTestsInterface() {
  try {
    // 1. Retrieve the list of tests from the database (read the updated structure).
    const tests = await window.getMidiTestsList();

    // 2. We sort them alphabetically, using the new 'name' property instead of 'fileName'
    tests.sort((a, b) => {
        const nameA = String(a && a.name ? a.name : '');
        const nameB = String(b && b.name ? b.name : '');
        return nameA.localeCompare(nameB);
    });

    // 3. We map the data to the buttons with the IDs: midi_1, midi_2 ... midi_11
    tests.forEach((test, index) => {
      const btnId = `midi_${index + 1}`; // Generating ID: midi_1, midi_2...
      const btn = document.getElementById(btnId);

      if (btn) {
        btn.onclick = async () => {
          // Display the name in a text field (using the new 'name' property).
          document.getElementById("file_name_midi").value = test.name;

          // Calculating the size: check the `byteLength` of an `ArrayBuffer` or the size of a `Blob`.
          let sizeInBytes = 0;
          if (test.byteLength !== undefined) {
              sizeInBytes = test.byteLength;
          } else if (test.fileData && test.fileData.byteLength !== undefined) {
              sizeInBytes = test.fileData.byteLength;
          } else if (test.fileData && test.fileData.size !== undefined) {
              sizeInBytes = test.fileData.size;
          }

          // We display the size using your `formatBytes` function.
          document.getElementById("file_size_midi").value = formatBytes(sizeInBytes);

          try {
            // We load the binary file, passing the current 'name' property to getMidiTest.
            const buffer = await getMidiTest(test.name);
            loadMidiAdd(buffer);
            openExamples("btn_examples");
            console.log(`Test ${test.name} successfully start.`);
          } catch (err) {
            console.error("Error while playing back the test:", err);
          }
        };
      }
    });

    console.log(`The MIDI test interface has been successfully linked to the buttons. Total tests linked: ${tests.length} pcs.`);
  } catch (error) {
    console.error("Error initializing the test interface:", error);
  }
}

/**
* Toggles the "Rules" tab and fetches visual notation rule comparison images via AJAX.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_rules').
* @return {void}
*/
function openRules(id){
  var stave = document.getElementById("stave");

  stave.className = "staveRules";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_rules").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns.
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    //loader on
    let loader4 = document.createElement("div");
    loader4.className = "loader4";
    document.getElementById("stave").appendChild(loader4);

    //Get .png images of rules from server.
    var xhr = new XMLHttpRequest();
    var formData = new FormData();

    formData.append("action", "LiteWebSynth_rulesImgs");
    formData.append("nonce", LiteWebSynthData.nonce);

    xhr.open("POST", LiteWebSynthData.url_ajax);
    xhr.send(formData);

    xhr.onreadystatechange = function(){
      if (this.readyState == 4 && this.status == 200) {
        let loader4 = document.getElementsByClassName("loader4");
        if(undefined !== loader4[0]) document.getElementById("stave").removeChild(loader4[0]);

        let result = this.response.split("|");
        for(let i=0; i <= result.length; i += 2){
          let blockHead = document.createElement("div");
          blockHead.setAttribute("style", "display:flex;justify-content: space-around;width:100%;margin-bottom:10px");

          let correctHead = document.createElement("p");
          correctHead.innerHTML = "correct";
          correctHead.setAttribute("style", "width:50%;padding:0;margin:0;text-align: center;");
          blockHead.appendChild(correctHead);

          let wrongHead = document.createElement("p");
          wrongHead.innerHTML = "wrong";
          wrongHead.setAttribute("style", "width:50%;padding:0;margin:0;text-align: center;");
          blockHead.appendChild(wrongHead);

          if(result[i] && result[i+1]) stave.appendChild(blockHead);

          let blockImgs = document.createElement("div");
          blockImgs.setAttribute("style", "display:flex;justify-content: space-around;width:100%;margin-bottom:20px;");

          if(result[i] && result[i+1]) blockImgs.innerHTML = result[i]+result[i+1];

          stave.appendChild(blockImgs);
        }
      }
    };
    xhr.onerror = function(){
      console.log(this.responseText);
      return "";
    };
  }
}

/**
* Toggles the "Errors" tab to display MIDI structure and VexFlow notation validation errors.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_errors').
* @return {void}
*/
function openErrors(id){
  var stave = document.getElementById("stave");

  stave.className = "staveErrors";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_errors").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    if("" == selTrackNum && 0 == errMidi.length){
      document.getElementById("ptrTimeStave").style.display = "none";
      document.getElementById("btnsStave").style.display = "none";
      stave.className = "noSelectedTrack";
      let msg = document.createElement("label");
      msg.innerHTML = "no selected track";
      msg.setAttribute("style", "display:block;width:100%;font-size:22px;font-weight: bold;color:red;text-align:center;");
      stave.appendChild(msg);
    }else{
      drawBadNotes();
      if("" !== stave.innerHTML) {
        stave.className = "staveErrors";
      }
    }
  }
}

/**
* Renders the list of MIDI track errors and measure-specific bad notes into the stave area.
* @since 1.0.0
* @return {void}
*/
function drawBadNotes(){
  let strHead = document.createElement("p");
  strHead.innerHTML = "MIDI Stave errors:";
  strHead.id = "err_midi";
  strHead.setAttribute("style","margin:0;font-weight:bold;font-size:14px;width:100%;height:20px;");

  stave.innerHTML = "";
  stave.appendChild(strHead);

  if(0 == arrBadNotes.length && 0 == errMidi.length){
    stave.innerHTML = "no errors";
  }else{
    if(0 !== errMidi.length){
      errMidi.forEach(function(item, index){
        let str = document.createElement("p");
        str.setAttribute("style", "width:100%;margin:0;");
        str.innerHTML = item;
        stave.appendChild(str);
      });
    }

    let uniqueBadNotes = [...new Set(arrBadNotes)];
    uniqueBadNotes.forEach(function(item, index){
      let str = document.createElement("div");
      str.setAttribute("style", "display:flex;font-size:13px;color:black;width:100%;height:auto;");
      let p1 = document.createElement("p");
      p1.setAttribute("style", "width:100px;height:16px;margin:0;");
      let p2 = document.createElement("p");
      p2.setAttribute("style", "width:630px;margin:0;");

      p1.innerHTML = "Measure: "+parseInt(item[0]+1);
      p2.innerHTML = "Notes: "+item[1];

      str.appendChild(p1); str.appendChild(p2);

      stave.appendChild(str);
    });
  }
}

/**
 * Fetches the directory listing of available remote SoundFonts from the WordPress server.
 *
 * @since 1.0.0
 * @async
 * @param {string} standard MIDI synthesis standard ('GS' or 'XG').
 * @return {Promise<void>}
 */
async function getSoundFontsDirList(standard){
  var formData = new FormData();

  formData.append("action", "LiteWebSynth_soundFonts"+standard);
  formData.append("nonce", LiteWebSynthData.nonce);

  let response = await fetch(LiteWebSynthData.url_ajax, {
    method: "POST",
    body: formData
  });

  let textResponse = await response.json();

  //Create tbl Sound Fonts GS, XG
  tblSoundFonts(JSON.parse(textResponse.data), standard);
}

/**
* Formats a byte count into a human-readable string (B, KB, MB, or GB).
* @since 1.0.0
* @param {number} bytes File size in bytes.
* @return {string} Formatted size string (e.g., '1.45 MB').
*/
function formatBytes(bytes){
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Selects a SoundFont radio button row in the Settings table and updates its checked attribute.
 *
 * @since 1.0.0
 *
 * @param {string} standard MIDI standard ('GS' or 'XG').
 * @param {number} index    Row index within the table.
 * @return {void}
 */
function selRowTbl(standard,index){
  document.getElementById(standard + index).click();
  let allradio  = document.querySelectorAll(`input[name=soundFonts${standard}]`);
  let myChecked = document.querySelector(`input[name=soundFonts${standard}]:checked`);

  Array.from(allradio).forEach(function(item, index){
    if(item.id == myChecked.id){
      item.setAttribute("checked", "");
    }else{
      item.removeAttribute("checked");
    }
  });
}

/**
 * Removes a SoundFont row from the Settings table and deletes the file from IndexedDB
 * if it is stored locally.
 *
 * @since 1.0.0
 *
 * @param {string} standard MIDI standard ('GS' or 'XG').
 * @param {number} index    Row index to delete.
 * @return {void}
 */
function delRowTbl(standard,index){
  let idDel = standard + index;
  let rows;
  let tbodySF;

  if("GS" == standard){
    tbodySF = document.querySelector("#tblSoundFontsGS tbody");
  }
  if("XG" == standard){
    tbodySF = document.querySelector("#tblSoundFontsXG tbody");
  }

  rows = tbodySF.childNodes;

  Array.from(rows).forEach(function(item, index){
    let btnDel = item.querySelector(`#${idDel}`);
    if(btnDel) {
      tbodySF.removeChild(item);
      if("local" == item.cells[5].innerHTML){
        let fileName = item.cells[1].innerHTML;
        delSoundFontsFromDB(fileName);
      }
    }
  });
}

/**
 * Renders the SoundFonts management table inside the Settings panel for a given standard.
 *
 * @since 1.0.0
 *
 * @param {Object} result   Dictionary of remote SoundFont metadata objects.
 * @param {string} standard MIDI synthesis standard ('GS' or 'XG').
 * @return {void}
 */
function tblSoundFonts(result,standard){
  let stave = document.getElementById("stave");
  let tblSoundFonts = document.createElement("table");

  tblSoundFonts.id = "tblSoundFonts" + standard;

  let thead  = document.createElement("thead");
  let tbody  = document.createElement("tbody");
  let tfoot  = document.createElement("tfoot");
  let tr;
  let th;
  let td;
  let input;

  tr = document.createElement("tr");

  th  = document.createElement("th");
  th.setAttribute("colspan", 5);
  th.innerHTML = "Sound Fonts " + standard ;

  tr.appendChild(th);
  thead.appendChild(tr);
  tblSoundFonts.appendChild(thead);

  Object.keys(result).forEach(function(item, index){
    tr = document.createElement("tr");
    td  = document.createElement("td");
    input = document.createElement("input");

    // Get the last modified date string
    const lastModString = result[item].lastmod;
    // Create a Date object from the string
    const lastModDate = new Date(lastModString);
    // Format the date using toLocaleDateString()
    const formattedDate = lastModDate.toLocaleDateString();
    // You can also specify a locale and options for more control:
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    const formattedDateWithOptions = lastModDate.toLocaleDateString('en-US', options);

    input.setAttribute("style", "margin: 0 2px;cursor:pointer");
    input.setAttribute("type", "radio");
    input.setAttribute("name", "soundFonts"+standard);
    input.setAttribute("id", standard + index);
    input.setAttribute("value", result[item].name + "|"+formatBytes(result[item].size)+"|"+formattedDateWithOptions+"|remote");
    if("GS" == standard){
      input.setAttribute("onclick", `selRowTbl('GS',${index});`);
    }
    if("XG" == standard){
      input.setAttribute("onclick", `selRowTbl('XG',${index});`);
    }
    td.setAttribute("style", "padding:0;border: 1px solid black;");
    td.setAttribute("width", "5%");
    td.appendChild(input);
    tr.appendChild(td);

    td  = document.createElement("td");
    td.setAttribute("style", "cursor:pointer;border: 1px solid black");

    if("GS" == standard){
      td.setAttribute("onclick", `selRowTbl('GS',${index});`);
    }
    if("XG" == standard){
      td.setAttribute("onclick", `selRowTbl('XG',${index});`);
    }

    td.innerHTML = result[item].name;
    td.setAttribute("width", "35%");
    tr.appendChild(td);

    td  = document.createElement("td");
    td.innerHTML = formatBytes(result[item].size);
    td.setAttribute("width", "19%");
    tr.appendChild(td);

    td  = document.createElement("td");
    td.innerHTML = formattedDateWithOptions;
    td.setAttribute("width", "19%");
    tr.appendChild(td);

    td  = document.createElement("td");
    input = document.createElement("input");
    input.value = "x";
    input.setAttribute("style", "padding:0;margin:0;width:20px;background:white;color:black;");
    input.type = "button";
    input.id = "btn"+standard+index;
    input.title = "del row";

    if("GS" == standard){
      input.setAttribute("onclick", `delRowTbl('GS',${index});`);
    }
    if("XG" == standard){
      input.setAttribute("onclick", `delRowTbl('XG',${index});`);
    }

    td.setAttribute("width", "5%");
    td.setAttribute("style", "padding:0;");
    td.appendChild(input);
    tr.appendChild(td);

    td  = document.createElement("td");
    td.innerHTML = "remote";
    td.setAttribute("width", "12%");
    td.setAttribute("style", "padding:0;");
    tr.appendChild(td);
    tbody.appendChild(tr);
  });
  tblSoundFonts.appendChild(tbody);

  let th1 = document.createElement("th");
  th1.id = "add" + standard;
  th1.setAttribute("colspan", 2);
  th1.setAttribute("style", "cursor:pointer;");
  th1.innerHTML = "Add item";
  if("GS" == standard){
    th1.setAttribute("onclick", "loadPrivateSoundFonts('GS');");
  }
  if("XG" == standard){
    th1.setAttribute("onclick", "loadPrivateSoundFonts('XG');");
  }

  let th2 = document.createElement("th");
  th2.id = "clearTbl" + standard;
  th2.setAttribute("colspan", 2);
  th2.setAttribute("style", "cursor:pointer;");
  th2.innerHTML = "Clear tbl";
  if("GS" == standard){
    th2.setAttribute("onclick", "clearTblSoundFonts('GS');");
  }
  if("XG" == standard){
    th2.setAttribute("onclick", "clearTblSoundFonts('XG');");
  }

  tr = document.createElement("tr");
  tr.appendChild(th1); tr.appendChild(th2);
  tfoot.appendChild(tr);
  tblSoundFonts.appendChild(tfoot);

  let subDiv2 = document.getElementById("subDiv2");
  if("GS" == standard){
    let tblGS = document.getElementById("tblSoundFontsGS");
    if(tblGS) document.getElementById("subDiv2").removeChild(tblGS);
    subDiv2.prepend(tblSoundFonts);
  }
  if("XG" == standard){
    subDiv2.appendChild(tblSoundFonts);
  }

  //loader off
  if("GS" == standard){
    let loader1 = document.getElementsByClassName("loader1");
    if(undefined !== loader1[0]) stave.removeChild(loader1[0]);
  }
  if("XG" == standard){
    let loader2 = document.getElementsByClassName("loader2");
    if(undefined !== loader2[0]) stave.removeChild(loader2[0]);
  }
}

/**
 * Clears the SoundFont table for a specific standard, deletes matching records
 * from IndexedDB, and removes cached table HTML from localStorage.
 *
 * @since 1.0.0
 *
 * @param {string} standard The MIDI standard to clear ('GS' or 'XG').
 * @return {void}
 */
function clearTblSoundFonts(standard) {
  if (standard !== 'GS' && standard !== 'XG') return;

  const storageKey = standard === 'GS' ? 'soundFontsGS' : 'soundFontsXG';
  const tableId = standard === 'GS' ? '#tblSoundFontsGS tbody' : '#tblSoundFontsXG tbody';
  const tbody = document.querySelector(tableId);

  if (!tbody) return;

  // --- STEP 1: Collect file names from table radio buttons before clearing UI ---
  const fileNamesToDelete = Array.from(tbody.querySelectorAll('input[type="radio"]'))
      .map(input => {
          const value = input.value || '';
          return value.split('|')[0].trim();
      })
      .filter(name => name.length > 0);

  console.log(`[LWS-DB] Files prepared for deletion for standard ${standard}:`, fileNamesToDelete);

  if (fileNamesToDelete.length === 0) {
    // If table is already empty, just clean up UI and localStorage just in case
    localStorage.removeItem(storageKey);
    tbody.innerHTML = '';
    return;
  }

  // --- STEP 2: Monolithic deletion from IndexedDB using a fast cursor ---
  // FIXED: Open transaction only for the new single 'sf2_files' store
  const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
  const sf2Store = transaction.objectStore(LWS_DB.store_sf2);

  const request = sf2Store.openCursor();

  request.onsuccess = function(event) {
    const cursor = event.target.result;
    if (cursor) {
      const record = cursor.value;

      // FIXED: If the file name from the monolithic record matches our deletion list, delete it
      if (fileNamesToDelete.includes(record.name)) {
        cursor.delete();
        console.log(`[LWS-DB] Deleted file from store: ${record.name}`);
      }

      cursor.continue(); // Move to the next record
    }
  };

  transaction.oncomplete = function() {
    // --- STEP 3: Clean up UI and localStorage only after successful DB transaction ---
    localStorage.removeItem(storageKey);
    tbody.innerHTML = '';

    console.log(`[LWS-SUCCESS] Standard ${standard} cleared successfully. Deleted files count: ${fileNamesToDelete.length}`);
    console.log(`[LWS-INFO] 11 test MIDI files remain completely untouched and safe.`);
  };

  transaction.onerror = function(e) {
    console.error(`[LWS-DB] Transaction error during SoundFonts cleanup:`, e.target.error);
  };
}

/**
 * Opens a native file picker dialog allowing the user to upload local .sf2 files.
 *
 * @since 1.0.0
 *
 * @param {string} standard Target MIDI standard ('GS' or 'XG').
 * @return {void}
 */
function loadPrivateSoundFonts(standard){
  let inputSoundFont = document.createElement("input");

  inputSoundFont.setAttribute("type", "file");
  inputSoundFont.setAttribute("accept", ".sf2");
  inputSoundFont.setAttribute("onchange", `showFile(this,'${standard}');`);
  inputSoundFont.setAttribute("style", "display:none;");
  inputSoundFont.setAttribute("multiple",true);

  inputSoundFont.click();
}

/**
 * Saves user-selected local .sf2 files into IndexedDB and appends their rows
 * to the corresponding SoundFonts table in the UI.
 *
 * @since 1.0.0
 * @async
 * @param {HTMLInputElement} inputFile File input element containing selected .sf2 files.
 * @param {string}           standard  Target MIDI standard ('GS' or 'XG').
 * @return {Promise<void>}
 */
async function showFile(inputFile, standard) {
  const files = inputFile.files;
  if (!files || files.length === 0) return;

  let tbodySF;

  if("GS" == standard){
    tbodySF = document.querySelector("#tblSoundFontsGS tbody");
    //loader on
    let loader = document.createElement("div");
    loader.className = "loader1";
    document.getElementById("stave").appendChild(loader);
  }
  if("XG" == standard){
    tbodySF = document.querySelector("#tblSoundFontsXG tbody");
    //loader on
    let loader = document.createElement("div");
    loader.className = "loader2";
    document.getElementById("stave").appendChild(loader);
  }

  if (!tbodySF) return console.error(`Table for standard ${standard} not found.`);

  // We record the initial number of rows in the table.
  const count = tbodySF.childNodes.length;

  // Implementing a sequential loop instead of a destructive `forEach`.
  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    const fileBlob = new Blob([file], { type: "application/x-soundfont" });
    // === SECURE SAVING TO AN INDEXED DATABASE ===
    try {
      // A `fileObject` is itself a `Blob`. We pass it directly.
      await addSoundFontToDB(file.name, fileBlob);
    } catch (dbError) {
      console.error(`Error saving file ${file.name} to DB:`, dbError);
    }

    // === PROCESSING MODIFICATION DATE ===
    const lastModDate = new Date(file.lastModified);
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    const formattedDateWithOptions = lastModDate.toLocaleDateString('en-US', options);

    // === INTERFACE GENERATION (YOUR ORIGINAL UI FUNCTIONALITY) ===
    const currentIndex = parseInt(count + index);
    const tr = document.createElement("tr");

    // 1. Radio Button Cell.
    let td = document.createElement("td");
    td.setAttribute("style", "padding:0;");
    td.setAttribute("width", "5%");

    let input = document.createElement("input");
    input.setAttribute("style", "margin: 0 2px;cursor:pointer");
    input.setAttribute("type", "radio");
    input.setAttribute("name", "soundFonts" + standard);
    input.setAttribute("id", standard + currentIndex);
    input.setAttribute("value", `${file.name}|${formatBytes(file.size)}|${formattedDateWithOptions}|local`);
    input.setAttribute("onclick", `selRowTbl('${standard}', ${currentIndex});`);

    td.appendChild(input);
    tr.appendChild(td);

    // 2. Cell containing the file name.
    td = document.createElement("td");
    td.setAttribute("style", "cursor:pointer;");
    td.setAttribute("onclick", `selRowTbl('${standard}', ${currentIndex});`);
    td.innerHTML = file.name;
    td.setAttribute("width", "35%");
    tr.appendChild(td);

    // 3. Cell with File Size.
    td = document.createElement("td");
    td.innerHTML = formatBytes(file.size);
    td.setAttribute("width", "19%");
    tr.appendChild(td);

    // 4. Date Cell.
    td = document.createElement("td");
    td.innerHTML = formattedDateWithOptions;
    td.setAttribute("width", "19%");
    tr.appendChild(td);

    // 5. Cell with a Row-Delete Button.
    td = document.createElement("td");
    td.setAttribute("width", "5%");
    td.setAttribute("style", "padding:0;");

    let btnDel = document.createElement("input");
    btnDel.value = "x";
    btnDel.setAttribute("style", "padding:0;margin:0;width: 20px;background:white;color: black;");
    btnDel.type = "button";
    btnDel.id = "btn" + standard + currentIndex;
    btnDel.title = "del row";
    btnDel.setAttribute("onclick", `delRowTbl('${standard}', ${currentIndex});`);

    td.appendChild(btnDel);
    tr.appendChild(td);

    // 6. Cell with "local" status.
    td = document.createElement("td");
    td.innerHTML = "local";
    td.setAttribute("width", "12%");
    td.setAttribute("style", "padding:0;");
    tr.appendChild(td);

    // Add the prepared row to the table
    tbodySF.appendChild(tr);

    // Allow the interface to redraw so that the rows appear visually one after another.
    await uiRefresh();
  }
  if("GS" == standard){
    let loader1 = document.getElementsByClassName("loader1");
    if(undefined !== loader1[0]) stave.removeChild(loader1[0]);
  }
  if("XG" == standard){
    let loader2 = document.getElementsByClassName("loader2");
    if(undefined !== loader2[0]) stave.removeChild(loader2[0]);
  }
}

/**
* Toggles the "Settings" tab containing the API2Convert key input and GS/XG SoundFont tables.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_setting').
* @return {void}
*/
function openSetting(id){
  let stave = document.getElementById("stave");

  stave.className = "staveSetting";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_setting").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    let subDiv1 = document.createElement("div");
    subDiv1.id = "subDiv1";
    subDiv1.setAttribute("style", "display:flex;align-items: center;width:100%;height:25px;background:#C3C3C3;font-family: 'Arial, Helvetica, sans-serif';");

    let lblApi = document.createElement("label");
    lblApi.innerHTML = "Master API key: ";
    lblApi.setAttribute("style", "width:100px;font-weight:normal;");
    subDiv1.appendChild(lblApi);

    let input1 = document.createElement("input");
    input1.id = "masterAPIkey";
    input1.setAttribute("style", "width:250px;height: 25px;font-family: 'Arial, Helvetica, sans-serif';");
    input1.value = localStorage.getItem("masterAPIkey");
    subDiv1.appendChild(input1);

    let lblDescription = document.createElement("label");
    lblDescription.innerHTML = "Get key and insert it after registering on <a href='https://account.api2convert.com/user/apikeys' target='_blank'>api2convert.com</a> ";
    lblDescription.setAttribute("style", "width:340px;font-weight:normal;");
    subDiv1.appendChild(lblDescription);

    let btn = document.createElement("button");
    btn.id = "saveSettings";
    btn.setAttribute("title", "Save Settings");
    btn.className = "btn_sequencer";
    btn.setAttribute("style", "flex-basis: auto;align-self: flex-end;position:relative;top:5px;");
    btn.innerText = "Save Setting";
    btn.setAttribute("onclick", "saveSettings();");

    subDiv1.appendChild(btn);

    stave = document.getElementById("stave");
    stave.appendChild(subDiv1);

    let subDiv2 = document.createElement("div");
    subDiv2.id = "subDiv2";
    subDiv2.setAttribute("style", "display:flex;align-items: center;width:100%;height:100%;");
    stave.appendChild(subDiv2);

    //loader on.
    let loader = document.createElement("div");
    loader.className = "loader1";
    document.getElementById("stave").appendChild(loader);

    let tbodySoundFontsGS = localStorage.getItem("soundFontsGS");
    if("" == tbodySoundFontsGS || null == tbodySoundFontsGS) {
      getSoundFontsDirList("GS");
    }else{
      tblSoundFonts({},"GS");
      document.querySelector("#tblSoundFontsGS tbody").innerHTML = tbodySoundFontsGS;
    }

    //loader on.
    loader = document.createElement("div");
    loader.className = "loader2";
    document.getElementById("stave").appendChild(loader);

    let tbodySoundFontsXG = localStorage.getItem("soundFontsXG");
    if("" == tbodySoundFontsXG || null == tbodySoundFontsXG) {
      getSoundFontsDirList("XG");
    }else{
      tblSoundFonts({},"XG");
      document.querySelector("#tblSoundFontsXG tbody").innerHTML = tbodySoundFontsXG;
    }
  }
}

/**
* Toggles the "Report" tab and asynchronously generates a detailed track-by-track
* MIDI event report with a live progress indicator.
* @since 1.0.0
* @async
* @param {string} id Button DOM ID ('btn_report').
* @return {Promise}
*/
async function openReport(id){
  let tbl; document.createElement("table");
  let tr;
  let th;
  let td;

  let stave = document.getElementById("stave");
  stave.className = "staveReport";
  stave.innerHTML = "";
  btnTool = "";

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_report").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    tbl = document.createElement("table");
    tbl.id = "tbl_report";

    tr = document.createElement("tr");
    th = document.createElement("th");
    th.innerHTML = "Num track";
    th.setAttribute("width", "15%");
    tr.appendChild(th);
    th = document.createElement("th");
    th.innerHTML = "Length";
    th.setAttribute("width", "15%");
    tr.appendChild(th);

    th = document.createElement("th");
    th.innerHTML = "Content";
    th.setAttribute("width", "55%");
    tr.appendChild(th);

    th = document.createElement("th");
    th.innerHTML = "Execution time";
    th.setAttribute("width", "15%");
    tr.appendChild(th);
    tbl.appendChild(tr);

    tr = document.createElement("tr");

    let selTrack = document.createElement("select");
    selTrack.id = "selTrack";
    selTrack.setAttribute("size", "9");
    selTrack.setAttribute("style", "text-align: center;width:100%;height:160px;padding:0;color:black;background:#E3E3E3;overflow-y: auto;");
    selTrack.setAttribute("onclick", "selTrkIdx()");
    selTrack.setAttribute("onscroll", "scrollTrkIdx()");
    td = document.createElement("td");
    td.setAttribute("style", "padding:0;");
    td.appendChild(selTrack);
    tr.appendChild(td);

    let selLength = document.createElement("select");
    selLength.id = "selLength";
    selLength.setAttribute("size", "9");
    selLength.setAttribute("style", "text-align: center;width:100%;height:160px;padding:0;color:black;background:#E3E3E3;overflow-y: auto;");
    selLength.setAttribute("onclick", "selLengthIdx()");
    selLength.setAttribute("onscroll", "scrollLengthIdx()");
    td = document.createElement("td");
    td.setAttribute("style", "padding:0;");
    td.appendChild(selLength);
    tr.appendChild(td);

    let content = document.createElement("div");
    content.id = "trkContent";
    content.setAttribute("style", "text-align: left;width:100%;height:160px;padding:0;color:black;background:#E3E3E3;overflow-y: auto;");
    td = document.createElement("td");
    td.setAttribute("style", "padding:0;");
    td.appendChild(content);
    tr.appendChild(td);

    let runTime = document.createElement("div");
    runTime.id = "runTime";
    runTime.setAttribute("style", "display:flex;justify-content: center;align-items: center;width:100%;height:160px;padding:0;color:black;background:#E3E3E3;");
    td = document.createElement("td");
    td.setAttribute("style", "padding:0;");
    td.appendChild(runTime);
    tr.appendChild(td);

    tr.appendChild(td);
    tbl.appendChild(tr);
    stave.appendChild(tbl);

    // progressReport on.
    let progressReport = document.createElement("div");
    progressReport.className = "progress_main";
    progressReport.id = "progress_main";

    let subDiv1 = document.createElement("div");
    subDiv1.className = "progress_child";
    subDiv1.id = "progress_child";
    progressReport.appendChild(subDiv1);

    let subDiv2 = document.createElement("div");
    subDiv1.appendChild(subDiv2);

    let subSpan1 = document.createElement("span");
    subSpan1.className = "progress_value";
    subSpan1.id = "progress_value";
    progressReport.appendChild(subSpan1);

    let subSpan2 = document.createElement("span");
    subSpan2.id = "process_report";
    subSpan2.innerHTML = "wait...";
    subSpan1.appendChild(subSpan2);

    let subSpan3 = document.createElement("span");
    subSpan3.id = "process_report_add";
    subSpan3.innerHTML = "item of items";
    subSpan1.appendChild(subSpan3);

    document.getElementById("sequencer_subfooter2").appendChild(progressReport);

    let trks = document.getElementById("tracks_count").value;
    let smf  = await createFileMidi();
    let pause1;
    let pause2;

    function sleep1(ms, i, tracksCount, itemsCount) {
      document.getElementById("process_report").innerHTML = "Track:<br>" +i+" of "+tracksCount;

      let option1 = document.createElement("option");
      option1.id = "trkCount"+i;
      option1.value = i;
      option1.innerHTML = i;
      option1.setAttribute("style", "height:18px;font-weight:normal;font-size:14px;");
      document.getElementById("selTrack").appendChild(option1);

      let option2 = document.createElement("option");
      option2.id = "itemsCount"+i;
      option2.value = i;
      option2.setAttribute("style", "height:18px;font-weight:normal;font-size:14px;");
      option2.innerHTML = itemsCount;
      document.getElementById("selLength").appendChild(option2);

      return new Promise(resolve => pause1 = setTimeout(resolve, ms));
    }
    function sleep2(ms, i, itemsCount) {
      document.getElementById("process_report_add").innerHTML = i+" of "+itemsCount;

      return new Promise(resolve => pause2 = setTimeout(resolve, ms));
    }
    function formatDeltaTime(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);

      return `${String(h).padStart(2, '0')}h:${String(m).padStart(2, '0')}m:${String(s).padStart(2, '0')}s`;
    }

    let startTime = new Date().getTime();

    async function reportMidi() {
      for(let i=0; i<=trks; i++) {
        if("" == pressBtn || "btn_report" !== pressBtn){
          document.getElementById("sequencer_subfooter2").appendChild(progressReport);
          arrReport = [];
          break;
        }
        await sleep1(500, i, trks, smf[i].length);
        await clearTimeout(pause1);

        let endTime = new Date().getTime();
        let deltaTime = (endTime - startTime)/1000;
        document.getElementById("runTime").innerHTML = formatDeltaTime(deltaTime);

        for (let key in smf[i]) {
          if("" == pressBtn || "btn_report" !== pressBtn){
            document.getElementById("sequencer_subfooter2").appendChild(progressReport);
            arrReport = [];
            break;
          }
          if(0==key){
            let str = smf[i][key].toString();
            str = str.replace("<br>", "");
            if(!arrReport[i]) arrReport[i] = [];
              arrReport[i].push(str);
          }else{
            if(undefined !== smf[i][key]){
              await sleep2(50, key, smf[i].length);
              await clearTimeout(pause2);
              if(arrReport[i]) arrReport[i].push(smf[i][key].toString());
            }else{
              break;
            }
          }
        }
        smf[i] = null;
      }
      //progressReport off
      document.getElementById("sequencer_subfooter2").removeChild(progressReport);

      //Setting to initial state
      selTrack.selectedIndex = 0;
      selTrack.focus();
      selTrack.click();
    }
    reportMidi();
  }
}

/**
* Synchronizes the track length selector and displays the MIDI event log for the selected track.
* @since 1.0.0
* @return {void}
*/
function selTrkIdx(){
  if(document.getElementById("selTrack")){
    let selTrackIndex = document.getElementById("selTrack").selectedIndex;
    document.getElementById("selLength").selectedIndex = selTrackIndex;
    document.getElementById("trkContent").innerHTML = arrReport[selTrackIndex];
  }
}

/**
* Synchronizes vertical scroll position from the track number list to the track length list.
* @since 1.0.0
* @return {void}
*/
function scrollTrkIdx(){
  document.getElementById('selLength').scrollTop = document.getElementById('selTrack').scrollTop;
}

/**
* Synchronizes the track number selector and displays the MIDI event log when a length row is clicked.
* @since 1.0.0
* @return {void}
*/
function selLengthIdx(){
  if(document.getElementById("selLength")){
    let selLengthIndex = document.getElementById("selLength").selectedIndex;
    document.getElementById("selTrack").selectedIndex = selLengthIndex;
    document.getElementById("trkContent").innerHTML = arrReport[selLengthIndex];
  }
}

/**
* Synchronizes vertical scroll position from the track length list to the track number list.
* @since 1.0.0
* @return {void}
*/
function scrollLengthIdx(){
  document.getElementById('selTrack').scrollTop = document.getElementById('selLength').scrollTop;
}

/**
* Toggles the musical notation "Stave" view for the currently selected MIDI track.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_stave').
* @return {void}
*/
function openStave(id){
  var stave = document.getElementById("stave");

  stave.className = "staveStave";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  if(pressBtn == id){
    document.getElementById("ptrTimeStave").style.display = "none";
    document.getElementById("btnsStave").style.display = "none";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    document.getElementById("ptrTimeStave").style.display = "block";
    document.getElementById("btnsStave").style.display = "flex";

    stave.style.background = "#E3E3E3";
    document.getElementById("btn_stave").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    if("" == selTrackNum){
      document.getElementById("ptrTimeStave").style.display = "none";
      document.getElementById("btnsStave").style.display = "none";
      stave.className = "noSelectedTrack";
      let msg = document.createElement("label");
      msg.innerHTML = "no selected track";
      msg.setAttribute("style", "display:block;width:100%;font-size:22px;font-weight: bold;color:red;text-align:center;");
      stave.appendChild(msg);
    }else{
      stave.className = "staveStave";
      document.getElementById("ptrTimeStave").style.display = "block";
      btnsStave(clef);
    }
  }
}

/**
* Toggles the MIDI CC and velocity controller curve editor ("Tools" tab) for the selected track.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_tools').
* @return {void}
*/
function openTools(id){
  var stave = document.getElementById("stave");

  stave.className = "staveTools";
  stave.innerHTML = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_tools").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id)  pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    if("" == selTrackNum){
      let msg = document.createElement("label");
      msg.innerHTML = "no selected track";
      msg.setAttribute("style", "display:block;width:100%;font-size:22px;font-weight: bold;color:red;text-align:center;");
      stave.className = "noSelectedTrack";
      stave.appendChild(msg);
    }else{
      stave.className = "staveTools";
      let subDiv1 = document.createElement("div");
      subDiv1.id = "btns_tools";
      subDiv1.setAttribute("style", "display:flex;justify-content: flex-end;height:30px;background:#C3C3C3;position: sticky;width: 100%;");

      let btn1 = document.createElement("button");
      btn1.id = "tool1";
      btn1.className = "btn_sequencer_tools";
      btn1.innerText = "Velocity";
      btn1.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn1);

      let btn2 = document.createElement("button");
      btn2.id = "tool2";
      btn2.className = "btn_sequencer_tools";
      btn2.innerText = "Volume";
      btn2.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn2);

      let btn3 = document.createElement("button");
      btn3.id = "tool3";
      btn3.className = "btn_sequencer_tools";
      btn3.innerText = "Pitch Bend";
      btn3.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn3);

      let btn4 = document.createElement("button");
      btn4.id = "tool4";
      btn4.className = "btn_sequencer_tools";
      btn4.innerText = "Panpos";
      btn4.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn4);

      let btn5 = document.createElement("button");
      btn5.id = "tool5";
      btn5.className = "btn_sequencer_tools";
      btn5.innerText = "Expression";
      btn5.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn5);

      let btn6 = document.createElement("button");
      btn6.id = "tool6";
      btn6.className = "btn_sequencer_tools";
      btn6.innerText = "Modulation";
      btn6.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn6);

      let btn7 = document.createElement("button");
      btn7.id = "tool7";
      btn7.className = "btn_sequencer_tools";
      btn7.innerText = "SoftPedal";
      btn7.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn7);

      let btn8 = document.createElement("button");
      btn8.id = "tool8";
      btn8.className = "btn_sequencer_tools";
      btn8.innerText = "Sostenuto";
      btn8.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn8);

      let btn9 = document.createElement("button");
      btn9.id = "tool9";
      btn9.className = "btn_sequencer_tools";
      btn9.innerText = "Sustain";
      btn9.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn9);

      let btn10 = document.createElement("button");
      btn10.id = "tool10";
      btn10.className = "btn_sequencer_tools";
      btn10.innerText = "Balance";
      btn10.setAttribute("onclick", "drawTools(id);");
      subDiv1.appendChild(btn10);

      let divTools = document.createElement("div");
      divTools.id = "divTools";
      divTools.setAttribute("style", "display:flex;height:156px;width: 100%;");

      let div_cnvTools = document.createElement("div");
      div_cnvTools.id = "div_cnvTools";
      div_cnvTools.setAttribute("style", "position:relative;overflow-x:hidden;overflow-y:hidden;width:726px;");

      let cnvScaleTools = document.createElement("canvas");
      cnvScaleTools.id = "cnvScaleTools";
      cnvScaleTools.setAttribute("style", "display:block;height:152px;width:40px;background:#C3C3C3;");
      cnvScaleTools.setAttribute("height", 152);
      cnvScaleTools.setAttribute("width", 40);
      ctxScaleTools = cnvScaleTools.getContext("2d");

      let cnvTools = document.createElement("canvas");
      cnvTools.id = "cnvTools";
      cnvTools.setAttribute("style", "display:block;height:152px;background:#E3E3E3;cursor:crosshair;");
      cnvTools.setAttribute("height", 152);
      cnvTools.setAttribute("width", cnvScale.width);
      ctxTools = cnvTools.getContext("2d");

      cnvTools.removeEventListener("mousemove", updateArrDraft);
      cnvTools.addEventListener("mousemove", updateArrDraft);

      cnvTools.removeEventListener("mouseup", updateArrTool);
      cnvTools.addEventListener("mouseup", updateArrTool);

      cnvTools.removeEventListener("contextmenu", clearArrTool);
      cnvTools.addEventListener("contextmenu", clearArrTool);

      div_cnvTools.appendChild(cnvTools);

      let ptrTimeTools = document.createElement("div");
      ptrTimeTools.id = "ptrTimeTools";
      ptrTimeTools.setAttribute(
        "style",
        "position:absolute;top:0;left:0px;width:3px;height:152px;background:linear-gradient(to right, transparent 0px, red 1px, transparent 2px);cursor:ew-resize;z-index:5;"
      );
      ptrTimeTools.addEventListener("mousedown", ptrTimeToolsDragDrop);
      div_cnvTools.appendChild(ptrTimeTools);

      divTools.appendChild(cnvScaleTools);
      divTools.appendChild(div_cnvTools);

      stave.appendChild(subDiv1);
      stave.appendChild(divTools);
    }
  }
}

/**
 * Toggles the "Verify" tab and runs asynchronous MIDI note and structure verification.
 * @since 1.0.0
 * @param {string} id Button DOM ID ('btn_verify').
 * @return {void}
 */
function openVerify(id){
  var stave = document.getElementById("stave");

  stave.className = "staveVerify";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
    //progressVerify off
    let progressVerify = document.getElementById("progress_main");
    if(progressVerify) document.getElementById("sequencer_subfooter2").removeChild(progressVerify);
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_verify").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    //progressVerify on
    let progressVerify = document.createElement("div");
    progressVerify.className = "progress_main";
    progressVerify.id = "progress_main";

    let subDiv1 = document.createElement("div");
    subDiv1.className = "progress_child";
    progressVerify.appendChild(subDiv1);

    let subDiv2 = document.createElement("div");
    subDiv1.appendChild(subDiv2);

    let subSpan1 = document.createElement("span");
    subSpan1.className = "progress_value";
    progressVerify.appendChild(subSpan1);

    let subSpan2 = document.createElement("span");
    subSpan2.id = "process";
    subSpan2.innerHTML = "wait...";
    subSpan1.appendChild(subSpan2);

    document.getElementById("sequencer_subfooter2").appendChild(progressVerify);

    setTimeout(() => verifyNotes(), 100);
  }
}

/**
* Toggles the built-in user "Help" documentation panel inside the sequencer.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_help').
* @return {void}
*/
function openHelp(id){
  var stave = document.getElementById("stave");

  stave.className = "staveHelp";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_help").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    viewHelp();
  }
}

/**
* Toggles the "Export" tab for saving MIDI files or converting them to audio via API2Convert.
* @since 1.1.0
* @param {string} id Button DOM ID ('btn_export').
* @return {void}
*/
function openExport(id){
  var stave = document.getElementById("stave");

  stave.className = "staveExport";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "white";
    document.getElementById("btn_export").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    exportMid();
  }
}

/**
* Toggles the "Import" tab for WAV/MP3-to-MIDI transcription and initializes the
* TensorFlow / Basic Pitch AI model in the background.
* @since 1.1.2
* @async
* @param {string} id Button DOM ID ('btn_import').
* @return {Promise}
*/
async function openImport(id){
  var stave = document.getElementById("stave");

  stave.className = "staveImport";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "white";
    document.getElementById("btn_import").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    importAudio();

    try {
      if (!bpInstance) {
        const pluginBaseUrl = LiteWebSynthData.url.endsWith('/') ? LiteWebSynthData.url : LiteWebSynthData.url + '/';

        // ADD the /model/ subfolder to the JSON file path.
        const modelUrl = 'https://adminkov.bcr.by/model/model.json';

        console.log("Loading the AI model at:", modelUrl);

        bpInstance = await initializePitchEngine(modelUrl);
        // Unpacking the global background AI engine.
        if (bpInstance) {
          bpInstance = await bpInstance;
        } else {
          console.log("Forced AI initialization...");
          const pluginBaseUrl = LiteWebSynthData.url.endsWith('/') ? LiteWebSynthData.url : LiteWebSynthData.url + '/';
          bpInstance = await initializePitchEngine(modelUrl);
        }

        console.log("AI has been initialized in background");
      }
    } catch (error) {
      console.error(error);
    }
  }
}

/**
* Toggles live MIDI recording mode on the selected track and starts sequencer playback.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_record').
* @return {void}
*/
function openRecord(id){
  var stave = document.getElementById("stave");

  stave.className = "staveRecord";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
    synth.setRecord(false);
    synth.stopMIDI();
  }else{
    stave.innerHTML = "";
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_record").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    if("" == selTrackNum){
      stave.className = "noSelectedTrack";
      let msg = document.createElement("label");
      msg.innerHTML = "no selected track";
      msg.setAttribute("style", "display:block;width:100%;font-size:22px;font-weight: bold;color:red;text-align:center;");
      stave.appendChild(msg);
    }else{
      stave.className = "staveRecord";
      let numCh = document.getElementById("part1_"+selTrackNum+"_ch").innerHTML;
      numCh = numCh.split(":");
      curCh = parseInt(numCh[1]-1);
      ch.value = numCh[1]; //Set ch.value on pannel Synth

      //Prepare midiSynth for record
      synth.setRecord(true);
      ptrTime.style.left = 0;
      subwin_part2.scrollLeft = 0;
      rec_cur_tick = 0;
      timerRecord();
      synth.playMIDI();
    }
  }
}

/**
* Toggles the "Track Info" inspector allowing edits to track name, bank, instrument,
* MIDI channel, and viewing measure/note statistics.
* @since 1.0.0
* @param {string} id Button DOM ID ('btn_trackInfo').
* @return {void}
*/
function openTrackInfo(id){
  var stave = document.getElementById("stave");

  let tbl = document.createElement("table");
  let program = [];
  let tr;
  let th;
  let td;

  stave.className = "staveTrack";
  stave.innerHTML = "";
  btnTool = "";

  arrReport = [];

  document.getElementById("ptrTimeStave").style.display = "none";
  document.getElementById("btnsStave").style.display = "none";

  if(pressBtn == id){
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    pressBtn = "";
    stave.style.background = "#C3C3C3";
  }else{
    stave.style.background = "#E3E3E3";
    document.getElementById("btn_trackInfo").style.boxShadow =
    "inset -2px -2px 3px rgba(200, 200, 200, .6),inset 2px 2px 3px rgba(0, 0, 0, .6)";
    if(id) pressBtn = id;
    //Reset other btns.
    document.getElementById("btn_verify").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_stave").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_tools").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_help").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_report").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_export").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_import").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_record").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_setting").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_about").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_examples").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_errors").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";
    document.getElementById("btn_rules").style.boxShadow =
    "inset 2px 2px 3px rgba(255, 255, 255, .6),inset -2px -2px 3px rgba(0, 0, 0, .6)";

    if("" == selTrackNum){
      stave.className = "noSelectedTrack";
      let msg = document.createElement("label");
      msg.innerHTML = "no selected track";
      msg.setAttribute("style", "display:block;width:100%;font-size:22px;font-weight: bold;color:red;text-align:center;");
      stave.appendChild(msg);
    }else{
      stave.className = "staveTrack";
      let idPart = "part1_"+ selTrackNum +"_ch";

      tbl.id = "track_info";

      tr = document.createElement("tr");

      th = document.createElement("th");
      th.innerHTML = "Name track";
      tr.appendChild(th);

      if("GM" == standMidi){
        if(9 == curCh){
          th = document.createElement("th");
          th.innerHTML = "Instruments (note: Name)";
          tr.appendChild(th);
        }else{
          th = document.createElement("th");
          th.innerHTML = "Instruments (prog: Num)";
          tr.appendChild(th);
        }
      }else{
        if(9 == curCh){
          th = document.createElement("th");
          th.innerHTML = "Instruments (note: Name)";
          tr.appendChild(th);
        }else{
          if(9 != curCh){
            th = document.createElement("th");
            th.innerHTML = "Banks";
            tr.appendChild(th);

            th = document.createElement("th");
            th.innerHTML = "Instrument [idx] preset";
            tr.appendChild(th);
          }
        }
      }

      th = document.createElement("th");
      th.innerHTML = "Channels available";
      tr.appendChild(th);

      th = document.createElement("th");
      th.innerHTML = "Measure / Notes";
      tr.appendChild(th);

      tbl.appendChild(tr);

      tr = document.createElement("tr");

      td = document.createElement("td");
      td.id = "info_name_track";
      td.style.width = "20%";                                           //Name track
      let nameTrk = document.createElement("input");
      let idTrackName = "part1_" + selTrackNum + "_trackName";
      nameTrk.value = document.getElementById(idTrackName).innerHTML;
      nameTrk.id = "infoNameTrk";
      nameTrk.setAttribute("style","text-align:center;width:100%;font-family: 'Arial, Helvetica, sans-serif';");
      nameTrk.addEventListener("input", function(){
        document.getElementById(idTrackName).innerHTML = nameTrk.value;
      });
      td.appendChild(nameTrk);
      tr.appendChild(td);
      //------------------------------------------------------------------
      if("GM" !== standMidi && 9 != curCh){
        td = document.createElement("td");                               //Bank
        td.setAttribute("style","text-align: center;width:10%;");
        td.innerHTML = "";

        let banks = document.createElement("select");
        banks.setAttribute("size", 6);
        banks.id = "banksTrackInfo";
        banks.setAttribute("style", "text-align: center;");

        let bank;
        let banksSF = soundFont.banks;
        banksSF.forEach(function(item, index){
          bank = document.createElement("option");
          bank.id = "trkInfo_bank_"+index;
          bank.value = index;
          bank.innerHTML = index;
          bank.setAttribute("onclick", `getInfoPresets(${index})`);
          banks.appendChild(bank);
        });
        td.appendChild(banks);
        tr.appendChild(td);
      }
      //------------------------------------------------------------------
      td = document.createElement("td");                                //Instrument
      td.id = "info_track_instrument";
      let instruments = document.createElement("select");
      instruments.setAttribute("size", 6);
      instruments.id = "instruments";

      if("GM" == standMidi || 9 == curCh){
        td.style.width = "30%";
        td.setAttribute("style","text-align: center;padding: 3px;");
        let option1;

        if(9 == curCh){
          program = synth.drummap;
        }else{
          program = synth.program;
        }
        program.forEach(function(item, index){
          option1 = document.createElement("div");
          option1.setAttribute("style", "display:flex;width:100%;border:none;height:18px;");
          option1.id = "option1_"+index;
          option1.value = index;

          let p1 = document.createElement("p");
          p1.setAttribute("style", "display:block;width:80%;margin:0;");
          if(9 !== curCh){
            p1.innerHTML = synth.getProgNameGM(0, index);
          }else{
            p1.innerHTML = synth.getProgNameGM(1, index);
          }

          let opt = document.createElement("option");
          opt.innerHTML = p2.innerHTML;
          opt.setAttribute("style", "display:block;width:20%;margin:0;");
          if(9 !== curCh){
            opt.innerHTML = index;
          }else{
            opt.innerHTML = synth.arrNotes[index+14];
          }
          option1.appendChild(p1); option1.appendChild(opt);

          if(9 !== curCh){
            let idInstrument = "";
            let progNum = "";
            idInstrument = "part1_" + selTrackNum + "_instr";
            progNum = document.getElementById(idInstrument).innerHTML.split(":");
            progNum = progNum[1].slice(0, -1);

            //get preset selectedIndex.
            instruments.selectedIndex = progNum;
            option1.setAttribute("onclick", `getInfoInstr('${idInstrument}','${p1.innerHTML}','${opt.innerHTML}')`);
          }

          instruments.appendChild(option1);
        });
      }else{
        td.style.width = "25%";
        td.setAttribute("style","padding: 3px;");
      }

      td.appendChild(instruments);
      tr.appendChild(td);

      //------------------------------------------------------------------
      td = document.createElement("td");
      td.id = "info_track_channel";
      td.style.width = "20%";                                             //Channel
      let channels = document.createElement("select");
      channels.setAttribute("size", 6);
      channels.id = "channels";

      let idChannel = "part1_" + selTrackNum + "_ch";
      let chOld = document.getElementById(idChannel).innerHTML.split(":");
      chOld = chOld[1].trim();

      let option2;
      let freeChannels = synth.getChannelsFree();
      freeChannels.forEach(function(item, index){
        option2 = document.createElement("option");
        option2.setAttribute("style", "height:18px;");
        option2.id = "option2_"+index;
        option2.value = index;
        option2.innerHTML = "channel number:" + parseInt(item+1);
        let idInstrument = "part1_" + selTrackNum + "_ch";
        let channel = document.getElementById(idInstrument);
        option2.addEventListener("click", function(){
          let chNew = channels.options[channels.selectedIndex].text.split(":");
          chNew = chNew[1].trim();
          channel.innerHTML = "Channel:" + chNew;
          //Update channelsFree.
          synth.updateChannelsFree(chOld, chNew);
          if(10 == chNew) document.getElementById("part1_" + selTrackNum + "_instr").innerHTML = "Standard Drum Kit";
        });
        channels.appendChild(option2);
      });
      td.appendChild(channels);
      tr.appendChild(td);
      //-------------------------------------------------------------------
      td = document.createElement("td");
      td.style.width = "20%";                                              //measure_notes

      let measure_notes = document.createElement("select");
      measure_notes.setAttribute("size", 6);
      measure_notes.id = "info_track_measure_notes";

      let option3;
      let count = 0;
      arrVexFlow.forEach(function(item, index){
        option3 = document.createElement("option");
        option3.setAttribute("style", "height:18px;");
        option3.id = "option3_"+index;
        option3.value = index;

        let measure = item[0];
        let notes = item[1].split(",");
        notes.forEach(function(itm, idx){
          if(-1 !== itm.indexOf(" ")){
            let sub_itm = itm.split(" ");
            count += sub_itm.length;
          }else{
            count += 1;
          }
        });
        option3.innerHTML += "&nbsp;measure:"+parseInt(measure+1)+"&nbsp;"+"&nbsp; notes:"+count+"<br>";
        count = 0;
        measure_notes.appendChild(option3);
      });
      td.appendChild(measure_notes);
      tr.appendChild(td);

      tbl.appendChild(tr);
      stave.appendChild(tbl);

      if("GM" !== standMidi && 9 != curCh){
        let banks = document.getElementById("banksTrackInfo").childNodes;
        let selIndexBank = 0;
        for(let i=0; i < banks.length; i++){
          if(banks[i].value == curBank){
            selIndexBank = i;
            break;
          }
        }
        document.getElementById("banksTrackInfo").selectedIndex = selIndexBank;
        getInfoPresets(curBank);

        let instruments = document.getElementById("instruments").childNodes;
        let selIndexInstr = 0;
        for(let i=0; i < instruments.length; i++){
          let instr = instruments[i].lastChild.innerHTML;
          instr = instr.split(" ");
          instr = parseInt(instr[1]);
          if(instr == curProg){
            selIndexInstr = i;
            break;
          }
        }
        document.getElementById("instruments").selectedIndex = selIndexInstr;
      }
    }
  }
}

/**
* Populates the instrument selector list with presets belonging to the chosen SoundFont bank.
* @since 1.0.0
* @param {number} selIndex Selected bank index.
* @return {void}
*/
function getInfoPresets(selIndex){
  let obj = soundFont.banks;
  let program = obj[selIndex].presets.filter(element => element !== null);
  let option1;

  instruments.innerHTML = "";
  curBank = selIndex;

  program.forEach(function(item, index){
    option1 = document.createElement("div");
    option1.setAttribute("style", "display:flex;width:100%;border:none;");
    option1.id = "option1_"+index;
    option1.value = index;

    let p1 = document.createElement("p");
    p1.setAttribute("style", "display:block;width:70%;margin:0;color:black;");
    p1.innerHTML = item.header.name;

    let opt = document.createElement("option");
    opt.innerHTML = p2.innerHTML;
    opt.setAttribute("style", "display:block;width:30%;margin:0;color:black;");
    if(9 !== curCh){
      opt.innerHTML = "["+index+"] "+item.header.preset;
    }else{
      opt.innerHTML = item.header.preset;
    }
    option1.appendChild(p1); option1.appendChild(opt);

    let idInstrument = "";
    let progNum = "";
    idInstrument = "part1_" + selTrackNum + "_instr";

    //get preset selectedIndex.
    option1.setAttribute("onclick", `getInfoInstr('${idInstrument}','${p1.innerHTML}','${opt.innerHTML}')`);

    instruments.appendChild(option1);
  });
}

/**
* Applies the selected instrument name, bank, and preset number to the active sequencer track.
* @since 1.0.0
* @param {string} idInstrument DOM ID of the track's instrument label.
* @param {string} prm1         Selected instrument or preset name.
* @param {string} prm2         Program number or formatted '[index] preset' string.
* @return {void}
*/
function getInfoInstr(idInstrument, prm1, prm2){
  let instruments = document.getElementById("instruments").childNodes;

  if("GM" == standMidi){
    document.getElementById(idInstrument).innerHTML = prm1 + " (prog:" +prm2+ ")";
    document.getElementById("instruments").selectedIndex = prm2;
  }else{
    let selIndexInstr = 0;
    for(let i=0; i < instruments.length; i++){
      if(instruments[i].value == curProg){
        selIndexInstr = i;
        break;
      }
    }
    let numId = idInstrument.slice(0, -5);
    document.getElementById(idInstrument).innerHTML = prm1;
    document.getElementById(numId+"elemBank").innerHTML = "bank:"+curBank;

    prm2 = prm2.split(" ");

    document.getElementById(numId+"elemPreset").innerHTML = "preset:"+prm2[1];
    prm2[0] = prm2[0].replace(/\[|\]/g, '');
    document.getElementById("instruments").selectedIndex = prm2[0];
  }
}

/**
* Toggles the visibility of the GM/GS/XG Timbre and SoundFont Editor window.
* @since 1.0.0
* @return {void}
*/
function OpenEditor(){
  var win_edit = document.getElementById("win_edit");

  if("none" == win_edit.style.display) {
    win_edit.style.display = "flex";
  }else{
    win_edit.style.display = "none";
  }
}

/**
* Toggles the visibility of the interactive Web Audio API node routing diagram canvas.
* @since 1.0.0
* @return {void}
*/
function OpenGraph(){
  var audiograph = document.getElementById("audiograph");

  if("GM" !== standMidi && 9 !== curCh) drawMetaDataSF2();

  if("none" == audiograph.style.display) {
    audiograph.style.display = "block";
  }else{
    audiograph_node_click = 0;
    audiograph.style.display = "none";
  }
}

/**
* Toggles the visibility of the main multi-track MIDI Sequencer window.
* @since 1.0.0
* @return {void}
*/
function winSequencer(){
  var win_sequencer = document.getElementById("win_sequencer");

  if(undefined == synth.getMidiSrc()) return;

  if ("flex" == win_sequencer.style.display) {
    win_sequencer.style.display = "none";
    selTrackNum = "";
    synth.setChannelSel("");
  }else{
    win_sequencer.style.display = "flex";
    Sequencer();
    resetAllBtns();
    document.getElementById("btn_errors").className = "btn_sequencer";
  }
}

/**
* Builds the multi-track UI rows (volume, pan, mute/solo speakers, channel labels)
* and renders the piano roll grid, time scale, and MIDI notes.
* @since 1.0.0
* @return {void}
*/
function Sequencer(){
  if(!synth) return;
  var srcMidi  = synth.getMidiSrc();
  var win_part1 = document.getElementById("win_part1");
  var standard = document.getElementById("standardMidi").querySelector(`webaudio-switch[name=standard][value='1']`);
  var typeMidi = synth.getTypeMidi();
  var tracksCount = 0;

  standard = standard.id;

  midiFile = new MIDIFile(srcMidi);

  if(0 == typeMidi){
    tracksCount = getTracksInfo().length;
  }else if(1 == typeMidi || 2 == typeMidi){
    tracksCount = midiFile.header.getTracksCount();
  }

  win_part1.innerHTML = "";

  for(let i=1; i < tracksCount; ++i ) {
    let div_rec = document.createElement("div");
    let sub_div1 = document.createElement("div");
    let sub_div2 = document.createElement("div");

    div_rec.id  = "part1_" + i;
    div_rec.setAttribute("onclick", `selTrack(${i});`);
    div_rec.style.width  = win_part1.style.width - 10;
    div_rec.setAttribute("style", "display:flex;flex-direction: column;align-items: flex-start;margin-left: 2px;padding-left:2px;font-size:12px;color:black;height:59px;background:#C1C1C1;border:1px solid black;margin-top:1px;");

    let trackName = document.createElement("div");
    trackName.setAttribute("style", "display:flex;width:100%;");

    let element = document.createElement("label");
    element.innerHTML = "Track no name";
    element.id = "part1_" + i + "_trackName";
    element.type = "text";
    element.placeholder  ="Name track";
    trackName.appendChild(element);

    if("GM" == standMidi){
      element.setAttribute("style", "font-size:12px;color:black;width:100%;height:18px;cursor:pointer;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;margin: 0;font-weight: normal;");
    }else{
      element.setAttribute("style", "font-size:12px;color:black;width:40%;height:18px;cursor:pointer;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;margin: 0;font-weight: normal;");
    }
    let elemBank = document.createElement("label");
    elemBank.innerHTML = "bank:0";
    elemBank.id = "part1_" + i + "_elemBank";
    elemBank.setAttribute("style", "font-size:12px;color:black;width:28%;height:18px;cursor:pointer;margin: 0;font-weight: normal;");
    trackName.appendChild(elemBank);
    if("GM" == standMidi){
      elemBank.style.visibility = "hidden";
    }else{
      elemBank.style.visibility = "visible";
    }
    let elemPreset = document.createElement("label");
    elemPreset.innerHTML = "preset:0";
    elemPreset.id = "part1_" + i + "_elemPreset";
    elemPreset.setAttribute("style", "font-size:12px;color:black;width:28%;height:18px;cursor:pointer;margin: 0;font-weight: normal;");
    trackName.appendChild(elemPreset);
    if("GM" == standMidi){
      elemPreset.style.visibility = "hidden";
    }else{
      elemPreset.style.visibility = "visible";
    }

    div_rec.appendChild(trackName);

    sub_div1.setAttribute("style", "display:flex;flex-direction: row;align-items:center;justify-content: space-between;width:100%;");

    element = document.createElement("label");
    element.id = "part1_" + i + "_instr";
    element.innerHTML = "Instrument: ";
    element.setAttribute("style", "font-size:12px;color:black;width:100%;height:18px;cursor:pointer;white-space: nowrap;margin: 0;font-weight: normal;");
    sub_div1.appendChild(element);

    let img0 = new Image(32, 32);
    img0.src = speaker.src;
    img0.setAttribute("id","speaker_" + i);
    img0.setAttribute("onclick","speaker_on_off(id);");
    img0.setAttribute("width",32);
    img0.setAttribute("height",32);
    img0.setAttribute("class","speakers");
    img0.setAttribute("style","display:block;width:16px;height:16px;cursor:pointer;");
    sub_div1.appendChild(img0);

    let img1 = new Image(32, 32);
    img1.src = speaker_on.src;
    img1.setAttribute("id","speakerOn_" + i);
    img1.setAttribute("onclick","speaker_on_off(id);");
    img1.setAttribute("width",32);
    img1.setAttribute("height",32);
    img1.setAttribute("class","speakers");
    img1.setAttribute("style","display:none;width:16px;height:16px;cursor:pointer;");
    sub_div1.appendChild(img1);

    let img2 = new Image(32, 32);
    img2.src = speaker_off.src;
    img2.setAttribute("id","speakerOff_" + i);
    img2.setAttribute("onclick","speaker_on_off(id);");
    img2.setAttribute("width",32);
    img2.setAttribute("height",32);
    img2.setAttribute("class","speakers");
    img2.setAttribute("style","display:none;width:16px;height:16px;cursor:pointer;");
    sub_div1.appendChild(img2);

    div_rec.appendChild(sub_div1);

    sub_div2.setAttribute("class", "sub_div_part1");
    sub_div2.id  = "sub_div_" + i;
    sub_div2.setAttribute("style", "display:flex;flex-direction: row;align-items:center;justify-content: space-between;width:100%;");

    element = document.createElement("label");
    element.id = "part1_"+i+"_ch";
    element.className = "lbl_ch";
    element.innerHTML = "Channel:";
    element.setAttribute("style", "width:75px;margin: 0;font-weight: normal;border: none;");
    sub_div2.appendChild(element);

    element = document.createElement("label");
    element.className = "lbl_ch";
    element.innerHTML = "Vol:";
    element.setAttribute("style", "width:20px;margin-left:5px;margin: 0;font-weight: normal;border: none;");
    sub_div2.appendChild(element);

    element = document.createElement("input");
    element.id="part1_"+i+"_vol";
    element.type = "range";
    element.min = "0";
    element.max = "127";
    element.value = "64";
    element.className = "slider_ch";
    element.setAttribute("onclick","sliders_vol(id);");
    sub_div2.appendChild(element);

    element = document.createElement("label");
    element.className = "lbl_ch";
    element.innerHTML = "Pan:";
    element.setAttribute("style", "width:25px;margin-left:5px;margin: 0;font-weight: normal;border: none;");
    sub_div2.appendChild(element);

    element = document.createElement("input");
    element.id="part1_"+i+"_pan";
    element.type = "range";
    element.min = "0";
    element.max = "127";
    element.value = "64";
    element.className = "slider_ch";
    element.setAttribute("style", "margin-right:5px;");
    element.setAttribute("onclick","sliders_pan(id);");
    sub_div2.appendChild(element);

    div_rec.appendChild(sub_div2);

    win_part1.appendChild(div_rec);
  }

  drawRangeNotes();
  drawHeaderInfo();
  drawTrackInfo();
  drawNotesStrip();
  drawTimeScale();
  drawNotesSong();

  initViewportScroll();

  let div_rangeNotes_part2 = document.getElementById("div_rangeNotes_part2");
  subwin_part2.addEventListener("scroll", () => {
    div_rangeNotes_part2.scrollTop = subwin_part2.scrollTop;
  });

  //Restore previous values
  subwin_part2.scrollTop = changedDataParams.scrollTop;
  subwin_part2.scrollLeft = changedDataParams.scrollLeft;
  if(changedDataParams.selTrackId)selTrack(changedDataParams.selTrackId);
}

/**
* Enables or disables the sequencer zoom/scale control depending on whether playback is active.
* @since 1.0.0
* @return {void}
*/
function SequencerScale(){
  if(synth){
    if (true == synth.playing) {
      document.getElementById("scale").setAttribute("style","pointer-events:none;opacity:0.9;background-color: #f2f2f2;color: #999;cursor:not-allowed;position:absolute;display:flex;justify-content: space-evenly;align-items: center;height:14px;width:40px;overflow: hidden;font-weight:bold;font-size:14px;top:-14px;left:208px;border: 1px solid black;background:#C3C3C3;");
    }else{
      document.getElementById("scale").setAttribute("style","pointer-events:auto;opacity:1;background-color:transparent;color:black;cursor:pointer;position:absolute;display:flex;justify-content: space-evenly;align-items: center;height:14px;width:40px;overflow: hidden;font-weight:bold;font-size:14px;top:-14px;left:208px;border: 1px solid black;background:#C3C3C3;");
    }
  }
}

/**
 * Sends a MIDI Control Change #64 (Damper Pedal / Sustain) message to the active channel.
 *
 * @since 1.0.0
 *
 * @param {boolean} b True to engage sustain (127), false to release (0).
 * @return {void}
 */
function Sustain(b){
  synth.send([0xb0+curCh,64,b?127:0]);
}

/**
* Detects mouse hover over Web Audio API nodes on the audio graph canvas and updates
* the cursor style and hovered node identifier.
* @since 1.0.0
* @param {MouseEvent} e Canvas mousemove event object.
* @return {void}
*/
function audiograph_check_pos(e){
  let audiograph = document.getElementById("audiograph");
  let ctx = audiograph.getContext("2d");

  audiograph.style.cursor = "default";
  audiograph_node = "";

  let mouseX = e.offsetX;
  let mouseY = e.offsetY;

  let nodeName = Nodes_pos.node;
  let nodeXY;
  let nodeX;
  let nodeY;

  for (let i = 0; i < Nodes_pos.length; i++) {
    nodeName = Nodes_pos[i].node.split(" ");
    nodeXY   = Nodes_pos[i].posXY.split(",");
    nodeX    = parseInt(nodeXY[0]);
    nodeY    = parseInt(nodeXY[1]);

    switch(nodeName[0]) {
      case "GainNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.GainNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.GainNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = Nodes_pos[i].node;
        }
        break;
      case "OscillatorNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.OscillatorNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.OscillatorNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = Nodes_pos[i].node;
        }
        break;
      case "AudioBufferSourceNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.AudioBufferSourceNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.AudioBufferSourceNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = Nodes_pos[i].node;
        }
        break;
      case "StereoPannerNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.StereoPannerNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.StereoPannerNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = Nodes_pos[i].node;
        }
        break;
      case "AudioWorkletNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.AudioWorkletNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.AudioWorkletNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = Nodes_pos[i].node;
        }
        break;
    }
  }

  for (let i = 0; i < NodesCtx_pos.length; i++) {
    nodeName = NodesCtx_pos[i].node.split(" ");
    nodeXY   = NodesCtx_pos[i].posXY.split(",");
    nodeX    = parseInt(nodeXY[0]);
    nodeY    = parseInt(nodeXY[1]);

    switch(nodeName[0]) {
      case "GainNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.GainNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.GainNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = NodesCtx_pos[i].node;
        }
        break;
      case "ConvolverNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.ConvolverNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.ConvolverNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = NodesCtx_pos[i].node;
        }
        break;
      case "DynamicsCompressorNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.DynamicsCompressorNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.DynamicsCompressorNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = NodesCtx_pos[i].node;
        }
        break;
      case "AnalyserNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.AnalyserNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.AnalyserNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = NodesCtx_pos[i].node;
        }
        break;
      case "AudioDestinationNode":
        if (nodeX < mouseX && mouseX < nodeX + parseInt(Nodes_size.AudioDestinationNode.x) &&
          nodeY < mouseY && mouseY < nodeY + parseInt(Nodes_size.AudioDestinationNode.y)) {
          audiograph.style.cursor = "pointer";
          audiograph_node = NodesCtx_pos[i].node;
        }
        break;
    }
  }
}

/**
* Displays contextual help descriptions for each column header in the GM Timbre Editor.
* @since 1.0.0
* @param {string} id DOM ID of the clicked table header (soundeditorGM_th1 to th13).
* @return {void}
*/
function soundeditorGM_info(id){
  let descr_ul = document.getElementById("descr_ul");
  let img_ahdsr   = document.getElementById("img_ahdsr");

  img_ahdsr.style.display = "none";

  switch(id){
    case "soundeditorGM_th1":
      let li1_1 = document.createElement("li");
      let li1_2 = document.createElement("li");

      li1_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");
      li1_2.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");

      li1_1.innerHTML = "<b>g0</b>: output destination - final output";
      li1_2.innerHTML = "<b>gn</b>: output destination - to specified osc";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li1_1);
      descr_ul.appendChild(li1_2);
      break;
    case "soundeditorGM_th2":
      let li2_1 = document.createElement("li");
      let li2_2 = document.createElement("li");
      let li2_3 = document.createElement("li");
      let li2_4 = document.createElement("li");

      li2_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");
      li2_2.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");
      li2_3.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");
      li2_4.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;z-index: 1");

      li2_1.innerHTML = "w: waveform - (basic waveforms): sine/sawtooth/square/triangle";
      li2_2.innerHTML = "w: waveform - (summing 1-4 harmonics): w9999";
      li2_3.innerHTML = "w: waveform - (white noise): n0";
      li2_4.innerHTML = "w: waveform - (metalic noise): n1";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li2_1);
      descr_ul.appendChild(li2_2);
      descr_ul.appendChild(li2_3);
      descr_ul.appendChild(li2_4);
      break;
    case "soundeditorGM_th3":
      let li3_1 = document.createElement("li");

      li3_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li3_1.innerHTML = "volume";

      descr_ul.innerHTML= "";
      descr_ul.appendChild(li3_1);
      break;
    case "soundeditorGM_th4":
      let li4_1 = document.createElement("li");

      li4_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li4_1.innerHTML = "tune factor according to note#";

      descr_ul.innerHTML= "";
      descr_ul.appendChild(li4_1);
      break;
    case "soundeditorGM_th5":
      let li5_1 = document.createElement("li");

      li5_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li5_1.innerHTML = "fixed frequency in Hz";

      descr_ul.innerHTML= "";
      descr_ul.appendChild(li5_1);
      break;
    case "soundeditorGM_th6":
      let li6 = document.createElement("li");

      li6.setAttribute("style", "margin-left: 20px;line-height:1;cursor:pointer;");
      li6.classList.add("AHDSR");

      li6.innerHTML = "<b>Attack</b>: This is the first stage, during which the control voltage rises from its initial value (usually zero) to its peak value. The attack time determines how quickly this rise occurs, with shorter attack times producing a faster, more immediate onset of the sound, and longer attack times creating a slower, more gradual increase in amplitude or other parameter.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li6);
      break;
    case "soundeditorGM_th7":
      let li7 = document.createElement("li");

      li7.setAttribute("style", "margin-left: 20px;line-height:1;cursor:pointer;");
      li7.classList.add("AHDSR");

      li7.innerHTML = "<b>Hold</b>: This is the second stage, during which the control voltage remains at its peak value for a specified period. The hold time determines the duration of this constant level, allowing for a sustained peak before the envelope proceeds to the decay stage.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li7);
      break;
    case "soundeditorGM_th8":
      let li8 = document.createElement("li");

      li8.setAttribute("style", "margin-left: 20px;line-height:1;cursor:pointer;");
      li8.classList.add("AHDSR");

      li8.innerHTML = "<b>Decay</b>: This is the third stage, during which the control voltage falls from its peak value to the sustain level. The decay time determines how quickly this decrease occurs, with shorter decay times producing a faster transition, and longer decay times resulting in a slower, more gradual change.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li8);
      break;
    case "soundeditorGM_th9":
      let li9 = document.createElement("li");

      li9.setAttribute("style", "margin-left: 20px;line-height:1;cursor:pointer;");
      li9.classList.add("AHDSR");

      li9.innerHTML = "<b>Sustain</b>: This is the fourth stage, during which the control voltage remains at a constant level while a note is held or a gate signal is active. The sustain level determines the amplitude or intensity of the sound during this stage, with higher sustain levels resulting in louder or more pronounced sounds, and lower sustain levels producing quieter or more subdued sounds.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li9);
      break;
    case "soundeditorGM_th10":
      let li10 = document.createElement("li");

      li10.setAttribute("style", "margin-left: 20px;line-height:1;cursor:pointer;");
      li10.classList.add("AHDSR");

      li10.innerHTML = "<b>Release</b>: This is the final stage, during which the control voltage falls from the sustain level back to its initial value after a note is released or the gate signal is deactivated. The release time determines how quickly this decrease occurs, with shorter release times producing a faster, more abrupt fade-out of the sound, and longer release times resulting in a slower, more gradual decay.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li10);
      break;
    case "soundeditorGM_th11":
      let li11_1 = document.createElement("li");
      let li11_2 = document.createElement("li");

      li11_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");
      li11_2.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li11_1.innerHTML= "<b>setBend(ch, val, t)</b>: Set pitch bend state. Notes in this channel are all affected to this pitch modification. val range is 0 to 16384 and the center with no bend is 8192. sensitivity is depends on setBendRange() setting. Default state is 8192.";
      descr_ul.appendChild(li11_1);

      li11_2.innerHTML= "<b>setBendRange(ch, val)</b>: Set bend sensitivity for that channel. val unit is 100/127 cent. That means +-1 octave if 0x600, +-1 semitone if 0x80. Default value is 0x100 that means +-200 cent (2 semitone) range.";

      descr_ul.innerHTML = "";
      descr_ul.appendChild(li11_1);
      descr_ul.appendChild(li11_2);

      break;
    case "soundeditorGM_th12":
      let li12_1 = document.createElement("li");

      li12_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li12_1.innerHTML = "pitch bend speed factor";

      descr_ul.innerHTML= "";
      descr_ul.appendChild(li12_1);
      break;
    case "soundeditorGM_th13":
      let li13_1 = document.createElement("li");

      li13_1.setAttribute("style", "margin-left: 20px;line-height:1;cursor:default;");

      li13_1.innerHTML = "volume key tracking factor";

      descr_ul.innerHTML= "";
      descr_ul.appendChild(li13_1);
      break;
  }
}

/**
* Toggles between the text parameter description list and the visual AHDSR envelope diagram.
* @since 1.0.0
* @return {void}
*/
function view_ahdsr_img() {
  let descr_ul  = document.getElementById("descr_ul");
  let descr_li  = document.getElementById("descr_ul");
  let img_ahdsr = document.getElementById("img_ahdsr");

  if("GM" !== standMidi) return;

  if (descr_li){
    if("none" == img_ahdsr.style.display) {
      descr_ul.style.display = "none";
      img_ahdsr.style.display = "block";
    }else{
      descr_ul.style.display = "flex";
      img_ahdsr.style.display = "none";
    }
  }else{
    descr_ul.style.display = "flex";
    img_ahdsr.style.display = "none";
  }
}

/**
* Loads a custom GM timbre patch for the current program from localStorage.
* @since 1.0.0
* @return {void}
*/
function patchLoad(){
  let patch = document.getElementById("patch");
  let str = localStorage.getItem("Prog_"+curProg+"_patch");
  let pg = {};

  pg.name = document.getElementById("prog_name").innerHTML;
  let arr = str.split(";");
  arr.forEach(function(item, index){
    arr[index] = JSON.parse(item);
  });
  pg.p = arr;

  ViewParam(pg);
  tblTimbreGM();

  patch.value = str;
  //Working with patch...

  inform_panel.style.color = "#A0A378";
  inform_panel.innerHTML = "Patch loaded from local storage";
}

/**
* Saves the current GM timbre patch string to localStorage.
* @since 1.0.0
* @return {void}
*/
function patchSave(){
  let patch = document.getElementById("patch");

  localStorage.setItem("Prog_"+curProg+"_patch",patch.value);

  inform_panel.style.color = "#A0A378";
  inform_panel.innerHTML = "Patch saved to local storage";
}

/**
* Deletes the saved custom GM timbre patch for the current program from localStorage.
* @since 1.0.0
* @return {void}
*/
function patchDelete(){
  let patch = document.getElementById("patch");

  localStorage.removeItem("Prog_"+curProg+"_patch");

  inform_panel.style.color = "#A0A378";
  inform_panel.innerHTML = "Patch delete from local storage";
}

/**
 * Switches the active synthesizer standard between GM, GS, and XG, resets playback
 * state, and initializes the corresponding timbre editor and SoundFont engine.
 *
 * @since 1.0.0
 *
 * @param {string} id Standard identifier ('GM', 'GS', or 'XG').
 * @return {void}
 */
function selStandMidi(id){
  let itemsGS = localStorage.getItem("soundFontsGS");
  let itemsXG = localStorage.getItem("soundFontsXG");

  curBank = 0;
  curPreset = 0;
  curNote = 60;
  curProg = 0;
  curOct  = 0;
  curCh = 0;

  prog.value = 0;
  prog_num.value = 0;

  let keyNum = synth.arrNotes[curNote-21];
  document.getElementById("shotBtn").innerHTML= (keyNum) ? keyNum :"--";

  if(true == synth.playing) synth.stopMIDI();

  standMidi = id;
  synth.setStandMidi(standMidi);

  resetOscillographState();
  resetAllBtns();

  switch(id){
    case "GM":
      document.getElementById("soundeditorGM").style.display = "table";
      document.getElementById("sf2editor").style.display = "none";

      document.getElementById("GM").setAttribute("value",1);
      document.getElementById("GM").value = 1;
      document.getElementById("GM").checked = true;

      document.getElementById("GS").setAttribute("value",0);
      document.getElementById("GS").value = 0;
      document.getElementById("XG").setAttribute("value",0);
      document.getElementById("XG").value = 0;

      ProgChange();
      tblTimbreGM();
      Sequencer();

      inform_panel.style.color = "#A0A378";
      inform_panel.innerHTML = "GM tones map installed.";
      break;
    case "GS":
      document.getElementById("soundeditorGM").style.display = "none";
      document.getElementById("sf2editor").style.display = "block";
      document.getElementById("soundEditorGSXG").style.display = "table";
      document.getElementById("descr_ul").style.display = "flex";

      document.getElementById("GS").setAttribute("value",1);
      document.getElementById("GS").value = 1;
      document.getElementById("GS").checked = true;

      document.getElementById("GM").setAttribute("value",0);
      document.getElementById("GM").value = 0;
      document.getElementById("XG").setAttribute("value",0);
      document.getElementById("XG").value = 0;

      let valGS = document.getElementById("GS").getAttribute("soundfonts");
      if(null !== valGS){
        let tblBody = document.querySelector("#soundEditorGSXG tbody");
        tblBody.innerHTML = "";
        //loader on
        let loader3 = document.createElement("div");
        loader3.className = "loader3";
        document.getElementById("sf2editor").appendChild(loader3);

        valGS = valGS.split("|");

        let fileNameSF = valGS[0];
        let fileLocation = valGS[3];
        initializeLiteWebSynth(standMidi, fileNameSF, fileLocation);
      }
      break;
    case "XG":
      document.getElementById("soundeditorGM").style.display = "none";
      document.getElementById("sf2editor").style.display = "block";
      document.getElementById("soundEditorGSXG").style.display = "table";
      document.getElementById("descr_ul").style.display = "flex";

      document.getElementById("XG").setAttribute("value",1);
      document.getElementById("XG").value = 1;
      document.getElementById("XG").checked = true;

      document.getElementById("GM").setAttribute("value",0);
      document.getElementById("GM").value = 0;
      document.getElementById("GS").setAttribute("value",0);
      document.getElementById("GS").value = 0;

      let valXG = document.getElementById("XG").getAttribute("soundfonts");
      if(null !== valXG){
        let tblBody = document.querySelector("#soundEditorGSXG tbody");
        tblBody.innerHTML = "";
        //loader on
        let loader3 = document.createElement("div");
        loader3.className = "loader3";
        document.getElementById("sf2editor").appendChild(loader3);

        valXG = valXG.split("|");

        let fileNameSF = valXG[0];
        let fileLocation = valXG[3];
        initializeLiteWebSynth(standMidi, fileNameSF, fileLocation);
      }
      break;
  }
}

/**
 * Loads a local or remote SF2 SoundFont, initializes the synthesizer engine,
 * renders the timbre editor and node diagram, and preloads active instruments.
 *
 * @since 1.0.0
 * @async
 * @param {string} standMidi    Active synthesis standard ('GS' or 'XG').
 * @param {string} fileNameSF   Filename of the target .sf2 SoundFont.
 * @param {string} fileLocation Storage source ('local' or 'remote').
 * @return {Promise<void>}
 */
async function initializeLiteWebSynth(standMidi, fileNameSF, fileLocation) {

  try {
    // 1. Obtaining a SoundFont.
    if("local" == fileLocation){
      LWS_SF2 = await getLocalSoundFonts(fileNameSF,standMidi);
    }
    if("remote" == fileLocation){
      LWS_SF2 = await getRemoteSoundFonts(fileNameSF, standMidi);
    }

    let dataNote = await installSoundFonts();

    // Turn on the oscilloscope.
    p_swX_click("sw0");

    // 2. Building tables and diagrams in the UI.
    await tblTimbreSF(dataNote);
    await audioNodesDiagram();

    // 3. Launch the sequencer.
    await Sequencer();

    // 4. Displaying information
    await infoFileSF();
    await getInfoPrmSF('banks', curBank, '', 'banks');

    const presetName = await synth.getProgNameSF(curBank, curPreset);
    await getInfoPrmSF('presets', presetName, curPreset, 'presets');

    // 5. We allow the sequencer a micro-pause (50ms) to account for any underlying, hidden asynchronous processes.
    await new Promise(resolve => setTimeout(resolve, 50));

    // 6. Assembling a set of tools.
    let arrBanksInstr = await createArrBankPreset();

    // 7. Final step: launching smart preloading
    await applySmartPreload(arrBanksInstr);

    console.log("initialize LiteWebSynth");

  } catch (error) {
    console.error("Critical error during step-by-step initialization:", error);
  }
}

/**
* Prompts the user with a native "Save As" file picker (or fallback download link)
* to save a generated MIDI or audio Blob to disk.
* @since 1.1.0
* @async
* @param {Blob}   blob     Binary file content to save.
* @param {string} fileName Suggested default filename including extension.
* @return {Promise} Resolves to true if saved successfully, false if canceled or failed.
*/
async function lwsSaveBlobToFile(blob, fileName) {
  // Map of supported formats for configuring the dialog box.
  const formats = {
    '.mid':  { mime: 'audio/midi', desc: 'MIDI File' },
    '.midi': { mime: 'audio/midi', desc: 'MIDI File' },
    '.mp3':  { mime: 'audio/mpeg', desc: 'MP3 Audio File' },
    '.wav':  { mime: 'audio/wav',  desc: 'WAV Audio File' },
    '.wma':  { mime: 'audio/x-ms-wma', desc: 'WMA Audio File' },
    '.m4a':  { mime: 'audio/mp4',  desc: 'M4A Audio File' },
    '.aac':  { mime: 'audio/aac',  desc: 'AAC Audio File' },
    '.flac': { mime: 'audio/flac', desc: 'FLAC Audio File' }
  };

  // Extract the file extension (in lowercase).
  const ext = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
  const config = formats[ext] || { mime: blob.type || 'application/octet-stream', desc: 'Audio File' };

  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: [{
          description: config.desc,
          accept: { [config.mime]: [ext] },
        }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (err) {
      if (err.name !== 'AbortError') console.error(err);
      return false;
    }
  } else {
    // Fallback option for browsers that do not support the File System Access API
    const blobUrl = URL.createObjectURL(blob);
    const fallbackLink = document.createElement("a");
    fallbackLink.href = blobUrl;
    fallbackLink.download = fileName;
    document.body.appendChild(fallbackLink);
    fallbackLink.click();
    document.body.removeChild(fallbackLink);
    URL.revokeObjectURL(blobUrl);
    return true;
  }
}
// Automatic interception of any external audio links generated by PHP
document.addEventListener('click', async function(e) {
  if (e.target && e.target.classList.contains('download')) {
    e.preventDefault();

    const linkElement = e.target;

    // Protection against repeated clicks while a download is in progress
    if (linkElement.style.pointerEvents === 'none') return;

    const fileUrl = linkElement.href;
    // Let’s retrieve the filename that we just specified in PHP.
    const fileName = linkElement.getAttribute('download') || 'audio.mp3';
    const originalText = linkElement.innerHTML;

    try {
      // Visual indicator for the user.
      linkElement.style.pointerEvents = 'none';
      linkElement.innerHTML = '⚡ Downloading...';

      // We download the audio file into memory (thanks to the API having CORS enabled, this will work)
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error('Error loading file from server');
      const audioBlob = await response.blob();

      // We pass it to our unified function. It will then trigger "Save As..." itself.
      await lwsSaveBlobToFile(audioBlob, fileName);
    } catch (error) {
      console.error('Error while forcing the download dialog to appear:', error);
      // If something breaks (for example, the internet goes down), open the link in a new tab as a backup.
      window.open(fileUrl, '_blank');
    } finally {
      // Restoring the link to its original state
      linkElement.style.pointerEvents = 'auto';
      linkElement.innerHTML = originalText;
    }
  }
});
