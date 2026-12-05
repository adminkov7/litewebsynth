/**
 * Web Audio API Node Graph & Parameter Inspector Renderer for LiteWebSynth.
 *
 * Draws the interactive routing diagram of active GM/GS/XG synthesis nodes,
 * master AudioContext DSP chain nodes, interconnecting patch cables, and a
 * real-time AudioParam property inspector panel on an HTML5 Canvas.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * 2D rendering context for the audio node routing diagram canvas.
 *
 * @since 1.0.0
 * @type {CanvasRenderingContext2D}
 */
var ctxGraph;

/**
 * 6x4 coordinate grid matrix used to position voice-level audio nodes on the canvas.
 *
 * @since 1.0.0
 * @type {Array<Array<string>>}
 */
var GridNodes = [
  ["x0/y0", "x0/y1", "x0/y2", "x0/y3"],
  ["x1/y0", "x1/y1", "x1/y2", "x1/y3"],
  ["x2/y0", "x2/y1", "x2/y2", "x2/y3"],
  ["x3/y0", "x3/y1", "x3/y2", "x3/y3"],
  ["x4/y0", "x4/y1", "x4/y2", "x4/y3"],
  ["x5/y0", "x5/y1", "x5/y2", "x5/y3"]
];

/**
 * Relative pin anchor offsets ('x,y') for input, AudioParam, and output ports of each node type.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {Object} GainNode               Pin offsets for GainNode ('in', 'gain', 'out').
 * @property {Object} OscillatorNode         Pin offsets for OscillatorNode ('f', 'd', 'out').
 * @property {Object} AudioBufferSourceNode  Pin offsets for AudioBufferSourceNode ('b', 'd', 'out').
 * @property {Object} StereoPannerNode       Pin offsets for StereoPannerNode ('in', 'pan', 'out').
 * @property {Object} ConvolverNode          Pin offsets for ConvolverNode ('in', 'out').
 * @property {Object} AnalyserNode           Pin offsets for AnalyserNode ('in', 'out').
 * @property {Object} AudioDestinationNode   Pin offsets for AudioDestinationNode ('in').
 * @property {Object} DynamicsCompressorNode Pin offsets for DynamicsCompressorNode ('in', 'th', 'kn', 'ra', 'at', 're', 'out').
 */
var Nodes_pins = {
	"GainNode": {"in": "0,25", "gain": "0,40", "out": "70,25"},
	"OscillatorNode": {"f": "0,25", "d": "0,40", "out": "90,25"},
	"AudioBufferSourceNode": {"b": "0,25", "d": "0,40", "out": "90,25"},
	"StereoPannerNode": {"in": "0,25", "pan": "0,42", "out": "110,25"},
	"ConvolverNode": {"in": "0,25", "out": "90,25"},
	"AnalyserNode": {"in": "0,25", "out": "90,25"},
	"AudioDestinationNode": {"in": "0,12"},
	"DynamicsCompressorNode": {"in": "0,20", "th": "0,32", "kn": "0,42", "ra": "0,52", "at": "0,62", "re": "0,72", "out": "150,40"},
	"AudioWorkletNode": {"in": "0,50", "out": "305,60"}
};

/**
 * Bounding box dimensions ('x' width, 'y' height in pixels) for each rendered Web Audio node block.
 *
 * @since 1.0.0
 * @type {Object}
 */
var Nodes_size = {
	"GainNode": {"x": "70", "y": "50"},
	"OscillatorNode": {"x": "90", "y": "50"},
	"AudioBufferSourceNode": {"x": "90", "y": "50"},
	"StereoPannerNode": {"x": "110", "y": "50"},
	"ConvolverNode": {"x": "90", "y": "50"},
	"AnalyserNode": {"x": "90", "y": "50"},
	"AudioDestinationNode": {"x": "190", "y": "25"},
	"DynamicsCompressorNode": {"x": "150", "y": "80"},
	"AudioWorkletNode": {"x": "305", "y": "120"}
};

/**
 * Active voice-level node positions on the canvas for hit-testing and line routing.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var Nodes_pos    = [];

/**
 * Master AudioContext DSP node positions on the canvas for hit-testing and line routing.
 *
 * @since 1.0.0
 * @type {Array<Object>}
 */
var NodesCtx_pos = [];

/**
 * Renders the right-hand inspector sidebar on the audio graph canvas, displaying
 * real-time properties and AudioParam values for the currently clicked Web Audio node,
 * or SoundFont metadata when no node is selected in GS/XG mode.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function drawInfoBox(){
	let AudioNodesPrm    = await synth.getAudioNodesPrm();
	let AudioNodesCtxPrm = await synth.getAudioNodesCtxPrm();
	let AllaudioNodesPrm = await AudioNodesPrm.concat(AudioNodesCtxPrm);

	ctxGraph.fillStyle = "#C3C3C3";
	ctxGraph.beginPath();
	ctxGraph.fillRect(720, 2, 258, 304);
	ctxGraph.fill();

	ctxGraph.font = "16px sans-serif";

	if ("" == audiograph_node_click) {
		if("GM" == standMidi){
			ctxGraph.font = "16px sans-serif";
			//No Name audioNode.
			ctxGraph.fillStyle = "white";
			ctxGraph.textAlign = "center";
			ctxGraph.fillText("AudioParam of selected Node", 850, 155);
		}else{
			drawMetaDataSF2();
		}
	}else{
		ctxGraph.font = "bold 16px sans-serif";
		//Name audioNode.
		ctxGraph.fillStyle = "#37474F";
		ctxGraph.textAlign = "left";

		if ("AudioWorkletNode" == audiograph_node_click) {
			const wn = synth.sf2WorkletNode;
			ctxGraph.fillText("AudioWorkletNode", 725, 18);

			ctxGraph.font = "normal 13px sans-serif";
			ctxGraph.fillText("processor", 725, 40);
			ctxGraph.fillText("litewebsynth-processor", 830, 40);

			if (wn) {
				ctxGraph.fillText("channelCount", 725, 58);
				ctxGraph.fillText(wn.channelCount, 890, 58);

				ctxGraph.fillText("channelCountMode", 725, 74);
				ctxGraph.fillText(wn.channelCountMode, 890, 74);

				ctxGraph.fillText("channelInterpretation", 725, 90);
				ctxGraph.fillText(wn.channelInterpretation, 890, 90);

				ctxGraph.fillText("numberOfInputs", 725, 106);
				ctxGraph.fillText(wn.numberOfInputs, 890, 106);

				ctxGraph.fillText("numberOfOutputs", 725, 122);
				ctxGraph.fillText(wn.numberOfOutputs, 890, 122);
			}

			ctxGraph.font = "bold 14px sans-serif";
			ctxGraph.fillText("DSP Engine Specs", 725, 148);

			ctxGraph.font = "normal 13px sans-serif";
			ctxGraph.fillText("maxPolyphony", 725, 166);
			ctxGraph.fillText("64 voices", 890, 166);

			ctxGraph.fillText("renderQuantum", 725, 182);
			ctxGraph.fillText("128 frames", 890, 182);

			ctxGraph.fillText("resampling", 725, 198);
			ctxGraph.fillText("Linear Interp", 890, 198);

			ctxGraph.fillText("envelope", 725, 214);
			ctxGraph.fillText("6-stage DAHDSR", 870, 214);

			if (wn && wn.context) {
				ctxGraph.font = "bold 14px sans-serif";
				ctxGraph.fillText("context: AudioContext", 725, 240);

				ctxGraph.font = "normal 13px sans-serif";
				ctxGraph.fillText("sampleRate", 725, 258);
				ctxGraph.fillText(wn.context.sampleRate + " Hz", 890, 258);

				ctxGraph.fillText("baseLatency", 725, 274);
				ctxGraph.fillText(wn.context.baseLatency, 890, 274);

				ctxGraph.fillText("outputLatency", 725, 290);
				ctxGraph.fillText(wn.context.outputLatency.toFixed(3), 890, 290);
			}
			return;
		}

		for(let i = 0; i < AllaudioNodesPrm.length; i++){
			if (audiograph_node_click == AllaudioNodesPrm[i].nodeName) {
				ctxGraph.fillText(AllaudioNodesPrm[i].nodeName, 725, 15);

				let nodeName = AllaudioNodesPrm[i].nodeName.split(" ");

				switch(nodeName[0]) {
					case "OscillatorNode":
						ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("channelCount", 725, 35);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.channelCount, 860, 35);

						ctxGraph.fillText("channelCountMode", 725, 50);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.channelCountMode, 860, 50);

						ctxGraph.fillText("channelInterpretation", 725, 65);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.channelInterpretation, 860, 65);

						ctxGraph.fillText("numberOfInputs", 725, 80);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.numberOfInputs, 860, 80);

						ctxGraph.fillText("numberOfOutputs", 725, 95);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.numberOfOutputs, 860, 95);

						ctxGraph.fillText("type", 725, 110);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.type, 860, 110);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("detune: AudioParam", 725, 135);

						ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("automationRate", 725, 150);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.detune.automationRate, 860, 150);

						ctxGraph.fillText("defaultValue", 725, 165);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.detune.defaultValue, 860, 165);

						ctxGraph.fillText("maxValue", 725, 180);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.detune.maxValue, 860, 180);

						ctxGraph.fillText("minValue", 725, 195);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.detune.minValue, 860, 195);

						ctxGraph.fillText("value", 725, 210);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.detune.value.toFixed(3), 860, 210);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("frequency: AudioParam", 725, 230);

						ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("automationRate", 725, 245);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.frequency.automationRate, 860, 245);

						ctxGraph.fillText("defaultValue", 725, 260);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.frequency.defaultValue, 860, 260);

						ctxGraph.fillText("maxValue", 725, 275);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.frequency.maxValue, 860, 275);

						ctxGraph.fillText("minValue", 725, 290);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.frequency.minValue, 860, 290);

						ctxGraph.fillText("value", 725, 305);
						ctxGraph.fillText(AllaudioNodesPrm[i].osc.frequency.value.toFixed(3), 860, 305);

				    break;
				  case "AudioBufferSourceNode":
				  	ctxGraph.font = "bold 14px sans-serif";

				  	ctxGraph.fillText("buffer: AudioBuffer", 725, 40);

				  	ctxGraph.font = "normal 14px sans-serif";

				  	ctxGraph.fillText("duration", 725, 60);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.buffer.duration, 860, 60);

						ctxGraph.fillText("length", 725, 75);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.buffer.length, 860, 75);

						ctxGraph.fillText("numberOfChannels", 725, 90);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.buffer.numberOfChannels, 860, 90);

						ctxGraph.fillText("sampleRate", 725, 105);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.buffer.sampleRate, 860, 105);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("detune: AudioParam", 725, 130);

						ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("automationRate", 725, 150);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.detune.automationRate, 860, 150);

						ctxGraph.fillText("defaultValue", 725, 165);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.detune.defaultValue, 860, 165);

						ctxGraph.fillText("maxValue", 725, 180);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.detune.maxValue, 800, 180);

						ctxGraph.fillText("minValue", 725, 195);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.detune.minValue, 800, 195);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("playbackRate: AudioParam", 725, 220);

						ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("automationRate", 725, 240);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.playbackRate.automationRate, 860, 240);

						ctxGraph.fillText("defaultValue", 725, 255);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.playbackRate.defaultValue, 860, 255);

						ctxGraph.fillText("maxValue", 725, 270);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.playbackRate.maxValue, 800, 270);

						ctxGraph.fillText("minValue", 725, 285);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.playbackRate.minValue, 800, 285);

						ctxGraph.fillText("value", 725, 300);
						ctxGraph.fillText(AllaudioNodesPrm[i].buf.playbackRate.value.toFixed(3), 800, 300);
				  	break;
				  case "StereoPannerNode":
				  	ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("channelCount", 725, 40);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.channelCount, 860, 40);

						ctxGraph.fillText("channelCountMode", 725, 55);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.channelCountMode, 860, 55);

						ctxGraph.fillText("channelInterpretation", 725, 70);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.channelInterpretation, 860, 70);

						ctxGraph.fillText("numberOfInputs", 725, 85);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.numberOfInputs, 860, 85);

						ctxGraph.fillText("numberOfOutputs", 725, 100);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.numberOfOutputs, 860, 100);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("pan: AudioParam", 725, 125);

						ctxGraph.font = "normal 14px sans-serif";

				  	ctxGraph.fillText("automationRate", 725, 145);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.pan.automationRate, 860, 145);

						ctxGraph.fillText("defaultValue", 725, 160);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.pan.defaultValue, 860, 160);

						ctxGraph.fillText("pan: maxValue", 725, 175);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.pan.maxValue, 860, 175);

						ctxGraph.fillText("pan: minValue", 725, 190);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.pan.minValue, 860, 190);

						ctxGraph.fillText("pan: value", 725, 205);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.pan.value, 860, 205);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("context: AudioContext", 725, 230);

						ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("baseLatency", 725, 250);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.context.baseLatency, 860, 250);

						ctxGraph.fillText("outputLatency", 725, 265);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.context.outputLatency.toFixed(3), 860, 265);

						ctxGraph.fillText("sampleRate", 725, 280);
						ctxGraph.fillText(AllaudioNodesPrm[i].pan.context.sampleRate, 860, 280);
				    break;
				  case "GainNode":
				  	ctxGraph.font = "normal 13px sans-serif";
				  	ctxGraph.fillText("channelCount", 725, 40);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.channelCount, 860, 40);

						ctxGraph.fillText("channelCountMode", 725, 55);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.channelCountMode, 860, 55);

						ctxGraph.fillText("channelInterpretation", 725, 70);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.channelInterpretation, 860, 70);

						ctxGraph.fillText("numberOfInputs", 725, 85);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.numberOfInputs, 860, 85);

						ctxGraph.fillText("numberOfOutputs", 725, 100);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.numberOfOutputs, 860, 100);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("gain: AudioParam", 725, 125);

						ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("automationRate", 725, 145);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.gain.automationRate, 860, 145);

						ctxGraph.fillText("defaultValue", 725, 160);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.gain.defaultValue, 860, 160);

						ctxGraph.fillText("maxValue", 725, 175);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.gain.maxValue, 800, 175);

						ctxGraph.fillText("minValue", 725, 190);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.gain.minValue, 800, 190);

						ctxGraph.fillText("value", 725, 205);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.gain.value, 800, 205);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("context: AudioContext", 725, 230);

						ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("baseLatency", 725, 250);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.context.baseLatency, 860, 250);

						ctxGraph.fillText("outputLatency", 725, 265);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.context.outputLatency.toFixed(3), 860, 265);

						ctxGraph.fillText("sampleRate", 725, 280);
						ctxGraph.fillText(AllaudioNodesPrm[i].gain.context.sampleRate, 860, 280);

				    break;
				  case "ConvolverNode":
				  	ctxGraph.font = "normal 14px sans-serif";

				  	ctxGraph.fillText("channelCount", 725, 40);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.channelCount, 860, 40);

						ctxGraph.fillText("channelCountMode", 725, 55);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.channelCountMode, 860, 55);

						ctxGraph.fillText("channelInterpretation", 725, 70);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.channelInterpretation, 860, 70);

						ctxGraph.fillText("numberOfInputs", 725, 85);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.numberOfInputs, 860, 85);

						ctxGraph.fillText("numberOfOutputs", 725, 100);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.numberOfOutputs, 860, 100);

						ctxGraph.fillText("normalize", 725, 115);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.normalize, 860, 115);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("buffer: AudioBuffer", 725, 145);

						ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("duration", 725, 165);
						ctxGraph.fillText(conv_duration.value, 860, 165);

						ctxGraph.fillText("decay", 725, 180);
						ctxGraph.fillText(conv_decay.value, 860, 180);

						ctxGraph.fillText("length", 725, 195);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.buffer.length, 860, 195);

						ctxGraph.fillText("numberOfChannels", 725, 210);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.buffer.numberOfChannels, 860, 210);

						ctxGraph.fillText("sampleRate", 725, 225);
						ctxGraph.fillText(AllaudioNodesPrm[i].conv.buffer.sampleRate, 860, 225);

				    break;
				  case "DynamicsCompressorNode":
				  	ctxGraph.font = "bold 14px sans-serif";
				  	ctxGraph.fillText("threshold: AudioParam", 725, 35);

				  	ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("maxValue", 725, 49);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.threshold.maxValue, 860, 49);

						ctxGraph.fillText("minValue", 725, 63);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.threshold.minValue, 860, 63);

						ctxGraph.fillText("value", 725, 77);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.threshold.value, 860, 77);

						ctxGraph.font = "bold 14px sans-serif";
				  	ctxGraph.fillText("knee: AudioParam", 725, 91);

				  	ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("maxValue", 725, 105);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.knee.maxValue, 860, 105);

						ctxGraph.fillText("minValue", 725, 119);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.knee.minValue, 860, 119);

						ctxGraph.fillText("value", 725, 134);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.knee.value, 860, 134);

						ctxGraph.font = "bold 14px sans-serif";
				  	ctxGraph.fillText("ratio: AudioParam", 725, 148);

				  	ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("maxValue", 725, 162);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.ratio.maxValue, 860, 162);

						ctxGraph.fillText("minValue", 725, 176);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.ratio.minValue, 860, 176);

						ctxGraph.fillText("value", 725, 190);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.ratio.value, 860, 190);

						ctxGraph.font = "bold 14px sans-serif";
				  	ctxGraph.fillText("attack: AudioParam", 725, 204);

				  	ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("maxValue", 725, 218);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.attack.maxValue, 860, 218);

						ctxGraph.fillText("minValue", 725, 232);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.attack.minValue, 860, 232);

						ctxGraph.fillText("value", 725, 246);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.attack.value.toFixed(3), 860, 246);

						ctxGraph.font = "bold 14px sans-serif";
				  	ctxGraph.fillText("release: AudioParam", 725, 260);

				  	ctxGraph.font = "normal 14px sans-serif";

						ctxGraph.fillText("maxValue", 725, 274);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.release.maxValue, 860, 274);

						ctxGraph.fillText("minValue", 725, 288);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.release.minValue, 860, 288);

						ctxGraph.fillText("value", 725, 302);
						ctxGraph.fillText(AllaudioNodesPrm[i].comp.release.value.toFixed(3), 860, 302);

				    break;
				  case "AnalyserNode":
				  	ctxGraph.font = "normal 14px sans-serif";

				  	ctxGraph.fillText("channelCount", 725, 40);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.channelCount, 890, 40);

						ctxGraph.fillText("channelCountMode", 725, 55);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.channelCountMode, 890, 55);

						ctxGraph.fillText("channelInterpretation", 725, 70);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.channelInterpretation, 890, 70);

						ctxGraph.fillText("numberOfInputs", 725, 85);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.numberOfInputs, 890, 85);

						ctxGraph.fillText("numberOfOutputs", 725, 100);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.numberOfOutputs, 890, 100);

						ctxGraph.fillText("fftSize", 725, 115);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.fftSize, 890, 115);

						ctxGraph.fillText("frequencyBinCount", 725, 130);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.frequencyBinCount, 890, 130);

						ctxGraph.fillText("maxDecibels", 725, 145);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.maxDecibels, 890, 145);

						ctxGraph.fillText("minDecibels", 725, 160);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.minDecibels, 890, 160);

						ctxGraph.fillText("numberOfInputs", 725, 175);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.numberOfInputs, 890, 175);

						ctxGraph.fillText("numberOfOutputs", 725, 190);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.numberOfOutputs, 890, 190);

						ctxGraph.fillText("smoothingTimeConstant", 725, 205);
						ctxGraph.fillText(AllaudioNodesPrm[i].analys.smoothingTimeConstant, 890, 205);
				    break;
				  case "AudioDestinationNode":
				  	ctxGraph.font = "normal 14px sans-serif";

				  	ctxGraph.fillText("channelCount", 725, 40);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.channelCount, 890, 40);

						ctxGraph.fillText("channelCountMode", 725, 55);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.channelCountMode, 890, 55);

						ctxGraph.fillText("channelInterpretation", 725, 70);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.channelInterpretation, 890, 70);

						ctxGraph.fillText("maxChannelCount", 725, 85);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.maxChannelCount, 890, 85);

						ctxGraph.fillText("numberOfInputs", 725, 100);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.numberOfInputs, 890, 100);

						ctxGraph.fillText("numberOfOutputs", 725, 115);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.numberOfOutputs, 890, 115);

						ctxGraph.font = "bold 14px sans-serif";
						ctxGraph.fillText("context: AudioContext", 725, 135);

						ctxGraph.font = "normal 13px sans-serif";

						ctxGraph.fillText("baseLatency", 725, 150);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.context.baseLatency, 890, 150);

						ctxGraph.fillText("outputLatency", 725, 165);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.context.outputLatency.toFixed(3), 890, 165);

						ctxGraph.fillText("sampleRate", 725, 180);
						ctxGraph.fillText(AllaudioNodesPrm[i].dest.context.sampleRate, 890, 180);

				    break;
				}
			}
		}
	}
	// console.log("Nodes_pos", Nodes_pos);
}

/**
 * Clears the audio graph canvas, draws the active program and note header labels,
 * and computes pixel coordinates for the 6x4 node placement grid.
 *
 * @since 1.0.0
 * @return {Promise<boolean>} Resolves to true once grid coordinates are initialized.
 */
function createGridNodes(){
	let head_audiograph_prog_num;
  let head_audiograph_prog_name;
  let head_audiograph_note_name;
  let progName;

	return new Promise((resolve, reject) => {
		//Clear canvas
	  ctxGraph = audiograph.getContext("2d");
	  ctxGraph.clearRect(0, 0, audiograph.width, audiograph.height);

	  if(9 == curCh){
	  	head_audiograph_prog_num  = "Graph of program[" + curNote + "]";
		  head_audiograph_prog_name = synth.getProgNameGM(1,curNote-35);
		  head_audiograph_note_name = "Note "+synth.arrNotes[curNote-21] + " [" + curNote + "]";
	  }else{
	  	if("GM" == standMidi){
	  		progName = synth.getProgNameGM(0, curProg);
	  	}else{
	  		progName = synth.getProgNameSF(curBank, curProg);
	  	}
	  	head_audiograph_prog_num  = "Graph of program[" + curProg + "]";
		  head_audiograph_prog_name = progName;
		  head_audiograph_note_name = "Note "+synth.arrNotes[curNote-21] + " [" + curNote + "]";
	  }
	  ctxGraph.font = "bold 16px sans-serif";
	  ctxGraph.fillStyle = "#7F7F7F";
	  ctxGraph.textAlign = "left";
	  ctxGraph.fillText(head_audiograph_prog_num, 520, 20);
	  ctxGraph.fillText(head_audiograph_prog_name, 520, 40);
	  ctxGraph.fillText(head_audiograph_note_name, 520, 60);

		// Box width
		let bw = audiograph.width;
		// Box height
		let bh = 240;
		// Padding
		let p = 1;

		// Draw the grid

	  // for (let y = 0; y <= bw; y += 120) {
	  //   ctxGraph.moveTo(0.5 + y + p, p);
	  //   ctxGraph.lineTo(0.5 + y + p, bh - 20*p);
	  // }
	  // for (let x = 0; x <= bh; x += 55) {
	  //   ctxGraph.moveTo(p, 0.5 + x + p);
	  //   ctxGraph.lineTo(bw + p, 0.5 + x + p);
	  // }
	  // ctxGraph.strokeStyle = "black";
	  // ctxGraph.stroke();

	  //Create nodes of grid.
	  let nodeX = p;
	  let nodeY = p;
	  for (let x = 0; x <= 5; x++) {
	  	for (let y = 0; y <= 3; y++) {
	  		GridNodes[x][y] = nodeX + "," + nodeY;
	  		nodeY = nodeY + 55;
	  	}
	  	nodeY = p;
	  	nodeX = nodeX + 120;
	  }
	  return resolve(true);
	});
}

/**
 * Orchestrates a full redraw of the Web Audio API routing diagram, including the
 * placement grid, voice nodes, context DSP nodes, patch cables, and parameter info box.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
async function audioNodesDiagram(){
	Nodes_pos    = [];
  NodesCtx_pos = [];

  //Clear canvas
  ctxGraph = audiograph.getContext("2d");
  ctxGraph.clearRect(0, 0, audiograph.width, audiograph.height);

	await createGridNodes();
	await drawAudioNodes();
	await audioNodeLinks();
	await drawAudioNodesCtx();
	await audioNodeCtxLinks();
	await drawInfoBox();
}

/**
 * Draws connecting lines between master AudioContext DSP nodes (master gain,
 * convolver, reverb gain, compressor, analyser, and destination).
 *
 * @since 1.0.0
 * @return {boolean} True upon completing line rendering.
 */
function audioNodeCtxLinks(){
	var audioNodesCtx = synth.getAudioNodesCtx();
	var audiograph = document.getElementById("audiograph");
	var ctx = audiograph.getContext("2d");

	var node1_X1;
	var node1_Y1;
	var node2_X2;
	var node2_Y2;

	// I am removing this connection and drawing it manually below this function.
	// since the connection passes over two nodes.
	if (7 == audioNodesCtx.length) {
		audioNodesCtx.splice(3, 1);
	}

	audioNodesCtx.forEach((nodes)=> {
		// Node1---------------------------------------------
		let node1 = NodesCtx_pos.filter((el1) => {
			let search1 = JSON.stringify(el1).indexOf(nodes.node1);
			if (-1 != search1) {
				return search1;
			}
		});
		let node1_posXY = node1[0].posXY.split(",");
		let pos1_X = node1_posXY[0];
		let pos1_Y = node1_posXY[1];

		let el1 = nodes.node1.split(" ");
		let el1_x_y;

		switch(el1[0]) {
		  case "GainNode":
		  	el1_x_y = Nodes_pins.GainNode.out.split(",");
		    break;
		  case "ConvolverNode":
		  	el1_x_y = Nodes_pins.ConvolverNode.out.split(",");
		    break;
		  case "DynamicsCompressorNode":
		  	el1_x_y = Nodes_pins.DynamicsCompressorNode.out.split(",");
		    break;
		  case "AnalyserNode":
		  	el1_x_y = Nodes_pins.AnalyserNode.out.split(",");
		    break;
		  case "AudioDestinationNode":
		  	el1_x_y = Nodes_pins.AudioDestinationNode.out.split(",");
		    break;
		}
		node1_X1 = parseInt(pos1_X) + parseInt(el1_x_y[0]);
		node1_Y1 = parseInt(pos1_Y) + parseInt(el1_x_y[1]);
		// Node2---------------------------------------------
		let node2 = NodesCtx_pos.filter((el2) => {
			let search2 = JSON.stringify(el2).indexOf(nodes.node2);
			if (-1 != search2) {
				return search2;
			}
		});
		let node2_posXY = node2[0].posXY.split(",");
		let pos2_X = node2_posXY[0];
		let pos2_Y = node2_posXY[1];

		let el2 = nodes.node2.split(" ");
		let el2_x_y;

		switch(el2[0]) {
		  case "GainNode":
		  	el2_x_y = Nodes_pins.GainNode.in.split(",");
		    break;
		  case "ConvolverNode":
		  	el2_x_y = Nodes_pins.ConvolverNode.in.split(",");
		    break;
		  case "DynamicsCompressorNode":
		  	el2_x_y = Nodes_pins.DynamicsCompressorNode.in.split(",");
		    break;
		  case "AnalyserNode":
		  	el2_x_y = Nodes_pins.AnalyserNode.in.split(",");
		    break;
		  case "AudioDestinationNode":
		  	el2_x_y = Nodes_pins.AudioDestinationNode.in.split(",");
		    break;
		}
		node2_X2 = parseInt(pos2_X) + parseInt(el2_x_y[0]);
		node2_Y2 = parseInt(pos2_Y) + parseInt(el2_x_y[1]);

		//Draw lines...
		ctxGraph.beginPath();
		ctxGraph.moveTo(node1_X1, node1_Y1);
		ctxGraph.lineTo(node2_X2, node2_Y2);
		ctxGraph.stroke();
	});
	// Another connection.
	ctxGraph.beginPath();
	ctxGraph.moveTo(80, 250);
	ctxGraph.lineTo(110, 290);
	ctxGraph.lineTo(300, 290);
	ctxGraph.lineTo(330, 245);
	ctxGraph.stroke();

	return true;
}

/**
 * Updates the `.osc_num` table cells in the GM Timbre Editor with the active
 * Web Audio node identifiers (`osc` or `buf` + resource ID).
 *
 * @since 1.0.0
 * @return {boolean} True if node names were updated, false if no active nodes exist.
 */
function audioNodesProgName() {
  const audioNodesProg = synth.getAudioNodesProg();
  if (!audioNodesProg) return false;

  // We clear all .osc_num elements
  [...document.getElementsByClassName("osc_num")].forEach(el => el.innerHTML = "");

  // Filling in the new values
  audioNodesProg.forEach((item, i) => {
    const [type, num] = item.node1.split(" ");
    const prefix = type === "OscillatorNode" ? "osc" : type === "AudioBufferSourceNode" ? "buf" : "";
    if (prefix && document.getElementsByClassName("osc_num")[i]) {
      document.getElementsByClassName("osc_num")[i].innerHTML = prefix + num;
    }
  });

  return true;
}

/**
 * Draws connecting patch lines between voice-level oscillators, buffer sources,
 * gain nodes, FM modulation targets, stereo panners, and AudioWorkletNode.
 *
 * @since 1.0.0
 * @return {boolean|undefined} True upon completing line rendering, or undefined if no nodes exist.
 */
function audioNodeLinks(){
	var audioNodes = synth.getAudioNodes();
	var audiograph = document.getElementById("audiograph");
	var ctx = audiograph.getContext("2d");

	var node1_X1;
	var node1_Y1;
	var node2_X2;
	var node2_Y2;

	if(undefined == audioNodes){
		document.getElementById("inform_panel").innerHTML = "Press the music key";
		return;
	}

	audioNodes.forEach((nodes)=> {
		// Node1---------------------------------------------
		let node1 = Nodes_pos.filter((el1) => {
			let search1 = JSON.stringify(el1).indexOf(nodes.node1);
			if (-1 != search1) {
				return search1;
			}
		});
		if(undefined !== node1[0]){
			let node1_posXY = node1[0].posXY.split(",");
			let pos1_X = node1_posXY[0];
			let pos1_Y = node1_posXY[1];

			let el1 = nodes.node1.split(" ");
			let el1_x_y;

			switch(el1[0]) {
			  case "GainNode":
			  	el1_x_y = Nodes_pins.GainNode.out.split(",");
			    break;
			  case "OscillatorNode":
			  	el1_x_y = Nodes_pins.OscillatorNode.out.split(",");
			    break;
			  case "AudioBufferSourceNode":
			  	el1_x_y = Nodes_pins.AudioBufferSourceNode.out.split(",");
			    break;
			  case "StereoPannerNode":
			  	el1_x_y = Nodes_pins.StereoPannerNode.out.split(",");
			    break;
			}
			node1_X1 = parseInt(pos1_X) + parseInt(el1_x_y[0]);
			node1_Y1 = parseInt(pos1_Y) + parseInt(el1_x_y[1]);
		}

		// Node2---------------------------------------------
		let node2 = Nodes_pos.filter((el2) => {
			let nodeName = nodes.node2.replace("/f", "");
			let search2 = JSON.stringify(el2).indexOf(nodeName);
			if (-1 != search2) {
				return search2;
			}
		});
		if(undefined !== node2[0]){
			let node2_posXY = node2[0].posXY.split(",");
			let pos2_X = node2_posXY[0];
			let pos2_Y = node2_posXY[1];

			let el2 = nodes.node1.split(" ");
			let el2_x_y;

			switch(el2[0]) {
			  case "GainNode":
			  	el2_x_y = Nodes_pins.GainNode.in.split(",");
			    break;
			  case "OscillatorNode":
			  	el2_x_y = Nodes_pins.OscillatorNode.f.split(",");
			    break;
			  case "AudioBufferSourceNode":
			  	el2_x_y = Nodes_pins.AudioBufferSourceNode.b.split(",");
			    break;
			  case "StereoPannerNode":
			  	el2_x_y = Nodes_pins.StereoPannerNode.in.split(",");
			    break;
			}
			node2_X2 = parseInt(pos2_X) + parseInt(el2_x_y[0]);
			node2_Y2 = parseInt(pos2_Y) + parseInt(el2_x_y[1]);
		}

		//Draw lines...
		ctxGraph.beginPath();
		ctxGraph.moveTo(node1_X1, node1_Y1);
		ctxGraph.lineTo(node2_X2, node2_Y2);
		ctxGraph.stroke();
	});

	// Another connection (to Master Gain Volume)
	if ("GM" != standMidi && 9 != curCh) {
		// Standard line for GS|XG mode (from StereoPannerNode)
		ctxGraph.beginPath();
		ctxGraph.moveTo(700, 120);
		ctxGraph.lineTo(710, 120);
		ctxGraph.lineTo(710, 200);
		ctxGraph.lineTo(475, 200);
		ctxGraph.lineTo(475, 220);
		ctxGraph.lineTo(5, 220);
		ctxGraph.lineTo(5, 250);
		ctxGraph.stroke();
	} else {
		// Standard line for GM mode (from StereoPannerNode)
		ctxGraph.beginPath();
		ctxGraph.moveTo(716, 134);
		ctxGraph.lineTo(716, 190);
		ctxGraph.lineTo(475, 190);
		ctxGraph.lineTo(475, 220);
		ctxGraph.lineTo(5, 220);
		ctxGraph.lineTo(5, 250);
		ctxGraph.stroke();
	}

	//Add comments.
	ctxGraph.font = "11px sans-serif";
	ctxGraph.fillStyle = "black";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText("Oscillograph-Y", 545, 220);
	ctxGraph.fillText("Oscillograph-X", 655, 220);

	return true;
}

/**
 * Dispatches rendering of a source node to either `OscillatorNode` or `AudioBufferSourceNode`
 * based on its node identifier string.
 *
 * @since 1.0.0
 *
 * @param {string} node      Node identifier string (e.g., 'OscillatorNode 123').
 * @param {string} grid_node Target canvas coordinate string `'x,y'`.
 * @return {void}
 */
function osc_or_buf(node, grid_node){
	var nameNode = node.split(" ");

	switch(nameNode[0]) {
	  case "OscillatorNode":
	  	OscillatorNode(node, grid_node);
	    break;
	  case "AudioBufferSourceNode":
	  	AudioBufferSourceNode(node, grid_node);
	    break;
	}
}

/**
 * Calculates optimal 6x4 grid positions for all active voice-level audio nodes
 * (oscillators, buffer sources, envelope gains, channel gain, and stereo panner)
 * and renders them on the canvas.
 *
 * @since 1.0.0
 * @return {boolean|undefined} True if nodes were rendered, or undefined if no active voice exists.
 */
function drawAudioNodes(){
	var audioNodes = synth.getAudioNodes();

	Nodes_pos = [];

	if ("GM" != standMidi && 9 != curCh) {
		GraphStructureSF2();

		if (audioNodes && audioNodes.length > 0) {
			var sfNodes = audioNodes.filter((el) => JSON.stringify(el).indexOf("StereoPannerNode") != -1);
			if (sfNodes.length > 0) {
				StereoPannerNode(sfNodes[0].node2, GridNodes[5][2]);
				Nodes_pos.push({"node": sfNodes[0].node2, "posXY": GridNodes[5][2]});

				GainNode(sfNodes[0].node1, GridNodes[4][2]);
				Nodes_pos.push({"node": sfNodes[0].node1, "posXY": GridNodes[4][2]});

				var prevNodes = audioNodes.filter((el) => el.node2 == sfNodes[0].node1);
				if (prevNodes.length > 0) {
					AudioBufferSourceNode(prevNodes[0].node1, GridNodes[3][2]);
					Nodes_pos.push({"node": prevNodes[0].node1, "posXY": GridNodes[3][2]});
				}
			}
		} else {
			AudioWorkletGraphNode("AudioWorkletNode", "395,70");
			Nodes_pos.push({"node": "AudioWorkletNode", "posXY": "395,70"});
		}
		return true;
	}

	if(undefined == audioNodes){
		document.getElementById("inform_panel").innerHTML = "Press the music key";
		return;
	}

	var nodes = audioNodes.filter((el) => {
		let search = JSON.stringify(el).indexOf("StereoPannerNode");
		if (-1 != search) {
			return search;
		}
	});
	//Place pair of nodes: GainNode/StereoPannerNode.
	if (undefined != nodes && 0 != nodes.length) {
		//Cell[5,2]
		StereoPannerNode(nodes[0].node2, GridNodes[5][2]);
		Nodes_pos.push({"node": nodes[0].node2, "posXY": GridNodes[5][2]});
		//Cell[4,2]
		GainNode(nodes[0].node1, GridNodes[4][2]);
		Nodes_pos.push({"node": nodes[0].node1, "posXY":GridNodes[4][2]});
	}
	//Next nodes...
	nodes = audioNodes.filter((el) => {
		if (el.node2 == nodes[0].node1) {
			return el;
		}
	});

	if(1 == nodes.length) {
		// place to cell [3][2]
		if("GM" == standMidi || 9 == curCh){
			GainNode(nodes[0].node1, GridNodes[3][2], "Ch");
			Nodes_pos.push({"node": nodes[0].node1, "posXY": GridNodes[3][2]});
		}else{
			GraphStructureSF2();
			AudioBufferSourceNode(nodes[0].node1, GridNodes[3][2]);
			Nodes_pos.push({"node": nodes[0].node1, "posXY": GridNodes[3][2]});
			return true;
		}
	}else if(2 == nodes.length) {
		// place to cell [3][1] and [3][3]
		GainNode(nodes[0].node1, GridNodes[3][1], "Ch");
		Nodes_pos.push({"node": nodes[0].node1, "posXY": GridNodes[3][1]});
		GainNode(nodes[1].node1, GridNodes[3][3], "Ch");
		Nodes_pos.push({"node": nodes[1].node1, "posXY": GridNodes[3][3]});
	}else if (3 == nodes.length) {
		// place to cell [3][1] and [3][2] and [3][3]
		GainNode(nodes[0].node1, GridNodes[3][1], "Ch");
		Nodes_pos.push({"node": nodes[0].node1, "posXY": GridNodes[3][1]});
		GainNode(nodes[1].node1, GridNodes[3][2], "Ch");
		Nodes_pos.push({"node": nodes[1].node1, "posXY": GridNodes[3][2]});
		GainNode(nodes[2].node1, GridNodes[3][3], "Ch");
		Nodes_pos.push({"node": nodes[2].node1, "posXY": GridNodes[3][3]});
	}else if (4 == nodes.length) {
		// place to cell [3][0] and [3][1] and [3][2] and [3][3]
		GainNode(nodes[0].node1, GridNodes[3][0], "Ch");
		Nodes_pos.push({"node": nodes[0].node1, "posXY": GridNodes[3][0]});
		GainNode(nodes[1].node1, GridNodes[3][1], "Ch");
		Nodes_pos.push({"node": nodes[1].node1, "posXY": GridNodes[3][1]});
		GainNode(nodes[2].node1, GridNodes[3][2], "Ch");
		Nodes_pos.push({"node": nodes[2].node1, "posXY": GridNodes[3][2]});
		GainNode(nodes[3].node1, GridNodes[3][3], "Ch");
		Nodes_pos.push({"node": nodes[3].node1, "posXY": GridNodes[3][3]});
	}
	//Next nodes...
	var nodesNext = [];
	nodes.forEach((node)=> {
		audioNodes.filter((el) => {
			if(el.node2 && el.node2 == node.node1) {
				nodesNext.push(el);
			}
		});
	});

	if(1 == nodesNext.length) {
		// place to cell [2][2]
		osc_or_buf(nodesNext[0].node1, GridNodes[2][2]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[2][2]});
	}else if(2 == nodesNext.length) {
		// place to cell [2][1] and [2][3]
		osc_or_buf(nodesNext[0].node1, GridNodes[2][1]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[2][1]});
		osc_or_buf(nodesNext[1].node1, GridNodes[2][3]);
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[2][3]});
	}else if (3 == nodesNext.length) {
		// place to cell [2][1] and [2][2] and [2][3]
		osc_or_buf(nodesNext[0].node1, GridNodes[2][1]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[2][1]});
		osc_or_buf(nodesNext[1].node1, GridNodes[2][2]);
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[2][2]});
		osc_or_buf(nodesNext[2].node1, GridNodes[2][3]);
		Nodes_pos.push({"node": nodesNext[2].node1, "posXY": GridNodes[2][3]});
	}else if (4 == nodesNext.length) {
		// place to cell [2][0] and [2][1] and [2][2] and [2][3]
		osc_or_buf(nodesNext[0].node1, GridNodes[2][0]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[2][0]});
		osc_or_buf(nodesNext[1].node1, GridNodes[2][1]);
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[2][1]});
		osc_or_buf(nodesNext[2].node1, GridNodes[2][2]);
		Nodes_pos.push({"node": nodesNext[2].node1, "posXY": GridNodes[2][2]});
		osc_or_buf(nodesNext[3].node1, GridNodes[2][3]);
		Nodes_pos.push({"node": nodesNext[3].node1, "posXY": GridNodes[2][3]});
	}

	//Next nodes...
	nodesNext = audioNodes.filter((el) => {
		let search = JSON.stringify(el).indexOf("/");
		if (-1 != search) {
			return search;
		}
	});

	if(1 == nodesNext.length) {
		// place to cell [1][1]
		GainNode(nodesNext[0].node1, GridNodes[1][1], "Ch");
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[1][1]});
	}else if(2 == nodesNext.length) {
		// place to cell [1][0] and [1][2]
		GainNode(nodesNext[0].node1, GridNodes[1][0], "Ch");
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[1][0]});
		GainNode(nodesNext[1].node1, GridNodes[1][2], "Ch");
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[1][2]});
	}else if(3 == nodesNext.length) {
		// place to cell [1][1] and [1][2] and [1][3]
		GainNode(nodesNext[0].node1, GridNodes[1][1], "Ch");
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[1][1]});
		GainNode(nodesNext[1].node1, GridNodes[1][2], "Ch");
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[1][2]});
		GainNode(nodesNext[2].node1, GridNodes[1][3], "Ch");
		Nodes_pos.push({"node": nodesNext[2].node1, "posXY": GridNodes[1][3]});
	}

	//Next nodes...
	var nodes = nodesNext;
	nodesNext = [];
	nodes.forEach((node)=> {
		audioNodes.filter((el) => {
			if(el.node2 && el.node2 == node.node1) {
				nodesNext.push(el);
			}
		});
	});

	if(1 == nodesNext.length) {
		// place to cell [0][1]
		osc_or_buf(nodesNext[0].node1, GridNodes[0][1]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[0][1]});
	}else if(2 == nodesNext.length) {
		// place to cell [0][0] and [0][2]
		osc_or_buf(nodesNext[0].node1, GridNodes[0][0]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[0][0]});
		osc_or_buf(nodesNext[1].node1, GridNodes[0][2]);
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[0][2]});
	}else if(3 == nodesNext.length) {
		// place to cell [0][1] and [0][2] and [0][3]
		osc_or_buf(nodesNext[0].node1, GridNodes[0][1]);
		Nodes_pos.push({"node": nodesNext[0].node1, "posXY": GridNodes[0][1]});
		osc_or_buf(nodesNext[1].node1, GridNodes[0][2]);
		Nodes_pos.push({"node": nodesNext[1].node1, "posXY": GridNodes[0][2]});
		osc_or_buf(nodesNext[2].node1, GridNodes[0][3]);
		Nodes_pos.push({"node": nodesNext[2].node1, "posXY": GridNodes[0][3]});
	}
	return true;
}

/**
 * Places and renders all master AudioContext DSP chain nodes along the bottom row
 * of the audio graph canvas.
 *
 * @since 1.0.0
 * @return {boolean} True upon completing context node rendering.
 */
function drawAudioNodesCtx(){
	var audioNodesCtx = synth.getAudioNodesCtx();

	var uniqNodes  = [];
	var node1;
	var node2;
	var posX = 10;
	var step = 30;

	audioNodesCtx.forEach((nodes)=> {
		node1 = nodes.node1;
		node2 = nodes.node2;

		let node1Name = (undefined != node1) ?node1.split(" ") :undefined;
		let node2Name = (undefined != node2) ?node2.split(" ") :undefined;

		if (undefined != node1Name && false == uniqNodes.includes(node1)) {
			switch(node1Name[0]) {
			  case "GainNode":
			    GainNode(nodes.node1, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node1, "posXY": posX + ", 225"});
			    posX = posX + 70 + step;
			    break;
			  case "ConvolverNode":
			  	ConvolverNode(nodes.node1, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node1, "posXY": posX + ", 225"});
			    posX = posX + 90 + step;
			    break;
			  case "DynamicsCompressorNode":
			  	DynamicsCompressorNode(nodes.node1, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node1, "posXY": posX + ", 225"});
			    break;
			}
			uniqNodes.push(node1);
		}
		if (undefined != node2Name && false == uniqNodes.includes(node2)) {
			switch(node2Name[0]) {
			  case "GainNode":
			    GainNode(nodes.node2, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node2, "posXY": posX + ", 225"});
			    posX = posX + 70 + step;
			    break;
			  case "ConvolverNode":
			  	ConvolverNode(nodes.node2, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node2, "posXY": posX + ", 225"});
			    posX = posX + 90 + step;
			    break;
			  case "DynamicsCompressorNode":
			  	DynamicsCompressorNode(nodes.node2, posX + ", 225");
			    NodesCtx_pos.push({"node": nodes.node2, "posXY": posX + ", 225"});
			    posX = posX + 150 + step;
			    break;
			  case "AudioDestinationNode":
			  	AudioDestinationNode(nodes.node2, posX + ", 280");
			  	NodesCtx_pos.push({"node": nodes.node2, "posXY": posX + ", 280"});
			    break;
			  case "AnalyserNode":
			  	AnalyserNode(nodes.node2, posX + ", 225");
			  	NodesCtx_pos.push({"node": nodes.node2, "posXY": posX + ", 225"});
			    break;
			}
			uniqNodes.push(node2);
		}
	});
	//Add comments.
	ctxGraph.font = "11px sans-serif";
	ctxGraph.fillStyle = "black";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText("Volume", 45, 255);
	ctxGraph.fillText("Reverb", 265, 255);

	return true;
}

/**
 * Draws an `OscillatorNode` block with frequency, detune, and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'OscillatorNode 42').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function OscillatorNode(name, GridNodes){
	let ch = document.getElementById("ch");

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#009688";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,90,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 45+posX, 15+posY);

	ctxGraph.font = "11px sans-serif";

	//Inputs: frequency, detune.
	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("frequency", 7+posX, 30+posY);
	ctxGraph.fillText("detune", 7+posX, 45+posY);
	ctxGraph.fillText("Ch" + ch.value, 60+posX, 45+posY);

	ctxGraph.fillStyle = "#CDDC39";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 40+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(90+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws a schematic block diagram illustrating SoundFont2 (SF2) preset, keyRange,
 * active zone, generator, modulator, and sample buffer architecture in GS/XG mode.
 *
 * @since 1.0.0
 * @return {void}
 */
function GraphStructureSF2(){
	ctxGraph.lineWidth = 0.5;
	ctxGraph.fillStyle = "#00D5CE";

	ctxGraph.beginPath();
	ctxGraph.roundRect(10, 20,300,190,[5]);
	ctxGraph.rect(20, 30, 280, 50);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.fillStyle = "#E3E3E3";
	ctxGraph.roundRect(30, 35,80,40,[5]);
	ctxGraph.roundRect(180, 100,120,40,[5]);
	ctxGraph.roundRect(210, 35,80,40,[5]);
	ctxGraph.roundRect(20, 100,120,40,[5]);
	ctxGraph.roundRect(100, 160,120,40,[5]);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.fillStyle = "black";
  ctxGraph.font = "normal 12px arial";
  ctxGraph.textAlign = "left";

  ctxGraph.fillText("SoundFonts", 130, 15);

	ctxGraph.fillText("preset 0", 50, 50);
	ctxGraph.fillText("keyRange 0", 40, 65);

	ctxGraph.fillText("active zones", 130, 50);

	ctxGraph.fillText("preset n", 230, 50);
	ctxGraph.fillText("keyRange n", 220, 65);

	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(150, 60, 2, 0, 2 * Math.PI);
	ctxGraph.moveTo(160, 60);
	ctxGraph.arc(160, 60, 2, 0, 2 * Math.PI);
	ctxGraph.moveTo(170, 60);
	ctxGraph.arc(170, 60, 2, 0, 2 * Math.PI);
	ctxGraph.fill();

	ctxGraph.fillText("Generators", 50, 125);
	ctxGraph.fillText("Modulators", 210, 125);
	ctxGraph.fillText("Sample", 140, 180);
	ctxGraph.fillText("MessagePort", 315, 115);

	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.moveTo(160, 80);
	ctxGraph.lineTo(160, 120);
	ctxGraph.arc(160, 120, 2, 0, 2 * Math.PI);
	ctxGraph.moveTo(140, 120);
	ctxGraph.lineTo(180, 120);

	//left arrow
	ctxGraph.moveTo(145, 118);
	ctxGraph.lineTo(145, 120);
	ctxGraph.lineTo(145, 122);

	//right arrow
	ctxGraph.moveTo(175, 118);
	ctxGraph.lineTo(180, 120);
	ctxGraph.lineTo(175, 122);

	//left arrow
	ctxGraph.moveTo(225, 178);
	ctxGraph.lineTo(220, 180);
	ctxGraph.lineTo(225, 182);

	//right arrow
	ctxGraph.moveTo(95, 178);
	ctxGraph.lineTo(100, 180);
	ctxGraph.lineTo(95, 182);

	ctxGraph.moveTo(70, 140);
	ctxGraph.lineTo(70, 180);
	ctxGraph.lineTo(100, 180);

	ctxGraph.moveTo(250, 140);
	ctxGraph.lineTo(250, 180);
	ctxGraph.lineTo(220, 180);

	ctxGraph.moveTo(310, 120);
	ctxGraph.lineTo(390, 120);

	ctxGraph.stroke();

}

/**
 * Draws an `AudioBufferSourceNode` block with playbackRate, detune, and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'AudioBufferSourceNode 15').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function AudioBufferSourceNode(name, GridNodes){
	let ch = document.getElementById("ch");

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#905096";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,90,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("AudioBufferSourceNode", "AudioBufSrc"), 45+posX, 15+posY);

	ctxGraph.font = "11px sans-serif";

	//Inputs: playbackRate, detune.
	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("playbackRate", 7+posX, 30+posY);
	ctxGraph.fillText("detune", 7+posX, 45+posY);
	ctxGraph.fillText("Ch" + ch.value, 65+posX, 45+posY);

	ctxGraph.fillStyle = "#CDDC39";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 40+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(90+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws a `GainNode` block with audio input, gain AudioParam input, and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'GainNode 88').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @param {string} [Ch]      Optional channel indicator flag ('Ch') to display the active MIDI channel.
 * @return {void}
 */
function GainNode(name, GridNodes, Ch) {

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#3F51B5";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,70,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 35+posX, 15+posY);

	ctxGraph.font = "11px sans-serif";

	//Inputs: gain.
	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("gain", 7+posX, 45+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#CDDC39";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 40+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(70+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#CFD8DC";
	if(Ch) ctxGraph.fillText("Ch" + ch.value, 40+posX, 45+posY);

}

/**
 * Draws a `StereoPannerNode` block with audio input, pan AudioParam input, and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'StereoPannerNode 12').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function StereoPannerNode(name, GridNodes) {

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#2196F3";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,110,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 55+posX, 15+posY);

	ctxGraph.font = "11px sans-serif";

	//Inputs: gain.
	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("pan", 7+posX, 45+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#CDDC39";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 42+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(110+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws a `ConvolverNode` block with input and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'ConvolverNode 5').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function ConvolverNode(name, GridNodes) {
	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#2196F3";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,90,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 45+posX, 15+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(90+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws a `DynamicsCompressorNode` block with audio input, threshold, knee, ratio,
 * attack, release AudioParam pins, and output pin on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'DynamicsCompressorNode 9').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function DynamicsCompressorNode(name, GridNodes) {

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#2196F3";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,150,80,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 75+posX, 15+posY);

	ctxGraph.font = "11px sans-serif";

	//Inputs:
	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("threshold", 7+posX, 35+posY);

	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("knee", 7+posX, 45+posY);

	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("ratio", 7+posX, 55+posY);

	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("attack", 7+posX, 65+posY);

	ctxGraph.fillStyle = "#CFD8DC";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("release", 7+posX, 75+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 20+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#CDDC39";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 32+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 42+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 52+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 62+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 72+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(150+posX, 40+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws the final `AudioDestinationNode` block with its input pin on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'AudioDestinationNode 3').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function AudioDestinationNode(name, GridNodes) {
	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#37474F";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,190,25,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 95+posX, 15+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 12+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws an `AnalyserNode` block with input and output pins on the canvas.
 *
 * @since 1.0.0
 *
 * @param {string} name      Node label including resource ID (e.g., 'AnalyserNode 7').
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function AnalyserNode(name, GridNodes) {

	GridNodes = GridNodes.split(",");

	let posX = parseInt(GridNodes[0]);
	let posY = parseInt(GridNodes[1]);

	ctxGraph.fillStyle = "#00BCD4";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY,90,50,[5]);
	ctxGraph.fill();

	ctxGraph.font = "12px sans-serif";

	//Name audioNode.
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "center";
	ctxGraph.fillText(name.replace("Node", ""), 45+posX, 15+posY);

	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";

	ctxGraph.beginPath();
	ctxGraph.arc(posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	ctxGraph.fillStyle = "#E91E63";

	ctxGraph.beginPath();
	ctxGraph.arc(90+posX, 25+posY, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}

/**
 * Draws a detailed architectural block diagram of the `AudioWorkletNode`
 * (`litewebsynth-processor`) showing its internal PCM interpolation,
 * DAHDSR envelope, and stereo panning stages on the canvas.
 *
 * @since 2.0.0
 *
 * @param {string} name      Node label.
 * @param {string} GridNodes Canvas coordinate string `'x,y'`.
 * @return {void}
 */
function AudioWorkletGraphNode(name, GridNodes) {
	let ch = document.getElementById("ch");

	GridNodes = GridNodes.split(",");
	let posX = parseInt(GridNodes[0]); // 395
	let posY = parseInt(GridNodes[1]); // 85

	const boxW = 305;
	const boxH = 120;

	// Main outer container (purple theme matching AudioBufferSourceNode)
	ctxGraph.lineWidth = 0.8;
	ctxGraph.strokeStyle = "#000000";
	ctxGraph.fillStyle = "#905096";

	ctxGraph.beginPath();
	ctxGraph.roundRect(posX, posY, boxW, boxH, [6]);
	ctxGraph.fill();
	ctxGraph.stroke();

	// Header title & channel badge
	ctxGraph.font = "bold 12px sans-serif";
	ctxGraph.fillStyle = "white";
	ctxGraph.textAlign = "left";
	ctxGraph.fillText("AudioWorkletNode", posX + 12, posY + 16);

	ctxGraph.font = "11px sans-serif";
	ctxGraph.fillStyle = "#E1BEE7";
	ctxGraph.textAlign = "right";
	ctxGraph.fillText("litewebsynth-processor | Ch" + (ch ? ch.value : "1"), posX + boxW - 10, posY + 16);

	// Helper to draw internal DSP stage boxes
	function drawSubStage(x, y, w, h, title, sub1, sub2) {
		ctxGraph.fillStyle = "#F3E5F5";
		ctxGraph.strokeStyle = "#4A148C";
		ctxGraph.lineWidth = 0.7;
		ctxGraph.beginPath();
		ctxGraph.roundRect(x, y, w, h, [4]);
		ctxGraph.fill();
		ctxGraph.stroke();

		ctxGraph.fillStyle = "#1A237E";
		ctxGraph.font = "bold 11px sans-serif";
		ctxGraph.textAlign = "center";
		ctxGraph.fillText(title, x + w / 2, y + 14);

		ctxGraph.fillStyle = "#37474F";
		ctxGraph.font = "10px sans-serif";
		ctxGraph.fillText(sub1, x + w / 2, y + 27);
		if (sub2) {
			ctxGraph.fillText(sub2, x + w / 2, y + 38);
		}
	}

	// Stage 1: PCM Resampler & Loop
	const s1X = posX + 12, s1Y = posY + 25, s1W = 132, s1H = 42;
	drawSubStage(s1X, s1Y, s1W, s1H, "1. PCM & Pitch", "Linear Interp / step", "startLoop .. endLoop");

	// Stage 2: DAHDSR Volume Envelope
	const s2X = posX + 160, s2Y = posY + 25, s2W = 132, s2H = 42;
	drawSubStage(s2X, s2Y, s2W, s2H, "2. DAHDSR Env", "Delay-Atk-Hold-Dec", "Sustain / Release");

	// Stage 3: Stereo Equal-Power Panner & Mixer
	const s3X = posX + 55, s3Y = posY + 75, s3W = 195, s3H = 36;
	drawSubStage(s3X, s3Y, s3W, s3H, "3. Stereo Pan & Polyphony Mixer", "gainL / gainR (64 voices -> outL/R)", "");

	// Internal routing arrows
	ctxGraph.strokeStyle = "#FFFFFF";
	ctxGraph.fillStyle = "#FFFFFF";
	ctxGraph.lineWidth = 1.2;

	// Arrow Stage 1 -> Stage 2
	ctxGraph.beginPath();
	ctxGraph.moveTo(s1X + s1W, s1Y + s1H / 2);
	ctxGraph.lineTo(s2X, s2Y + s2H / 2);
	ctxGraph.lineTo(s2X - 5, s2Y + s2H / 2 - 3);
	ctxGraph.moveTo(s2X, s2Y + s2H / 2);
	ctxGraph.lineTo(s2X - 5, s2Y + s2H / 2 + 3);
	ctxGraph.stroke();

	// Arrow Stage 2 -> Stage 3
	ctxGraph.beginPath();
	ctxGraph.moveTo(s2X + s2W / 2 + s2W / 3, s2Y + s2H);
	ctxGraph.lineTo(s2X + s2W / 2 + s2W / 3, s3Y + s3H / 2);
	ctxGraph.lineTo(s3X + s3W, s3Y + s3H / 2);
	ctxGraph.lineTo(s3X + s3W + 5, s3Y + s3H / 2 - 3);
	ctxGraph.moveTo(s3X + s3W, s3Y + s3H / 2);
	ctxGraph.lineTo(s3X + s3W + 5, s3Y + s3H / 2 + 3);
	ctxGraph.stroke();

	// Input pin (from SoundFonts Buffer at y = 120)
	ctxGraph.fillStyle = "#4CAF50";
	ctxGraph.lineWidth = 1;
	ctxGraph.strokeStyle = "#000000";
	ctxGraph.beginPath();
	ctxGraph.arc(posX, posY + 50, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();

	// Output pin (to Master Gain Volume)
	ctxGraph.fillStyle = "#E91E63";
	ctxGraph.beginPath();
	ctxGraph.arc(posX + boxW, posY + 50, 4, 0, 2 * Math.PI);
	ctxGraph.fill();
	ctxGraph.stroke();
}
