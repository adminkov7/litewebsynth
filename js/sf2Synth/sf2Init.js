/**
 * Description: Setting SoundFonts to synth.
 *
 * @package     LiteWebSynth
 * @category    module js
 * @author      Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @copyright
 * @license     GPL-2.0-or-later
 */

var soundFont = null;

// Draft for saving to the database.
lwsEditorChanges = {};

/**
 * Renders the SoundFont timbre editor table (#soundEditorGSXG) for all active zones
 * matching the selected note, populating generators, modulators, and sample headers.
 *
 * @since  1.0.0
 * @param  {Object} dataNote Key data object containing preset, active zones, and sample metadata.
 * @return {boolean|undefined} Returns true after rendering rows, or undefined if input data is missing.
 */
function tblTimbreSF(dataNote){
  let preset;
  let activeZones;
  let lowKey;
  let highKey;

  if(!dataNote) return;

  preset = dataNote.preset;
  if(!preset) return;

  activeZones = getActiveZones(preset, curNote);

  if(!activeZones) return;

  // Installing oscilloscope buttons
  btns_oscGS_XG(activeZones.length);

  let countRows = activeZones.length;
  let tblBody   = document.querySelector("#soundEditorGSXG tbody");

  let num = document.getElementById("Preset_th1").innerHTML.split(" ");
  let presetNum = parseInt(num[1]);

  tblBody.innerHTML = "";

  for(let i=0; i<=countRows-1; i++){
    let row = document.createElement("tr");

    let curSampleId = activeZones[i].generators[53].value;

    for(let j=0; j<=5; j++){
      let td  = document.createElement("td");
      let obj;
      switch(j){
        case 0: //Preset
          td.innerHTML = "zone: "+i;
          if(1 == countRows){
            td.setAttribute("style", "height:179px;text-align:center;vertical-align:middle;margin:0;padding:3px;");
          }else{
            td.setAttribute("style", "height: 90px;text-align:center;vertical-align:middle;margin:0;padding:3px;");
          }
        break;
        case 1: //keyRange
          if(activeZones[i].keyRange) {
            lowKey  = activeZones[i].keyRange.lo;
            highKey = activeZones[i].keyRange.hi;

            td.innerHTML = "lo:"+lowKey+"<br>hi:"+highKey;

            if(1 == countRows){
              td.setAttribute("style", "height:179px;text-align:center;vertical-align:middle;margin:0;padding:3px;");
            }else{
              td.setAttribute("style", "height:93px;text-align:center;vertical-align:middle;margin:0;padding:3px;");
            }
          }else{
            informPanelEditor.style.color = '#FF6B6B';
            informPanelEditor.innerHTML = 'keyRange not found.';
          }
        break;
        case 2: //Generators
          if(undefined !== activeZones[i].zones){
            obj = activeZones[i].zones[0].mergedGenerators;
          }else{
            obj = activeZones[i].mergedGenerators;
          }
          let divGen = document.createElement("div");
          for (key in obj) {
            let tdId = "sf2gen_"+i;
            let str = document.createElement("div");
            str.setAttribute("style", "display:flex;height:14px;");

            let substr1 = document.createElement("label");
            substr1.innerHTML = key;

            let pStyle = "display:block;width:130px;height:14px;margin:0;cursor:pointer;overflow:hidden;text-overflow:ellipsis;font-size: 12px;";

            substr1.setAttribute("onclick", `getInfoPrmSF('generators','${key}','${obj[key]}', '${tdId}')`);

            let idxGen = arrDocGenSF.findIndex(item => item.name.toLowerCase() === key.toLowerCase());

            let genNum;

            if (idxGen === -1) {
                substr1.setAttribute("style", pStyle + "color: #ff0000; font-weight: bold;font-size: 12px;");
                substr1.title = "incorrect genName";

                genNum = "unknown";
            } else {
                substr1.setAttribute("style", pStyle);
                genNum = arrDocGenSF[idxGen].genId;
            }

            let substr2 = document.createElement("input");
            substr2.id  = "gen"+"|bank_"+curBank+"|zone_"+i+"|preset_"+presetNum+"|lowKey_"+lowKey+"|highKey_"+highKey+"|numGen_"+genNum+"|nameGen_"+key+"|smplId_"+curSampleId;

            substr1.setAttribute("for", substr2.id);

            // REPLACING IT WITH A SAFE REMOVAL FROM RAM:
            if (obj && obj[key] !== undefined && obj[key] !== null) {
                substr2.value = obj[key];
            } else {
                substr2.value = 0;
            }

            substr2.setAttribute("style", "display:block;margin:0;width:80px;height:14px;min-height: unset;font-size: 12px;");

            // ADDING A CONNECTION TO THE EDITOR:
            substr2.setAttribute("onchange", "updateSF2Parameter_Gen(this)");

            substr2.setAttribute("onclick", `rangeSF2Parameter_Gen('${key}')`);

            str.appendChild(substr1); str.appendChild(substr2);

            divGen.id = tdId;
            divGen.className = "scrollVertical";
            divGen.appendChild(str);
          }
          if(1 == countRows){
            td.setAttribute("style","text-align:center;height:179px;margin:0;padding:3px;");
            divGen.setAttribute("style","display:block;overflow:auto;text-align:left;height:179px;margin:0;padding:0;border: none;");
          }else{
            td.setAttribute("style","text-align:center;height:85px;margin:0;padding:3px;");
            divGen.setAttribute("style","display:block;overflow:auto;text-align:left;height:85px;margin:0;padding:0;border:none;");
          }
          td.appendChild(divGen);
        break;
        case 3: //Modulators
          if(undefined !== activeZones[i].zones){
            obj = activeZones[i].zones[0].modulators;
          }else{
            obj = activeZones[i].modulators;
          }

          if (Object.keys(obj).length !== 0 && obj.constructor === Object) {
            let strHead = document.createElement("div");
            strHead.setAttribute("style", "display:flex;justify-content: space-between;font-weight: bold;height:14px;");
            let subStrHead1 = document.createElement("label");
            subStrHead1.setAttribute("style", "width:46px;height:14px;min-height:unset;font-weight:bold;font-size: 12px;");
            subStrHead1.innerHTML = "PrimSrc";
            let subStrHead2 = document.createElement("label");
            subStrHead2.setAttribute("style", "width:46px;height:14px;min-height:unset;font-weight:bold;font-size: 12px;");
            subStrHead2.innerHTML = "AmtSrc";

            strHead.appendChild(subStrHead1); strHead.appendChild(subStrHead2);
            td.appendChild(strHead);
          }

          let keys = Object.keys(obj);
          if(0 !== keys.length){
            for (key in obj[keys[0]].source) {
              let tdId = "sf2mod_"+i;
              let str = document.createElement("div");
              str.setAttribute("style", "display:flex;justify-content: space-between;");


              let substr0 = document.createElement("input");
              if("type" === key || "index" === key){
                substr0.type = "text";
              }else{
                substr0.className = 'checkmark';
                substr0.type = "checkbox";
                if ( 0 !== obj[keys[0]].source[key]) substr0.checked = true;
              }
              substr0.id  = "modPrim"+"|bank_"+curBank+"|zone_"+i+"|preset_"+presetNum+"|lowKey_"+lowKey+"|highKey_"+highKey+"|nameMod_"+key+"|smplId_"+curSampleId;
              substr0.value = obj[keys[0]].source[key];

              substr0.setAttribute("style", "display:block;margin:0;padding:0;width:25px;height:14px;min-height: unset;font-size: 12px;");

              // ADDING A CONNECTION TO THE EDITOR:
              substr0.setAttribute("onchange", "updateSF2Parameter_Mod('modPrim', this)");

              substr0.setAttribute("onclick", `rangeSF2Parameter_Mod('modPrim','${key}')`);


              let substr1 = document.createElement("label");
              substr1.innerHTML = key;
              substr1.setAttribute("style", "display:block;width:50px;height:14px;min-height:unset;margin:0;text-align: center;cursor:pointer;font-size: 12px;");
              substr1.setAttribute("onclick", `getInfoPrmSF('modulators','${key}','${obj[keys[0]].source[key]}', '${tdId}')`);

              let substr2 = document.createElement("input");
              if("type" === key || "index" === key){
                substr2.type = "text";
              }else{
                substr2.className = 'checkmark';
                substr2.type = "checkbox";
                if ( 0 !== obj[keys[0]].valueSource[key]) substr2.checked = true;
              }
              substr2.id  = "modAmt"+"|bank_"+curBank+"|zone_"+i+"|preset_"+presetNum+"|lowKey_"+lowKey+"|highKey_"+highKey+"|nameMod_"+key+"|smplId_"+curSampleId;
              substr2.value = obj[keys[0]].valueSource[key];

              substr2.setAttribute("style", "display:block;margin:0;padding:0;width:25px;height:14px;min-height: unset;font-size: 12px;");

              // ADDING A CONNECTION TO THE EDITOR:
              substr2.setAttribute("onchange", "updateSF2Parameter_Mod('modAmt', this)");

              substr2.setAttribute("onclick", `rangeSF2Parameter_Mod('modAmt','${key}')`);

              str.appendChild(substr0); str.appendChild(substr1); str.appendChild(substr2);
              td.id = tdId;
              td.appendChild(str);
            }
          }
          if(1 == countRows){
            td.setAttribute("style","overflow:auto;text-align:left;height:179px;margin:0;padding:3px;");
          }else{
            td.setAttribute("style","overflow:auto;text-align:left;height:93px;margin:0;padding:3px;");
          }
        break;
        case 4: //Sample
          if(undefined !== activeZones[i].zones){
            obj = activeZones[i].zones[0].sample.header;
          }else{
            obj = activeZones[i].sample.header;
          }
          let divSmpl = document.createElement("div");
          for (key in obj) {
            let str = document.createElement("div");
            str.setAttribute("style", "display:flex;height:14px;");

            let tdId = "sf2smpl_"+i;
            let substr1 = document.createElement("label");

            substr1.innerHTML = key;

            substr1.setAttribute("style", "display:block;width:85px;height:14px;min-height:unset;margin:0;cursor:pointer;overflow:hidden; text-overflow: ellipsis;font-size: 12px;");
            substr1.setAttribute("onclick", `getInfoPrmSF('sample','${key}', '${obj[key]}', '${tdId}')`);

            let substr2 = document.createElement("input");
            substr2.id  = "smpl"+"|bank_"+curBank+"|zone_"+i+"|preset_"+presetNum+"|lowKey_"+lowKey+"|highKey_"+highKey+"|nameSmplPrm_"+key+"|smplId_"+curSampleId;

            substr1.setAttribute("for", substr2.id);

            if("name" === key) substr2.setAttribute("disabled", true);

            // REPLACING IT WITH A SAFE REMOVAL FROM RAM:
            if (obj && obj[key] !== undefined && obj[key] !== null) {
                substr2.value = obj[key];
            } else {
                substr2.value = 0;
            }

            substr2.setAttribute("style", "display:block;margin:0;width:80px;height:14px;min-height: unset;font-size: 12px;");

            // ADDING A CONNECTION TO THE EDITOR:
            substr2.setAttribute("onchange", "updateSF2Parameter_Smpl(this)");

            substr2.setAttribute("onclick", `rangeSF2Parameter_Smpl('${key}')`);

            str.appendChild(substr1); str.appendChild(substr2);
            divSmpl.id = tdId;
            divSmpl.className = "scrollVertical";
            divSmpl.appendChild(str);
          }
          if(1 == countRows){
            td.setAttribute("style","text-align:center;height:179px;margin:0;padding:3px;");
            divSmpl.setAttribute("style","display:block;overflow:auto;text-align:left;height:179px;margin:0;padding:3px;border:none;");
          }else{
            td.setAttribute("style","text-align:center;height:85px;margin:0;padding:3px;");
            divSmpl.setAttribute("style","display:block;overflow:auto;text-align:left;height:85px;margin:0;padding:3px;border:none;");
          }
          td.appendChild(divSmpl);
        break;
        case 5: //curNote
          td.innerHTML = curNote;
          if(1 == countRows){
            td.setAttribute("style", "height:179px;text-align:center;vertical-align:middle;margin:0;padding:3px;font-size: 12px;");
          }else{
            td.setAttribute("style", "height:93px;text-align:center;vertical-align:middle;margin:0;padding:3px;font-size: 12px;");
          }
      }
      row.appendChild(td);
    }
    tblBody.appendChild(row);

    if (lwsEditorChanges && Object.keys(lwsEditorChanges).length > 0) {
      console.log('[LWS-UI] Return to editor. Edits found in draft: ' +
        Object.keys(lwsEditorChanges).length + '. We’re holding the yellow flag.');
      if (typeof setSF2StatusInterface === 'function') {
        setSF2StatusInterface(1);
      }

      // We enable the save button so that the user can commit changes to the database.
      const saveBtn = document.getElementById('btn_save_EditorSF2');
      if (saveBtn) {
        saveBtn.removeAttribute('disabled');
      }
    }
    // Regrouping of modulators
    let cellMod = document.getElementById("sf2mod_"+i);
    sortTdContent('sf2mod_'+i);
  }

  //loader off
  let loader3 = document.getElementsByClassName("loader3");
  if(undefined !== loader3[0]) sf2editor.removeChild(loader3[0]);

  return true;
}

/**
 * Sorts child rows inside a Modulators table cell so that column headers appear first,
 * followed by text inputs and checkbox controls.
 *
 * @since  1.0.0
 * @param  {string} tdId DOM element ID of the target Modulators cell (for example, 'sf2mod_0').
 * @return {void}
 */
function sortTdContent(tdId) {
  const td = document.getElementById(tdId);
  if (!td) return;

  // 1. Converting a collection of div elements into an array
  const rows = Array.from(td.children);

  // 2. Sorting: 2 labels at the very top, followed by text, then a checkbox.
  rows.sort((a, b) => {
    // Check for the presence of exactly two labels (or, alternatively, you could set it to >= 2)
    const isALabels = a.querySelectorAll('label').length === 2;
    const isBLabels = b.querySelectorAll('label').length === 2;

    // Situation 1: One of the elements contains 2 labels — move it to the top
    if (isALabels && !isBLabels) return -1;
    if (!isALabels && isBLabels) return 1;

    // Situation 2: Neither has a "2" label — sort using the old logic (text goes to the top)
    const isAText = a.querySelector('input[type="text"]') !== null;
    const isBText = b.querySelector('input[type="text"]') !== null;

    if (isAText && !isBText) return -1;
    if (!isAText && isBText) return 1;
    return 0;
  });

  // 3. Reinsert the elements in a new order
  rows.forEach(div => td.appendChild(div));
}

/**
 * Switches the oscilloscope to sample curve mode ('smpl') and displays the valid
 * minimum and maximum value range for the specified SoundFont sample parameter.
 *
 * @since  1.0.0
 * @param  {string} smplNameStr Name of the sample header parameter (for example, 'startLoop').
 * @return {void}
 */
function rangeSF2Parameter_Smpl(smplNameStr){
  const informPanelEditor = document.getElementById('informPanelEditor');

  let idxSmpl = arrDocSmplSF.findIndex(item => item.name.toLowerCase() === smplNameStr.toLowerCase());

  // Turn on the oscilloscope
  p_swX_click("sw0");
  // Setting the names of the oscilloscope buttons sw1-sw4
  document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
    const isFirst = index === 0;
    const isLast = index === array.length - 1;

    if (!isFirst && !isLast && p.innerText) {
      p.innerText = 's' + p.innerText.slice(1);
    }
  });
  OscConfig.drawCurve = "smpl";

  if (idxSmpl === -1) {
    informPanelEditor.style.color = '#FF6B6B';
    informPanelEditor.innerHTML = "incorrect smplName";
  } else {
    let minValid = 0;
    let maxValid = 0;

    minValid = arrDocSmplSF[idxSmpl].min;
    maxValid = arrDocSmplSF[idxSmpl].max;

    informPanelEditor.style.color = 'black';
    informPanelEditor.innerHTML = "Range of ["+smplNameStr+"]  min:"+minValid+ " max:"+maxValid;
  }
}

/**
 * Validates an edited SoundFont sample header parameter against its allowed range
 * and records the pending change into the global lwsEditorChanges draft object.
 *
 * @since  1.0.0
 * @param  {HTMLInputElement} inputElement Input control containing the encoded sample parameter ID and new value.
 * @return {void}
 */
function updateSF2Parameter_Smpl(inputElement) {
  if (typeof setSF2StatusInterface === 'function') {
    setSF2StatusInterface(1);
  }

  const informPanelEditor = document.getElementById('informPanelEditor');

  let [type, bankStr, zoneStr, presetStr, lowKeyStr, highKeyStr, smplNameStr, smplIdStr] = inputElement.id.split('|');
  let bankNum   = parseInt(bankStr.split('_')[1], 10);
  let zoneNum   = parseInt(zoneStr.split('_')[1], 10);
  let presetNum = parseInt(presetStr.split('_')[1], 10);
  let lowKey    = parseInt(lowKeyStr.split('_')[1], 10);
  let highKey   = parseInt(highKeyStr.split('_')[1], 10);
  let smplName  = smplNameStr.split('_')[1];
  let value     = parseInt(inputElement.value, 10);
  let smplId    = parseInt(smplIdStr.split('_')[1], 10);

  if (isNaN(value)) {
    inputElement.style.color = '#FF6B6B';
    inputElement.style.fontWeight = 'bold';
    if (informPanelEditor) {
      informPanelEditor.style.color = '#FF6B6B';
      informPanelEditor.innerHTML = `[${smplName}] - must be Integer`;
    }
    return;
  }else{
    informPanelEditor.style.color = '#A0A378';
    informPanelEditor.innerHTML = '';
  }

  let minValid = 0;
  let maxValid = 0;

  let itemId = arrDocSmplSF.findIndex(itm => itm.name === smplName);

  if(itemId  !== -1){
    minValid = arrDocSmplSF[itemId].min;
    maxValid = arrDocSmplSF[itemId].max;
  }else{
    return;
  }

  if (value < minValid || value > maxValid) {
    inputElement.style.color = '#FF6B6B';
    inputElement.style.fontWeight = 'bold';
    if (informPanelEditor) {
      informPanelEditor.style.color = '#FF6B6B';
      informPanelEditor.innerHTML = `[${smplName}] Out of range: min:${minValid} max: ${maxValid}`;
    }
    return;
  }else{
    informPanelEditor.style.color = '#A0A378';
    informPanelEditor.innerHTML = '';
  }

  inputElement.style.color = '';
  inputElement.style.fontWeight = '';

  let changeKey = `${type}_${bankNum}_${zoneNum}_${presetNum}_${smplName}`;
  lwsEditorChanges[changeKey] = {
    type: type,
    bankNum: bankNum,
    zoneNum: zoneNum,
    presetNum: presetNum,
    lowKey: lowKey,
    highKey: highKey,
    smplName: smplName,
    smplValue: value,
    smplID: smplId
  };

  console.log('[LWS-DRAFT] Active State Updated:', lwsEditorChanges);

  // Thaw the Save button to allow writing memory updates to disk
  let saveBtn = document.getElementById('btn_save_EditorSF2');
  if (saveBtn) {
    saveBtn.removeAttribute('disabled');
  }
}

/**
 * Switches the oscilloscope to modulator curve mode ('mod') and displays the valid
 * minimum and maximum value range for the specified modulator sub-parameter.
 *
 * @since  1.0.0
 * @param  {string} modSrc     Modulator source group ('modPrim' or 'modAmt').
 * @param  {string} modNameStr Name of the modulator parameter (for example, 'index', 'palette', 'amount').
 * @return {void}
 */
function rangeSF2Parameter_Mod(modSrc, modNameStr) {
  const informPanelEditor = document.getElementById('informPanelEditor');

  let idxMod = arrDocModSF.findIndex(item => item.name.toLowerCase() === modNameStr.toLowerCase());

  // Turn on the oscilloscope
  let swOsc = OscConfig.currentMode;
  p_swX_click(swOsc);
  // Setting the names of the oscilloscope buttons sw1-sw4
  document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
    const isFirst = index === 0;
    const isLast = index === array.length - 1;

    if (!isFirst && !isLast && p.innerText) {
      p.innerText = 'm' + p.innerText.slice(1);
    }
  });
  OscConfig.drawCurve = "mod";
  OscConfig.modSrc = modSrc;

  if (idxMod === -1) {
    informPanelEditor.style.color = '#FF6B6B';
    informPanelEditor.innerHTML = "incorrect modName";
  } else {
    let minValid = 0;
    let maxValid = 0;

    minValid = arrDocModSF[idxMod].min;
    maxValid = arrDocModSF[idxMod].max;

    informPanelEditor.style.color = 'black';
    informPanelEditor.innerHTML = "Range of ["+modNameStr+"]  min:"+minValid+ " max:"+maxValid;
  }
}

/**
 * Validates an edited SoundFont modulator parameter (including cross-validation between
 * General Controller and MIDI CC index/palette pairs) and stores it in lwsEditorChanges.
 *
 * @since  1.0.0
 * @param  {string}           modSrc       Modulator source group ('modPrim' or 'modAmt').
 * @param  {HTMLInputElement} inputElement Input or checkbox control representing the modulator field.
 * @return {void}
 */
function updateSF2Parameter_Mod(modSrc, inputElement) {
  if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(1);
  const informPanelEditor = document.getElementById('informPanelEditor');

  // Basic reset of the current element's color before validation
  inputElement.style.color = '';

  let value;
  if("checkbox" == inputElement.type){
    value = inputElement.checked ? 1 : 0;
  }else{
    value = parseInt(inputElement.value, 10);
  }

  // 1. Initial check for a number
  if (isNaN(value)) {
    inputElement.style.color = '#FF6B6B';
    if (informPanelEditor) informPanelEditor.innerHTML = 'Must be Integer';
    return;
  }

  let params = inputElement.id.split('|');

  // Extract parameters from the ID using the correct array indices
  let bankNum    = parseInt(params[1].split('_')[1], 10);
  let zoneNum    = parseInt(params[2].split('_')[1], 10);
  let presetNum  = parseInt(params[3].split('_')[1], 10);
  let lowKeyNum  = parseInt(params[4].split('_')[1], 10);
  let highKeyNum = parseInt(params[5].split('_')[1], 10);
  let nameMod    = params[6].split('_')[1];
  let smplId     = parseInt(params[7].split('_')[1], 10);

  // 2. Cross-validation for the INDEX + PALETTE combination
  if (nameMod === 'index' || nameMod === 'palette') {
    // We locate both elements in order to check their joint validity.
    let idIndex = modSrc+"|bank_"+bankNum+"|zone_"+zoneNum+"|preset_"+presetNum+"|lowKey_"+lowKeyNum+"|highKey_"+highKeyNum+"|nameMod_index|smplId_"+smplId;
    let idPalette = modSrc+"|bank_"+bankNum+"|zone_"+zoneNum+"|preset_"+presetNum+"|lowKey_"+lowKeyNum+"|highKey_"+highKeyNum+"|nameMod_palette|smplId_"+smplId;

    let indexElement = document.getElementById(idIndex);
    let paletteElement = document.getElementById(idPalette);

    // We take the current numerical values of both fields
    let curIndex = indexElement ? parseInt(indexElement.value, 10) : value;
    let curPalette = paletteElement.checked ? 1 : 0;

    // If the event originated from a palette input, replace the palette value being checked with the current one.
    if (nameMod === 'palette') curPalette = value;
    // If the event originated from an index input, replace the index value being checked with the current one.
    if (nameMod === 'index') curIndex = value;

    let isValid = true;
    let errorMessage = '';

    // Checking the correctness of the index
    if (isNaN(curIndex) || curIndex < 0 || curIndex > 127) {
      isValid = false;
      errorMessage = 'Index must be between 0 and 127';
    } else if (curPalette === 0) {
      // General Controller Palette
      const validGeneralIndices = new Array(0, 2, 3, 10, 13, 14, 16, 127);
      if (validGeneralIndices.indexOf(curIndex) === -1) {
        isValid = false;
        errorMessage = 'Allowed General Controller index: 0, 2, 3, 10, 13, 14, 16, 127';
        if (informPanelEditor) informPanelEditor.innerHTML = errorMessage;
      }
    } else if (curPalette === 1) {
      // MIDI CC Palette
      const illegalMIDIPalette = new Array(0, 6, 32, 38, 98, 99, 100, 101, 120, 121, 122, 123, 124, 125, 126, 127);
      if (illegalMIDIPalette.indexOf(curIndex) !== -1) {
        isValid = false;
        errorMessage = 'MIDI CC ' + curIndex + ' is illegal in SF2 spec';
        if (informPanelEditor) informPanelEditor.innerHTML = errorMessage;
      } else if (curIndex >= 33 && curIndex <= 63) {
        if (informPanelEditor) informPanelEditor.innerHTML = 'Warning: CC 33-63 are reserved LSB';
      }
    }

    // We verify the correctness of the palette itself (only 0 or 1)
    if (curPalette !== 0 && curPalette !== 1) {
      isValid = false;
      errorMessage = 'Palette must be 0 (General) or 1 (MIDI CC)';
      if (informPanelEditor) informPanelEditor.innerHTML = errorMessage;
    }

    // Error handling for field bindings
    if (!isValid) {
      // We highlight in red the specific element that the user has just modified.
      inputElement.style.color = '#FF6B6B';
      if (informPanelEditor) informPanelEditor.innerHTML = errorMessage;
      return; // Blocking the recording of changes
    }
  } else {
    // 3. Validation for ALL OTHER modulator parameters (amount, transform, etc.)
    if ('amount' === nameMod  && (value < -32768 || value > 32767)) {
      inputElement.style.color = '#FF6B6B';
      if (informPanelEditor) informPanelEditor.innerHTML = "Out of range";
      return; // Blocking the recording of changes
    }
    if ('type' === nameMod && (value < 0 || value > 3)) {
      inputElement.style.color = '#FF6B6B';
      if (informPanelEditor) informPanelEditor.innerHTML = "Out of range";
      return; // Blocking the recording of changes
    }
  }

  // Clear the information panel if all checks have been successfully passed.
  if (informPanelEditor && !informPanelEditor.innerHTML.includes('Warning')) {
    informPanelEditor.innerHTML = '';
  }

  // 4. Saving changes to the draft
  let changeKey = modSrc+'_' + bankNum + '_' + zoneNum + '_' + presetNum + '_' + nameMod + '_' + smplId;
  lwsEditorChanges[changeKey] = {
    type: modSrc,
    bankNum: bankNum,
    zoneNum: zoneNum,
    presetNum: presetNum,
    nameMod: nameMod,
    smplId: smplId,
    value: value
  };

  const saveBtn = document.getElementById('btn_save_EditorSF2');
  if (saveBtn) saveBtn.removeAttribute('disabled');
}

/**
 * Switches the oscilloscope to generator curve mode ('gen') and displays the valid
 * minimum and maximum value range for the specified SoundFont generator.
 *
 * @since  1.0.0
 * @param  {string} genNameStr Name of the SoundFont generator parameter.
 * @return {void}
 */
function rangeSF2Parameter_Gen(genNameStr){
  const informPanelEditor = document.getElementById('informPanelEditor');

  let idxGen = arrDocGenSF.findIndex(item => item.name.toLowerCase() === genNameStr.toLowerCase());

  // Turn on the oscilloscope
  p_swX_click("sw0");
  // Setting the names of the oscilloscope buttons sw1-sw4
  document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
    const isFirst = index === 0;
    const isLast = index === array.length - 1;

    if (!isFirst && !isLast && p.innerText) {
      p.innerText = 'g' + p.innerText.slice(1);
    }
  });
  OscConfig.drawCurve = "gen";

  if (idxGen === -1) {
      informPanelEditor.style.color = '#FF6B6B';
      informPanelEditor.innerHTML = "incorrect genName";
  } else {
    let minValid = 0;
    let maxValid = 0;

    minValid = arrDocGenSF[idxGen].min;
    maxValid = arrDocGenSF[idxGen].max;

    informPanelEditor.style.color = 'black';
    informPanelEditor.innerHTML = "Range of ["+genNameStr+"]  min:"+minValid+ " max:"+maxValid;
  }
}

/**
 * Validates an edited SoundFont generator value against specification bounds
 * and stores the pending change into the global lwsEditorChanges draft object.
 *
 * @since  1.0.0
 * @param  {HTMLInputElement} inputElement Input control containing the encoded generator ID and new integer value.
 * @return {void}
 */
function updateSF2Parameter_Gen(inputElement) {
  if (typeof setSF2StatusInterface === 'function') {
    setSF2StatusInterface(1); // Set global modified state indicator active
  }

  const informPanelEditor = document.getElementById('informPanelEditor');

  let [
    type,
    bankStr,
    zoneStr,
    presetStr,
    lowKeyStr,
    highKeyStr,
    genNumStr,
    genNameStr,
    smplIdStr
  ] = inputElement.id.split('|');

  let bankNum   = parseInt(bankStr.split('_')[1], 10);
  let zoneNum   = parseInt(zoneStr.split('_')[1], 10);
  let presetNum = parseInt(presetStr.split('_')[1], 10);
  let lowKey    = parseInt(lowKeyStr.split('_')[1], 10);
  let highKey   = parseInt(highKeyStr.split('_')[1], 10);
  let genNum    = parseInt(genNumStr.split('_')[1], 10);
  let genName   = genNameStr.split('_')[1];
  let value     = parseInt(inputElement.value, 10);
  let smplId    = parseInt(smplIdStr.split('_')[1], 10);

  if (isNaN(value)) {
    inputElement.style.color = '#FF6B6B';
    inputElement.style.fontWeight = 'bold';
    if (informPanelEditor) {
      informPanelEditor.style.color = '#FF6B6B';
      informPanelEditor.innerHTML = `[${genName}] - must be Integer`;
    }
    return;
  }else{
    informPanelEditor.style.color = '#A0A378';
    informPanelEditor.innerHTML = '';
  }

  let minValid = 0;
  let maxValid = 0;

  let itemId = arrDocGenSF.findIndex(itm => itm.genId === genNum);

  if(itemId  !== -1){
    minValid = arrDocGenSF[itemId].min;
    maxValid = arrDocGenSF[itemId].max;
  }else{
    return;
  }

  if (value < minValid || value > maxValid) {
    inputElement.style.color = '#FF6B6B';
    inputElement.style.fontWeight = 'bold';
    if (informPanelEditor) {
      informPanelEditor.style.color = '#FF6B6B';
      informPanelEditor.innerHTML = `[${genName}] Out of range: min:${minValid} max: ${maxValid}`;
    }
    return;
  }else{
    informPanelEditor.style.color = '#A0A378';
    informPanelEditor.innerHTML = '';
  }

  inputElement.style.color = '';
  inputElement.style.fontWeight = '';

  let changeKey = `${type}_${bankNum}_${zoneNum}_${presetNum}_${genNum}`;
  lwsEditorChanges[changeKey] = {
    type: type,
    bankNum: bankNum,
    zoneNum: zoneNum,
    presetNum: presetNum,
    lowKey: lowKey,
    highKey: highKey,
    genNum: genNum,
    genName: genName,
    genValue: value,
    smplID: smplId
  };

  console.log('[LWS-DRAFT] Active State Updated:', JSON.parse(JSON.stringify(lwsEditorChanges)));

  let saveBtn = document.getElementById('btn_save_EditorSF2');
  if (saveBtn) {
    saveBtn.removeAttribute('disabled');
  }
}

/**
 * Applies all pending sample, generator, and modulator edits from lwsEditorChanges
 * directly into the binary SoundFont chunks (INFO, shdr, igen, imod) and triggers a file download.
 *
 * @since  1.0.0
 * @async
 * @throws {Error} If the SF2 record or required RIFF/pdta tables cannot be found.
 * @return {Promise<void>} Resolves once the patched SF2 file is generated and downloaded.
 */
async function save_EditorSF2() {
  try {
    // Extracting a filename and retrieving it from IndexedDB
    const cleanFileName = LWS_SF2.fileObjName.split('/').pop();
    let record = await getLocalSoundFonts(cleanFileName, standMidi);

    if (!record || !record.fileObj) throw new Error("Файл SF2 не найден в БД.");

    // Preparing byte representations
    const buffer = await record.fileObj.arrayBuffer();
    const srcU8 = new Uint8Array(buffer);
    const srcView = new DataView(buffer);

    // ========================================================
    // METADATA PATCH (IENG AND ISFT) IN THE INFO CHUNK
    // ========================================================

    const now = new Date();
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const pad = (num) => String(num).padStart(2, '0');

    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const softwareStr = "LiteWebSynth";

    // Function for overwriting a text sub-chunk within INFO
    const patchInfoTag = (tag4Char, textValue) => {
      for (let i = 0; i < srcU8.length - 8; i++) {
        if (srcU8[i] === tag4Char.charCodeAt(0) &&
          srcU8[i+1] === tag4Char.charCodeAt(1) &&
          srcU8[i+2] === tag4Char.charCodeAt(2) &&
          srcU8[i+3] === tag4Char.charCodeAt(3)) {

          const tagDataOffset = i + 8;
          const maxTagLength = srcView.getUint32(i + 4, true);

          for (let j = 0; j < maxTagLength; j++) {
            if (j < textValue.length) {
              srcU8[tagDataOffset + j] = textValue.charCodeAt(j);
            } else {
              srcU8[tagDataOffset + j] = 0;
            }
          }
          return;
        }
      }
      console.warn(`[LWS-PATCHER] Warning: Tag ${tag4Char} not found in the INFO structure.`);
    };

    // Initiating metadata injection
    patchInfoTag("ICMT", "mod: "+dateStr);
    patchInfoTag("ISFT", softwareStr);

    // ========================================================
    // STANDARD SEARCH FOR SAMPLE LINKAGE TABLES
    // ========================================================
    // finds the main pdta container and calculates the absolute offsets
    // and lengths for six key SoundFont tables: Presets (phdr)
    // and their zones (pbag). Tools (inst)
    // and their zones (ibag).
    // Instrument generators (igen) and preset generators (pgen).

    let pdtaOffset = -1;
    for (let i = 0; i < srcU8.length - 4; i++) {
      if (srcU8[i] === 112 && srcU8[i+1] === 100 && srcU8[i+2] === 116 && srcU8[i+3] === 97) {
        pdtaOffset = i;
        break;
      }
    }
    if (pdtaOffset === -1) throw new Error("Container 'pdta' not found.");

    const readCharName = (startOffset, length = 20) => {
      let name = "";
      for (let j = 0; j < length; j++) {
        const charCode = srcU8[startOffset + j];
        if (charCode === 0) break;
        if (charCode >= 32 && charCode <= 126) name += String.fromCharCode(charCode);
      }
      return name.trim() || "Unnamed";
    };

    let instOffset = -1, instLength = 0;
    let ibagOffset = -1, ibagLength = 0;
    let igenOffset = -1, igenLength = 0;
    let phdrOffset = -1, phdrLength = 0;
    let pbagOffset = -1, pbagLength = 0;
    let pgenOffset = -1, pgenLength = 0;
    let shdrOffset = -1, shdrLength = 0;
    let pmodOffset = -1, pmodLength = 0;
    let imodOffset = -1, imodLength = 0;

    for (let i = pdtaOffset; i < srcU8.length - 4; i++) {
      if (srcU8[i] === 105 && srcU8[i+1] === 110 && srcU8[i+2] === 115 && srcU8[i+3] === 116) {
        instOffset = i + 8; instLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 105 && srcU8[i+1] === 98 && srcU8[i+2] === 97 && srcU8[i+3] === 103) {
        ibagOffset = i + 8; ibagLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 105 && srcU8[i+1] === 103 && srcU8[i+2] === 101 && srcU8[i+3] === 110) {
        igenOffset = i + 8; igenLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 112 && srcU8[i+1] === 104 && srcU8[i+2] === 100 && srcU8[i+3] === 114) {
        phdrOffset = i + 8; phdrLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 112 && srcU8[i+1] === 98 && srcU8[i+2] === 97 && srcU8[i+3] === 103) {
        pbagOffset = i + 8; pbagLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 112 && srcU8[i+1] === 103 && srcU8[i+2] === 101 && srcU8[i+3] === 110) {
        pgenOffset = i + 8; pgenLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 115 && srcU8[i+1] === 104 && srcU8[i+2] === 100 && srcU8[i+3] === 114) {
        shdrOffset = i + 8; shdrLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 112 && srcU8[i+1] === 109 && srcU8[i+2] === 111 && srcU8[i+3] === 100) {
        pmodOffset = i + 8; pmodLength = srcView.getUint32(i + 4, true);
      }
      if (srcU8[i] === 105 && srcU8[i+1] === 109 && srcU8[i+2] === 111 && srcU8[i+3] === 100) {
        imodOffset = i + 8; imodLength = srcView.getUint32(i + 4, true);
      }
    }

    if (igenOffset === -1 || instOffset === -1 || ibagOffset === -1 || phdrOffset === -1 || pbagOffset === -1 || pgenOffset === -1 || pmodOffset === -1 || imodOffset === -1) {
      console.log("igenOffset:",igenOffset,"instOffset:",instOffset,"ibagOffset:",ibagOffset,"phdrOffset:",phdrOffset,"pbagOffset:",pbagOffset,"pgenOffset:",pgenOffset,"pmodOffset:",pmodOffset, "imodOffset:",imodOffset);
      throw new Error("It was not possible to localize the structure of all SF2 tables for filtering purposes.");
    }

    // 4. Review of accumulated changes (Cycle)
    //========================================================
    // Reading changes directly from object properties
    //========================================================
    for (let key in lwsEditorChanges) {
      let item = lwsEditorChanges[key];
      if (!item || typeof item !== 'object') continue;

      // =========================================================================
      // QUEUE C: CORRECT ISOLATED SAMPLE RECORDING (shdr)
      // =========================================================================
      if (item.type === "smpl") {
          if (shdrOffset === -1) {
              console.error("[LWS-PATCHER] The shdr table was not found in the file.");
              continue;
          }

          const REAL_FILE_SAMPLE_IDX = Number(item.smplId);

          // Calculating the exact address of a sample in the shdr
          const finalFileOffset = shdrOffset + (REAL_FILE_SAMPLE_IDX * 46);
          const val = Number(item.smplValue);

          // Protection against exceeding the physical boundaries of the sample table
          if ((REAL_FILE_SAMPLE_IDX * 46) + 46 <= shdrLength) {

            switch (item.smplName) {
              case "start":
                // To change the very start, we need an initial physical point.
                // If the user enters a relative offset from the START of the original waveform sound,
                // then you cannot add val to the MODIFIED address.
                // If the interface for start passes an absolute offset taking into account the physical origin,
                // write it directly:
                srcView.setUint32(finalFileOffset + 20, Math.floor(val), true);
                break;

              case "end":
                // The end of a sample is always calculated based on its current physical start base (offset +20).
                let sampleBaseStartForEnd = srcView.getUint32(finalFileOffset + 20, true);
                srcView.setUint32(finalFileOffset + 24, sampleBaseStartForEnd + Math.floor(val), true);
                break;

              case "startLoop":
                // We take the physical start and add a relative loop.
                let sampleAudioStart = srcView.getUint32(finalFileOffset + 20, true);
                let absoluteStartLoop = sampleAudioStart + Math.floor(val);
                srcView.setUint32(finalFileOffset + 28, absoluteStartLoop, true);
                break;

              case "endLoop":
                // We take the physical start and add the relative end of the loop.
                let sampleAudioStartForEndLoop = srcView.getUint32(finalFileOffset + 20, true);
                let absoluteEndLoop = sampleAudioStartForEndLoop + Math.floor(val);
                srcView.setUint32(finalFileOffset + 32, absoluteEndLoop, true);
                break;

              case "sampleRate":
                srcView.setUint32(finalFileOffset + 36, val, true);
                break;
              case "originalPitch":
                srcView.setUint8(finalFileOffset + 40, Math.max(0, Math.min(127, val)));
                break;
              case "pitchCorrection":
                srcView.setInt8(finalFileOffset + 41, Math.max(-100, Math.min(100, val)));
                break;
              case "link":
                srcView.setUint16(finalFileOffset + 42, val, true);
                break;
              case "type":
                srcView.setUint16(finalFileOffset + 44, val, true);
                break;
            }

            console.log(`[SHDR FIXED SUCCESS] Sample №${REAL_FILE_SAMPLE_IDX}: parameter ${item.smplName} changed: ${val}`);
          }
          // IMPORTANT: We are interrupting the iteration for this draft item.
          // We DO NOT NEED to loop down through allowedGenRanges because the sample parameters
          // they are changed globally in the file header, not in a specific zone!
          continue;
      }

      //========================================================
      // Step 4.1: Searching for a preset in phdr
      //========================================================
      let targetPresetIdx = -1;
      let totalPresets = phdrLength / 38;
      for (let pIdx = 0; pIdx < totalPresets - 1; pIdx++) {
        let pNum = srcView.getUint16(phdrOffset + (pIdx * 38) + 20, true);
        let bNum = srcView.getUint16(phdrOffset + (pIdx * 38) + 22, true);
        if (pNum === item.presetNum && bNum === item.bankNum) {
          targetPresetIdx = pIdx;
          break;
        }
      }
      if (targetPresetIdx === -1) continue;

      //========================================================
      // STEP 4.2: Collecting tool IDs by preset zone
      //========================================================
      const instrumentToZoneMap = new Map();
      const currentPBagPtr = srcView.getUint16(phdrOffset + (targetPresetIdx * 38) + 24, true);
      const nextPBagPtr = srcView.getUint16(phdrOffset + ((targetPresetIdx + 1) * 38) + 24, true);

      for (let pbIdx = currentPBagPtr; pbIdx < nextPBagPtr; pbIdx++) {
        const zoneIdx = pbIdx - currentPBagPtr;
        const currentPGenPtr = srcView.getUint16(pbagOffset + (pbIdx * 4), true);
        const nextPGenPtr = srcView.getUint16(pbagOffset + ((pbIdx + 1) * 4), true);

        for (let pgIdx = currentPGenPtr; pgIdx < nextPGenPtr; pgIdx++) {
          if (pgIdx * 4 >= pgenLength) break;
          const pGenType = srcView.getUint16(pgenOffset + (pgIdx * 4), true);
          const pGenVal = srcView.getUint16(pgenOffset + (pgIdx * 4) + 2, true);

          if (pGenType === 41) {
            if (!instrumentToZoneMap.has(pGenVal)) {
              instrumentToZoneMap.set(pGenVal, []);
            }
            instrumentToZoneMap.get(pGenVal).push(zoneIdx);
          }
        }
      }

      //========================================================
      // STEP 4.3: [DIAGNOSTICS] Collecting generator index ranges (igen)
      //========================================================
      const allowedGenRanges = [];
      const totalInstruments = instLength / 22;

      console.log(`[LWS-DEBUG] START OF STEP 4.3. Total number of tools in the chunk: ${totalInstruments - 1}`);
      console.log(`[LWS-DEBUG] Base offsets: instOffset=${instOffset}, ibagOffset=${ibagOffset}, igenOffset=${igenOffset}`);

      for (let instIdx = 0; instIdx < totalInstruments - 1; instIdx++) {
        if (!instrumentToZoneMap.has(instIdx)) continue;

        const currentIBagPtr = srcView.getUint16(instOffset + (instIdx * 22) + 20, true);
        const nextIBagPtr = srcView.getUint16(instOffset + ((instIdx + 1) * 22) + 20, true);
        const zoneIndices = instrumentToZoneMap.get(instIdx);

        for (let ibIdx = currentIBagPtr; ibIdx < nextIBagPtr; ibIdx++) {
          const localZoneOffset = ibIdx - currentIBagPtr;
          const zoneIdx = (Array.isArray(zoneIndices) ? zoneIndices[localZoneOffset] : zoneIndices) ?? localZoneOffset;

          // We log what we are reading from `ibag` according to the current formula (*4)
          const currentGenPtr = srcView.getUint16(ibagOffset + (ibIdx * 4), true);
          const nextGenPtr = srcView.getUint16(ibagOffset + ((ibIdx + 1) * 4), true);

          // We calculate the bytes in the same way they are currently calculated in your code.
          const rStart = igenOffset + (currentGenPtr * 4);
          const rEnd = igenOffset + (nextGenPtr * 4);

          // We only log for the target tool, so as not to clutter the console.
          if (instIdx === 3 || zoneIdx === Number(item.zoneNum)) {
            console.log(`[LWS-DEBUG-BAG] Instrument ${instIdx}, File zone: ${zoneIdx}. Generator indices from ibag: [${currentGenPtr}..${nextGenPtr}]. Calculated bytes in the file: [${rStart}..${rEnd}]`);
          }

          allowedGenRanges.push({ start: rStart, end: rEnd, zoneIdx: zoneIdx });
        }
      }

      console.log(`[LWS-DEBUG] Step 4.3 complete. Zone ranges collected: ${allowedGenRanges.length}`);

      // ========================================================
      // STEP 4.4: ZONE INITIALIZATION AND SYNCHRONIZATION
      // ========================================================
      const TARGET_SAMPLE_ID_GEN = 53;
      const REAL_FILE_SAMPLE_IDX = Number(item.smplId);

      let matchIndex = 0; // A local counter, specifically for the zones in our sample within this preset.

      for (const range of allowedGenRanges) {
        let zoneFileSampleIdx = -1;

        // We scan the current zone in the file to determine its sampleID.
        for (let offset = range.start; offset < range.end; offset += 4) {
            if (offset >= igenOffset + igenLength) break;
            if (srcView.getUint16(offset, true) === TARGET_SAMPLE_ID_GEN) {
                zoneFileSampleIdx = srcView.getUint16(offset + 2, true);
                break;
            }
        }

        // If the sample in this area of ​​the file does not belong to our sample, we skip it.
        if (zoneFileSampleIdx !== REAL_FILE_SAMPLE_IDX) {
            continue;
        }

        // We compare the ordinal number of the identified sample zone with the UI row number (item.zoneNum).
        if (matchIndex !== Number(item.zoneNum)) {
            matchIndex++;
            continue;
        }
        // ----------------------------------------------------------------------
        // Queue A: Processing of SOUND GENERATOR parameter changes
        // ----------------------------------------------------------------------
        if (item.type === "gen") {
            let targetGenOffset = null;

            // Searching for a generator in the zone and applying new parameters
            for (let offset = range.start; offset < range.end; offset += 4) {
                if (offset >= igenOffset + igenLength) break;
                if (srcView.getUint16(offset, true) === Number(item.genNum)) {
                    targetGenOffset = offset;
                    break;
                }
            }

            if (targetGenOffset !== null) {
                srcView.setInt16(targetGenOffset + 2, Number(item.genValue), true);
                console.log(`[LWS-PATCHER] Gen ${item.genNum} updated to ${item.genValue}`);
            }
        }
        // ----------------------------------------------------------------------
        // Queue B: Processing changes to SOUND MODULATOR parameters
        // ----------------------------------------------------------------------
        if (item.type === "modPrim" || item.type === "modAmt") {
          if (typeof imodOffset === "undefined" || imodOffset === -1) {
            console.error("[LWS-PATCHER] Error: The 'imod' chunk was not found in the file structure.");
            continue;
          }
          let targetIBagOffset = null;
          let totalIBags = ibagLength / 4;
          for (let ibIdx = 0; ibIdx < totalIBags - 1; ibIdx++) {
            let checkIBagOffset = ibagOffset + (ibIdx * 4);
            let currentGenPtr = srcView.getUint16(checkIBagOffset, true);
            let calculatedGenStart = igenOffset + (currentGenPtr * 4);
            if (calculatedGenStart === range.start) {
              targetIBagOffset = checkIBagOffset;
              break;
            }
          }
          if (!targetIBagOffset) {
            console.warn("[LWS-PATCHER] Failed to map range.start to the ibag table.");
            continue;
          }
          let startModIdx = srcView.getUint16(targetIBagOffset + 2, true);
          let nextModIdx = srcView.getUint16(targetIBagOffset + 4 + 2, true);
          let totalModsInZone = nextModIdx - startModIdx;
          if (totalModsInZone <= 0) {
            console.warn("[LWS-PATCHER] There are no modulators available for modification in the selected instrument zone.");
            continue;
          }
          let targetModLocalIdx = item.modIdx !== undefined ? parseInt(item.modIdx) : 0;
          let globalModIdx = startModIdx + targetModLocalIdx;
          let baseModOffset = imodOffset + (globalModIdx * 10);
          if (item.nameMod === "amount") {
            let amountValue = Math.max(-32768, Math.min(32767, Math.round(item.value)));
            srcView.setInt16(baseModOffset + 4, amountValue, true);
            console.log("[LWS-PATCHER] Modulator Amount updated: " + amountValue);
          } else {
            let subFieldOffset = (item.type === "modPrim") ? 0 : 6;
            let targetModSrcOperOffset = baseModOffset + subFieldOffset;
            let currentSrcOper = srcView.getUint16(targetModSrcOperOffset, true);
            let updatedSrcOper = currentSrcOper;
            let subParamValue = parseInt(item.value, 10);
            if (isNaN(subParamValue)) {
              console.error("[LWS-PATCHER] Incorrect value for " + item.nameMod + ":", item.value);
              continue;
            }
            switch (item.nameMod) {
              case "index":
                updatedSrcOper = (updatedSrcOper & ~0x007F) | (subParamValue & 0x007F);
                break;
              case "palette":
                updatedSrcOper = (updatedSrcOper & ~0x0080) | ((subParamValue & 0x01) << 7);
                break;
              case "direction":
                updatedSrcOper = (updatedSrcOper & ~0x0100) | ((subParamValue & 0x01) << 8);
                break;
              case "polarity":
                updatedSrcOper = (updatedSrcOper & ~0x0200) | ((subParamValue & 0x01) << 9);
                break;
              case "type":
                updatedSrcOper = (updatedSrcOper & ~0xFC00) | ((subParamValue & 0x3F) << 10);
                break;
              default:
                console.warn("[LWS-PATCHER] Unknown subparameter nameMod: " + item.nameMod);
                continue;
            }
            srcView.setUint16(targetModSrcOperOffset, updatedSrcOper, true);
            console.log("[LWS-PATCHER] [" + item.type + "] successfully patched bit by bit. Parameter: " + item.nameMod + " = " + subParamValue);
          }
        }
      }
    }

    // ==========================================
    // AUTOMATIC DOWNLOAD TO A FILE
    // ==========================================
    console.log("%c[LWS-PATCHER] Preparing file for download...", "color: black; bold;");

    const activeBlob = new Blob([srcView.buffer], { type: "audio/x-soundfont" });
    const downloadUrl = URL.createObjectURL(activeBlob);

    const hiddenLink = document.createElement('a');
    hiddenLink.href = downloadUrl;
    hiddenLink.download = cleanFileName;

    document.body.appendChild(hiddenLink);
    hiddenLink.click();

    document.body.removeChild(hiddenLink);
    URL.revokeObjectURL(downloadUrl);

    console.log("%c[LWS-PATCHER] The process is complete. The file has been sent to downloads.", "color: blue; font-weight: bold;");

  } catch (e) {
    console.error(e);
  }
}

/**
 * Physically removes a specific preset from the binary SoundFont 'phdr' and 'pbag' chunks,
 * recalculates RIFF/LIST sizes, updates IndexedDB, and refreshes the editor UI.
 *
 * @since  1.0.0
 * @async
 * @param  {number|string} bankNum   Target MIDI bank number.
 * @param  {number|string} presetNum Target preset program number to delete.
 * @return {Promise<void>} Resolves after the binary SoundFont is rebuilt and saved to IndexedDB.
 */
async function delPreset_EditorSF2(bankNum, presetNum) {
    //Удаляем строку из интерфейса
    parentDiv = document.getElementById("sf2preset_"+presetNum);
    parentDiv.remove();

    // We convert these to numbers, just in case the values arriving from the UI are strings.
    const targetBank = parseInt(bankNum, 10);
    const targetPreset = parseInt(presetNum, 10);

    console.log(`%c[LWS-EDITOR] Deleting a preset №${targetPreset} из Банка №${targetBank}...`, "color: #ff3333; font-weight: bold;");

    if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(1);

    try {
        const cleanFileName = LWS_SF2.fileObjName.split('/').pop();

        // 1. Extracting the original file from SoundFontsDB
        const record = await new Promise((res, rej) => {
            const req = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readonly')
                .objectStore(LWS_DB.store_sf2).index(LWS_DB.idx_sf2).get(cleanFileName);
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });

        if (!record || !record.fileObj) throw new Error("The SF2 file was not found in the database.");

        const buffer = await record.fileObj.arrayBuffer();
        const srcU8 = new Uint8Array(buffer);
        const srcView = new DataView(buffer);

        // Finding the exact offsets of the phdr and pbag chunks
        let phdrHeaderOffset = -1, pbagHeaderOffset = -1;
        for (let i = 0; i < srcU8.length - 4; i++) {
            if (srcU8[i] === 112 && srcU8[i+1] === 104 && srcU8[i+2] === 100 && srcU8[i+3] === 114) phdrHeaderOffset = i; // "phdr"
            if (srcU8[i] === 112 && srcU8[i+1] === 98 && srcU8[i+2] === 97 && srcU8[i+3] === 103) pbagHeaderOffset = i; // "pbag"
        }

        if (phdrHeaderOffset === -1 || pbagHeaderOffset === -1) throw new Error("'phdr' or 'pbag' chunks not found.");

        const oldPhdrSize = srcView.getUint32(phdrHeaderOffset + 4, true);
        const phdrDataStart = phdrHeaderOffset + 8;

        const oldPbagSize = srcView.getUint32(pbagHeaderOffset + 4, true);
        const pbagDataStart = pbagHeaderOffset + 8;

        // --- STEP 1: Reading the source table phdr ---
        const phdrEntries = [];
        for (let offset = phdrDataStart; offset < phdrDataStart + oldPhdrSize; offset += 38) {
            phdrEntries.push({
                offset: offset,
                presetId: srcView.getUint16(offset + 20, true),
                bankId: srcView.getUint16(offset + 22, true),
                bagIdx: srcView.getUint16(offset + 24, true),
                nameBytes: srcU8.subarray(offset, offset + 20),
                tailBytes: srcU8.subarray(offset + 26, offset + 38)
            });
        }

        // --- STEP 2: Filtering a SINGLE preset and calculating pbag shifts ---
        const keptPresets = [];
        const keptBagsRanges = [];
        let newBagCounter = 0;
        let isPresetDeleted = false;

        for (let i = 0; i < phdrEntries.length; i++) {
            const current = phdrEntries[i];
            const next = phdrEntries[i + 1];
            const isTerminal = (i === phdrEntries.length - 1);

            const srcBagStart = current.bagIdx;
            const srcBagEnd = next ? next.bagIdx : (oldPbagSize / 4) - 1;
            const bagsCount = srcBagEnd - srcBagStart;

            // Check for a double match between the bank and the preset (do not remove the EOP terminator)
            if (current.bankId === targetBank && current.presetId === targetPreset && !isTerminal) {
                console.log(`[ЦЕЛЬ НАЙДЕНА] Extracting the preset №${current.presetId}. Zones liberated by him: ${bagsCount}`);
                isPresetDeleted = true;
                continue; // Completely remove this record and its zones from the assembler
            }

            if (!isTerminal && bagsCount > 0) {
                keptBagsRanges.push({ srcStart: srcBagStart, count: bagsCount });
            }

            // We recalculate the cumulative `bagIdx` for all subsequent presets.
            keptPresets.push({
                presetId: current.presetId,
                bankId: current.bankId,
                bagIdx: newBagCounter,
                nameBytes: current.nameBytes,
                tailBytes: current.tailBytes
            });

            newBagCounter += bagsCount;
        }

        // If the preset was not found in the bytes, exit.
        if (!isPresetDeleted) {
            console.log(`[LWS-EDITOR] Preset №${targetPreset} (Bank ${targetBank}) was not found in the file's binary structure.`);
            if (typeof reset_EditorSF2 === 'function') reset_EditorSF2();
            if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);
            return;
        }

        // --- STEP 3: Generation of new binary arrays phdr and pbag ---
        const finalPhdrBytes = new Uint8Array(keptPresets.length * 38);
        let pOffset = 0;
        for (let p of keptPresets) {
            finalPhdrBytes.set(p.nameBytes, pOffset);
            const entryView = new DataView(finalPhdrBytes.buffer, pOffset, 38);
            entryView.setUint16(20, p.presetId, true);
            entryView.setUint16(22, p.bankId, true);
            entryView.setUint16(24, p.bagIdx, true);
            finalPhdrBytes.set(p.tailBytes, pOffset + 26);
            pOffset += 38;
        }

        const finalPbagBytes = new Uint8Array((newBagCounter + 1) * 4);
        let bOffset = 0;
        for (let range of keptBagsRanges) {
            const byteSrcOffset = pbagDataStart + (range.srcStart * 4);
            const byteLength = range.count * 4;
            finalPbagBytes.set(srcU8.subarray(byteSrcOffset, byteSrcOffset + byteLength), bOffset);
            bOffset += byteLength;
        }
        // Final empty pbag terminator
        finalPbagBytes.set([0, 0, 0, 0], bOffset);

        // --- STEP 4: Assembling the file using a dynamic array of chunks ---
        const fileParts = [];
        if (phdrHeaderOffset < pbagHeaderOffset) {
            fileParts.push(srcU8.subarray(0, phdrHeaderOffset + 4));

            const phdrSizeBuf = new ArrayBuffer(4);
            new DataView(phdrSizeBuf).setUint32(0, finalPhdrBytes.length, true);
            fileParts.push(new Uint8Array(phdrSizeBuf));

            fileParts.push(finalPhdrBytes);

            const interimSrcStart = phdrDataStart + oldPhdrSize;
            fileParts.push(srcU8.subarray(interimSrcStart, pbagHeaderOffset + 4));

            const pbagSizeBuf = new ArrayBuffer(4);
            new DataView(pbagSizeBuf).setUint32(0, finalPbagBytes.length, true);
            fileParts.push(new Uint8Array(pbagSizeBuf));

            fileParts.push(finalPbagBytes);

            const srcTailStart = pbagDataStart + oldPbagSize;
            fileParts.push(srcU8.subarray(srcTailStart));
        } else {
            throw new Error("Non-standard chunk topology in SoundFont.");
        }

        // --- STEP 5: Final assembly and adjustment of LIST/RIFF metadata ---
        const tempBlob = new Blob(fileParts);
        const finalBuffer = await tempBlob.arrayBuffer();
        const dstU8 = new Uint8Array(finalBuffer);
        const dstView = new DataView(finalBuffer);

        const totalDiff = buffer.byteLength - finalBuffer.byteLength;

        // Adjusting the main size of the RIFF container
        const oldRiffSize = srcView.getUint32(4, true);
        dstView.setUint32(4, oldRiffSize - totalDiff, true);

        // Adjust the size of the LIST chunk `pdta` (located 12 bytes past `phdr`)
        let pdtaHeaderOffset = phdrHeaderOffset - 12;
        if (dstU8[pdtaHeaderOffset] === 112 && dstU8[pdtaHeaderOffset+1] === 100 && dstU8[pdtaHeaderOffset+2] === 116 && dstU8[pdtaHeaderOffset+3] === 97) {
            const oldPdtaSize = srcView.getUint32(pdtaHeaderOffset - 4, true);
            dstView.setUint32(pdtaHeaderOffset - 4, oldPdtaSize - totalDiff, true);
        }

        // 3. Writing a compressed file to the database
        record.fileObj = new Blob([finalBuffer], { type: 'audio/x-soundfont' });
        record.is_modified = 1;

        await new Promise((res, rej) => {
            const tx = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
            const putReq = tx.objectStore(LWS_DB.store_sf2).put(record);
            putReq.onsuccess = () => res();
            putReq.onerror = () => rej(putReq.error);
        });

        // 4. Cleaning up drafts and interface flags.
        if (typeof lwsEditorChanges !== 'undefined') {
            for (let key in lwsEditorChanges) delete lwsEditorChanges[key];
        }
        if (typeof reset_EditorSF2 === 'function') reset_EditorSF2();
        if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);

        // Unfreezing the Export button.
        const exportButton = document.getElementById('btn_export_sf2_file');
        if (exportButton) exportButton.disabled = false;

        if (typeof inform_panel === 'function') {
            inform_panel(`Successfully. Preset №${targetPreset} removed from the Bank №${targetBank}.`);
        }
        console.log(`%c[LWS-SUCCESS] Preset №${targetPreset} (Банк ${targetBank}) successfully deleted. File reduced by ${totalDiff} bytes.`, "color: #00ff00; font-weight: bold;");

    } catch (error) {
        console.error("%c[LWS-ERROR] Preset deletion operation failed:", "color: red; font-weight: bold;", error);
        if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);
    }
}

/**
 * Physically deletes all presets belonging to the specified MIDI bank from the SoundFont
 * binary structure ('phdr' and 'pbag'), updates RIFF sizes, and saves the compacted file to IndexedDB.
 *
 * @since  1.0.0
 * @async
 * @param  {number|string} id_bank Target bank number to remove (overridden if #select_bank_to_delete exists).
 * @return {Promise<void>} Resolves after the bank is purged and IndexedDB is updated.
 */
async function delBank_EditorSF2(id_bank) {
    parentDiv = document.getElementById("sf2bank_del_"+id_bank).parentNode;
    parentDiv.remove();

    // DYNAMIC SELECTION: Get the bank ID from the interface (for example, from a drop-down list or a global variable))

    const bankSelect = document.getElementById('select_bank_to_delete');
    if (bankSelect) {
        id_bank = parseInt(bankSelect.value, 10);
    }

    console.log(`%c[LWS-EDITOR] Physical Cascaded Deletion of a Bank №${id_bank}...`, "color: #ff3333; font-weight: bold;");

    if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(1);

    try {
        const cleanFileName = LWS_SF2.fileObjName.split('/').pop();

        // 1. Reading the original file from the database
        const record = await new Promise((res, rej) => {
            const req = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readonly')
                .objectStore(LWS_DB.store_sf2).index(LWS_DB.idx_sf2).get(cleanFileName);
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });

        if (!record || !record.fileObj) throw new Error("The SF2 file was not found in the database.");

        const buffer = await record.fileObj.arrayBuffer();
        const srcU8 = new Uint8Array(buffer);
        const srcView = new DataView(buffer);

        // We are looking for exact table signatures
        let phdrHeaderOffset = -1, pbagHeaderOffset = -1;
        for (let i = 0; i < srcU8.length - 4; i++) {
            if (srcU8[i] === 112 && srcU8[i+1] === 104 && srcU8[i+2] === 100 && srcU8[i+3] === 114) phdrHeaderOffset = i; // "phdr"
            if (srcU8[i] === 112 && srcU8[i+1] === 98 && srcU8[i+2] === 97 && srcU8[i+3] === 103) pbagHeaderOffset = i; // "pbag"
        }

        if (phdrHeaderOffset === -1 || pbagHeaderOffset === -1) throw new Error("phdr or pbag chunks not found.");

        const oldPhdrSize = srcView.getUint32(phdrHeaderOffset + 4, true);
        const phdrDataStart = phdrHeaderOffset + 8;

        const oldPbagSize = srcView.getUint32(pbagHeaderOffset + 4, true);
        const pbagDataStart = pbagHeaderOffset + 8;

        // --- STEP 1: Reading the initial phdr table ---
        const phdrEntries = [];
        for (let offset = phdrDataStart; offset < phdrDataStart + oldPhdrSize; offset += 38) {
            phdrEntries.push({
                offset: offset,
                presetId: srcView.getUint16(offset + 20, true),
                bankId: srcView.getUint16(offset + 22, true),
                bagIdx: srcView.getUint16(offset + 24, true),
                nameBytes: srcU8.subarray(offset, offset + 20),
                tailBytes: srcU8.subarray(offset + 26, offset + 38)
            });
        }

        // --- STEP 2: Filtering and calculation of cascaded shifts in pbag zones ---
        const keptPresets = [];
        const keptBagsRanges = [];
        let newBagCounter = 0;
        let deletedPresetsCount = 0;

        for (let i = 0; i < phdrEntries.length; i++) {
            const current = phdrEntries[i];
            const next = phdrEntries[i + 1];
            const isTerminal = (i === phdrEntries.length - 1);

            const srcBagStart = current.bagIdx;
            const srcBagEnd = next ? next.bagIdx : (oldPbagSize / 4) - 1;
            const bagsCount = srcBagEnd - srcBagStart;

            // Extract the presets for the STRICTLY selected id_bank (always keep the EOP terminator)
            if (current.bankId === id_bank && !isTerminal) {
                console.log(`[DELETE] Throw away the preset №${current.presetId} from the Bank ${id_bank}. Zones cleared: ${bagsCount}`);
                deletedPresetsCount++;
                continue;
            }

            if (!isTerminal && bagsCount > 0) {
                keptBagsRanges.push({ srcStart: srcBagStart, count: bagsCount });
            }

            // Recalculate the global bagIdx for saved presets
            keptPresets.push({
                presetId: current.presetId,
                bankId: current.bankId,
                bagIdx: newBagCounter,
                nameBytes: current.nameBytes,
                tailBytes: current.tailBytes
            });

            newBagCounter += bagsCount;
        }

        // If nothing was caught by the cleanup process, exit without overwriting the file.
        if (deletedPresetsCount === 0) {
            console.log(`[LWS-EDITOR] Presets for Bank #${id_bank} were not found in the file or have already been deleted.`);
            if (typeof reset_EditorSF2 === 'function') reset_EditorSF2();
            if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);
            const exportButton = document.getElementById('btn_export_sf2_file');
            if (exportButton) exportButton.disabled = false;
            return;
        }

        // --- STEP 3: Generation of new binary arrays phdr and pbag ---
        const finalPhdrBytes = new Uint8Array(keptPresets.length * 38);
        let pOffset = 0;
        for (let p of keptPresets) {
            finalPhdrBytes.set(p.nameBytes, pOffset);
            const entryView = new DataView(finalPhdrBytes.buffer, pOffset, 38);
            entryView.setUint16(20, p.presetId, true);
            entryView.setUint16(22, p.bankId, true);
            entryView.setUint16(24, p.bagIdx, true);
            finalPhdrBytes.set(p.tailBytes, pOffset + 26);
            pOffset += 38;
        }

        const finalPbagBytes = new Uint8Array((newBagCounter + 1) * 4);
        let bOffset = 0;
        for (let range of keptBagsRanges) {
            const byteSrcOffset = pbagDataStart + (range.srcStart * 4);
            const byteLength = range.count * 4;
            finalPbagBytes.set(srcU8.subarray(byteSrcOffset, byteSrcOffset + byteLength), bOffset);
            bOffset += byteLength;
        }
        // Final terminator bag (4 bytes of zeros)
        finalPbagBytes.set([0, 0, 0, 0], bOffset);

        // --- STEP 4: Assembling a file using a dynamic array of chunks ---
        const fileParts = [];

        if (phdrHeaderOffset < pbagHeaderOffset) {
            fileParts.push(srcU8.subarray(0, phdrHeaderOffset + 4));

            const phdrSizeBuf = new ArrayBuffer(4);
            new DataView(phdrSizeBuf).setUint32(0, finalPhdrBytes.length, true);
            fileParts.push(new Uint8Array(phdrSizeBuf));

            fileParts.push(finalPhdrBytes);

            const interimSrcStart = phdrDataStart + oldPhdrSize;
            fileParts.push(srcU8.subarray(interimSrcStart, pbagHeaderOffset + 4));

            const pbagSizeBuf = new ArrayBuffer(4);
            new DataView(pbagSizeBuf).setUint32(0, finalPbagBytes.length, true);
            fileParts.push(new Uint8Array(pbagSizeBuf));

            fileParts.push(finalPbagBytes);

            const srcTailStart = pbagDataStart + oldPbagSize;
            fileParts.push(srcU8.subarray(srcTailStart));
        } else {
            throw new Error("Non-standard chunk topology in SoundFont.");
        }

        // --- STEP 5: Final assembly and adjustment of LIST/RIFF metadata ---
        const tempBlob = new Blob(fileParts);
        const finalBuffer = await tempBlob.arrayBuffer();
        const dstU8 = new Uint8Array(finalBuffer);
        const dstView = new DataView(finalBuffer);

        const totalDiff = buffer.byteLength - finalBuffer.byteLength;
        console.log(`[LWS-RIFF] Streaming build successful. Compression achieved: ${totalDiff} byte.`);

        // Adjusting the main size of the RIFF container [offset 4]
        const oldRiffSize = srcView.getUint32(4, true);
        dstView.setUint32(4, oldRiffSize - totalDiff, true);

        // Locate and adjust the size of the `pdta` LIST chunk (found 12 bytes past `phdr`)
        let pdtaHeaderOffset = phdrHeaderOffset - 12;
        if (dstU8[pdtaHeaderOffset] === 112 && dstU8[pdtaHeaderOffset+1] === 100 && dstU8[pdtaHeaderOffset+2] === 116 && dstU8[pdtaHeaderOffset+3] === 97) { // "pdta"
            const oldPdtaSize = srcView.getUint32(pdtaHeaderOffset - 4, true);
            dstView.setUint32(pdtaHeaderOffset - 4, oldPdtaSize - totalDiff, true);
            console.log("[LWS-RIFF] The size of the pdta LIST container has been successfully updated.");
        }

        // 3. Writing an authentic, physically downsized file to the database
        record.fileObj = new Blob([finalBuffer], { type: 'audio/x-soundfont' });
        record.is_modified = 1;

        await new Promise((res, rej) => {
            const tx = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
            const putReq = tx.objectStore(LWS_DB.store_sf2).put(record);
            putReq.onsuccess = () => res();
            putReq.onerror = () => rej(putReq.error);
        });

        // 4. Cleaning up drafts and interface flags
        if (typeof lwsEditorChanges !== 'undefined') {
            for (let key in lwsEditorChanges) delete lwsEditorChanges[key];
        }
        if (typeof reset_EditorSF2 === 'function') reset_EditorSF2();
        if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);

        const exportButton = document.getElementById('btn_export_sf2_file');
        if (exportButton) exportButton.disabled = false;

        if (typeof inform_panel === 'function') {
            inform_panel(`Successfully Babk №${id_bank} Completely removed physically. Presets cut: ${deletedPresetsCount}`);
        }
        console.log(`%c[LWS-SUCCESS] Clean binary build complete. Presets trimmed: ${deletedPresetsCount}. Bank №${id_bank} destroyed.`, "color: #00ff00; font-weight: bold;");

    } catch (error) {
        console.error("%c[LWS-ERROR] Critical builder failure:", "color: red; font-weight: bold;", error);
        if (typeof setSF2StatusInterface === 'function') setSF2StatusInterface(0);
    }
}

/**
 * Discards all unsaved edits in lwsEditorChanges, disables the Save button,
 * restores the editor table from active SoundFont memory, and resets the status indicator.
 *
 * @since  1.0.0
 * @return {void}
 */
function reset_EditorSF2(){
  lwsEditorChanges = {};

  const saveBtn = document.getElementById('btn_save_EditorSF2');
  if (saveBtn) {
    saveBtn.setAttribute('disabled', 'true');
  }

  let dataNote = soundFont.getKeyData(curBank, curProg, curNote);
  if(null !== dataNote){
    tblTimbreSF(dataNote);
  }

  if (typeof setSF2StatusInterface === 'function') {
    setSF2StatusInterface(0);
  }

  const informPanelEditor = document.getElementById('informPanelEditor');
  if (informPanelEditor) {
    informPanelEditor.style.color = 'black';
    informPanelEditor.innerHTML = 'Discarded unsaved values.';
  }
}

/**
 * Exports the currently loaded SoundFont Blob from RAM as a downloadable .sf2 file.
 *
 * @since  1.0.0
 * @async
 * @throws {Error} If the active SoundFont Blob is missing in RAM.
 * @return {Promise<void>} Resolves once the browser download is triggered.
 */
async function export_EditorSF2() {
  let fileNameSF = LWS_SF2.fileObjName || "unnamed.sf2";

  // Using a Blob from RAM
  const activeBlob = LWS_SF2.fileObj;
  if (!activeBlob) throw new Error("File object missing in RAM.");
  try {
    const downloadUrl = URL.createObjectURL(activeBlob);
    const hiddenLink = document.createElement('a');
    hiddenLink.href = downloadUrl;
    hiddenLink.download = fileNameSF.split('/').pop();

    document.body.appendChild(hiddenLink);
    hiddenLink.click();
    document.body.removeChild(hiddenLink);
    URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    console.error('[LWS-EXPORT] Export failure:', error);
  }
}

/**
 * Updates the visual status badge color (#sf2_badge) to indicate whether the active
 * SoundFont has unsaved modifications (yellow) or is clean (green).
 *
 * @since  1.0.0
 * @param  {number} isModified Modification flag (1 for modified, 0 for unmodified).
 * @return {void}
 */
function setSF2StatusInterface(isModified) {
  const badge = document.getElementById('sf2_badge');
  if (!badge) {
    return;
  }

  if (isModified === 1) {
    badge.style.backgroundColor = '#E0C068';
  } else {
    badge.style.backgroundColor = '#5FBA7D';
  }
}

/**
 * Populates the SoundFont information panel (#descr_ul) with file metadata, modification status,
 * and interactive lists of available banks and presets.
 *
 * @since  1.0.0
 * @return {void}
 */
function infoFileSF(){
  let standard = document.getElementById("standardMidi").querySelector(`webaudio-switch[name=standard][value='1']`);
  let descr_ul  = document.getElementById("descr_ul");
  let img_ahdsr = document.getElementById("img_ahdsr");
  let valStandard = document.getElementById(standard.id).getAttribute("soundfonts");
  valStandard = valStandard.split("|");

  descr_ul.innerHTML = "";

  img_ahdsr.style.display = "none";

  let p1 = document.createElement("p");
  p1.innerHTML = "fileName: "+valStandard[0];
  p1.setAttribute("style", "height: 14px;font-size:14px;margin:0;");
  descr_ul.appendChild(p1);

  let p2 = document.createElement("p");
  p2.innerHTML = "size: "+valStandard[1];
  p2.setAttribute("style", "height: 14px;font-size:14px;margin:0;");
  descr_ul.appendChild(p2);

  let div_mod = document.createElement("div");
  div_mod.setAttribute("style", "display:flex; height: 14px;width:250px;font-size:14px;margin:0;");

  let metaDataSF = soundFont.metaData;
  let p3 = document.createElement("p");
  p3.id = "sf2_lastModified";
  if(metaDataSF["comments"].includes("mod:")){
    p3.innerHTML = metaDataSF["comments"];
  }else{
    p3.innerHTML = "created: "+metaDataSF["creationDate"];
  }
  p3.innerHTML = p3.innerHTML.slice(0, 25);

  p3.setAttribute("style", "width:150px;height: 14px;font-size:14px;margin:0;white-space: nowrap;overflow: hidden;");
  div_mod.appendChild(p3);

  let p4 = document.createElement("p");
  p4.innerHTML = valStandard[3];
  p4.setAttribute("style", "width:50px;height: 14px;font-size:14px;text-align:center;margin:0;");
  div_mod.appendChild(p4);

  let p5 = document.createElement("span");
  p5.id = "sf2_status";
  p5.setAttribute("style", "width:50px;height: 14px;font-size:14px;margin:0;");

  p5.innerHTML = ' status:<span id="sf2_badge"></span>';
  div_mod.appendChild(p5);

  descr_ul.appendChild(div_mod);

  let banks_presets_hd = document.createElement("div");
  banks_presets_hd.setAttribute("style", "display:flex;height:16px;width:100%;border-top: 1px solid black;");

  let banks_hd = document.createElement("label");
  banks_hd.setAttribute("style", "height:16px;width:20%;text-align: center;background-color:#C3C3C3;border-right: 1px solid black;");
  banks_hd.innerHTML = "Banks";
  banks_presets_hd.appendChild(banks_hd);

  let presets_hd = document.createElement("label");
  presets_hd.setAttribute("style", "height:16px;width:80%;text-align: center;background-color:#C3C3C3;");
  presets_hd.innerHTML = "Presets";
  banks_presets_hd.appendChild(presets_hd);

  descr_ul.appendChild(banks_presets_hd);

  let banks_presets = document.createElement("div");
  banks_presets.setAttribute("style", "display:flex;height:187px;width:100%;");

  let banks = document.createElement("div");
  banks.id = "banks";
  banks.className = "scrollVertical";

  banks_presets.appendChild(banks);

  let presets = document.createElement("div");
  presets.id = "presets";
  presets.className = "scrollVertical";

  banks_presets.appendChild(presets);

  descr_ul.appendChild(banks_presets);

  let obj = soundFont.banks;
  for (key in obj) {
    let div_bank = document.createElement("div");
    div_bank.setAttribute("style", "display: flex;height:14px;");

    let bank = document.createElement("p");
    bank.id = "sf2bank_"+key;
    bank.innerHTML = key;
    bank.setAttribute("style", "display:block;width:60%;margin:0;cursor:pointer;text-align: center;");
    bank.setAttribute("onclick", `getInfoPrmSF('banks','${key}','', 'banks')`);
    div_bank.appendChild(bank);

    let bankDel = document.createElement("p");
    bankDel.id = "sf2bank_del_"+key;
    bankDel.title = "delete bank "+key;
    bankDel.innerHTML = "x";
    bankDel.setAttribute("style", "display:block;width:40%;margin:0;cursor:pointer;text-align: center;");
    bankDel.setAttribute("onclick", `delBank_EditorSF2(${key})`);
    div_bank.appendChild(bankDel);

    banks.appendChild(div_bank);
  }
  getInfoPrmSF('banks',curBank,'', 'banks');

  if (lwsEditorChanges && Object.keys(lwsEditorChanges).length > 0) {
    console.log('[LWS-UI] Return to editor. Edits found in draft: ' +
      Object.keys(lwsEditorChanges).length + '. We’re holding the yellow flag.');
    if (typeof setSF2StatusInterface === 'function') {
      setSF2StatusInterface(1); // Turning on the yellow light
    }

    // We enable the save button so that the user can commit changes to the database.
    const saveBtn = document.getElementById('btn_save_EditorSF2');
    if (saveBtn) {
      saveBtn.removeAttribute('disabled');
    }
  }
  // Setting the names of the oscilloscope buttons sw1-sw4
  document.querySelectorAll('#btns_osc p').forEach((p, index, array) => {
    const isFirst = index === 0;
    const isLast = index === array.length - 1;

    if (!isFirst && !isLast && p.innerText) {
      p.innerText = 'g' + p.innerText.slice(1);
    }
  });
}

/**
 * Extracts bank and preset program names from the loaded SoundFont2 instance
 * and registers them into the synthesizer engine via synth.setProgNameSF().
 *
 * @since  1.0.0
 * @return {void}
 */
function setSynthProgNameSF(){
  let progSFnames = [];

  soundFont.banks.forEach(function(bank, index){
    let presets = bank.presets;
    presets.forEach(function(preset, idx){
      if(undefined == progSFnames[index]) progSFnames[index] = [];
      progSFnames[index].push({"idx": idx, "namePreset": preset.header.name});
    });
  });
  synth.setProgNameSF(progSFnames);
  // console.log("progSFnames",progSFnames);
}

/**
 * Parses raw binary SoundFont headers if needed, instantiates the global SoundFont2 object,
 * loads program names into the synth, draws metadata, and returns key data for the current note.
 *
 * @since  1.0.0
 * @return {Object|null} Key data object for the current bank, program, and note.
 */
function installSoundFonts() {
  // STEP А: Extract data from the passed contentSF object
  let sf2Structure = LWS_SF2.fileObjStruct;

  // STEP Б: AUTOMATIC BINARY BRIDGE
  // Check if the structure from DB is a raw Uint8Array byte array
  if (sf2Structure instanceof Uint8Array) {
    console.log(`[LWS-INIT] Structure is raw binary from DB. Parsing headers on the fly...`);

    // We launch the parser, transforming raw bytes into an object of chunks.
    const parsedBuffer = parseBuffer(sf2Structure);
    sf2Structure = new SF2Chunk(parsedBuffer);

    // Implementing dynamic sample offset for the audio engine
    if (sf2Structure.subChunks && sf2Structure.subChunks[1]) {
      sf2Structure.subChunks[1].getSampleData = function() {
        return { globalOffset: typeof smplGlobalOffset !== 'undefined' ? smplGlobalOffset : 0 };
      };
    }
  }

  // STEP В: We pass the prepared structure object to the constructor.
  soundFont = new SoundFont2(sf2Structure, LWS_SF2.fileObj);

  setSynthProgNameSF(curBank);
  drawMetaDataSF2();

  inform_panel.style.color = "#A0A378";
  inform_panel.innerHTML = "Install [" + LWS_SF2.fileObjName + "]";

  document.getElementById("editorBtn").removeAttribute("disabled");
  document.getElementById("graphBtn").removeAttribute("disabled");
  document.getElementById("sequencerBtn").removeAttribute("disabled");

  let dataNote = soundFont.getKeyData(curBank, curProg, curNote);

  return dataNote;
}

/**
 * Renders the loaded SoundFont metadata key-value pairs onto the audio graph canvas (#audiograph).
 *
 * @since  1.0.0
 * @return {void}
 */
function drawMetaDataSF2(){
  let metaDataSF = soundFont.metaData;

  ctxGraph.fillStyle = "#C3C3C3";
  ctxGraph.beginPath();
  ctxGraph.fillRect(720, 2, 258, 304);
  ctxGraph.fill();

  ctxGraph.fillStyle = "#37474F";
  ctxGraph.textAlign = "left";
  ctxGraph.font = "bold 16px sans-serif";

  ctxGraph.fillText("MetaData of SoundFonts", 725, 15);

  let posY = 15;
  let arrMetaData = Object.entries(metaDataSF);


  for (let [key, value] of arrMetaData) {
    posY += 18 ;

    if(undefined !== value && 25 <= value.length){
      let subStr1 = value.substr(0, 20).replace(/\r?\n|\r/g, '');
      let subStr2 = value.substr(20, value.length).replace(/\r?\n|\r/g, '');

      ctxGraph.font = "bold 14px sans-serif";
      ctxGraph.fillText(key+":", 725, posY);

      ctxGraph.font = "normal 14px sans-serif";
      ctxGraph.fillText(subStr1, 825, posY);
      ctxGraph.fillText(subStr2, 725, posY+18);

      posY += 18;
    }else{
      ctxGraph.font = "bold 14px sans-serif";
      ctxGraph.fillText(key+":", 725, posY);

      ctxGraph.font = "normal 14px sans-serif";
      ctxGraph.fillText(value, 825, posY);
    }
  }
}

/**
 * Extracts lightweight SoundFont headers and stores or overwrites a SoundFont record
 * in the IndexedDB 'sf2_files' store.
 *
 * @since  1.0.0
 * @async
 * @param  {string}                 name       File name or path of the SoundFont.
 * @param  {Blob}                   blob       Binary SoundFont Blob data.
 * @param  {number|string|null}     existingId Optional existing record ID to overwrite.
 * @return {Promise<number|string>} Resolves with the saved IndexedDB record ID.
 */
async function addSoundFontToDB(name, blob, existingId = null) {
  const cleanFileName = name.substring(name.lastIndexOf('/') + 1);
  console.log(`[LWS-DB] Start of saving to the database: "${cleanFileName}".`);

  // --- AUTOMATIC HEADLINE EXTRACTION ---
  let structureUint8Array = new Uint8Array(0);
  try {
    if (typeof prepareLightweightBlob === 'function') {
      const { lightBlob } = await prepareLightweightBlob(blob);
      const allBuffer = await lightBlob.arrayBuffer();
      structureUint8Array = new Uint8Array(allBuffer);
    }
  } catch (e) {
    console.error("[LWS-DB] Error extracting structure:", e);
  }

  // --- SEARCH FOR AN EXISTING ID BY NAME (if existingId is not provided) ---
  let targetId = existingId;

  if (targetId === null || targetId === undefined) {
    targetId = await new Promise((resolve) => {
      const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readonly');
      const store = transaction.objectStore(LWS_DB.store_sf2);

      // We use the unique index 'sf2_idx' to look up an ID by filename.
      const index = store.index('sf2_idx');
      const request = index.getKey(cleanFileName);

      request.onsuccess = (e) => resolve(e.target.result || null);
      request.onerror = () => resolve(null);
    });
  }

  const isUpdate = targetId !== null && targetId !== undefined;

  // --- SINGLE-STEP OVERWRITE OF EXISTING DATA ---
  const savedId = await new Promise((resolve, reject) => {
    const transaction = SoundFontsDB.transaction([LWS_DB.store_sf2], 'readwrite');
    const store = transaction.objectStore(LWS_DB.store_sf2);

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
      console.log(`[LWS-DB] Overwriting an existing file (ID: ${targetId})...`);
    } else {
      console.log(`[LWS-DB] Writing a new file to the database...`);
    }

    const request = store.put(soundFontRecord);
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
  });

  console.log(`[LWS-SUCCESS] File "${cleanFileName}" has been successfully added to the database. Final ID: ${savedId}`);
  return savedId;
}