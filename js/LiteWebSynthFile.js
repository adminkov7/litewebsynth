/**
 * Standard MIDI File (SMF) Builder, Serializer, and Exporter for LiteWebSynth.
 *
 * Compiles sequencer SVG piano-roll notes, track metadata, time signatures,
 * tempo maps, and MIDI controller automation curves into Format 1 MIDI binaries
 * using the JZZ-midi-SMF library, and handles local file creation and saving.
 *
 * @package    LiteWebSynth
 * @subpackage MidiBuilder
 * @author     Oleg Klenitsky <https://bcr.by>
 * @copyright  2024 Oleg Klenitsky
 * @license    GPL-2.0-or-later
 * @since      1.0.0
 */

"use strict";

/**
 * Compiles all sequencer tracks, SVG piano-roll notes, tempo/time-signature maps,
 * and CC automation events into a JZZ Standard MIDI File (Format 1) object.
 *
 * Extracts and sorts note elements in memory for performance, groups them by track,
 * writes program/bank assignments, and yields to the main thread between tracks
 * to keep the browser UI responsive.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<Object>} Resolves with a populated `JZZ.MIDI.SMF` instance.
 */
async function createFileMidi(){
  var maxTick = synth.getSongDurationTicks();
  var type = 1;
  var notes = document.getElementById("svg_body_part2").childNodes;
  var tracksInfo = document.getElementById("win_part1").childNodes;
  var valMSB;
  var valLSB;

  // Song info
  let inputCopyright = document.getElementById("song_midi").value;
  if("" == inputCopyright) inputCopyright = "Copyright notice";
  let inputTempoBPM  = document.getElementById("tempoBPM").value;
  if("" == inputTempoBPM) inputTempoBPM = 120;
  let inputTracks = document.getElementById("tracks_count").value;
  if("" == inputTracks) inputTracks = 1;
  let inputPPQN = document.getElementById("ppqn").value;
  if("" == inputPPQN) inputPPQN = 480;

  let smf = new JZZ.MIDI.SMF(type, inputPPQN);

  //Create track0
  let trk0 = new JZZ.MIDI.SMF.MTrk();
  trk0.smfCopyright(inputCopyright).smfBPM(inputTempoBPM);

  arrTimeSignature.forEach(function(item, index){
    if(88 == item.subtype){
      let duration = item.timeSignature[0] +"/"+ Math.pow(2, item.timeSignature[1]);
      trk0.tick(item.tick).smfTimeSignature(duration);
    }
    if(81 == item.subtype){
      trk0.tick(item.tick).smfBPM(item.tempoBPM);
    }
  });
  smf.push(trk0);

  // OPTIMIZATION 1: Offload heavy SVG notes into lightweight JS objects, avoiding DOM-sorting loops
  let lightNotes = Array.from(notes).map(function(node) {
    let tagName = node.tagName;
    let trk = parseInt(node.getAttribute("trk")) || 0;
    return {
      tagName: tagName,
      trk: trk,
      noteName: parseInt(node.getAttribute("note")) || 0,
      noteCh: parseInt(node.getAttribute("ch")) || 0,
      noteVel: parseInt(node.getAttribute("velocity")) || 0,
      x: tagName === "rect" ? parseInt(node.getAttribute("x")) || 0 : 0,
      y: tagName === "rect" ? parseInt(node.getAttribute("y")) || 0 : 0,
      cx: tagName === "circle" ? parseInt(node.getAttribute("cx")) || 0 : 0,
      cy: tagName === "circle" ? parseInt(node.getAttribute("cy")) || 0 : 0,
      width: tagName === "rect" ? parseInt(node.getAttribute("width")) || 0 : 0
    };
  });

  // OPTIMIZATION 2: Sort lightweight objects in RAM (50 times faster than manipulating the DOM)
  lightNotes.sort(function(a, b) {
    if (a.trk !== b.trk) return a.trk - b.trk;
    if (a.tagName === "rect" && b.tagName === "rect") {
      return a.x - b.x || a.y - b.y;
    }
    if (a.tagName === "circle" && b.tagName === "circle") {
      return a.cx - b.cx || a.cy - b.cy;
    }
    return 0;
  });

  // OPTIMIZATION 3: Group notes by track in advance to eliminate an internal O(N^2) search
  let notesByTrack = {};
  lightNotes.forEach(function(note) {
    if (!notesByTrack[note.trk]) notesByTrack[note.trk] = [];
    notesByTrack[note.trk].push(note);
  });

  // Convert the collection of tracks into an array in order to use an asynchronous loop
  let tracksArray = Array.from(tracksInfo);

  // OPTIMIZATION 4: Iterate through tracks asynchronously using `for...of`, allowing the browser to "breathe"
  for (let index = 0; index < tracksArray.length; index++) {
    let trackInfo = tracksArray[index];
    let numTrk = parseInt(trackInfo.getAttribute("numtrk"));
    let trackName = document.getElementById("part1_"+numTrk+"_trackName").innerHTML;
    let ch      = 0;
    let numProg = 0;
    let numBank = 0;

    if("GM" == standMidi){
      numProg = document.getElementById("part1_"+numTrk+"_instr").innerHTML;
      numProg = numProg.split(":");
      numProg = (!numProg[1]) ?0 :parseInt(numProg[1]);
    }else{
      numBank = document.getElementById("part1_" +numTrk+ "_elemBank").innerHTML;
      numBank = numBank.split(":");
      numBank = (!numBank[1]) ?0 :parseInt(numBank[1]);

      numProg = document.getElementById("part1_" +numTrk+ "_elemPreset").innerHTML;
      numProg = numProg.split(":");
      numProg = (!numProg[1]) ?0 :parseInt(numProg[1]);
    }

    ch = document.getElementById("part1_"+numTrk+"_ch").innerHTML;
    ch = ch.split(":");
    ch = (!ch[1]) ?0 :parseInt(ch[1]-1);

    if ("" === ch) continue;

    let trk = new JZZ.MIDI.SMF.MTrk();
    if("" !== ch && "" !== numProg) trk.smfSeqName(trackName).ch(ch).bank(numBank).program(numProg);

    // Extract only those notes that belong to the CURRENT track (works instantly)
    let currentTrackNotes = notesByTrack[numTrk] || [];

    currentTrackNotes.forEach(function(note){
      let noteVel = note.noteVel;
      if(0 == noteVel) noteVel = 1; // default
      let notePosX;
      let noteDur;

      if(9 == note.noteCh){
        notePosX = note.cx;
        noteDur = 4;
      } else {
        notePosX = note.x;
        noteDur = note.width * 12;
      }
      if("" !== ch && ch == note.noteCh){
        trk.ch(ch).tick(notePosX*12).note(note.noteName, noteVel, noteDur);
      }
    });

    // Processing of controllers (volume, pan, etc.)
    if(arrVolume[numTrk]){
      arrVolume[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).volumeMSB(item.value);
      });
    }
    arrVolume[numTrk] = [];

    if(arrPitchBend[numTrk]){
      arrPitchBend[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).pitchBend(item.param2,item.param1);
      });
    }
    arrPitchBend[numTrk] = [];

    if(arrPanpos[numTrk]){
      arrPanpos[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).panMSB(item.value);
      });
    }
    arrPanpos[numTrk] = [];

    if(arrExpression[numTrk]){
      arrExpression[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).expressionMSB(item.value);
      });
    }
    arrExpression[numTrk] = [];

    if(arrModulation[numTrk]){
      arrModulation[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).modMSB(item.value);
      });
    }
    arrModulation[numTrk] = [];

    if(arrSoftPedal[numTrk]){
      arrSoftPedal[numTrk].forEach(function(item, idx){
        let softPedal = (item.value > 64);
        if("" !== ch) trk.ch(ch).tick(item.posX).soft(softPedal);
      });
    }
    arrSoftPedal[numTrk] = [];

    if(arrSostenuto[numTrk]){
      arrSostenuto[numTrk].forEach(function(item, idx){
        let sostenuto = (item.value > 64);
        if("" !== ch) trk.ch(ch).tick(item.posX).sostenuto(sostenuto);
      });
    }
    arrSostenuto[numTrk] = [];

    if(arrSustain[numTrk]){
      arrSustain[numTrk].forEach(function(item, idx){
        let sustain = (item.value > 64);
        if("" !== ch) trk.ch(ch).tick(item.posX).damper(sustain);
      });
    }
    arrSustain[numTrk] = [];

    if(arrBalance[numTrk]){
      arrBalance[numTrk].forEach(function(item, idx){
        if("" !== ch) trk.ch(ch).tick(item.posX).balanceMSB(item.value);
      });
    }
    arrBalance[numTrk] = [];

    trk.tick(maxTick).smfEndOfTrack();
    smf.push(trk);

    // TIME QUANTUM: After each track is processed, we yield control back to the browser for 0 ms.
    // This will prevent the "Wait" alert from appearing and protect the file-save buffer.
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  return smf;
}

/**
 * Serializes the active sequencer project into a binary `.mid` file and prompts
 * the user to save it to disk with a `_new` filename suffix.
 *
 * Uses the modern File System Access API (`window.showSaveFilePicker`) when available,
 * falling back to a temporary Base64 data URI anchor download in unsupported browsers.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function saveFileMidi(){
  // 1. Сразу готовим имя файла
  var fileName = document.getElementById("file_name_midi").value;
  fileName = fileName.split(".");
  fileName[0] = fileName[0] + "_new";
  fileName = fileName.join(".");

  // Testing the File System Access API
  if (window.showSaveFilePicker) {
      let handle;
      try {
          // 2. INSTANT dialog invocation.
          handle = await window.showSaveFilePicker({
              suggestedName: fileName,
              types: [{
                  description: 'MIDI File',
                  accept: { 'audio/midi': ['.mid', '.midi'] },
              }],
          });
      } catch (err) {
          if (err.name !== 'AbortError') console.error("Ошибка диалога: ", err);
          return; // The user clicked "Cancel"
      }

      // 3. MICRO-PAUSE (The most important step!): Let go of the browser thread for 50ms,
      // so that Chrome maintains a hold on the file descriptor and doesn't reset it to 0 bytes.
      await new Promise(resolve => setTimeout(resolve, 50));

      // 4. Hide interface elements and launch resource-intensive MIDI generation
      btnTool = "";
      document.getElementById("ptrTimeStave").style.display = "none";

      var smf = await createFileMidi(); // Now, lengthy parsing of SVG musical notation will no longer break the recording process.
      var str = smf.dump();

      // Converting a dump string into a byte array
      var len = str.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) {
          bytes[i] = str.charCodeAt(i);
      }
      var midiBlob = new Blob([bytes], { type: "audio/midi" });

      // 5. Safely writing a large file
      try {
          const writable = await handle.createWritable();
          await writable.write(midiBlob);
          await writable.close();
          console.log("Successfully saved: " + midiBlob.size + " байт");
      } catch (err) {
          console.error("Data write error: ", err);
      }

  } else {
      // RELIABLE FALLBACK for older browsers
      btnTool = "";
      document.getElementById("ptrTimeStave").style.display = "none";

      var smf = createFileMidi();
      var str = smf.dump();
      var b64 = JZZ.lib.toBase64(str);
      var uri = 'data:audio/midi;base64,' + b64;

      var link = document.createElement("a");
      link.text = fileName;
      link.download = link.text;
      link.href = uri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  }
}

/**
 * Compiles the current sequencer state into a temporary Base64-encoded MIDI data URI.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<string>} Resolves with a `data:audio/midi;base64,...` URI string.
 */
async function saveTempMidi(){
  var smf = await createFileMidi();

  var str = await smf.dump();                 // MIDI file dumped as a string
  var b64 = await JZZ.lib.toBase64(str);      // convert to base-64 string
  var uri = 'data:audio/midi;base64,' + b64;  // data URI

  return uri;
}

/**
 * Compiles the current sequencer state into a raw Base64 string payload for external
 * audio format conversion via API2Convert.
 *
 * @since 1.1.0
 * @async
 * @return {Promise<string>} Resolves with the Base64-encoded MIDI file content.
 */
async function fileMidiConvert(){
  var smf = await createFileMidi();

  var str = await smf.dump();                 // MIDI file dumped as a string
  var b64 = await JZZ.lib.toBase64(str);      // convert to base-64 string

  return b64;
}

/**
 * Opens a modal `<dialog>` prompting the user to configure parameters (copyright,
 * filename, time signature, PPQN resolution, BPM tempo, and track count) for a
 * new blank MIDI project, then loads it into the synthesizer.
 *
 * @since 1.0.0
 * @return {void}
 */
function getNewFileParams(){
  let dialog = document.createElement("dialog");
  dialog.setAttribute("style","display:flex;flex-direction:column;font-size:14px;border: 2px solid black;padding: 5px 10px");

  document.getElementById("ptrTimeStave").style.display = "none";

  let lbl  = document.createElement("label");
  lbl.innerHTML ="Select params for create midi file";
  lbl.setAttribute("style","font-weight: bold;");

  let lblCopyrigh = document.createElement("label");
  lblCopyrigh.innerHTML ="Copyrigh:";
  lblCopyrigh.setAttribute("style","display:block;width:80px;");
  let dialogCopyrigh = document.createElement("input");
  dialogCopyrigh.setAttribute("style", "width: 150px;height:18px;padding:0;outline: none;");
  dialogCopyrigh.id  = "dialogCopyrigh";
  dialogCopyrigh.value = "Copyright Notice";

  let divCopyrigh = document.createElement("div");
  divCopyrigh.setAttribute("style","display:flex;align-items: center;");
  divCopyrigh.appendChild(lblCopyrigh);divCopyrigh.appendChild(dialogCopyrigh);

  let lblFileName = document.createElement("label");
  lblFileName.innerHTML ="File Name:";
  lblFileName.setAttribute("style","display:block;width:80px;");
  let dialogFileName = document.createElement("input");
  dialogFileName.setAttribute("style", "width: 150px;height:18px;padding:0;outline: none;");
  dialogFileName.id = "dialogFileName";
  dialogFileName.value = "fileName.mid";

  let divFileName = document.createElement("div");
  divFileName.setAttribute("style","display:flex;align-items: center;");
  divFileName.appendChild(lblFileName);divFileName.appendChild(dialogFileName);

  let lblTimeSignsture = document.createElement("label");
  lblTimeSignsture.innerHTML ="timeSignature: ";

  let numerator = document.createElement("input");
  numerator.type = "number";numerator.min = "1";numerator.max = "16";
  numerator.value = "4";
  numerator.id = "numeratorDialog";
  numerator.setAttribute("style","width:40px;padding:0;height: 18px;outline: none;");
  let slash = document.createElement("label");
  slash.innerHTML = "/";
  slash.setAttribute("style","width:10px;font-weight: bold;text-align: center;");
  let denominator = document.createElement("select");
  denominator.add(new Option("4", "2"));
  denominator.add(new Option("8", "3"));
  denominator.add(new Option("16", "4"));
  denominator.add(new Option("32", "5"));
  denominator.id = "denominatorDialog";
  denominator.setAttribute("style","width:40px;padding:0;height: 18px;outline: none;");

  let divSignature = document.createElement("div");
  divSignature.setAttribute("style","display:flex;align-items:center;");
  divSignature.appendChild(lblTimeSignsture);
  divSignature.appendChild(numerator);
  divSignature.appendChild(slash);
  divSignature.appendChild(denominator);

  let lblPPQN = document.createElement("label");
  lblPPQN.innerHTML ="ppqn:";
  lblPPQN.setAttribute("style","display:block;width:80px;");
  let dialogPPQN = document.createElement("input");
  dialogPPQN.setAttribute("style", "width: 40px;height:18px;padding:0;outline: none;");
  dialogPPQN.type = "number";
  dialogPPQN.value = "480";
  dialogPPQN.min = "96";
  dialogPPQN.max = "960";
  dialogPPQN.step = "96";
  dialogPPQN.id  = "dialogPPQN";

  let divPPQN = document.createElement("div");
  divPPQN.setAttribute("style","display:flex;align-items: center;");
  divPPQN.appendChild(lblPPQN);divPPQN.appendChild(dialogPPQN);

  let lblbpm = document.createElement("label");
  lblbpm.innerHTML ="bpm:";
  lblbpm.setAttribute("style","display:block;width:80px;");
  let dialogBPM = document.createElement("input");
  dialogBPM.setAttribute("style", "width: 40px;height:18px;padding:0;outline: none;");
  dialogBPM.value = "120";
  dialogBPM.id  = "dialogBPM";

  let divBPM = document.createElement("div");
  divBPM.setAttribute("style","display:flex;align-items: center;");
  divBPM.appendChild(lblbpm);divBPM.appendChild(dialogBPM);

  let lbltrks = document.createElement("label");
  lbltrks.innerHTML ="tracks:";
  lbltrks.setAttribute("style","display:block;width:80px;");
  let dialogTrks = document.createElement("input");
  dialogTrks.setAttribute("style", "width: 40px;height:18px;padding:0;outline: none;");
  dialogTrks.value = "1";
  dialogTrks.id  = "dialogTrks";

  let divTrks = document.createElement("div");
  divTrks.setAttribute("style","display:flex;align-items: center;padding-bottom: 10px;");
  divTrks.appendChild(lbltrks);divTrks.appendChild(dialogTrks);

  let btnEnter = document.createElement("button");
  btnEnter.id  = "dialogEnter";
  btnEnter.className = "btn_sequencer";
  btnEnter.innerHTML = "Enter";
  let btnCancel = document.createElement("button");
  btnCancel.id  = "dialogCancel";
  btnCancel.className = "btn_sequencer";
  btnCancel.innerHTML = "Cancel";
  let divBtns = document.createElement("div");
  divBtns.setAttribute("style","margin: auto;");
  divBtns.appendChild(btnEnter);divBtns.appendChild(btnCancel);

  dialog.appendChild(lbl);
  dialog.appendChild(divCopyrigh);
  dialog.appendChild(divFileName);
  dialog.appendChild(divSignature);
  dialog.appendChild(divPPQN);
  dialog.appendChild(divBPM);
  dialog.appendChild(divTrks);
  dialog.appendChild(divBtns);

  subwin_part2.appendChild(dialog);
  dialog.showModal();

  btnEnter.addEventListener("click", function(){
    dialog.remove();

    //Create empty midi file and load to synth.
    document.getElementById("file_name_midi").value = dialogFileName.value;
    document.getElementById("file_size_midi").value = "";
    let ptrTime = document.getElementById("ptrTime");
    let signature = numerator.value+"/"+Math.pow(2,denominator.value);
    let data = newFileMidi(dialogCopyrigh.value,signature,dialogPPQN.value,dialogBPM.value,dialogTrks.value);
    synth.loadMIDIUrl(data);
    ptrTime.style.left = "-2px";

    document.getElementById("stave").innerHTML = "";
    selTrackNum = "";
  });

  btnCancel.addEventListener("click", function(){
    dialog.remove();
  });

  btnTool = "";
}

/**
 * Generates an empty multi-track Standard MIDI File (Format 1) with default
 * tempo, time signature, and 256-quarter-note track length markers.
 *
 * @since 1.0.0
 *
 * @param {string}        copyrigh  Copyright meta-event text.
 * @param {string}        signature Time signature fraction string (e.g., '4/4').
 * @param {number|string} ppqn      Pulses Per Quarter Note resolution (e.g., 480).
 * @param {number|string} bpm       Initial tempo in beats per minute (e.g., 120).
 * @param {number|string} tracks    Number of instrument tracks to generate.
 * @return {string} Base64-encoded `data:audio/midi;base64,...` URI of the new MIDI file.
 */
function newFileMidi(copyrigh,signature,ppqn,bpm,tracks){
  let smf = new JZZ.MIDI.SMF(1, ppqn);

  let trk0 = new JZZ.MIDI.SMF.MTrk();
  trk0.smfCopyright(copyrigh).smfBPM(bpm);
  trk0.tick(0).smfBPM(bpm);
  smf.push(trk0);

  for(let i=0; i<tracks; i++){
    let trk = new JZZ.MIDI.SMF.MTrk();
    let numTrk = i+1;
    trk.tick(0).smfTimeSignature(signature);
    trk.smfSeqName("New track "+numTrk).ch(i).program(0);
    trk.tick(ppqn*256).smfEndOfTrack();
    smf.push(trk);
  }

  var str = smf.dump();
  var b64 = JZZ.lib.toBase64(str);
  var uri = 'data:audio/midi;base64,' + b64;
  
  return uri;
}
