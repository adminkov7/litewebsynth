/**
 * WebAudio Synthesizer Core Engine for LiteWebSynth.
 *
 * Implements the polyphonic GM/GS/XG synthesizer engine, Web Audio API node routing
 * graph (oscillators, BufferSource, compressor, convolver reverb, analyser),
 * real-time MIDI message parsing, and custom HTML element wrapper.
 *
 * @package    LiteWebSynth
 * @subpackage AudioCore
 * @author     Oleg Klenitsky <https://bcr.by>
 * @author     g200kg <https://github.com>
 * @license    GPL-2.0-or-later
 * @since      1.0.0
 */

/**
 * Global user-gesture listener that automatically resumes a suspended Web Audio API
 * AudioContext to comply with browser autoplay policies.
 *
 * @since 1.0.0
 * @async
 * @return {Promise<void>}
 */
(function() {
	/**
	 * Automatically resumes a suspended Web Audio API AudioContext upon the first user gesture
	 * (click or touchstart) to comply with browser autoplay restrictions.
	 *
	 * @since 1.0.0
	 * @async
	 * @return {Promise<void>}
	 */
  const autoResume = async () => {
    let ctx = window.audioContext || window.audioCtx || (typeof audioContext !== 'undefined' ? audioContext : null);
    if (!ctx && window.liteWebSynth && window.liteWebSynth.audioContext) {
			ctx = window.liteWebSynth.audioContext;
    }
    if (ctx && ctx.state === 'suspended') {
			try { await ctx.resume(); console.log("LiteWebSynthCore: Контекст активирован."); } catch(e){}
    }
  };
  document.addEventListener('click', autoResume, { once: true });
  document.addEventListener('touchstart', autoResume, { once: true });
})();

( function(window){
"use strict";

/**
 * Mixin factory that attaches synthesizer properties, GM timbre tables, MIDI sequencer
 * playback loops, and Web Audio API node management methods to a target instance.
 *
 * @since 1.0.0
 *
 * @param {Object} target Target instance (WebAudioTinySynth or WebAudioTinySynthElement).
 * @return {void}
 */
function WebAudioTinySynthCore(target) {
	Object.assign(target,{
		/**
		 * Observable configuration properties and default values for the synthesizer core.
		 *
		 * @since 1.0.0
		 * @type {Object}
		 * @property {Object} masterVol       Master output gain configuration (default 0.5).
		 * @property {Object} reverbLev       Convolver reverb wet send gain (default 0.15).
		 * @property {Object} channelsPlay    Array of active MIDI channel indices allowed to play.
		 * @property {Object} analysVol       Pre-analyser gain multiplier (default 1).
		 * @property {Object} compThreshold   DynamicsCompressor threshold in dB (default -14).
		 * @property {Object} compKnee        DynamicsCompressor knee in dB (default 12).
		 * @property {Object} compRatio       DynamicsCompressor compression ratio (default 3).
		 * @property {Object} compAttack      DynamicsCompressor attack time in seconds (default 0.03).
		 * @property {Object} compRelease     DynamicsCompressor release time in seconds (default 0.15).
		 * @property {Object} convDuration    Procedural impulse response duration in seconds (default 0).
		 * @property {Object} convDecay       Procedural impulse response decay rate (default 0).
		 * @property {Object} quality         Synthesis quality mode: 0 (low/chip) or 1 (high/FM) (default 1).
		 * @property {Object} voices          Maximum polyphony voice limit (default 64).
		 */
	  properties:{
			masterVol:  			{type:Number, value:0.5, observer:"setMasterVol"},
			reverbLev:  			{type:Number, value:0.15, observer:"setReverbLev"},

			channelsPlay: 		{type:Number, value:[], observer:"setChannelsPlay"},
			analysVol:    		{type:Number, value:1, observer:"setAnalysVol"},

			compThreshold:    {type:Number, value:-14, observer:"setCompThreshold"},
			compKnee:         {type:Number, value:12, observer:"setCompKnee"},
			compRatio:        {type:Number, value:3, observer:"setCompRatio"},
			compAttack:       {type:Number, value:0.03, observer:"setCompAttack"},
			compRelease:      {type:Number, value:0.15, observer:"setCompRelease"},

			convDuration: 		{type:Number, value:0, observer:"setConvDuration"},
			convDecay:    		{type:Number, value:0, observer:"setConvDecay"},
			convBuf:          {type:Object, value:null},

			quality:    			{type:Number, value:1, observer:"setQuality"},
			debug:      			{type:Number, value:0},
			src:        			{type:String, value:null, observer:"loadMIDIfromSrc"},
			loop:       			{type:Number, value:0},
			internalcontext: 	{type:Number, value:1},
			tsmode:     			{type:Number, value:0},
			voices:     			{type:Number, value:64},
			useReverb:  			{type:Number, value:1},
			/*@@gui*/
			width:      			{type:String, value:"290px", observer:"layout"},
			height:     			{type:String, value:"32px", observer:"layout"},
			graph:      			{type:Number, value:1},
			disabledrop: 			{type:Number, value:0},
			perfmon:    			{type:Number, value:0},
			/*@@guiEND*/
	  },
	  /**
		 * Updates the inline canvas CSS dimensions when width or height properties change.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  layout:(()=>{
			this.canvas.style.width=this.width;
			this.canvas.style.height=this.height;
	  }),

		/**
		 * Chromatic note names from A0 (MIDI 21) to C8 (MIDI 108).
		 *
		 * @since 1.0.0
		 * @type {Array<string>}
		 */
		arrNotes:["A0","A#0","B0",
		"C1","C#1","D1","D#1","E1","F1","F#1","G1","G#1","A1","A#1","B1",
		"C2","C#2","D2","D#2","E2","F2","F#2","G2","G#2","A2","A#2","B2",
		"C3","C#3","D3","D#3","E3","F3","F#3","G3","G#3","A3","A#3","B3",
		"C4","C#4","D4","D#4","E4","F4","F#4","G4","G#4","A4","A#4","B4",
		"C5","C#5","D5","D#5","E5","F5","F#5","G5","G#5","A5","A#5","B5",
		"C6","C#6","D6","D#6","E6","F6","F#6","G6","G#6","A6","A#6","B6",
		"C7","C#7","D7","D#7","E7","F7","F#7","G7","G#7","A7","A#7","B7",
		"C8"],
		/**
		 * General MIDI (GM) Level 1 instrument definitions (128 melodic programs).
		 *
		 * @since 1.0.0
		 * @type {Array<Object>}
		 */
	  program:[
		// 1-8 : Piano
		{name:"Acoustic Grand Piano"},    {name:"Bright Acoustic Piano"},
		{name:"Electric Grand Piano"},    {name:"Honky-tonk Piano"},
		{name:"Electric Piano 1"},        {name:"Electric Piano 2"},
		{name:"Harpsichord"},             {name:"Clavi"},
		/* 9-16 : Chromatic Perc*/
		{name:"Celesta"},                 {name:"Glockenspiel"},
		{name:"Music Box"},               {name:"Vibraphone"},
		{name:"Marimba"},                 {name:"Xylophone"},
		{name:"Tubular Bells"},           {name:"Dulcimer"},
		/* 17-24 : Organ */
		{name:"Drawbar Organ"},           {name:"Percussive Organ"},
		{name:"Rock Organ"},              {name:"Church Organ"},
		{name:"Reed Organ"},              {name:"Accordion"},
		{name:"Harmonica"},               {name:"Tango Accordion"},
		/* 25-32 : Guitar */
		{name:"Acoustic Guitar nylon"},   {name:"Acoustic Guitar steel"},
		{name:"Electric Guitar jazz"},    {name:"Electric Guitar clean"},
		{name:"Electric Guitar muted"},   {name:"Overdriven Guitar"},
		{name:"Distortion Guitar"},       {name:"Guitar harmonics"},
		/* 33-40 : Bass */
		{name:"Acoustic Bass"},           {name:"Electric Bass finger"},
		{name:"Electric Bass pick"},      {name:"Fretless Bass"},
		{name:"Slap Bass 1"},             {name:"Slap Bass 2"},
		{name:"Synth Bass 1"},            {name:"Synth Bass 2"},
		/* 41-48 : Strings */
		{name:"Violin"},                  {name:"Viola"},
		{name:"Cello"},                   {name:"Contrabass"},
		{name:"Tremolo Strings"},         {name:"Pizzicato Strings"},
		{name:"Orchestral Harp"},         {name:"Timpani"},
		/* 49-56 : Ensamble */
		{name:"String Ensemble 1"},       {name:"String Ensemble 2"},
		{name:"SynthStrings 1"},          {name:"SynthStrings 2"},
		{name:"Choir Aahs"},              {name:"Voice Oohs"},
		{name:"Synth Voice"},             {name:"Orchestra Hit"},
		/* 57-64 : Brass */
		{name:"Trumpet"},                 {name:"Trombone"},
		{name:"Tuba"},                    {name:"Muted Trumpet"},
		{name:"French Horn"},             {name:"Brass Section"},
		{name:"SynthBrass 1"},            {name:"SynthBrass 2"},
		/* 65-72 : Reed */
		{name:"Soprano Sax"},             {name:"Alto Sax"},
		{name:"Tenor Sax"},               {name:"Baritone Sax"},
		{name:"Oboe"},                    {name:"English Horn"},
		{name:"Bassoon"},                 {name:"Clarinet"},
		/* 73-80 : Pipe */
		{name:"Piccolo"},                 {name:"Flute"},
		{name:"Recorder"},                {name:"Pan Flute"},
		{name:"Blown Bottle"},            {name:"Shakuhachi"},
		{name:"Whistle"},                 {name:"Ocarina"},
		/* 81-88 : SynthLead */
		{name:"Lead 1 (square)"},         {name:"Lead 2 (sawtooth)"},
		{name:"Lead 3 (calliope)"},       {name:"Lead 4 (chiff)"},
		{name:"Lead 5 (charang)"},        {name:"Lead 6 (voice)"},
		{name:"Lead 7 (fifths)"},         {name:"Lead 8 (bass + lead)"},
		/* 89-96 : SynthPad */
		{name:"Pad 1 (new age)"},         {name:"Pad 2 (warm)"},
		{name:"Pad 3 (polysynth)"},       {name:"Pad 4 (choir)"},
		{name:"Pad 5 (bowed)"},           {name:"Pad 6 (metallic)"},
		{name:"Pad 7 (halo)"},            {name:"Pad 8 (sweep)"},
		/* 97-104 : FX */
		{name:"FX 1 (rain)"},             {name:"FX 2 (soundtrack)"},
		{name:"FX 3 (crystal)"},          {name:"FX 4 (atmosphere)"},
		{name:"FX 5 (brightness)"},       {name:"FX 6 (goblins)"},
		{name:"FX 7 (echoes)"},           {name:"FX 8 (sci-fi)"},
		/* 105-112 : Ethnic */
		{name:"Sitar"},                   {name:"Banjo"},
		{name:"Shamisen"},                {name:"Koto"},
		{name:"Kalimba"},                 {name:"Bag pipe"},
		{name:"Fiddle"},                  {name:"Shanai"},
		/* 113-120 : Percussive */
		{name:"Tinkle Bell"},             {name:"Agogo"},
		{name:"Steel Drums"},             {name:"Woodblock"},
		{name:"Taiko Drum"},              {name:"Melodic Tom"},
		{name:"Synth Drum"},              {name:"Reverse Cymbal"},
		/* 121-128 : SE */
		{name:"Guitar Fret Noise"},       {name:"Breath Noise"},
		{name:"Seashore"},                {name:"Bird Tweet"},
		{name:"Telephone Ring"},          {name:"Helicopter"},
		{name:"Applause"},                {name:"Gunshot"},
	  ],
	  /**
		 * General MIDI (GM) percussion map definitions for MIDI Channel 10 (notes 35–81).
		 *
		 * @since 1.0.0
		 * @type {Array<Object>}
		 */
	  drummap:[
		// 35
		{name:"Acoustic Bass Drum"}, {name:"Bass Drum 1"},    {name:"Side Stick"},     {name:"Acoustic Snare"},
		{name:"Hand Clap"},          {name:"Electric Snare"}, {name:"Low Floor Tom"},  {name:"Closed Hi Hat"},
		{name:"High Floor Tom"},     {name:"Pedal Hi-Hat"},   {name:"Low Tom"},        {name:"Open Hi-Hat"},
		{name:"Low-Mid Tom"},        {name:"Hi-Mid Tom"},     {name:"Crash Cymbal 1"}, {name:"High Tom"},
		{name:"Ride Cymbal 1"},      {name:"Chinese Cymbal"}, {name:"Ride Bell"},      {name:"Tambourine"},
		{name:"Splash Cymbal"},      {name:"Cowbell"},        {name:"Crash Cymbal 2"}, {name:"Vibraslap"},
		{name:"Ride Cymbal 2"},      {name:"Hi Bongo"},       {name:"Low Bongo"},      {name:"Mute Hi Conga"},
		{name:"Open Hi Conga"},      {name:"Low Conga"},      {name:"High Timbale"},   {name:"Low Timbale"},
		{name:"High Agogo"},         {name:"Low Agogo"},      {name:"Cabasa"},         {name:"Maracas"},
		{name:"Short Whistle"},      {name:"Long Whistle"},   {name:"Short Guiro"},    {name:"Long Guiro"},
		{name:"Claves"},             {name:"Hi Wood Block"},  {name:"Low Wood Block"}, {name:"Mute Cuica"},
		{name:"Open Cuica"},         {name:"Mute Triangle"},  {name:"Open Triangle"}
	  ],
	  /**
		 * High-quality multi-operator FM/additive timbre definitions for all 128 GM programs.
		 *
		 * @since 1.0.0
		 * @type {Array<Array<Object>>}
		 */
	  program1:[
		// 1-8 : Piano
		[{w:"sine",v:.4,d:0.7,r:0.1,},{w:"triangle",v:3,d:0.7,s:0.1,g:1,a:0.01,k:-1.2}],
		[{w:"triangle",v:0.4,d:0.7,r:0.1,},{w:"triangle",v:4,t:3,d:0.4,s:0.1,g:1,k:-1,a:0.01,}],
		[{w:"sine",d:0.7,r:0.1,},{w:"triangle",v:4,f:2,d:0.5,s:0.5,g:1,k:-1}],
		[{w:"sine",d:0.7,v:0.2,},{w:"triangle",v:4,t:3,f:2,d:0.3,g:1,k:-1,a:0.01,s:0.5,}],
		[{w:"sine",v:0.35,d:0.7,},{w:"sine",v:3,t:7,f:1,d:1,s:1,g:1,k:-.7}],
		[{w:"sine",v:0.35,d:0.7,},{w:"sine",v:8,t:7,f:1,d:0.5,s:1,g:1,k:-.7}],
		[{w:"sawtooth",v:0.34,d:2,},{w:"sine",v:8,f:0.1,d:2,s:1,r:2,g:1,}],
		[{w:"triangle",v:0.34,d:1.5,},{w:"square",v:6,f:0.1,d:1.5,s:0.5,r:2,g:1,}],
		/* 9-16 : Chromatic Perc*/
		[{w:"sine",d:0.3,r:0.3,},{w:"sine",v:7,t:11,d:0.03,g:1,}],
		[{w:"sine",d:0.3,r:0.3,},{w:"sine",v:11,t:6,d:0.2,s:0.4,g:1,}],
		[{w:"sine",v:0.2,d:0.3,r:0.3,},{w:"sine",v:11,t:5,d:0.1,s:0.4,g:1,}],
		[{w:"sine",v:0.2,d:0.6,r:0.6,},{w:"triangle",v:11,t:5,f:1,s:0.5,g:1,}],
		[{w:"sine",v:0.3,d:0.2,r:0.2,},{w:"sine",v:6,t:5,d:0.02,g:1,}],
		[{w:"sine",v:0.3,d:0.2,r:0.2,},{w:"sine",v:7,t:11,d:0.03,g:1,}],
		[{w:"sine",v:0.2,d:1,r:1,},{w:"sine",v:11,t:3.5,d:1,r:1,g:1,}],
		[{w:"triangle",v:0.2,d:0.5,r:0.2,},{w:"sine",v:6,t:2.5,d:0.2,s:0.1,r:0.2,g:1,}],
		/* 17-24 : Organ */
		[{w:"w9999",v:0.22,s:0.9,},{w:"w9999",v:0.22,t:2,f:2,s:0.9,}],
		[{w:"w9999",v:0.2,s:1,},{w:"sine",v:11,t:6,f:2,s:0.1,g:1,h:0.006,r:0.002,d:0.002,},{w:"w9999",v:0.2,t:2,f:1,h:0,s:1,}],
		[{w:"w9999",v:0.2,d:0.1,s:0.9,},{w:"w9999",v:0.25,t:4,f:2,s:0.5,}],
		[{w:"w9999",v:0.3,a:0.04,s:0.9,},{w:"w9999",v:0.2,t:8,f:2,a:0.04,s:0.9,}],
		[{w:"sine",v:0.2,a:0.02,d:0.05,s:1,},{w:"sine",v:6,t:3,f:1,a:0.02,d:0.05,s:1,g:1,}],
		[{w:"triangle",v:0.2,a:0.02,d:0.05,s:0.8,},{w:"square",v:7,t:3,f:1,d:0.05,s:1.5,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:0.2,s:0.5,},{w:"square",v:1,d:0.03,s:2,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:0.1,s:0.8,},{w:"square",v:1,a:0.3,d:0.1,s:2,g:1,}],
		/* 25-32 : Guitar */
		[{w:"sine",v:0.3,d:0.5,f:1,},{w:"triangle",v:5,t:3,f:-1,d:1,s:0.1,g:1,}],
		[{w:"sine",v:0.4,d:0.6,f:1,},{w:"triangle",v:12,t:3,d:0.6,s:0.1,g:1,f:-1,}],
		[{w:"triangle",v:0.3,d:1,f:1,},{w:"triangle",v:6,f:-1,d:0.4,s:0.5,g:1,t:3,}],
		[{w:"sine",v:0.3,d:1,f:-1,},{w:"triangle",v:11,f:1,d:0.4,s:0.5,g:1,t:3,}],
		[{w:"sine",v:0.4,d:0.1,r:0.01},{w:"sine",v:7,g:1,}],
		[{w:"triangle",v:0.4,d:1,f:1,},{w:"square",v:4,f:-1,d:1,s:0.7,g:1,}],//[{w:"triangle",v:0.35,d:1,f:1,},{w:"square",v:7,f:-1,d:0.3,s:0.5,g:1,}],
		[{w:"triangle",v:0.35,d:1,f:1,},{w:"square",v:7,f:-1,d:0.3,s:0.5,g:1,}],//[{w:"triangle",v:0.4,d:1,f:1,},{w:"square",v:4,f:-1,d:1,s:0.7,g:1,}],//[{w:"triangle",v:0.4,d:1,},{w:"square",v:4,f:2,d:1,s:0.7,g:1,}],
		[{w:"sine",v:0.2,t:1.5,a:0.005,h:0.2,d:0.6,},{w:"sine",v:11,t:5,f:2,d:1,s:0.5,g:1,}],
		/* 33-40 : Bass */
		[{w:"sine",d:0.3,},{w:"sine",v:4,t:3,d:1,s:1,g:1,}],
		[{w:"sine",d:0.3,},{w:"sine",v:4,t:3,d:1,s:1,g:1,}],
		[{w:"w9999",d:0.3,v:0.7,s:0.5,},{w:"sawtooth",v:1.2,d:0.02,s:0.5,g:1,h:0,r:0.02,}],
		[{w:"sine",d:0.3,},{w:"sine",v:4,t:3,d:1,s:1,g:1,}],
		[{w:"triangle",v:0.3,t:2,d:1,},{w:"triangle",v:15,t:2.5,d:0.04,s:0.1,g:1,}],
		[{w:"triangle",v:0.3,t:2,d:1,},{w:"triangle",v:15,t:2.5,d:0.04,s:0.1,g:1,}],
		[{w:"triangle",d:0.7,},{w:"square",v:0.4,t:0.5,f:1,d:0.2,s:10,g:1,}],
		[{w:"triangle",d:0.7,},{w:"square",v:0.4,t:0.5,f:1,d:0.2,s:10,g:1,}],
		/* 41-48 : Strings */
		[{w:"sawtooth",v:0.4,a:0.1,d:11,},{w:"sine",v:5,d:11,s:0.2,g:1,}],
		[{w:"sawtooth",v:0.4,a:0.1,d:11,},{w:"sine",v:5,d:11,s:0.2,g:1,}],
		[{w:"sawtooth",v:0.4,a:0.1,d:11,},{w:"sine",v:5,t:0.5,d:11,s:0.2,g:1,}],
		[{w:"sawtooth",v:0.4,a:0.1,d:11,},{w:"sine",v:5,t:0.5,d:11,s:0.2,g:1,}],
		[{w:"sine",v:0.4,a:0.1,d:11,},{w:"sine",v:6,f:2.5,d:0.05,s:1.1,g:1,}],
		[{w:"sine",v:0.3,d:0.1,r:0.1,},{w:"square",v:4,t:3,d:1,s:0.2,g:1,}],
		[{w:"sine",v:0.3,d:0.5,r:0.5,},{w:"sine",v:7,t:2,f:2,d:1,r:1,g:1,}],
		[{w:"triangle",v:0.6,h:0.03,d:0.3,r:0.3,t:0.5,},{w:"n0",v:8,t:1.5,d:0.08,r:0.08,g:1,}],
		/* 49-56 : Ensamble */
		[{w:"sawtooth",v:0.3,a:0.03,s:0.5,},{w:"sawtooth",v:0.2,t:2,f:2,d:1,s:2,}],
		[{w:"sawtooth",v:0.3,f:-2,a:0.03,s:0.5,},{w:"sawtooth",v:0.2,t:2,f:2,d:1,s:2,}],
		[{w:"sawtooth",v:0.2,a:0.02,s:1,},{w:"sawtooth",v:0.2,t:2,f:2,a:1,d:1,s:1,}],
		[{w:"sawtooth",v:0.2,a:0.02,s:1,},{w:"sawtooth",v:0.2,f:2,a:0.02,d:1,s:1,}],
		[{w:"triangle",v:0.3,a:0.03,s:1,},{w:"sine",v:3,t:5,f:1,d:1,s:1,g:1,}],
		[{w:"sine",v:0.4,a:0.03,s:0.9,},{w:"sine",v:1,t:2,f:3,d:0.03,s:0.2,g:1,}],
		[{w:"triangle",v:0.6,a:0.05,s:0.5,},{w:"sine",v:1,f:0.8,d:0.2,s:0.2,g:1,}],
		[{w:"square",v:0.15,a:0.01,d:0.2,r:0.2,t:0.5,h:0.03,},{w:"square",v:4,f:0.5,d:0.2,r:11,a:0.01,g:1,h:0.02,},{w:"square",v:0.15,t:4,f:1,a:0.02,d:0.15,r:0.15,h:0.03,},{g:3,w:"square",v:4,f:-0.5,a:0.01,h:0.02,d:0.15,r:11,}],
		/* 57-64 : Brass */
		[{w:"square",v:0.2,a:0.01,d:1,s:0.6,r:0.04,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.5,r:0.08,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.2,a:0.04,d:1,s:0.4,r:0.08,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.15,a:0.04,s:1,},{w:"sine",v:2,d:0.1,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.5,r:0.08,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.6,r:0.08,},{w:"sine",v:1,f:0.2,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:0.5,s:0.7,r:0.08,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.5,r:0.08,},{w:"sine",v:1,d:0.1,s:4,g:1,}],
		/* 65-72 : Reed */
		[{w:"square",v:0.2,a:0.02,d:2,s:0.6,},{w:"sine",v:2,d:1,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:2,s:0.6,},{w:"sine",v:2,d:1,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.6,},{w:"sine",v:2,d:1,g:1,}],
		[{w:"square",v:0.2,a:0.02,d:1,s:0.6,},{w:"sine",v:2,d:1,g:1,}],
		[{w:"sine",v:0.4,a:0.02,d:0.7,s:0.5,},{w:"square",v:5,t:2,d:0.2,s:0.5,g:1,}],
		[{w:"sine",v:0.3,a:0.05,d:0.2,s:0.8,},{w:"sawtooth",v:6,f:0.1,d:0.1,s:0.3,g:1,}],
		[{w:"sine",v:0.3,a:0.03,d:0.2,s:0.4,},{w:"square",v:7,f:0.2,d:1,s:0.1,g:1,}],
		[{w:"square",v:0.2,a:0.05,d:0.1,s:0.8,},{w:"square",v:4,d:0.1,s:1.1,g:1,}],
		/* 73-80 : Pipe */
		[{w:"sine",a:0.02,d:2,},{w:"sine",v:6,t:2,d:0.04,g:1,}],
		[{w:"sine",v:0.7,a:0.03,d:0.4,s:0.4,},{w:"sine",v:4,t:2,f:0.2,d:0.4,g:1,}],
		[{w:"sine",v:0.7,a:0.02,d:0.4,s:0.6,},{w:"sine",v:3,t:2,d:0,s:1,g:1,}],
		[{w:"sine",v:0.4,a:0.06,d:0.3,s:0.3,},{w:"sine",v:7,t:2,d:0.2,s:0.2,g:1,}],
		[{w:"sine",a:0.02,d:0.3,s:0.3,},{w:"sawtooth",v:3,t:2,d:0.3,g:1,}],
		[{w:"sine",v:0.4,a:0.02,d:2,s:0.1,},{w:"sawtooth",v:8,t:2,f:1,d:0.5,g:1,}],
		[{w:"sine",v:0.7,a:0.03,d:0.5,s:0.3,},{w:"sine",v:0.003,t:0,f:4,d:0.1,s:0.002,g:1,}],
		[{w:"sine",v:0.7,a:0.02,d:2,},{w:"sine",v:1,t:2,f:1,d:0.02,g:1,}],
		/* 81-88 : SynthLead */
		[{w:"square",v:0.3,d:1,s:0.5,},{w:"square",v:1,f:0.2,d:1,s:0.5,g:1,}],
		[{w:"sawtooth",v:0.3,d:2,s:0.5,},{w:"square",v:2,f:0.1,s:0.5,g:1,}],
		[{w:"triangle",v:0.5,a:0.05,d:2,s:0.6,},{w:"sine",v:4,t:2,g:1,}],
		[{w:"triangle",v:0.3,a:0.01,d:2,s:0.3,},{w:"sine",v:22,t:2,f:1,d:0.03,s:0.2,g:1,}],
		[{w:"sawtooth",v:0.3,d:1,s:0.5,},{w:"sine",v:11,t:11,a:0.2,d:0.05,s:0.3,g:1,}],
		[{w:"sine",v:0.3,a:0.06,d:1,s:0.5,},{w:"sine",v:7,f:1,d:1,s:0.2,g:1,}],
		[{w:"sawtooth",v:0.3,a:0.03,d:0.7,s:0.3,r:0.2,},{w:"sawtooth",v:0.3,t:0.75,d:0.7,a:0.1,s:0.3,r:0.2,}],
		[{w:"triangle",v:0.3,a:0.01,d:0.7,s:0.5,},{w:"square",v:5,t:0.5,d:0.7,s:0.5,g:1,}],
		/* 89-96 : SynthPad */
		[{w:"triangle",v:0.3,a:0.02,d:0.3,s:0.3,r:0.3,},{w:"square",v:3,t:4,f:1,a:0.02,d:0.1,s:1,g:1,},{w:"triangle",v:0.08,t:0.5,a:0.1,h:0,d:0.1,s:0.5,r:0.1,b:0,c:0,}],
		[{w:"sine",v:0.3,a:0.05,d:1,s:0.7,r:0.3,},{w:"sine",v:2,f:1,d:0.3,s:1,g:1,}],
		[{w:"square",v:0.3,a:0.03,d:0.5,s:0.3,r:0.1,},{w:"square",v:4,f:1,a:0.03,d:0.1,g:1,}],
		[{w:"triangle",v:0.3,a:0.08,d:1,s:0.3,r:0.1,},{w:"square",v:2,f:1,d:0.3,s:0.3,g:1,t:4,a:0.08,}],
		[{w:"sine",v:0.3,a:0.05,d:1,s:0.3,r:0.1,},{w:"sine",v:0.1,t:2.001,f:1,d:1,s:50,g:1,}],
		[{w:"triangle",v:0.3,a:0.03,d:0.7,s:0.3,r:0.2,},{w:"sine",v:12,t:7,f:1,d:0.5,s:1.7,g:1,}],
		[{w:"sine",v:0.3,a:0.05,d:1,s:0.3,r:0.1,},{w:"sawtooth",v:22,t:6,d:0.06,s:0.3,g:1,}],
		[{w:"triangle",v:0.3,a:0.05,d:11,r:0.3,},{w:"triangle",v:1,d:1,s:8,g:1,}],
		/* 97-104 : FX */
		[{w:"sawtooth",v:0.3,d:4,s:0.8,r:0.1,},{w:"square",v:1,t:2,f:8,a:1,d:1,s:1,r:0.1,g:1,}],
		[{w:"triangle",v:0.3,d:1,s:0.5,t:0.8,a:0.2,p:1.25,q:0.2,},{w:"sawtooth",v:0.2,a:0.2,d:0.3,s:1,t:1.2,p:1.25,q:0.2,}],
		[{w:"sine",v:0.3,d:1,s:0.3,},{w:"square",v:22,t:11,d:0.5,s:0.1,g:1,}],
		[{w:"sawtooth",v:0.3,a:0.04,d:1,s:0.8,r:0.1,},{w:"square",v:1,t:0.5,d:1,s:2,g:1,}],
		[{w:"triangle",v:0.3,d:1,s:0.3,},{w:"sine",v:22,t:6,d:0.6,s:0.05,g:1,}],
		[{w:"sine",v:0.6,a:0.1,d:0.05,s:0.4,},{w:"sine",v:5,t:5,f:1,d:0.05,s:0.3,g:1,}],
		[{w:"sine",a:0.1,d:0.05,s:0.4,v:0.8,},{w:"sine",v:5,t:5,f:1,d:0.05,s:0.3,g:1,}],
		[{w:"square",v:0.3,a:0.1,d:0.1,s:0.4,},{w:"square",v:1,f:1,d:0.3,s:0.1,g:1,}],
		/* 105-112 : Ethnic */
		[{w:"sawtooth",v:0.3,d:0.5,r:0.5,},{w:"sawtooth",v:11,t:5,d:0.05,g:1,}],
		[{w:"square",v:0.3,d:0.2,r:0.2,},{w:"square",v:7,t:3,d:0.05,g:1,}],
		[{w:"triangle",d:0.2,r:0.2,},{w:"square",v:9,t:3,d:0.1,r:0.1,g:1,}],
		[{w:"triangle",d:0.3,r:0.3,},{w:"square",v:6,t:3,d:1,r:1,g:1,}],
		[{w:"triangle",v:0.4,d:0.2,r:0.2,},{w:"square",v:22,t:12,d:0.1,r:0.1,g:1,}],
		[{w:"sine",v:0.25,a:0.02,d:0.05,s:0.8,},{w:"square",v:1,t:2,d:0.03,s:11,g:1,}],
		[{w:"sine",v:0.3,a:0.05,d:11,},{w:"square",v:7,t:3,f:1,s:0.7,g:1,}],
		[{w:"square",v:0.3,a:0.05,d:0.1,s:0.8,},{w:"square",v:4,d:0.1,s:1.1,g:1,}],
		/* 113-120 : Percussive */
		[{w:"sine",v:0.4,d:0.3,r:0.3,},{w:"sine",v:7,t:9,d:0.1,r:0.1,g:1,}],
		[{w:"sine",v:0.7,d:0.1,r:0.1,},{w:"sine",v:22,t:7,d:0.05,g:1,}],
		[{w:"sine",v:0.6,d:0.15,r:0.15,},{w:"square",v:11,t:3.2,d:0.1,r:0.1,g:1,}],
		[{w:"sine",v:0.8,d:0.07,r:0.07,},{w:"square",v:11,t:7,r:0.01,g:1,}],
		[{w:"triangle",v:0.7,t:0.5,d:0.2,r:0.2,p:0.95,},{w:"n0",v:9,g:1,d:0.2,r:0.2,}],
		[{w:"sine",v:0.7,d:0.1,r:0.1,p:0.9,},{w:"square",v:14,t:2,d:0.005,r:0.005,g:1,}],
		[{w:"square",d:0.15,r:0.15,p:0.5,},{w:"square",v:4,t:5,d:0.001,r:0.001,g:1,}],
		[{w:"n1",v:0.3,a:1,s:1,d:0.15,r:0,t:0.5,}],
		/* 121-128 : SE */
		[{w:"sine",t:12.5,d:0,r:0,p:0.5,v:0.3,h:0.2,q:0.5,},{g:1,w:"sine",v:1,t:2,d:0,r:0,s:1,},{g:1,w:"n0",v:0.2,t:2,a:0.6,h:0,d:0.1,r:0.1,b:0,c:0,}],
		[{w:"n0",v:0.2,a:0.05,h:0.02,d:0.02,r:0.02,}],
		[{w:"n0",v:0.4,a:1,d:1,t:0.25,}],
		[{w:"sine",v:0.3,a:0.1,d:1,s:0.5,},{w:"sine",v:4,t:0,f:1.5,d:1,s:1,r:0.1,g:1,},{g:1,w:"sine",v:4,t:0,f:2,a:0.6,h:0,d:0.1,s:1,r:0.1,b:0,c:0,}],
		[{w:"square",v:0.3,t:0.25,d:11,s:1,},{w:"square",v:12,t:0,f:8,d:1,s:1,r:11,g:1,}],
		[{w:"n0",v:0.4,t:0.5,a:1,d:11,s:1,r:0.5,},{w:"square",v:1,t:0,f:14,d:1,s:1,r:11,g:1,}],
		[{w:"sine",t:0,f:1221,a:0.2,d:1,r:0.25,s:1,},{g:1,w:"n0",v:3,t:0.5,d:1,s:1,r:1,}],
		[{w:"sine",d:0.4,r:0.4,p:0.1,t:2.5,v:1,},{w:"n0",v:12,t:2,d:1,r:1,g:1,}],
		],
		/**
		 * Lightweight single-oscillator timbre definitions for low-CPU quality mode (quality = 0).
		 *
		 * @since 1.0.0
		 * @type {Array<Array<Object>>}
		 */
		program0:[
		// 1-8 : Piano
		[{w:"triangle",v:.5,d:.7}],                   [{w:"triangle",v:.5,d:.7}],
		[{w:"triangle",v:.5,d:.7}],                   [{w:"triangle",v:.5,d:.7}],
		[{w:"triangle",v:.5,d:.7}],                   [{w:"triangle",v:.5,d:.7}],
		[{w:"sawtooth",v:.3,d:.7}],                   [{w:"sawtooth",v:.3,d:.7}],
		/* 9-16 : Chromatic Perc*/
		[{w:"sine",v:.5,d:.3,r:.3}],                  [{w:"triangle",v:.5,d:.3,r:.3}],
		[{w:"square",v:.2,d:.3,r:.3}],                [{w:"square",v:.2,d:.3,r:.3}],
		[{w:"sine",v:.5,d:.1,r:.1}],                  [{w:"sine",v:.5,d:.1,r:.1}],
		[{w:"square",v:.2,d:1,r:1}],                  [{w:"sawtooth",v:.3,d:.7,r:.7}],
		/* 17-24 : Organ */
		[{w:"sine",v:0.5,a:0.01,s:1}],                [{w:"sine",v:0.7,d:0.02,s:0.7}],
		[{w:"square",v:.2,s:1}],                      [{w:"triangle",v:.5,a:.01,s:1}],
		[{w:"square",v:.2,a:.02,s:1}],                [{w:"square",v:0.2,a:0.02,s:1}],
		[{w:"square",v:0.2,a:0.02,s:1}],              [{w:"square",v:.2,a:.05,s:1}],
		/* 25-32 : Guitar */
		[{w:"triangle",v:.5,d:.5}],                   [{w:"square",v:.2,d:.6}],
		[{w:"square",v:.2,d:.6}],                     [{w:"triangle",v:.8,d:.6}],
		[{w:"triangle",v:.4,d:.05}],                  [{w:"square",v:.2,d:1}],
		[{w:"square",v:.2,d:1}],                      [{w:"sine",v:.4,d:.6}],
		/* 33-40 : Bass */
		[{w:"triangle",v:.7,d:.4}],                   [{w:"triangle",v:.7,d:.7}],
		[{w:"triangle",v:.7,d:.7}],                   [{w:"triangle",v:.7,d:.7}],
		[{w:"square",v:.3,d:.2}],                     [{w:"square",v:.3,d:.2}],
		[{w:"square",v:.3,d:.1,s:.2}],                [{w:"sawtooth",v:.4,d:.1,s:.2}],
		/* 41-48 : Strings */
		[{w:"sawtooth",v:.2,a:.02,s:1}],              [{w:"sawtooth",v:.2,a:.02,s:1}],
		[{w:"sawtooth",v:.2,a:.02,s:1}],              [{w:"sawtooth",v:.2,a:.02,s:1}],
		[{w:"sawtooth",v:.2,a:.02,s:1}],              [{w:"sawtooth",v:.3,d:.1}],
		[{w:"sawtooth",v:.3,d:.5,r:.5}],              [{w:"triangle",v:.6,d:.1,r:.1,h:0.03,p:0.8}],
		/* 49-56 : Ensamble */
		[{w:"sawtooth",v:.2,a:.02,s:1}],              [{w:"sawtooth",v:.2,a:.02,s:1}],
		[{w:"sawtooth",v:.2,a:.02,s:1}],              [{w:"sawtooth",v:.2,a:.02,s:1}],
		[{w:"triangle",v:.3,a:.03,s:1}],              [{w:"sine",v:.3,a:.03,s:1}],
		[{w:"triangle",v:.3,a:.05,s:1}],              [{w:"sawtooth",v:.5,a:.01,d:.1}],
		/* 57-64 : Brass */
		[{w:"square",v:.3,a:.05,d:.2,s:.6}],          [{w:"square",v:.3,a:.05,d:.2,s:.6}],
		[{w:"square",v:.3,a:.05,d:.2,s:.6}],          [{w:"square",v:0.2,a:.05,d:0.01,s:1}],
		[{w:"square",v:.3,a:.05,s:1}],                [{w:"square",v:.3,s:.7}],
		[{w:"square",v:.3,s:.7}],                     [{w:"square",v:.3,s:.7}],
		/* 65-72 : Reed */
		[{w:"square",v:.3,a:.02,d:2}],                [{w:"square",v:.3,a:.02,d:2}],
		[{w:"square",v:.3,a:.03,d:2}],                [{w:"square",v:.3,a:.04,d:2}],
		[{w:"square",v:.3,a:.02,d:2}],                [{w:"square",v:.3,a:.05,d:2}],
		[{w:"square",v:.3,a:.03,d:2}],                [{w:"square",v:.3,a:.03,d:2}],
		/* 73-80 : Pipe */
		[{w:"sine",v:.7,a:.02,d:2}],                  [{w:"sine",v:.7,a:.02,d:2}],
		[{w:"sine",v:.7,a:.02,d:2}],                  [{w:"sine",v:.7,a:.02,d:2}],
		[{w:"sine",v:.7,a:.02,d:2}],                  [{w:"sine",v:.7,a:.02,d:2}],
		[{w:"sine",v:.7,a:.02,d:2}],                  [{w:"sine",v:.7,a:.02,d:2}],
		/* 81-88 : SynthLead */
		[{w:"square",v:.3,s:.7}],                     [{w:"sawtooth",v:.4,s:.7}],
		[{w:"triangle",v:.5,s:.7}],                   [{w:"sawtooth",v:.4,s:.7}],
		[{w:"sawtooth",v:.4,d:12}],                   [{w:"sine",v:.4,a:.06,d:12}],
		[{w:"sawtooth",v:.4,d:12}],                   [{w:"sawtooth",v:.4,d:12}],
		/* 89-96 : SynthPad */
		[{w:"sawtooth",v:.3,d:12}],                   [{w:"triangle",v:.5,d:12}],
		[{w:"square",v:.3,d:12}],                     [{w:"triangle",v:.5,a:.08,d:11}],
		[{w:"sawtooth",v:.5,a:.05,d:11}],             [{w:"sawtooth",v:.5,d:11}],
		[{w:"triangle",v:.5,d:11}],                   [{w:"triangle",v:.5,d:11}],
		/* 97-104 : FX */
		[{w:"triangle",v:.5,d:11}],                   [{w:"triangle",v:.5,d:11}],
		[{w:"square",v:.3,d:11}],                     [{w:"sawtooth",v:0.5,a:0.04,d:11}],
		[{w:"sawtooth",v:.5,d:11}],                   [{w:"triangle",v:.5,a:.8,d:11}],
		[{w:"triangle",v:.5,d:11}],                   [{w:"square",v:.3,d:11}],
		/* 105-112 : Ethnic */
		[{w:"sawtooth",v:.3,d:1,r:1}],                [{w:"sawtooth",v:.5,d:.3}],
		[{w:"sawtooth",v:.5,d:.3,r:.3}],              [{w:"sawtooth",v:.5,d:.3,r:.3}],
		[{w:"square",v:.3,d:.2,r:.2}],                [{w:"square",v:.3,a:.02,d:2}],
		[{w:"sawtooth",v:.2,a:.02,d:.7}],             [{w:"triangle",v:.5,d:1}],
		/* 113-120 : Percussive */
		[{w:"sawtooth",v:.3,d:.3,r:.3}],              [{w:"sine",v:.8,d:.1,r:.1}],
		[{w:"square",v:.2,d:.1,r:.1,p:1.05}],         [{w:"sine",v:.8,d:.05,r:.05}],
		[{w:"triangle",v:0.5,d:0.1,r:0.1,p:0.96}],    [{w:"triangle",v:0.5,d:0.1,r:0.1,p:0.97}],
		[{w:"square",v:.3,d:.1,r:.1,}],               [{w:"n1",v:0.3,a:1,s:1,d:0.15,r:0,t:0.5,}],
		/* 121-128 : SE */
		[{w:"triangle",v:0.5,d:0.03,t:0,f:1332,r:0.001,p:1.1}],
		[{w:"n0",v:0.2,t:0.1,d:0.02,a:0.05,h:0.02,r:0.02}],
		[{w:"n0",v:0.4,a:1,d:1,t:0.25,}],
		[{w:"sine",v:0.3,a:0.8,d:1,t:0,f:1832}],
		[{w:"triangle",d:0.5,t:0,f:444,s:1,}],
		[{w:"n0",v:0.4,d:1,t:0,f:22,s:1,}],
		[{w:"n0",v:0.5,a:0.2,d:11,t:0,f:44}],
		[{w:"n0",v:0.5,t:0.25,d:0.4,r:0.4}],
		],
		/**
		 * High-quality multi-operator percussion synthesis definitions (notes 35–81).
		 *
		 * @since 1.0.0
		 * @type {Array<Array<Object>|null>}
		 */
		drummap1:[
			/*35*/
		[{w:"triangle",t:0,f:70,v:1,d:0.05,h:0.03,p:0.9,q:0.1,},{w:"n0",g:1,t:6,v:17,r:0.01,h:0,p:0,}],
		  [{w:"triangle",t:0,f:88,v:1,d:0.05,h:0.03,p:0.5,q:0.1,},{w:"n0",g:1,t:5,v:42,r:0.01,h:0,p:0,}],
		  [{w:"n0",f:222,p:0,t:0,r:0.01,h:0,}],
		  [{w:"triangle",v:0.3,f:180,d:0.05,t:0,h:0.03,p:0.9,q:0.1,},{w:"n0",v:0.6,t:0,f:70,h:0.02,r:0.01,p:0,},{g:1,w:"square",v:2,t:0,f:360,r:0.01,b:0,c:0,}],
		  [{w:"square",f:1150,v:0.34,t:0,r:0.03,h:0.025,d:0.03,},{g:1,w:"n0",t:0,f:13,h:0.025,d:0.1,s:1,r:0.1,v:1,}],
			/*40*/
		  [{w:"triangle",f:200,v:1,d:0.06,t:0,r:0.06,},{w:"n0",g:1,t:0,f:400,v:12,r:0.02,d:0.02,}],
		  [{w:"triangle",f:100,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.4,h:0.015,d:0.005,r:0.005,}],
		  [{w:"n1",f:390,v:0.25,r:0.01,t:0,}],
		  [{w:"triangle",f:120,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.5,h:0.015,d:0.005,r:0.005,}],
		  [{w:"n1",v:0.25,f:390,r:0.03,t:0,h:0.005,d:0.03,}],
			/*45*/
		  [{w:"triangle",f:140,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.3,h:0.015,d:0.005,r:0.005,}],
		  [{w:"n1",v:0.25,f:390,t:0,d:0.2,r:0.2,},{w:"n0",v:0.3,t:0,c:0,f:440,h:0.005,d:0.05,}],
		  [{w:"triangle",f:155,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.3,h:0.015,d:0.005,r:0.005,}],
		  [{w:"triangle",f:180,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.3,h:0.015,d:0.005,r:0.005,}],
		  [{w:"n1",v:0.3,f:1200,d:0.2,r:0.2,h:0.05,t:0,},{w:"n1",t:0,v:1,d:0.1,r:0.1,p:1.2,f:440,}],
			/*50*/
		  [{w:"triangle",f:220,v:0.9,d:0.12,h:0.02,p:0.5,t:0,r:0.12,},{g:1,w:"n0",v:5,t:0.3,h:0.015,d:0.005,r:0.005,}],
		  [{w:"n1",f:500,v:0.15,d:0.4,r:0.4,h:0,t:0,},{w:"n0",v:0.1,t:0,r:0.01,f:440,}],
		  [{w:"n1",v:0.3,f:800,d:0.2,r:0.2,h:0.05,t:0,},{w:"square",t:0,v:1,d:0.1,r:0.1,p:0.1,f:220,g:1,}],
		  [{w:"sine",f:1651,v:0.15,d:0.2,r:0.2,h:0,t:0,},{w:"sawtooth",g:1,t:1.21,v:7.2,d:0.1,r:11,h:1,},{g:1,w:"n0",v:3.1,t:0.152,d:0.002,r:0.002,}],
		  null,
			/*55*/
		  [{w:"n1",v:.3,f:1200,d:0.2,r:0.2,h:0.05,t:0,},{w:"n1",t:0,v:1,d:0.1,r:0.1,p:1.2,f:440,}],
		  null,
		  [{w:"n1",v:0.3,f:555,d:0.25,r:0.25,h:0.05,t:0,},{w:"n1",t:0,v:1,d:0.1,r:0.1,f:440,a:0.005,h:0.02,}],
		  [{w:"sawtooth",f:776,v:0.2,d:0.3,t:0,r:0.3,},{g:1,w:"n0",v:2,t:0,f:776,a:0.005,h:0.02,d:0.1,s:1,r:0.1,c:0,},{g:11,w:"sine",v:0.1,t:0,f:22,d:0.3,r:0.3,b:0,c:0,}],
		  [{w:"n1",f:440,v:0.15,d:0.4,r:0.4,h:0,t:0,},{w:"n0",v:0.4,t:0,r:0.01,f:440,}],
			/*60*/
		  null,null,null,null,null,
			/*65*/
		  null,null,null,null,null,
			/*70*/
		  null,null,null,null,null,
			/*75*/
		  null,null,null,null,null,
			/*80*/
		  [{w:"sine",f:1720,v:0.3,d:0.02,t:0,r:0.02,},{w:"square",g:1,t:0,f:2876,v:6,d:0.2,s:1,r:0.2,}],
		  [{w:"sine",f:1720,v:0.3,d:0.25,t:0,r:0.25,},{w:"square",g:1,t:0,f:2876,v:6,d:0.2,s:1,r:0.2,}],
		],
		/**
		 * Lightweight single-oscillator percussion synthesis definitions (notes 35–81).
		 *
		 * @since 1.0.0
		 * @type {Array<Array<Object>>}
		 */
		drummap0:[
			/*35*/
		[{w:"triangle",t:0,f:110,v:1,d:0.05,h:0.02,p:0.1,}],
			[{w:"triangle",t:0,f:150,v:0.8,d:0.1,p:0.1,h:0.02,r:0.01,}],
			[{w:"n0",f:392,v:0.5,d:0.01,p:0,t:0,r:0.05}],
			[{w:"n0",f:33,d:0.05,t:0,}],
			[{w:"n0",f:100,v:0.7,d:0.03,t:0,r:0.03,h:0.02,}],
			/*40*/
			[{w:"n0",f:44,v:0.7,d:0.02,p:0.1,t:0,h:0.02,}],
			[{w:"triangle",f:240,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"n0",f:440,v:0.2,r:0.01,t:0,}],
			[{w:"triangle",f:270,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"n0",f:440,v:0.2,d:0.04,r:0.04,t:0,}],
			/*45*/
			[{w:"triangle",f:300,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"n0",f:440,v:0.2,d:0.1,r:0.1,h:0.02,t:0,}],
			[{w:"triangle",f:320,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"triangle",f:360,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"n0",f:150,v:0.2,d:0.1,r:0.1,h:0.05,t:0,p:0.1,}],
			/*50*/
			[{w:"triangle",f:400,v:0.9,d:0.1,h:0.02,p:0.1,t:0,}],
			[{w:"n0",f:150,v:0.2,d:0.1,r:0.01,h:0.05,t:0,p:0.1}],
			[{w:"n0",f:150,v:0.2,d:0.1,r:0.01,h:0.05,t:0,p:0.1}],
			[{w:"n0",f:440,v:0.3,d:0.1,p:0.9,t:0,r:0.1,}],
			[{w:"n0",f:200,v:0.2,d:0.05,p:0.9,t:0,}],
			/*55*/
			[{w:"n0",f:440,v:0.3,d:0.12,p:0.9,t:0,}],
			[{w:"sine",f:800,v:0.4,d:0.06,t:0,}],
			[{w:"n0",f:150,v:0.2,d:0.1,r:0.01,h:0.05,t:0,p:0.1}],
			[{w:"n0",f:33,v:0.3,d:0.2,p:0.9,t:0,}],
			[{w:"n0",f:300,v:0.3,d:0.14,p:0.9,t:0,}],
			/*60*/
			[{w:"sine",f:200,d:0.06,t:0,}],
			[{w:"sine",f:150,d:0.06,t:0,}],
			[{w:"sine",f:300,t:0,}],
			[{w:"sine",f:300,d:0.06,t:0,}],
			[{w:"sine",f:250,d:0.06,t:0,}],
			/*65*/
			[{w:"square",f:300,v:.3,d:.06,p:.8,t:0,}],
			[{w:"square",f:260,v:.3,d:.06,p:.8,t:0,}],
			[{w:"sine",f:850,v:.5,d:.07,t:0,}],
			[{w:"sine",f:790,v:.5,d:.07,t:0,}],
			[{w:"n0",f:440,v:0.3,a:0.05,t:0,}],
			/*70*/
			[{w:"n0",f:440,v:0.3,a:0.05,t:0,}],
			[{w:"triangle",f:1800,v:0.4,p:0.9,t:0,h:0.03,}],
			[{w:"triangle",f:1800,v:0.3,p:0.9,t:0,h:0.13,}],
			[{w:"n0",f:330,v:0.3,a:0.02,t:0,r:0.01,}],
			[{w:"n0",f:330,v:0.3,a:0.02,t:0,h:0.04,r:0.01,}],
			/*75*/
			[{w:"n0",f:440,v:0.3,t:0,}],
			[{w:"sine",f:800,t:0,}],
			[{w:"sine",f:700,t:0,}],
			[{w:"n0",f:330,v:0.3,t:0,}],
			[{w:"n0",f:330,v:0.3,t:0,h:0.1,r:0.01,p:0.7,}],
			/*80*/
			[{w:"sine",t:0,f:1200,v:0.3,r:0.01,}],
			[{w:"sine",t:0,f:1200,v:0.3,d:0.2,r:0.2,}],
		],
		programSFname:[],
		programSFnote:[],
		notesSF:[],
	  /**
		 * Initializes the 2D rendering context on the compact synthesizer canvas and attaches
		 * drag-and-drop, mouse, and touch event listeners.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  _guiInit:()=>{
			if(this.canvas){
			  this.ctx=this.canvas.getContext("2d");
			  this.ctx.fillStyle="#000";
			  this.ctx.fillRect(0,0,290,32);
			  this.canvas.addEventListener("dragover",this.dragOver.bind(this),false);
			  this.canvas.addEventListener("dragleave",this.dragLeave.bind(this),false);
			  this.canvas.addEventListener("drop",this.execDrop.bind(this),false);
			  this.canvas.addEventListener("click",this.click.bind(this),false);
			  this.canvas.addEventListener("mousedown",this.pointerdown.bind(this),false);
			  this.canvas.addEventListener("mousemove",this.pointermove.bind(this),false);
			  this.canvas.addEventListener("touchstart",this.pointerdown.bind(this),false);
			  this.canvas.addEventListener("touchend",this.pointerup.bind(this),false);
			  this.canvas.addEventListener("touchcancel",this.pointerup.bind(this),false);
			  this.canvas.addEventListener("touchmove",this.pointermove.bind(this),false);
			}
	  },
	  /**
		 * Redraws the compact synthesizer canvas at 10 FPS, displaying active notes, channels,
		 * playback progress bar, master volume slider, and drop overlay.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  _guiUpdate:()=>{
			if(this.canvas){
			  this.ctx.fillStyle="#000";
			  this.ctx.fillRect(0,0,290,32);
			  var row1=8,row2=20;
			  if(this.song)
					row1=4,row2=24;
			  else {
					this.ctx.fillStyle="#D7D7D7";
					this.ctx.fillText("TinySynth",8,20);
			  }
			  if(this.graph){
					this.ctx.fillStyle="#800";
					this.ctx.fillRect(80,row1,132,4);
					this.ctx.fillRect(80,row2,132,4);
					this.ctx.fillStyle="#f00";
					for(let i=this.notetab.length-1;i>=0;--i){
						const nt=this.notetab[i];
						if(!nt.f || this.rhythm[nt.ch]){
						  this.ctx.fillRect(80+nt.n,row1,4,4);
						  this.ctx.fillRect(80+nt.ch*8,row2,6,4);
						}
					}
			  }
			  if(this.perfmon){
					this.ctx.fillStyle="#D7D7D7";
					this.ctx.fillRect(180,30,28,-12);
					this.ctx.fillStyle="#000";
					this.ctx.fillText(this.notetab.length,185,28);
			  }
			  this.ctx.fillStyle="#D7D7D7";
			  this.ctx.fillRect(250,15,32,2);
			  this.ctx.fillStyle="#D7D7D7";
			  this.ctx.strokeStyle="#000";
			  this.ctx.beginPath();
			  this.ctx.arc(250+this.masterVol*32,16,6,0,6.28,0);
			  this.ctx.moveTo(220,12); this.ctx.lineTo(224,12); this.ctx.lineTo(230,6);
			  this.ctx.lineTo(230,26); this.ctx.lineTo(224,20); this.ctx.lineTo(220,20);
			  this.ctx.fill();
			  this.ctx.stroke();
			  this.ctx.strokeStyle="#D7D7D7";
			  this.ctx.lineWidth=2;
			  this.ctx.beginPath();
			  this.ctx.arc(230,16,4,-1,1,false);
			  this.ctx.stroke();
			  this.ctx.beginPath();
			  this.ctx.arc(230,16,8,-1,1,false);
			  this.ctx.stroke();
			  if(this.masterVol==0){
					this.ctx.strokeStyle="#000";
					this.ctx.lineWidth=4;
					this.ctx.beginPath();
					this.ctx.moveTo(220,7);
					this.ctx.lineTo(238,25);
					this.ctx.stroke();
					this.ctx.strokeStyle="#D7D7D7";
					this.ctx.lineWidth=2;
					this.ctx.stroke();
			  }
			  if(this.song){
					this.ctx.fillStyle="#D7D7D7";
					this.ctx.fillRect(4,2,28,28);
					this.ctx.fillRect(80,15,128,2);
					this.ctx.fillStyle="#000";
					if(this.playing){
						this.ctx.fillRect(12,10,4,12);
						this.ctx.fillRect(22,10,4,12);
					}else{
						this.ctx.beginPath();
						this.ctx.moveTo(12,9);
						this.ctx.lineTo(25,16);
						this.ctx.lineTo(12,23);
						this.ctx.fill();
					}
					this.ctx.fillStyle="#D7D7D7"

					this.ctx.fillText("Nt",65,10);
					this.ctx.fillText("Ch",65,28);

					this.ctx.fillText(this.toTime(this.playTick),34,10);
					this.ctx.fillText(this.toTime(this.maxTick),34,28);
					this.ctx.strokeStyle="#000";
					this.ctx.beginPath();
					this.ctx.arc(80+this.playTick/this.maxTick*128,16,6,0,6.28,0);
					this.ctx.fill();
					this.ctx.stroke();
			  }
			  if(this.waitdrop){
					this.ctx.fillStyle="rgba(0,0,0,0.7)"
					this.ctx.fillRect(0,0,290,32);
					this.ctx.fillStyle="#D7D7D7";
					this.ctx.fillText("Drop MIDI File Here",100,20);
			  }
			}
	  },
	  /**
		 * Converts a MIDI tick count into a formatted 'MM:SS' timestamp string.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} ti MIDI tick position.
		 * @return {string} Formatted time string (e.g., '01:24').
		 */
	  toTime:(ti)=>{
			ti=(ti*4*60/this.song.timebase/this.song.tempo)|0;
			const m=(ti/60)|0;
			const s=ti%60;
			return ("00"+m).substr(-2)+":"+("00"+s).substr(-2);
			},
			/**
			 * Prevents default touch scrolling while dragging controls on the synthesizer canvas.
			 *
			 * @since 1.0.0
			 *
			 * @param {TouchEvent} e Touch event object.
			 * @return {void}
			 */
			preventScroll:(e)=>{
			e.preventDefault();
			},
			/**
			 * Removes the touchmove scroll lock when pointer interaction ends.
			 *
			 * @since 1.0.0
			 *
			 * @param {MouseEvent|TouchEvent} ev Pointer release event.
			 * @return {void}
			 */
			pointerup:(ev)=>{
			document.body.removeEventListener('touchstart',this.preventScroll,false);
	  },
	  /**
		 * Calculates normalized canvas coordinates (0–290 x, 0–32 y) from a pointer event.
		 *
		 * @since 1.0.0
		 *
		 * @param {MouseEvent|Touch} e Pointer or touch point object.
		 * @return {Object} Coordinate object `{x: number, y: number}`.
		 */
	  getPos:(e)=>{
			var p=e.target.getBoundingClientRect();
			if(p.right!=p.left)
			  return {x:(e.clientX-p.left)*290/(p.right-p.left),y:e.clientY-p.top};
			return {x:0,y:0};
			},
			/**
			 * Handles mouse/touch down on the compact canvas to seek MIDI playback or adjust master volume.
			 *
			 * @since 1.0.0
			 *
			 * @param {MouseEvent|TouchEvent} ev Pointer down event.
			 * @return {void}
			 */
			pointerdown:(ev)=>{
			let e=ev;
			if(ev.touches)
			  e=ev.touches[0];
			this.downpos=this.getPos(e);
			if(ev.touches || (e.buttons&1)){
			  if(this.song&&this.downpos.x>=80&&this.downpos.x<=208){
				const p=(this.downpos.x-80)/128*this.maxTick;
				this.locateMIDI(p);
				document.body.addEventListener('touchstart',this.preventScroll,false);
			  }
			  if(this.downpos.x>=250&&this.downpos.x<282){
				const p=(this.downpos.x-250)/32;
				this.setMasterVol(p);
				document.body.addEventListener('touchstart',this.preventScroll,false);
			  }
			}
			},
			/**
			 * Handles mouse/touch drag on the compact canvas to scrub playback position or master volume.
			 *
			 * @since 1.0.0
			 *
			 * @param {MouseEvent|TouchEvent} ev Pointer move event.
			 * @return {void}
			 */
			pointermove:(ev)=>{
			let e=ev;
			if(ev.touches)
			  e=ev.touches[0];
			if(ev.touches || (e.buttons&1)){
			  const pos=this.getPos(e);
			  if(this.song&&pos.x>=70&&pos.x<=208){
				if(pos.x<80) pos.x=80;
				const p=(pos.x-80)/128*this.maxTick;
				this.locateMIDI(p);
			  }
			  if(pos.x>=250&&pos.x<282){
				const p=(pos.x-250)/32;
				this.setMasterVol(p);
			  }
			}
	  },
	  /**
		 * Handles click events on the compact canvas play/pause and mute/unmute icons.
		 *
		 * @since 1.0.0
		 *
		 * @param {MouseEvent} e Mouse click event.
		 * @return {void}
		 */
	  click:(e)=>{
			const pos=this.getPos(e);
			if(pos.x<40 && this.song){
			  if(this.playing){
					this.stopMIDI();
			  }
			  else if(this.song){
					this.playMIDI();
			  }
			}
			if(pos.x>=215&&pos.x<243 && this.downpos.x>=215 && this.downpos.x<243){
			  if(this.masterVol>0){
					this.lastMasterVol=this.masterVol;
					this.masterVol=0;
			  }else	this.masterVol=this.lastMasterVol;
			}
		},
		/**
		 * Hides the "Drop MIDI File Here" overlay when a dragged file leaves the canvas.
		 *
		 * @since 1.0.0
		 *
		 * @param {DragEvent} e Drag leave event.
		 * @return {void}
		 */
		dragLeave:(e)=>{
			this.waitdrop=0;
		},
		/**
		 * Displays the drop overlay and allows file drop copy operations over the canvas.
		 *
		 * @since 1.0.0
		 *
		 * @param {DragEvent} e Drag over event.
		 * @return {void}
		 */
		dragOver:(e)=>{
			this.waitdrop=1;
			e.stopPropagation();
			e.preventDefault();
			e.dataTransfer.dropEffect = "copy";
		},
		/**
		 * Reads a dropped .mid file as an ArrayBuffer and loads it into the synthesizer.
		 *
		 * @since 1.0.0
		 *
		 * @param {DragEvent} e Drop event containing transferred files.
		 * @return {void}
		 */
		execDrop:(e)=>{
			this.waitdrop=0;
			const f = e.dataTransfer.files;
			if(this.disabledrop==0){
			  var reader = new FileReader();
			  reader.onload=function(e){
					this.loadMIDI(reader.result);
			  }.bind(this);
			  reader.readAsArrayBuffer(f[0]);
			}
			e.stopPropagation();
			e.preventDefault();
		},
		/**
		 * Returns the total duration of the loaded MIDI song in ticks.
		 *
		 * @since 1.0.0
		 * @return {number} Maximum tick count.
		 */
		getSongDurationTicks:()=>{
			return this.maxTick;
		},
		/**
		 * Calculates the total duration of the loaded MIDI song in whole seconds.
		 *
		 * @since 1.0.0
		 * @return {number} Total song duration in seconds.
		 */
		getSongDurationSecs:()=>{
			const tiks=(this.maxTick*4*60/this.song.timebase/this.song.tempo)|0;
			const m=(tiks/60)|0;
			const s=tiks%60;

			return (m*60)+s;
		},
		/**
		 * Calculates the current elapsed playback position in whole seconds.
		 *
		 * @since 1.0.0
		 * @return {number} Elapsed playback time in seconds.
		 */
	  getSongDurationSecPlay:()=>{
			const tiks=(this.playTick*4*60/this.song.timebase/this.song.tempo)|0;
			const m=(tiks/60)|0;
			const s=tiks%60;

			return (m*60)+s;
		},
		/**
		 * Returns a Promise that resolves once the synthesizer's AudioContext and internal
		 * tables have completed initialization.
		 *
		 * @since 1.0.0
		 * @return {Promise<void>}
		 */
		ready:()=>{
			return new Promise((resolve)=>{
			  const timerid=setInterval(()=>{
				  if(this.isReady){
						clearInterval(timerid);
						if(this.debug)
						console.log("Initialized.");
							resolve();
					}
				},100);
			});
	  },
	  /**
		 * Initializes channel states, starts the 30ms lookahead MIDI event scheduler and
		 * voice-pruning loop, and creates the Web Audio API AudioContext.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  init:()=>{
	  	this.drumTimeouts = {};
			this.ptrTime;this.ptrTimeStave;this.tempoBPM;
			this.numBank = 0;
			this.channels=[]; this.channelSel=""; this.notesOn=[]; this.arrTrkCh=[]; this.scale=1;
			this.pg=[]; this.vol=[]; this.ex=[]; this.bend=[]; this.rpnidx=[]; this.brange=[];
			this.sustain=[]; this.sostenuto=[]; this.softPedal=[]; this.notetab=[]; this.rhythm=[];
			this.masterTuningC=0; this.masterTuningF=0; this.tuningC=[]; this.tuningF=[]; this.scaleTuning=[];
			this.maxTick=0, this.playTick=0, this.playing=0; this.releaseRatio=3.5;
			for(let i=0;i<16;++i){
			  this.pg[i]=0; this.vol[i]=3*100*100/(127*127);
			  this.bend[i]=0; this.brange[i]=0x100;
			  this.tuningC[i]=0; this.tuningF[i]=0;
			  this.scaleTuning[i]=[0,0,0,0,0,0,0,0,0,0,0,0];
			  this.rhythm[i]=0;
			}
			this.rhythm[9]=1;
			this.preroll=0.2;
			this.relcnt=0;
			setInterval(
			  async function(){
				if(++this.relcnt>=3){
					this.relcnt=0;
					for(let i=this.notetab.length-1;i>=0;--i){
					  var nt=this.notetab[i];
					  if(this.actx.currentTime>nt.e){
							if("GM" == this.standMidi) {
								this._pruneNote(nt);
							}
							this.notetab.splice(i,1);
					  }
					}
					/*@@gui*/
					/*@@guiEND*/
				}
				if(this.playing && this.song.ev.length>0){
					let e=this.song.ev[this.playIndex];
					while(this.actx.currentTime+this.preroll>this.playTime){
					  if(e.m[0]==0xff51){
							this.song.tempo=e.m[1];
							this.tick2Time=4*60/this.song.tempo/this.song.timebase;
							if(this.tempoBPM){
								this.tempoBPM.value=this.song.tempo;
								this.tempoBPM.style.background="#C3C3C3";
								let pauseBPM = await setTimeout(() => {
									this.tempoBPM.style.background="white";
									clearTimeout(pauseBPM);
								}, 250);
							}else{
								this.tempoBPM = document.getElementById("tempoBPM");
							}
					  }else{
							let ch = e.m[0]&0xf;
							if(0 == this.channels.length){
								this.send(e.m,this.playTime);
							}else{
								if(this.channels.includes(ch)){
								  this.send(e.m,this.playTime);
								}
							}
					  }
					  ++this.playIndex;
					  if(this.playIndex>=this.song.ev.length){
							if(this.loop){

								this.posX = 0;

								document.getElementById("subwin_part2").scrollLeft = 0;
								document.getElementById("sequencer_subfooter2").scrollLeft = 0;

								document.getElementById("ptrTime").style.left = "0px";
								document.getElementById("ptrTimeStave").style.left = "0px";

								e=this.song.ev[this.playIndex=0];
								this.playTick=e.t;
							}else{
								this.playTick=this.maxTick;
								this.playing=0;

								//The End play
								let svgStave = document.getElementById("stave").querySelector("svg");
								if(svgStave){
									let posX = parseInt(svgStave.getAttribute('width'))-10;
									sequencer_subfooter2.scrollLeft = posX;
									this.ptrTimeStave.style.left = posX + "px";
								}
								//Scale sequencer: on/off
								SequencerScale();
								break;
							}
						}else{
							e=this.song.ev[this.playIndex];
							this.playTime+=(e.t-this.playTick)*this.tick2Time;
							this.playTick=e.t;

							//Current position of the sequencer ptrTime
							if(0 == this.playTick){
								this.posX = 0;
							}
							if(false == this.record) {
								if(this.ptrTime){
									let box = this.ptrTime.getBoundingClientRect();
									if(1140 < box.left) subwin_part2.scrollLeft += 680;
									this.ptrTime.style.left=(Math.trunc(this.playTick/12)-2)*this.scale +"px";
								}else{
									this.ptrTime = document.getElementById("ptrTime");
								}
							}
							//Current position of the sequencer ptrTimeStave
							if(this.arrMeasures && this.arrMeasuresStave){
								let idxMeasure = this.arrMeasures.findIndex(item => this.playTick < item.tick);
								if(-1 !== idxMeasure && this.arrMeasuresStave){
									let measure = this.arrMeasures[idxMeasure].measure;
									let idxMeasureStave = this.arrMeasuresStave.findIndex(item => item.measure == measure);
									let posX = 0;

									if(-1 !== idxMeasureStave){
										this.idxMeasureStaveLast = idxMeasureStave;
										posX = this.arrMeasuresStave[idxMeasureStave].posX * .6;
										if(760 < Math.abs(posX - this.posX)){  //760 or ("sequencer_subfooter2").width
											this.posX += 680;
											sequencer_subfooter2.scrollLeft += 680;
										}
										this.ptrTimeStave.style.left = posX + "px";
									}else{
										if(0 !== this.idxMeasureStaveLast){
											if(this.arrMeasuresStave[this.idxMeasureStaveLast+1]){
												posX = this.arrMeasuresStave[this.idxMeasureStaveLast+1].posX * .6;
											}else{
												//The End play
												let svgStave = document.getElementById("stave").querySelector("svg");
												if(svgStave){
													posX = parseInt(svgStave.getAttribute('width'))-60;
													sequencer_subfooter2.scrollLeft = posX;
												}
											}
										}else{
											posX = 50;
										}
										this.ptrTimeStave.style.left = posX + "px";
									}
								}
							}
					  }
					}
				}
			}.bind(this),30);
			if(this.debug)
			  console.log("internalcontext:"+this.internalcontext)
			if(this.internalcontext){
			  window.AudioContext = window.AudioContext || window.webkitAudioContext;
			  this.setAudioContext(new AudioContext());
			}
			this.isReady=1;
	  },
		/**
		* Sets the master output gain value.
		* @since 1.0.0
		* @param {number} [v] Gain level from 0.0 to 1.0.
		* @return {void}
		*/
	  setMasterVol:(v)=>{
			if(v!=undefined)
			  this.masterVol=v;
			if(this.out)
			  this.out.gain.value=this.masterVol;
	  },
		/**
		* Sets the wet reverb send gain level.
		* @since 1.0.0
		* @param {number} [v] Reverb send level from 0.0 to 1.0.
		* @return {void}
		*/
	  setReverbLev:(v)=>{
			if(v!=undefined)
			  this.reverbLev=v;
			var r=parseFloat(this.reverbLev);
			if(this.rev&&!isNaN(r))
			  this.rev.gain.value=r;
	  },
		/**
		 * Updates the active MIDI channel filter list for playback.
		 *
		 * @since 1.0.0
		 *
		 * @param {Array<number>} [v] Array of active MIDI channel indices (0-15).
		 * @return {void}
		 */
	  setChannelsPlay:(v)=>{
			if(v!=undefined)
				this.channels = v;
	  },
	  /**
		 * Selects a specific MIDI channel for live keyboard display and clears currently highlighted notes.
		 *
		 * @since 1.0.0
		 *
		 * @param {number|string} channelSel MIDI channel index (0-15) or empty string to deselect.
		 * @return {void}
		 */
	  setChannelSel(channelSel){
	  	this.channelSel = channelSel;
  		for(let i=0; i<this.notesOn.length; i++){
  			kbd.setNote(0, this.notesOn[i]);
  		}
  		this.notesOn = [];
	  },
		/**
		* Sets the input gain feeding the oscilloscope AnalyserNode.
		* @since 1.0.0
		* @param {number} [v] Analyser input gain multiplier.
		* @return {void}
		*/
	  setAnalysVol:(v)=>{
			if(v!=undefined)
			  this.analysVol=v;
			if(this.analysGain)
			  this.analysGain.gain.value=this.analysVol;
	  },
		/**
		* Updates the DynamicsCompressorNode threshold parameter in decibels.
		* @since 1.0.0
		* @param {number} [v] Threshold value in dB (e.g., -14).
		* @return {void}
		*/
	  setCompThreshold:(v)=>{
			if(v!=undefined)
			  this.compThreshold = v;
			if(this.comp)
			  this.comp.threshold.setValueAtTime(this.compThreshold, this.audioContext.currentTime);
	  },
		/**
		* Updates the DynamicsCompressorNode knee parameter in decibels.
		* @since 1.0.0
		* @param {number} [v] Knee value in dB (e.g., 12).
		* @return {void}
		*/
	  setCompKnee:(v)=>{
			if(v!=undefined)
			  this.compKnee = v;
			if(this.comp)
			  this.comp.knee.setValueAtTime(this.compKnee, this.audioContext.currentTime);
	  },
		/**
		* Updates the DynamicsCompressorNode compression ratio parameter.
		* @since 1.0.0
		* @param {number} [v] Compression ratio (e.g., 3).
		* @return {void}
		*/
	  setCompRatio:(v)=>{
			if(v!=undefined)
			  this.compRatio = v;
			if(this.comp)
			  this.comp.ratio.setValueAtTime(this.compRatio, this.audioContext.currentTime);
	  },
		/**
		* Updates the DynamicsCompressorNode attack time in seconds.
		* @since 1.0.0
		* @param {number} [v] Attack time in seconds (e.g., 0.03).
		* @return {void}
		*/
	  setCompAttack:(v)=>{
			if(v!=undefined)
			  this.compAttack = v;
			if(this.comp)
			  this.comp.attack.setValueAtTime(this.compAttack, this.audioContext.currentTime);
	  },
		/**
		* Updates the DynamicsCompressorNode release time in seconds.
		* @since 1.0.0
		* @param {number} [v] Release time in seconds (e.g., 0.15).
		* @return {void}
		*/
	  setCompRelease:(v)=>{
			if(v!=undefined)
			  this.compRelease = v;
			if(this.comp)
			  this.comp.release.setValueAtTime(this.compRelease, this.audioContext.currentTime);
	  },
		/**
		* Sets the synthetic reverb impulse response duration and regenerates the buffer.
		* @since 1.0.0
		* @param {number} [v] Duration in seconds.
		* @return {void}
		*/
	  setConvDuration:(v)=>{
		  if(v!=undefined) this.convDuration=v;
		  this._updateConvolverBuffer(this);
		},
		/**
		* Sets the synthetic reverb exponential decay factor and regenerates the buffer.
		* @since 1.0.0
		* @param {number} [v] Decay rate factor.
		* @return {void}
		*/
		setConvDecay:(v)=>{
		  if(v!=undefined) this.convDecay=v;
		  this._updateConvolverBuffer(this);
		},
		/**
		 * Sets whether MIDI song playback loops continuously upon reaching the end.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} f Loop enable flag (1 to loop, 0 to stop at end).
		 * @return {void}
		 */
		setLoop:(f)=>{
			this.loop=f;
	  },
		/**
		 * Configures the maximum polyphony voice limit for the synthesizer.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} v Maximum number of simultaneous active voices.
		 * @return {void}
		 */
	  setVoices:(v)=>{
			this.voices=v;
		},
		/**
		 * Sets the MIDI recording mode state flag.
		 *
		 * @since 1.0.0
		 *
		 * @param {boolean} v Recording state flag.
		 * @return {void}
		 */
		setRecord:(v)=>{
			this.record=v;
		},
		/**
		* Retrieves the current playback state and tick counters.
		* @since 1.0.0
		* @return {Object} Status object {play: number, maxTick: number, curTick: number}.
		*/
		getPlayStatus:()=>{
			return {play:this.playing, maxTick:this.maxTick, curTick:this.playTick};
		},
		/**
		 * Seeks playback to a specific MIDI tick position, replaying prior controller and
		 * program change events to preserve accurate instrument state.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} tick Target MIDI tick position.
		 * @return {void}
		 */
		locateMIDI:(tick)=>{
			let i,p=this.playing;
			this.stopMIDI();
			for(i=0;i<this.song.ev.length && tick>this.song.ev[i].t;++i){
			  var m=this.song.ev[i];
			  var ch=m.m[0]&0xf;
			  switch(m.m[0]&0xf0){
				  case 0xb0:
					switch(m.m[1]){
						case 1:  this.setModulation(ch,m.m[2]); break;
						case 7:  this.setChVol(ch,m.m[2]); break;
						case 10: this.setPan(ch,m.m[2]); break;
						case 11: this.setExpression(ch,m.m[2]); break;
						case 64: this.setSustain(ch,m.m[2]); break;
						case 66: this.setSostenuto(ch,m.m[2]); break;
						case 67: this.setSoftPedal(ch,m.m[2]); break;
					}
					break;
				  case 0xc0: this.pg[m.m[0]&0x0f]=m.m[1]; break;
			  }
			  if(m.m[0]==0xff51)
				this.song.tempo=m.m[1];
			}
			if(!this.song.ev[i]){
			  this.playIndex=0;
			  this.playTick=this.maxTick;
			}
			else{
			  this.playIndex=i;
			  this.playTick=this.song.ev[i].t;
			}
			if(p)
			  this.playMIDI();
		},
		/**
		* Retrieves the General MIDI instrument or drum name by mode and index.
		* @since 1.0.0
		* @param {number} m Mode (0 for melodic, 1 for percussion).
		* @param {number} n Program index (0–127) or drum index (0–46).
		* @return {string|undefined} Instrument name or undefined if out of range.
		*/
		getProgNameGM:(m,n)=>{
			if(m==0){
				if(!this.program[n]) return undefined;
				return this.program[n].name;
			}else{
				if(!this.drummap[n]) return undefined;
				return this.drummap[n].name;
			}
	  },
		/**
		 * Triggers loading of the MIDI file specified by the element's `src` property.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  loadMIDIfromSrc:()=>{
			this.loadMIDIUrl(this.src);
	  },
		/**
		 * Fetches a remote MIDI file via XMLHttpRequest as an ArrayBuffer, parses it,
		 * and initializes the sequencer UI.
		 *
		 * @since 1.0.0
		 *
		 * @param {string} url URL of the MIDI file to load.
		 * @return {void}
		 */
	  loadMIDIUrl:(url)=>{
			if(!url)return;
			var xhr=new XMLHttpRequest();
			xhr.open("GET",url,true);
			xhr.responseType="arraybuffer";
			xhr.loadMIDI=this.loadMIDI.bind(this);
			xhr.onload= async function(e){
			  if(this.status==200){
					await this.loadMIDI(this.response);
					await Sequencer();
			  }
			};
			xhr.send();
		},
		/**
		 * Sets the active MIDI standard mode (GM, GS, or XG) and resets SoundFont note and preset caches.
		 *
		 * @since 1.0.0
		 *
		 * @param {string} standMidi MIDI standard identifier ("GM", "GS", or "XG").
		 * @return {void}
		 */
		setStandMidi:(standMidi)=>{
			this.standMidi = standMidi;
			this.notesSF = [];
			this.programSFname = [];
			this.programSFnote = [];
		},
		/**
		 * Retrieves the SoundFont preset name for a given bank and preset number.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} BankNumber   MIDI bank number.
		 * @param {number} PresetNumber MIDI preset/program number.
		 * @return {string|undefined} Preset name if found, otherwise undefined.
		 */
		getProgNameSF:(BankNumber, PresetNumber)=>{
			let presetName;
			if(this.programSFname[BankNumber]){
				let idxPreset = this.programSFname[BankNumber].findIndex(item => item.idx == PresetNumber);
				if(-1 !== idxPreset) presetName = this.programSFname[BankNumber][idxPreset].namePreset;
					return presetName;
			}else{
				return undefined;
			}
		},
		/**
		 * Stores the SoundFont preset name lookup table indexed by bank number.
		 *
		 * @since 1.0.0
		 *
		 * @param {Array<Array<Object>>} progSFnames Nested array of SoundFont preset metadata objects.
		 * @return {void}
		 */
		setProgNameSF:(progSFnames)=>{
			this.programSFname = progSFnames;
		},
		/**
		 * Retrieves active SoundFont sample zones for a specific bank, preset, and MIDI note number.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} BankNumber   MIDI bank number.
		 * @param {number} PresetNumber MIDI preset/program number.
		 * @param {number} numNote      MIDI note number (0-127).
		 * @return {Object|undefined} Object containing active zones or undefined if not mapped.
		 */
		getProgNoteSF:(BankNumber, PresetNumber, numNote)=>{
			if(this.programSFnote[BankNumber]){
				if(this.programSFnote[BankNumber][PresetNumber]){
					if(this.programSFnote[BankNumber][PresetNumber][numNote]){
						return this.programSFnote[BankNumber][PresetNumber][numNote];
					}
				}
			}
			return undefined;
		},
		/**
		 * Caches active SoundFont sample zones for a specific bank, preset, and MIDI note number.
		 *
		 * @since 1.0.0
		 *
		 * @param {number}        BankNumber   MIDI bank number.
		 * @param {number}        PresetNumber MIDI preset/program number.
		 * @param {number}        numNote      MIDI note number (0-127).
		 * @param {Array<Object>} activeZones  Array of SoundFont instrument/preset zone definitions.
		 * @return {void}
		 */
		setProgNoteSF:(BankNumber, PresetNumber, numNote, activeZones)=>{
			if(undefined == this.programSFnote[BankNumber])
				this.programSFnote[BankNumber] = [];
			if(undefined == this.programSFnote[BankNumber][PresetNumber])
				this.programSFnote[BankNumber][PresetNumber] = [];

			this.programSFnote[BankNumber][PresetNumber][numNote] = {zones: activeZones};
		},
		/**
		 * Resets all 16 MIDI channels to default programs, volume, pan, pitch bend,
		 * tuning, and silences all active notes.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
	  reset:()=>{
			for(let i=0;i<16;++i){
			  this.setProgram(i,0);
			  this.setBendRange(i,0x100);
			  this.setModulation(i,0);
			  this.setChVol(i,100);
			  this.setPan(i,64);
			  this.resetAllControllers(i);
			  this.allSoundOff(i, this.actx);
			  this.rhythm[i]=0;
			  this.tuningC[i]=0;
			  this.tuningF[i]=0;
			}
			this.masterTuningC=0;
			this.masterTuningF=0;
			this.rhythm[9]=1;
		},
		/**
		* Halts MIDI playback, silences all sounding voices, resets track speaker icons,
		* and clears active virtual keyboard highlights.
		* @since 1.0.0
		* @return {void}
		*/
	  stopMIDI:()=>{
			this.playing=0;
			for(var i=0;i<16;++i)this.allSoundOff(i,this.actx);
			if(this.arrTrkCh){
				let speaker;
				let speakerOn;
				let speakerOff;
				this.arrTrkCh.forEach(function(item, index){
					speaker   = document.getElementById("speaker_"+item);
					speakerOn = document.getElementById("speakerOn_"+item);
					speakerOff = document.getElementById("speakerOff_"+item);
					if("none" == speakerOff.style.display){
						speakerOn.style.display = "none";
						speaker.style.display = "block";
					}
				});
			}
			for(let i=0; i<this.notesOn.length; i++){
				kbd.setNote(0, this.notesOn[i]);
			}
  		this.notesOn = [];
  		this.notetab = [];
	  },
		/**
		* Starts or resumes MIDI playback from the current tick position, unlocking the
		* Web Audio API output if necessary.
		* @since 1.0.0
		* @return {void}
		*/
		playMIDI:()=>{
			if(!this.song)return;
			const dummy=this.actx.createOscillator();
			dummy.connect(this.actx.destination);
			dummy.frequency.value=0;
			dummy.start(0);
			dummy.stop(this.actx.currentTime+0.001);
			if(this.playTick>=this.maxTick){
				this.playTick=0,this.playIndex=0;
				this.posX = 0;

				document.getElementById("subwin_part2").scrollLeft = 0;
				document.getElementById("sequencer_subfooter2").scrollLeft = 0;

				document.getElementById("ptrTime").style.left = "0px";
				document.getElementById("ptrTimeStave").style.left = "0px";
			}
			this.playTime=this.actx.currentTime+.1;
			if(!this.song.tempo)this.song.tempo=this.getTempoBPM();
			this.tick2Time=4*60/this.song.tempo/this.song.timebase;
			this.playing=1;
		},
		/**
		 * Parses a Standard MIDI File (SMF Format 0, 1, or 2) binary buffer into timed
		 * playback events, tempo maps, time signatures, and free channel lists.
		 *
		 * @since 1.0.0
		 *
		 * @param {ArrayBuffer} data Raw binary MIDI file data.
		 * @return {void}
		 */
		loadMIDI:(data)=>{
			var timeSignature = [];
			var channels = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15];

			/**
			 * Reads an unsigned 16-bit big-endian integer from a byte array.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s Byte array buffer.
			 * @param {number}     i Starting byte offset.
			 * @return {number} Parsed 16-bit unsigned integer.
			 */
			function Get2(s, i) { return (s[i]<<8) + s[i+1]; }

			/**
			 * Reads an unsigned 24-bit big-endian integer from a byte array.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s Byte array buffer.
			 * @param {number}     i Starting byte offset.
			 * @return {number} Parsed 24-bit unsigned integer.
			 */
			function Get3(s, i) { return (s[i]<<16) + (s[i+1]<<8) + s[i+2]; }

			/**
			 * Reads an unsigned 32-bit big-endian integer from a byte array.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s Byte array buffer.
			 * @param {number}     i Starting byte offset.
			 * @return {number} Parsed 32-bit unsigned integer.
			 */
			function Get4(s, i) { return (s[i]<<24) + (s[i+1]<<16) + (s[i+2]<<8) + s[i+3]; }

			/**
			 * Decodes an ASCII string of a specified length from a byte array.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s   Byte array buffer.
			 * @param {number}     i   Starting byte offset.
			 * @param {number}     len Number of bytes to read.
			 * @return {string} Decoded string.
			 */
			function GetStr(s, i, len) {
			  return String.fromCharCode.apply(null,s.slice(i,i+len));
			}

			/**
			 * Extracts a slice of bytes from a Uint8Array as a standard JavaScript Array.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s   Byte array buffer.
			 * @param {number}     i   Starting byte offset.
			 * @param {number}     len Number of bytes to extract.
			 * @return {Array<number>} Extracted byte values.
			 */
			function GetParams(s, i, len) {
			  return Array.from(s.slice(i,i+len));
			}

			/**
			 * Parses a Standard MIDI File variable-length quantity (VLQ) delta-time value.
			 *
			 * @since 1.0.0
			 *
			 * @param {Uint8Array} s Byte array buffer.
			 * @param {number}     i Starting byte offset.
			 * @return {number} Decoded variable-length integer value.
			 */
			function Delta(s, i) {
			  var v, d;
			  v = 0;
			  datalen = 1;

			  // We add a check to ensure that the byte s[i] actually exists.
			  while(s[i] !== undefined && ((d = s[i]) & 0x80)) {
			    v = (v<<7) + (d&0x7f);
			    ++datalen;
			    ++i;
			  }

			  // If we have gone beyond the bounds of the array, d will be undefined.
			  // In this case, we return 0 (or alternatively, you could return null/NaN to explicitly signal a stop).
			  d = s[i];
			  if (d === undefined) {
			    return 0;
			  }

			  return (v<<7)+d;
			}

			/**
			 * Parses a single MIDI track event (channel message, SysEx, or Meta event) and appends it to the song structure.
			 *
			 * @since 1.0.0
			 *
			 * @param {Object}        song          Target song object storing parsed events and metadata.
			 * @param {number}        tick          Current cumulative MIDI tick timestamp.
			 * @param {Uint8Array}    s             Track byte array buffer.
			 * @param {number}        i             Current byte offset within the track buffer.
			 * @param {number}        numtrk        Current track index.
			 * @param {Array<Object>} timeSignature Array collecting tempo and time signature meta events.
			 * @param {Array<number>} channels      Array of unassigned MIDI channel indices.
			 * @return {number} Returns 1 if End-of-Track (0x2F) meta event is encountered, otherwise 0.
			 */
			function Msg(song,tick,s,i,numtrk,timeSignature,channels){
			  var v=s[i];
			  datalen=1;
			  if((v&0x80)==0)
				v=runst,datalen=0;
			  runst=v;
			  switch(v&0xf0){
				  case 0xc0: case 0xd0:
					let ch = v&0xf0>>4;
					let idx = channels.indexOf(ch);
					if(-1 !== idx) channels.splice(idx, 1);
					song.ev.push({t:tick,m:[v,s[i+datalen]]});
					datalen+=1;
					break;
				  case 0xf0:
					switch(v) {
						case 0xf0:
						case 0xf7:
							var len=Delta(s,i+1);
							datastart=1+datalen;
							var exd=Array.from(s.slice(i+datastart,i+datastart+len));
							exd.unshift(0xf0);
							song.ev.push({t:tick,m:exd});
							/*
								var sysex=[];
								for(var jj=0;jj<len;++jj)
								  sysex.push(s[i+datastart+jj].toString(16));
								if(this.debug)
								  console.log(sysex);
							*/
							datalen+=len+1;
							break;
						  case 0xff:
								var len = Delta(s, i + 2);
								datastart = 2+datalen;
								datalen = len+datalen+2;
								switch(s[i+1]) {
									case 0x01:
									  song.metatext+=GetStr(s, i + datastart, datalen - 3);
									  break;
									case 0x02:
									  song.copyright+=GetStr(s, i + datastart, datalen - 3);
									  break;
									case 0x03:

									  break;
									case 0x2f:
									  return 1;
									case 0x51:
									  var val = Math.floor(60000000 / Get3(s, i + 3));
									  song.ev.push({t:tick, m:[0xff51, val]});
									  if(undefined == song.tempoBPM) song.tempoBPM = val;
									  timeSignature.push({type:0xff ,subtype:0x51 ,tick:tick, tempoBPM:val});
									  break;
									case 0x58:
									  timeSignature.push({type:0xff ,subtype:0x58 ,tick:tick, timeSignature: GetParams(s, i + datastart, datalen-3)});
									  break;
								}
							break;
				}
				break;
				  default:
					song.ev.push({t:tick,m:[v,s[i+datalen],s[i+datalen+1]]});
					datalen+=2;
			  }
			  return 0;
			}
			this.stopMIDI();
			var s=new Uint8Array(data);
			var datalen = 0, datastart = 0, runst = 0x90;
			var idx = 0;
			var hd = s.slice(0,  4);
			if(hd.toString()!="77,84,104,100")  //MThd
			  return;
			var len = Get4(s, 4);
			var tp = Get2(s, 8);
			var numtrk = Get2(s, 10);

			this.dataBuffer = data;
			this.typeMidi = tp;
			this.ppqn = Get2(s, 12);

			this.record = false;

			this.maxTick=0;
			var tb = Get2(s, 12)*4;
			idx = (len + 8);
			this.song={copyright:"",metatext:"",text:"",tempo:"",timebase:tb,ev:[]};

			for (let tr = 0; tr < numtrk; ++tr) {
			    hd = s.slice(idx, idx + 4);
			    len = Get4(s, idx + 4); // len содержит точную длину дорожки в байтах

			    if (hd.toString() == "77,84,114,107") { // MTrk
			        this.notetab.length = 0;
			        var tick = 0;
			        var j = 0;

			        for (;;) {
			            // PROTECTION 1: If j has reached or exceeded the track length (len), exit
			            // We also check the physical boundaries of array s, in case the file is corrupted.
			            if (j >= len || (idx + 8 + j) >= s.length) {
			                break;
			            }

			            tick += Delta(s, idx + 8 + j);

			            // Checking for NaN
			            if (Number.isNaN(datalen) || Number.isNaN(j) || Number.isNaN(tick)) {
			                console.log("Найдено NaN!", { datalen, j, tick });
			                break;
			            }

			            j += datalen;

			            // PROTECTION 2: Re-check before calling Msg
			            if (j >= len || (idx + 8 + j) >= s.length) {
			                break;
			            }

			            var e = Msg(this.song, tick, s, idx + 8 + j, tr, timeSignature, channels);
			            j += datalen;

			            // Exit at the end-of-track marker (if present)
			            if (e) break;
			        }

			        if (tick > this.maxTick) this.maxTick = tick;
			    }
			    idx += (len + 8); // Skip to the next track
			}

			//swap array elements
			for(let i=0; i<timeSignature.length; i++){
				if(timeSignature[i+1] &&
				timeSignature[i].tick == timeSignature[i+1].tick &&
				81 == timeSignature[i].subtype &&
				88 == timeSignature[i+1].subtype){
					[timeSignature[i], timeSignature[i+1]]  = [timeSignature[i+1], timeSignature[i]];
				}
			}
			//delete dublicate record
			for(let i=0; i<timeSignature.length; i++){
				if(timeSignature[i+1] &&
					timeSignature[i].tick == timeSignature[i+1].tick &&
					timeSignature[i].subtype == timeSignature[i+1].subtype){
					timeSignature.splice(i, 1);
					break;
				}
			}
			this.timeSignature = timeSignature;
			this.channelsFree  = channels;

			this.song.ev.sort(function(x,y){return x.t-y.t});
			this.reset();
			this.locateMIDI(0);
	  },
		/**
		 * Returns the list of unused MIDI channels (0-15) available in the loaded MIDI file.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<number>} Sorted array of free MIDI channel indices.
		 */
	  getChannelsFree(){
			return this.channelsFree;
	  },
		/**
		 * Updates the list of free MIDI channels when a track is reassigned from an old channel to a new channel.
		 *
		 * @since 1.0.0
		 *
		 * @param {number|string} chOld Previous 1-based channel number (or empty string if unassigned).
		 * @param {number|string} chNew New 1-based channel number being assigned.
		 * @return {void}
		 */
	  updateChannelsFree(chOld, chNew){
			let index;
			this.channelsFree.forEach(function(item, idx){
		  	if(item == parseInt(chNew-1)) index = idx;
			});
			if(undefined !== index) {
				if("" == chOld){
					this.channelsFree.splice(index,1);
				}else{
					this.channelsFree[index] = parseInt(chOld)-1;
				}
			}
			this.channelsFree.sort(function (a, b){
			  return a - b;
			});
	  },
		/**
		 * Returns the raw ArrayBuffer of the currently loaded MIDI file.
		 *
		 * @since 1.0.0
		 *
		 * @return {ArrayBuffer} Raw binary MIDI file data.
		 */
	  getMidiSrc(){
			return this.dataBuffer;
	  },
		/**
		 * Returns the concatenated text meta events (0x01) extracted from the loaded MIDI file.
		 *
		 * @since 1.0.0
		 *
		 * @return {string} MIDI meta text string.
		 */
	  getMetaText(){
	  	return this.song.metatext;
	  },
		/**
		 * Returns the copyright notice meta event text (0x02) extracted from the loaded MIDI file.
		 *
		 * @since 1.0.0
		 *
		 * @return {string} MIDI copyright string.
		 */
	  getCopyright(){
			return this.song.copyright;
	  },
		/**
		 * Returns the initial tempo in beats per minute (BPM) of the loaded MIDI song, defaulting to 120 BPM.
		 *
		 * @since 1.0.0
		 *
		 * @return {number} Tempo in BPM.
		 */
	  getTempoBPM(){
			if(undefined !== this.song.tempoBPM){
				return this.song.tempoBPM;
			}else{
				return 120;
			}
	  },
		/**
		 * Returns the Standard MIDI File format type (0, 1, or 2) of the loaded song.
		 *
		 * @since 1.0.0
		 *
		 * @return {number} SMF format type.
		 */
	  getTypeMidi(){
			return this.typeMidi;
	  },
		/**
		 * Returns the pulses per quarter note (PPQN) timebase resolution of the loaded MIDI file.
		 *
		 * @since 1.0.0
		 *
		 * @return {number} PPQN resolution value.
		 */
	  getPPQN(){
			return this.ppqn;
	  },
		/**
		 * Returns the parsed time signature and tempo map events, or a default 4/4 at 120 BPM map if none exist.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Array of time signature and tempo meta event descriptors.
		 */
	  getTimeSignature(){
			if(0 !== this.timeSignature.length){
				return this.timeSignature;
			}else{
				let timeSignatureDefault = [];
				timeSignatureDefault.push({type: 255, subtype: 88, tick: 0, timeSignature: [4, 2, 24, 8]});
				timeSignatureDefault.push({type: 255, subtype: 81, tick: 0, tempoBPM: 120});
				return timeSignatureDefault;
			}
	  },
		/**
		 * Retrieves the active tempo in BPM at a specified musical measure number.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} numMeasure Target measure number.
		 * @return {number|undefined} Active tempo in BPM for the specified measure.
		 */
	  getCurrBPM(numMeasure){
			let tickOfmeasure;
			for (let i = 0; i < this.timeSignature.length; i++){
			  if(88 == this.timeSignature[i].subtype && numMeasure == this.timeSignature[i].measure){
				tickOfmeasure = this.timeSignature[i].tick;
				break;
			  }
			}
			let currBPM;
			for (let i = 0; i < this.timeSignature.length; i++){
			  if(81 == this.timeSignature[i].subtype) currBPM = this.timeSignature[i].tempoBPM;
			  if(currBPM && tickOfmeasure <= this.timeSignature[i].tick){
				break;
			  }
			}
			return currBPM;
	  },
		/**
		 * Sets the measure-to-tick mapping array used to synchronize the sequencer timeline cursor.
		 *
		 * @since 1.0.0
		 *
		 * @param {Array<Object>} arrMeasures Array of measure objects containing measure numbers and tick offsets.
		 * @return {void}
		 */
	  setScaleMeasures(arrMeasures){
	  	this.arrMeasures = arrMeasures;
	  },
		/**
		 * Sets the stave measure horizontal coordinate mapping array and initializes stave cursor tracking.
		 *
		 * @since 1.0.0
		 *
		 * @param {Array<Object>} arrMeasuresStave Array of stave measure objects with horizontal X positions.
		 * @return {void}
		 */
	  setStaveMeasures(arrMeasuresStave){
	  	this.arrMeasuresStave = arrMeasuresStave;
			this.ptrTimeStave = document.getElementById("ptrTimeStave");
			this.idxMeasureStaveLast = 0;
			this.posX = 0;
	  },
		/**
		 * Sets the mapping array linking MIDI channels to sequencer UI track identifiers.
		 *
		 * @since 1.0.0
		 *
		 * @param {Array<string>} arrTrkCh Array indexed by MIDI channel containing track DOM element suffixes.
		 * @return {void}
		 */
	  setTrkCh(arrTrkCh){
			this.arrTrkCh = arrTrkCh;
	  },
		/**
		 * Sets the horizontal zoom scale multiplier for the sequencer timeline playhead.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} scale Horizontal pixel scaling factor.
		 * @return {void}
		 */
	  setScale(scale){
			this.scale = scale;
	  },
		/**
		* Switches between lightweight (0) and high-quality FM/multi-oscillator (1) GM timbre sets.
		* @since 1.0.0
		* @param {number} [q] Quality level (0 or 1).
		* @return {void}
		*/
	  setQuality:(q)=>{
			if(q!=undefined)
			  this.quality=q;
			for(let i=0;i<128;++i){
			  this.setTimbre(0,i,this.program0[i]);
			}
			for(let i=0;i<this.drummap0.length;++i){
			  this.setTimbre(1,i+35,this.drummap0[i]);
			}
			if(1 == this.quality){
			  for(let i=0;i<this.program1.length;++i){
			  	this.setTimbre(0,i,this.program1[i]);
			  }
			  for(let i=0;i<this.drummap.length;++i){
					if(this.drummap1[i]){
						this.setTimbre(1,i+35,this.drummap1[i]);
					}
			  }
			}
	  },
		/**
		* Assigns operator synthesis parameters to a GM melodic program or percussion note,
		* filling in missing properties with default envelope and oscillator values.
		* @since 1.0.0
		* @param {number}        m Mode flag: 0 for melodic program, 1 for percussion drum map.
		* @param {number}        n Program number (0–127) or percussion MIDI note (35–81).
		* @param {Array} p Array of operator parameter definitions.
		* @return {void}
		*/
	  setTimbre:(m,n,p)=>{
			const defp={g:0,w:"sine",t:1,f:0,v:0.5,a:0,h:0.01,d:0.01,s:0,r:0.05,p:1,q:1,k:0};

			/**
			 * Fills undefined operator parameters with default envelope, oscillator, and modulation values.
			 *
			 * @since 1.0.0
			 *
			 * @param {Array<Object>} p Array of operator timbre parameter objects.
			 * @return {Array<Object>} Normalized array of operator definitions with all default fields populated.
			 */
			function filldef(p){
			  for(n=0;n<p.length;++n){
					for(let k in defp){
						if(!p[n].hasOwnProperty(k) || typeof(p[n][k])=="undefined"){
						  p[n][k]=defp[k];
						}
					}
			  }
			  return p;
			}
			if(m && n>=35 && n<=81)
			  this.drummap[n-35].p=filldef(p);
			if(m==0 && n>=0 && n<=127)
			  this.program[n].p=filldef(p);
	  },
		/**
		* Procedurally generates a stereo white-noise impulse response buffer with
		* exponential decay and assigns it to the ConvolverNode.
		* @since 1.0.0
		* @param {Object} [self=this] Synthesizer core instance reference.
		* @return {void}
		*/
	  _updateConvolverBuffer:(self)=>{
		  // If `self` isn't passed (just in case), we’ll fall back to the current context.
		  if (!self) self = this;

		  // If the audio context has not yet started, we do nothing.
		  if (!self.conv || !self.actx) return;

		  // If the duration is set to 0, we return the default buffer.
		  if (self.convDuration == 0) {
		    self.conv.buffer = self.convBuf;
		    return;
		  }

		  // Calculating duration and creating a buffer in the Web Audio API
		  let length = self.actx.sampleRate * self.convDuration;
		  let impulse = self.actx.createBuffer(2, length, self.actx.sampleRate);

		  let iL = impulse.getChannelData(0);
		  let iR = impulse.getChannelData(1);

		  // Filling with independent random noise for the left and right channels + exponential decay
		  for (let i = 0; i < length; i++) {
		    let t = i / self.actx.sampleRate; 					// Current time in seconds
		    let decay = Math.exp(-t * self.convDecay); 	// Natural exponential decay

		    // Separate noise for the left and right channels provides a rich and wide stereo sound.
		    iL[i] = (Math.random() * 2 - 1) * decay;
		    iR[i] = (Math.random() * 2 - 1) * decay;
		  }

		  // Updating the buffer within the Convolver audio node itself
		  self.conv.buffer = impulse;
		},
		/**
		* Immediately stops all oscillators and disconnects modulation nodes for an expired voice.
		* @since 1.0.0
		* @param {Object} nt Active note voice entry from notetab.
		* @return {void}
		*/
	  _pruneNote:(nt)=>{
			for(let k=nt.o.length-1;k>=0;--k){
			  if(nt.o[k].frequency){
					nt.o[k].frequency.cancelScheduledValues(0);
			  }else{
					nt.o[k].playbackRate.cancelScheduledValues(0);
			  }
			  nt.g[k].gain.cancelScheduledValues(0);

			  nt.o[k].stop();
			  if(nt.o[k].detune) {
					try {
						this.chmod[nt.ch].disconnect(nt.o[k].detune);
					} catch (e) {}
			  }
			  nt.g[k].gain.value = 0;
			}
	  },
		/**
		* Enforces the maximum polyphony limit (this.voices) by pruning finished or oldest voices.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} n  MIDI note number (0–127).
		* @return {void}
		*/
	  _limitVoices:(ch,n)=>{
			this.notetab.sort(function(n1,n2){
			  if(n1.f!=n2.f) return n1.f-n2.f;
			  if(n1.e!=n2.e) return n2.e-n1.e;
			  return n2.t-n1.t;
			});
			for(let i=this.notetab.length-1;i>=0;--i){
			  var nt=this.notetab[i];
			  if(this.actx.currentTime>nt.e || i>=(this.voices-1)){
					if("GM" == this.standMidi){
						this._pruneNote(nt);
					}
					this.notetab.splice(i,1);
			  }
			}
	  },
		/**
		* Instantiates and connects Web Audio API OscillatorNode, BufferSource, and GainNode
		* chains to synthesize a GM note with AHDSR envelopes and FM routing, while recording
		* node topology for the audio graph diagram.
		* @since 1.0.0
		* @param {number}        ch MIDI channel (0–15).
		* @param {number}        n  MIDI note number (0–127).
		* @param {number}        v  Note velocity (1–127).
		* @param {number}        t  Scheduled AudioContext start time in seconds.
		* @param {Array} p  Array of operator timbre definitions.
		* @return {void}
		*/
	  _noteGM:(ch,n,v,t,p)=>{
			this.audioNodes=[];
			this.audioNodesPrm=[];
			this.audioNodesProg=[];

			let out,sc,pn;
			const o=[],g=[],vp=[],fp=[],r=[];
			const f=440*Math.pow(2,(n-69 + this.masterTuningC + this.tuningC[ch] + (this.masterTuningF + this.tuningF[ch]/8192 + this.scaleTuning[ch][n%12]))/12);
			this._limitVoices(ch,n);
			for(let i=0;i<p.length;++i){
			  pn=p[i];
			  const dt=t+pn.a+pn.h;
			  if(pn.g==0)
				out=this.chvol[ch], sc=v*v/16384, fp[i]=f*pn.t+pn.f;
			  else if(pn.g>10)
				out=g[pn.g-11].gain, sc=1, fp[i]=fp[pn.g-11]*pn.t+pn.f;
			  else if(o[pn.g-1].frequency)
				out=o[pn.g-1].frequency, sc=fp[pn.g-1], fp[i]=fp[pn.g-1]*pn.t+pn.f;
			  else
				out=o[pn.g-1].playbackRate, sc=fp[pn.g-1]/440, fp[i]=fp[pn.g-1]*pn.t+pn.f;
			  switch(pn.w[0]){
				  case "n":
						o[i]=this.actx.createBufferSource();
						o[i].buffer=this.noiseBuf[pn.w];
						o[i].loop=true;
						o[i].playbackRate.value=fp[i]/440;
						if(pn.p!=1)
							this._setParamTarget(o[i].playbackRate,fp[i]/440*pn.p,t,pn.q);
						if (o[i].detune) {
							this.chmod[ch].connect(o[i].detune);
							o[i].detune.value=this.bend[ch];
						}
					break;
				  default:
						o[i]=this.actx.createOscillator();
						o[i].frequency.value=fp[i];
						if(pn.p!=1)
							this._setParamTarget(o[i].frequency,fp[i]*pn.p,t,pn.q);
						if(pn.w[0]=="w")
							o[i].setPeriodicWave(this.wave[pn.w]);
						else
							o[i].type=pn.w;
						if (o[i].detune) {
							this.chmod[ch].connect(o[i].detune);
							o[i].detune.value=this.bend[ch];
						}
					break;
			  }
			  g[i]=this.actx.createGain();
			  r[i]=pn.r;
			  o[i].connect(g[i]); g[i].connect(out);
			  vp[i]=sc*pn.v;
			  if(pn.k)
					vp[i]*=Math.pow(2,(n-60)/12*pn.k);
			  if(pn.a){
					g[i].gain.value=0;
					g[i].gain.setValueAtTime(0,t);
					g[i].gain.linearRampToValueAtTime(vp[i],t+pn.a);
			  }else g[i].gain.setValueAtTime(vp[i],t);

			  this._setParamTarget(g[i].gain,pn.s*vp[i],dt,pn.d);
			  o[i].start(t);
			  if(this.rhythm[ch]){
					o[i].onended = ()=>{
						try {
						  // if(o[i].detune)this.chmod[ch].disconnect(o[i].detune);
						}
						catch(e){}
					};
					o[i].stop(t+p[0].d*this.releaseRatio);
		  	}

			  if (o[i].frequency && o[i].detune && undefined == o[i].__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					o[i].__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					o[i].frequency.__resource_id__ = o[i].__resource_id__ + 1;
					o[i].detune.__resource_id__    = o[i].__resource_id__ + 2;
			  }
			  if (o[i].buffer && undefined == o[i].__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					o[i].__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					o[i].buffer.__resource_id__ = o[i].__resource_id__ + 1;
					o[i].detune.__resource_id__ = o[i].__resource_id__ + 2;
			  }
			  if (g[i] && undefined == g[i].__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					g[i].__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					g[i].gain.__resource_id__ = g[i].__resource_id__ + 1;
			  }
			  if (out && undefined == out.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					out.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  }
			  if (this.chpan[i] && undefined == this.chpan[i].__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.chpan[i].__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					this.chpan[i].context.__resource_id__ = this.chpan[i].__resource_id__ + 1;
					this.chpan[i].context.destination.__resource_id__ = this.chpan[i].__resource_id__ + 2;
			  }

			  if (o[i] && g[i] && out) {
					let node1 = o[i].constructor.name + " " + o[i].__resource_id__;
					let node2 = g[i].constructor.name + " " + g[i].__resource_id__;
					let nodeOut = "";

					this.audioNodesProg.push({p : i, "node1" : node1, "node2" : node2});

					if ("AudioParam" == out.constructor.name){
						for (let k = 0; k < o.length; k++){
						  if (o[k].frequency && out.__resource_id__  == o[k].frequency.__resource_id__) {
								nodeOut = o[k].constructor.name + " " + o[k].__resource_id__ + "/f";
								break;
						  }
						}
						for (let k = 0; k < o.length; k++){
						  if (o[k].detune && out.__resource_id__  == o[k].detune.__resource_id__) {
								nodeOut = o[k].constructor.name + " " + o[k].__resource_id__ + "/d";
								break;
						  }
						}
					}else{
						nodeOut = out.constructor.name + " " + out.__resource_id__;
					}

					this.audioNodes.push({"Prog" : i, "node1" : node1, "node2" : node2});
					this.audioNodes.push({"Prog" : i, "node1" : node2, "node2" : nodeOut});

					if ("OscillatorNode" == o[i].constructor.name) {
						this.audioNodesPrm.push({"nodeName" : node1, "osc" : o[i]});
					}
					if ("AudioBufferSourceNode" == o[i].constructor.name) {
						this.audioNodesPrm.push({"nodeName" : node1, "buf" : o[i]});
					}
					if ("GainNode" == g[i].constructor.name) {
						this.audioNodesPrm.push({"nodeName" : node2, "gain" : g[i]});
					}
			  }
			}

			let node1 = this.chvol[ch].constructor.name + " " + this.chvol[ch].__resource_id__;
			let node2 = this.chpan[0].constructor.name + " " + this.chpan[0].__resource_id__;
			this.audioNodes.push({"node1" : node1, "node2" : node2});

			this.audioNodesPrm.push({"nodeName" : node1, "gain" : this.chvol[0]});
			this.audioNodesPrm.push({"nodeName" : node2, "pan" : this.chpan[0]});

			if(!this.rhythm[ch])
			  this.notetab.push({t:t,e:99999,ch:ch,n:n,o:o,g:g,t2:t+pn.a,v:vp,r:r,f:0});
	  },
		/**
		* Schedules a Web Audio API AudioParam exponential target curve or immediate value change.
		* @since 1.0.0
		* @param {AudioParam} p Target Web Audio parameter.
		* @param {number}     v Target parameter value.
		* @param {number}     t Start time in seconds.
		* @param {number}     d Exponential time constant in seconds (0 for immediate).
		* @return {void}
		*/
	  _setParamTarget:(p,v,t,d)=>{
			if(d!=0)
			  p.setTargetAtTime(v,t,d);
			else
			  p.setValueAtTime(v,t);
	  },
		/**
		* Triggers the release envelope phase for an active GM note voice.
		* @since 1.0.0
		* @param {Object} nt Active note voice entry from notetab.
		* @param {number} t  AudioContext release timestamp in seconds.
		* @return {void}
		*/
	  _releaseNote:(nt,t)=>{
			if(nt.ch!=9){
			  for(let k=nt.g.length-1;k>=0;--k){
					nt.g[k].gain.cancelScheduledValues(t);
					if(t==nt.t2)
						nt.g[k].gain.setValueAtTime(nt.v[k],t);
					else if(t<nt.t2)
						nt.g[k].gain.setValueAtTime(nt.v[k]*(t-nt.t)/(nt.t2-nt.t),t);
					this._setParamTarget(nt.g[k].gain,0,t,nt.r[k]);
				}
			}
			nt.e=t+nt.r[0]*this.releaseRatio;
			nt.f=1;
	  },
		/**
		* Sets the LFO vibrato modulation depth (CC #1) for a MIDI channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Modulation wheel value (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setModulation:(ch,v,t)=>{
			this.chmod[ch].gain.setValueAtTime(v*100/127,this._tsConv(t));
	  },
		/**
		* Sets the channel volume (CC #7) using a squared gain curve and updates the
		* corresponding track volume slider in the sequencer UI.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Channel volume (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setChVol:(ch,v,t)=>{
	  	this.vol[ch]=v*v/(127*127);
			this.chvol[ch].gain.setValueAtTime(this.vol[ch]*this.ex[ch],this._tsConv(t));
			if(this.arrTrkCh[ch]){
				let vol = document.getElementById("part1_"+this.arrTrkCh[ch]+"_vol");
				if(vol) vol.value = v;
			}
	  },
		/**
		* Sets the stereo pan position (CC #10) for a MIDI channel and updates the
		* corresponding track pan slider in the sequencer UI.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Pan position (0 = left, 64 = center, 127 = right).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setPan:(ch,v,t)=>{
			if(this.chpan[ch]){
				this.chpan[ch].pan.setValueAtTime((v-64)/64,this._tsConv(t));
			}
			if(this.arrTrkCh[ch]){
				let pan = document.getElementById("part1_"+this.arrTrkCh[ch]+"_pan");
				if(pan) pan.value = v;
			}
	  },
		/**
		* Sets the channel expression controller (CC #11) to dynamically scale channel volume.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Expression value (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setExpression:(ch,v,t)=>{
			this.ex[ch]=v*v/(127*127);
			this.chvol[ch].gain.setValueAtTime(this.vol[ch]*this.ex[ch],this._tsConv(t));
	  },
		/**
		* Sets the damper/sustain pedal state (CC #64) and releases held notes when lifted (< 64).
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Pedal value (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setSustain:(ch,v,t)=>{
			this.sustain[ch]=v;
			t=this._tsConv(t);
			if(v<64){
			  for(let i=this.notetab.length-1;i>=0;--i){
					const nt=this.notetab[i];
					if(t>=nt.t && nt.ch==ch && nt.f==1)this._releaseNote(nt,t);
			  }
			}
	  },
		/**
		* Records the sostenuto pedal state (CC #66) for a MIDI channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Pedal value (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setSostenuto:(ch,v,t)=>{
			this.sostenuto[ch]=v;
	  },
		/**
		* Records the soft pedal (una corda) state (CC #67) for a MIDI channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Pedal value (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setSoftPedal:(ch,v,t)=>{
			this.softPedal[ch]=v;
	  },
		/**
		* Immediately silences all active notes on a specific MIDI channel in both GM and SF2 modes.
		* @since 1.0.0
		* @param {number}       ch   MIDI channel (0–15).
		* @param {AudioContext} actx Active Web Audio API AudioContext.
		* @return {void}
		*/
	  allSoundOff:(ch, actx)=>{
	  	if("GM" == this.standMidi){
	  		for(let i=this.notetab.length-1;i>=0;--i){
				  const nt=this.notetab[i];
				  if(nt.ch==ch){
						this._pruneNote(nt);
						this.notetab.splice(i,1);
					}
			  }
	  	}else{
	  		if(this.notesSF[ch]){
					for (let i = 0; i < this.notesSF[ch].length; i++) {
						if(this.notesSF[ch][i])this.notesSF[ch][i](actx.currentTime);
						this.notesSF[ch].splice(i, 1);
						this.notetab.splice(i,1);
						i--;
					}
				}
	  	}
	  },
		/**
		* Resets pitch bend, expression, modulation, RPN, and pedal controllers on a channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @return {void}
		*/
	  resetAllControllers:(ch)=>{
			this.bend[ch]=0; this.ex[ch]=1.0;
			this.rpnidx[ch]=0x3fff; this.sustain[ch]=0; this.sostenuto[ch]=0; this.softPedal[ch]=0;
			if(this.chvol[ch]){
			  this.chvol[ch].gain.value=this.vol[ch]*this.ex[ch];
			  this.chmod[ch].gain.value=0;
			}
	  },
		/**
		* Sets the pitch bend sensitivity range (RPN 0) for a MIDI channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Bend range value (default 0x100 = +/- 2 semitones).
		* @return {void}
		*/
	  setBendRange:(ch,v)=>{
			this.brange[ch]=v;
	  },
		/**
		* Assigns a MIDI program/instrument number (0–127) to a channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  Program number (0–127).
		* @return {void}
		*/
	  setProgram:(ch,v)=>{
			if(this.debug)
			  console.log("Pg("+ch+")="+v);
			this.pg[ch]=v;
	  },
		/**
		* Converts an external timestamp or relative offset into AudioContext time.
		* @since 1.0.0
		* @param {number} [t] Input timestamp.
		* @return {number} Normalized AudioContext time in seconds.
		*/
	  _tsConv:(t)=>{
			if(t==undefined || t<=0){
			  t=0;
			  if(this.actx)t=this.actx.currentTime;
			}else{
			  if(this.tsmode)t=t*.001-this.tsdiff;
			}
			return t;
	  },
		/**
		* Applies a 14-bit MIDI pitch bend message (0–16383, center 8192) to all active
		* oscillators on a channel.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} v  14-bit pitch bend value.
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  setBend:(ch,v,t)=>{
			t=this._tsConv(t);
			const br=this.brange[ch]*100/127;
			this.bend[ch]=(v-8192)*br/8192;
			for(let i=this.notetab.length-1;i>=0;--i){
			  const nt=this.notetab[i];
			  if(nt.ch==ch){
					for(let k=nt.o.length-1;k>=0;--k){
					if(nt.o[k].frequency)
					  if (nt.o[k].detune) nt.o[k].detune.setValueAtTime(this.bend[ch],t);
					}
			  }
			}
	  },
		/**
		* Triggers a note-off event on the specified MIDI channel, honoring sustain pedal state
		* in GM mode or invoking the active SoundFont sample release callback in GS/XG mode.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} n  MIDI note number (0–127).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  noteOff:(ch,n,t)=>{
			if(this.arrTrkCh[ch]){
        // ОСОБАЯ ЛОГИКА ДЛЯ УДАРНЫХ: Игнорируем мгновенное «сырое» выключение на 9 канале
        if(ch === 9) return;

        let speaker    = document.getElementById("speaker_"+this.arrTrkCh[ch]);
        let speakerOn  = document.getElementById("speakerOn_"+this.arrTrkCh[ch]);
        let speakerOff = document.getElementById("speakerOff_"+this.arrTrkCh[ch]);

        if("block" !== speakerOff.style.display){
          speakerOn.setAttribute("style","display:none;width:16px;height:16px;cursor:pointer;");
          speaker.setAttribute("style","display:block;width:16px;height:16px;cursor:pointer;");
        }
    	}

			if(this.rhythm[ch])
			  return;
			t=this._tsConv(t);
			if("GM" == this.standMidi){
				for(let i=this.notetab.length-1;i>=0;--i){
				  const nt=this.notetab[i];
				  if(t>=nt.t && nt.ch==ch && nt.n==n && nt.f==0){
						nt.f=1;
						if(this.sustain[ch]<64)this._releaseNote(nt,t);
				  }
				}
			}else{
				if(this.notesSF[ch] && this.notesSF[ch][n]){
					this.notesSF[ch][n](this.actx.currentTime);
					this.notesSF[ch][n] = null;
				}
				for(let i=this.notetab.length-1;i>=0;--i){
				  var nt=this.notetab[i];
				  if(nt.ch == ch && nt.n == n){
						this.notetab.splice(i,1);
				  }
				}
			}
	  },
		/**
		* Triggers a note-on event on the specified MIDI channel using either the built-in
		* GM synthesizer or the asynchronous GS/XG SoundFont sample player, and updates
		* track speaker activity indicators.
		* @since 1.0.0
		* @param {number} ch MIDI channel (0–15).
		* @param {number} n  MIDI note number (0–127).
		* @param {number} v  Note velocity (0–127; 0 triggers noteOff).
		* @param {number} [t] Scheduled timestamp.
		* @return {void}
		*/
	  noteOn:(ch,n,v,t)=>{
			if(this.arrTrkCh[ch]){
        let speaker    = document.getElementById("speaker_"+this.arrTrkCh[ch]);
        let speakerOn  = document.getElementById("speakerOn_"+this.arrTrkCh[ch]);
        let speakerOff = document.getElementById("speakerOff_"+this.arrTrkCh[ch]);

        if("block" !== speakerOff.style.display){
          // Включаем динамик
          speakerOn.setAttribute("style","display:block;width:16px;height:16px;cursor:pointer;");
          speaker.setAttribute("style","display:none;width:16px;height:16px;cursor:pointer;");

          // SPECIAL LOGIC FOR PERCUSSION INSTRUMENTS (CHANNEL 9)
          if(ch === 9) {
            let trackId = this.arrTrkCh[ch];

            // If the shutdown timer has already been triggered by a previous hit, we reset it.
            if(this.drumTimeouts[trackId]) {
              clearTimeout(this.drumTimeouts[trackId]);
            }

            // We set a new timer to trigger a shutdown in 130 milliseconds.
            this.drumTimeouts[trackId] = setTimeout(() => {
              if("block" !== speakerOff.style.display){
                speakerOn.setAttribute("style","display:none;width:16px;height:16px;cursor:pointer;");
                speaker.setAttribute("style","display:block;width:16px;height:16px;cursor:pointer;");
              }
              this.drumTimeouts[trackId] = null;
            }, 130);
          }
        }
    	}

			if(v==0){
			  this.noteOff(ch,n,t);
			  return;
			}
			t=this._tsConv(t);
			if(this.rhythm[ch]){
				if("GM" == this.standMidi){
					if(n>=35&&n<=81) this._noteGM(ch,n,v,t,this.drummap[n-35].p);
				}else{
					if(n>=35&&n<=81) this._noteGM(ch,n,v,this.actx.currentTime,this.drummap[n-35].p);
				}
			  return;
			}
			if("GM" == this.standMidi){
				this._noteGM(ch,n,v,t,this.program[this.pg[ch]].p);
			}else{
				this.notetab.push({ch:ch,n:n});

				// "GS", "XG" - standard
				let curProg = this.pg[ch];
				let dataNote = soundFont.getKeyData(this.numBank, curProg, n);

				if(null !== dataNote){
					let preset = dataNote.preset;
					let vol = this.chvol[ch].gain.value/3;
					let vel = v;
					let exp = this.ex[ch];

					// Initialize the array of channels, if it does not yet exist
					if (undefined == this.notesSF[ch]) this.notesSF[ch] = [];

					// If this note is ALREADY sounding on this channel, mute the old one immediately.
					if (typeof this.notesSF[ch][n] === 'function') {
						this.notesSF[ch][n](this.actx.currentTime);
						this.notesSF[ch][n] = null;
					}

					// We create an isolated container for THIS specific 64th note.
					// Even if the next note arrives in 1 millisecond, it will create ITS OWN container,
					// and they won’t mix up their cancellation flags.
					const noteState = {
						isCancelled: false,
						cancelTime: 0,
						realRelease: null
					};

					// We INSTANTLY inject a protective interceptor function into the kernel.
					// If the noteOff() method is called before the sample is read from disk,
					// He will call this function, and we will set a flag specifically for THIS call.
					this.notesSF[ch][n] = (end = this.actx.currentTime) => {
						noteState.isCancelled = true;
						noteState.cancelTime = end;

						// If the actual sound has already started playing by the time the noteOff event occurs, we mute it.
						if (typeof noteState.realRelease === 'function') {
							noteState.realRelease(end);
						}
					};

					// Initiate asynchronous Blob reading and trigger a note
					startPresetNote(this.actx, preset, n, vel, vol, exp, this.out).then(releaseFn => {

						// 1. INTERCEPTING OVERTAKING EVENTS: If a 'noteOff' message arrives while data is being read from the disk
						if (noteState.isCancelled) {
							releaseFn(this.actx.currentTime);
							if (this.notesSF[ch][n] && !this.notesSF[ch][n].isRealRelease) {
								this.notesSF[ch][n] = null;
							}
							return;
						}

						// Labeling the actual release function
						releaseFn.isRealRelease = true;
						noteState.realRelease = releaseFn;

						// 2. INTEGRATING THIS RELEASE INTO THE KERNEL FOR KEYBOARD AND MIDI SUPPORT
						// If a core cell is free or contains an old placeholder, write a full-fledged release into it.
						// Thanks to this, when you RELEASE a key on the M-AUDIO, `clearTimeout` will be triggered and the note will fade out.
						if (this.notesSF[ch][n] && !this.notesSF[ch][n].isRealRelease) {
							this.notesSF[ch][n] = (end = this.actx.currentTime) => {
								// If the musician releases the key themselves — cancel the auto-timer IMMEDIATELY.
								if (noteState.timeoutId) {
									clearTimeout(noteState.timeoutId);
									noteState.timeoutId = null;
								}
								releaseFn(end);
							};
							this.notesSF[ch][n].isRealRelease = true;
						}

						// 3. SPECIFICS OF YOUR CODE FOR FIXED LENGTH (t == 0.5)
						if (0.5 == t) {
							releaseFn(this.actx.currentTime + t);
							if (this.notesSF[ch][n] && this.notesSF[ch][n].isRealRelease) {
								this.notesSF[ch][n] = null;
							}
						}
						// 4. SMART LIMITER WITH A FLAP – FROM "ZHIVAYA IGRA" (LIVING GAME)
						else {
							// We set the auto-off timer to 400 ms for ALL notes, unconditionally.
							// However, if you are playing using a keyboard, the noteOff() method will be called the moment a key is released.
							// And what should you do if you hold a note on the organ for LONGER than 400 ms?
							// To ensure it doesn’t get cut off, we check: is this note still being held in the core?
							// (that is, our release is located in this.notesSF[ch][n]), we will NOT turn it off.
							noteState.timeoutId = setTimeout(() => {
								if (noteState.realRelease === releaseFn) {

									// CHECK: If the musician is STILL HOLDING the organ key on the M-AUDIO keyboard,
									// This means that the cell for note `n` in channel `ch`—`notesSF[ch][n]`—contains an active function.
									// In this case, we IGNORE this timer and let the instrument sound indefinitely.
									if (this.notesSF[ch] && this.notesSF[ch][n] && this.notesSF[ch][n].isRealRelease) {
										// The musician is holding a key — we do nothing; the timer is reset.
										return;
									}

									// If, however, the core cell is empty, or if it contains a note from another source (a sequencer click),
									// We’re urgently putting an end to this stuck sound.
									releaseFn(this.actx.currentTime);
									if (this.notesSF[ch][n] && this.notesSF[ch][n].isRealRelease) {
										this.notesSF[ch][n] = null;
									}
								}
							}, 400); // Let’s set it to 400 ms to be safe, so the sequencer has time to process it.
						}

					}).catch(err => {
						console.error("LiteWebSynthCore: Critical error during lazy loading of a note sample:", err);
						this.notesSF[ch][n] = null;
					});
				}
			}
	  },
		/**
		 * Configures the timestamp interpretation mode for incoming MIDI events.
		 *
		 * @since 1.0.0
		 *
		 * @param {number} tsmode Timestamp mode flag (0 for AudioContext time, 1 for DOMHighResTimeStamp ms).
		 * @return {void}
		 */
	  setTsMode:(tsmode)=>{
			this.tsmode=tsmode;
	  },
		/**
		* Registers active SoundFont AudioBufferSourceNode, GainNode, and StereoPannerNode
		* instances so they can be rendered in the GS/XG audio node routing diagram.
		* @since 1.0.0
		* @param {AudioBufferSourceNode} bufNode Active sample buffer source node.
		* @param {GainNode}              volNode Active voice gain node.
		* @param {StereoPannerNode}      panNode Active stereo panner node.
		* @return {Promise}
		*/
	  setAudioNodesSF:(bufNode, volNode, panNode)=>{
	  	let userAgent = navigator.userAgent.toLowerCase();
	  	let node1; let node2; let node3;

	  	return new Promise((resolve, reject) => {
		  	this.audioNodes=[];
		  	this.audioNodesPrm=[];

				if(-1 == userAgent.indexOf("firefox")){
					let min = Math.ceil(1);
					let max = Math.floor(1000);

					bufNode.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					volNode.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					panNode.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
				}
				node1 = bufNode.constructor.name + " " + bufNode.__resource_id__;
				node2 = volNode.constructor.name + " " + volNode.__resource_id__;
				node3 = panNode.constructor.name + " " + panNode.__resource_id__;

				this.audioNodes.push({"node1" : node1, "node2" : node2});
				this.audioNodes.push({"node1" : node2, "node2" : node3});

				this.audioNodesPrm.push({"nodeName" : node1, "buf" : bufNode});
				this.audioNodesPrm.push({"nodeName" : node2, "gain" : volNode});
				this.audioNodesPrm.push({"nodeName" : node3, "pan" : panNode});

				return resolve();
			});
	  },
		/**
		* Dispatches a raw MIDI byte message (Note On/Off, Control Change, Program Change,
		* Pitch Bend, RPN, or SysEx) to the appropriate synthesizer handler.
		* @since 1.0.0
		* @param {Array} msg Array of MIDI message bytes (e.g., [0x90, 60, 100]).
		* @param {number}        [t] Scheduled timestamp.
		* @return {void}
		*/
	  send:(msg,t)=>{    /* send midi message */
			const ch=msg[0]&0xf;
			const cmd=msg[0]&~0xf;

			if(cmd>=0x100)
			  return;
			if(this.audioContext.state=="suspended"){
			  this.audioContext.resume();
			}
			switch(cmd){
				case 0xb0:  /* ctl change */
				  switch(msg[1]){
					  case 1:  this.setModulation(ch,msg[2],t); break;
					  case 7:  this.setChVol(ch,msg[2],t); break;
					  case 10: this.setPan(ch,msg[2],t); break;
					  case 11: this.setExpression(ch,msg[2],t); break;
					  case 64: this.setSustain(ch,msg[2],t); break;
					  case 66: this.setSostenuto(ch,msg[2],t); break;
					  case 67: this.setSoftPedal(ch,msg[2],t); break;
					  case 98:  case 99: this.rpnidx[ch]=0x3fff; break; /* nrpn lsb/msb */
					  case 100: this.rpnidx[ch]=(this.rpnidx[ch]&0x3f80)|msg[2]; break; /* rpn lsb */
					  case 101: this.rpnidx[ch]=(this.rpnidx[ch]&0x7f)|(msg[2]<<7); break; /* rpn msb */
					  case 6:  /* data entry msb */
							switch (this.rpnidx[ch]) {
								case 0:
								  this.brange[ch]=(msg[2]<<7)+(this.brange[ch]&0x7f);
								  break;
								case 1:
								  this.tuningF[ch]=(msg[2]<<7)+((this.tuningF[ch]+0x2000)&0x7f)-0x2000;
								  break;
								case 2:
								  this.tuningC[ch]=msg[2]-0x40;
								  break;
							}
							break;
						  case 38:  /* data entry lsb */
								switch (this.rpnidx[ch]) {
									case 0:
									  this.brange[ch]=(this.brange[ch]&0x3f80)|msg[2];
									  break;
									case 1:
									  this.tuningF[ch]=(((this.tuningF[ch]+0x2000)&0x3f80)|msg[2])-0x2000;
									  break;
									case 2: break;
								}
						  break;
						  case 120:  /* all sound off */
						  case 123:  /* all notes off */
						  case 124: case 125: case 126: case 127: /* omni off/on mono/poly */
							this.allSoundOff(ch, this.actx);
							break;
						  case 121: this.resetAllControllers(ch); break;
						}
					break;
				case 0xc0: this.setProgram(ch,msg[1]); break;
				case 0xe0: if("GM" == this.standMidi) this.setBend(ch,(msg[1]+(msg[2]<<7)),t); break;
				case 0x20: this.numBank = msg[1]; break;
				case 0x90:
					if(ch == this.channelSel && "" !== this.channelSel) {
						if(0 !== msg[2]){
							this.notesOn.push(msg[1]);
							kbd.setNote(1, msg[1]);
						}else{
							kbd.setNote(0, msg[1]);
						}
					}
				  this.noteOn(ch,msg[1],msg[2],t);
				  break;
				case 0x80:
					if(ch == this.channelSel && "" !== this.channelSel) {
						kbd.setNote(0, msg[1]);
					}
				  this.noteOff(ch,msg[1],t);
				  break;
				case 0xf0:
				  if (msg[0] == 0xff) {
						this.reset();
						break;
				  }
				  if(msg[0]!=254 && this.debug){
						var ds=[];
						for(let ii=0;ii<msg.length;++ii)
							ds.push(msg[ii].toString(16));
				  }
				  if (msg[0]==0xf0) {
						if (msg[1]==0x7f && msg[3]==4) {
							if (msg[4]==3 && msg.length >= 8) { // Master Fine Tuning
							  this.masterTuningF = (msg[6]*0x80 + msg[5] - 8192) / 8192;
							}
							if (msg[4]==4 && msg.length >= 8) { // Master Coarse Tuning
							  this.masterTuningC = msg[6]-0x40;
							}
						}
						if (msg[1]==0x41 && msg[3]==0x42 && msg[4]==0x12 &&msg[5]==0x40) { // GS
							if ((msg[6]&0xf0)==0x10 && msg.length==11) {
							  const c=[9,0,1,2,3,4,5,6,7,8,10,11,12,13,14,15][msg[6]&0xf];
							  if (msg[7]==0x15) {
									this.rhythm[c]=msg[8];
							  }else if (msg[7] >= 0x40 && msg[7] <= 0x4b) { // Scale Tuning
									this.scaleTuning[c][msg[7]-0x40] = (msg[8]-0x40) / 100;
							  }
							}else if (msg[6]==0) {
							  if (msg[7]==0 && msg.length==14) { // Master Tuning
									this.masterTuningF = (msg[8]*0x1000 + msg[9]*0x100 + msg[10]*0x10 + msg[11] - 0x400) / 1000;
							  }else if (msg[7]==5 && msg.length==11) { // Master Transpose
									this.masterTuningC = msg[8]-0x40;
							  }
							}
						}
					}
				break;
			}
	  },
		/**
		* Creates a custom PeriodicWave from a string of harmonic amplitudes (e.g., 'w9999').
		* @since 1.0.0
		* @param {string} w Harmonic amplitude specification string.
		* @return {PeriodicWave} Web Audio API PeriodicWave object.
		*/
	  _createWave:(w)=>{
			const imag=new Float32Array(w.length);
			const real=new Float32Array(w.length);
			for(let i=1;i<w.length;++i)
			  imag[i]=w[i];
			return this.actx.createPeriodicWave(real,imag);
	  },
		/**
		 * Returns the list of per-program audio node connections recorded during note synthesis.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Array of program operator node connection objects.
		 */
	  getAudioNodesProg:()=>{
			return this.audioNodesProg;
	  },
		/**
		 * Returns the master AudioContext signal routing graph edges (output, convolver, compressor, analyser).
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Array of node connection pairs `{node1, node2}`.
		 */
	  getAudioNodesCtx:()=>{
			return this.audioNodesCtx;
	  },
		/**
		 * Returns the active voice Web Audio API node routing edges for diagram rendering.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Array of node connection pairs `{node1, node2}`.
		 */
	  getAudioNodes:()=>{
			return this.audioNodes;
	  },
		/**
		 * Returns a deduplicated list of active voice Web Audio API node parameter objects.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Deduplicated array of voice node metadata objects.
		 */
	  getAudioNodesPrm:()=>{
			return Array.from(new Set(this.audioNodesPrm));
	  },
		/**
		 * Returns a deduplicated list of master AudioContext node parameter objects.
		 *
		 * @since 1.0.0
		 *
		 * @return {Array<Object>} Deduplicated array of master context node metadata objects.
		 */
	  getAudioNodesCtxPrm:()=>{
			return Array.from(new Set(this.audioNodesCtxPrm));
	  },
		/**
		 * Returns the master AnalyserNode used for waveform and spectrum visualization.
		 *
		 * @since 1.0.0
		 *
		 * @return {AnalyserNode} Web Audio API AnalyserNode instance.
		 */
	  getAnalyzerMain:()=>{
			return this.analys;
	  },
		/**
		 * Returns the active Web Audio API AudioContext instance used by the synthesizer.
		 *
		 * @since 1.0.0
		 *
		 * @return {AudioContext} Active AudioContext instance.
		 */
	  getAudioContext:()=>{
			return this.actx;
	  },
		/**
		* Initializes the master Web Audio API signal chain (channel gains, stereo panners,
		* master gain, convolver reverb, dynamics compressor, analyser, and destination)
		* and registers node metadata for the interactive audio diagram.
		* @since 1.0.0
		* @param {AudioContext} actx Web Audio API AudioContext instance.
		* @param {AudioNode}    [dest=actx.destination] Final output AudioNode.
		* @return {void}
		*/
	  setAudioContext:(actx,dest)=>{
			this.audioNodesCtx=[];
			this.audioNodesCtxPrm=[];

			this.audioContext=this.actx=actx;
			this.dest=dest;
			if(!dest)
			  this.dest=actx.destination;
			this.tsdiff=performance.now()*.001-this.actx.currentTime;
			if(this.debug)
			  console.log("TSDiff:"+this.tsdiff);
			this.out=this.actx.createGain();
			this.comp=this.actx.createDynamicsCompressor();
			this.conv=this.actx.createConvolver();
			var blen=this.actx.sampleRate*.5|0
			this.convBuf=this.actx.createBuffer(2,blen,this.actx.sampleRate);
			this.conv.buffer=this.convBuf;
			this.noiseBuf={};
			this.noiseBuf.n0=this.actx.createBuffer(1,blen,this.actx.sampleRate);
			this.noiseBuf.n1=this.actx.createBuffer(1,blen,this.actx.sampleRate);
			var d1=this.convBuf.getChannelData(0);
			var d2=this.convBuf.getChannelData(1);
			var dn=this.noiseBuf.n0.getChannelData(0);
			var dr=this.noiseBuf.n1.getChannelData(0);
			for(let i=0;i<blen;++i){
			  if(i/blen<Math.random()){
				d1[i]=Math.exp(-3*i/blen)*(Math.random()-.5)*.5;
				d2[i]=Math.exp(-3*i/blen)*(Math.random()-.5)*.5;
			  }
			  dn[i]=Math.random()*2-1;
			}
			for(let jj=0;jj<64;++jj){
			  const r1=Math.random()*10+1;
			  const r2=Math.random()*10+1;
			  for(let i=0;i<blen;++i){
				var dd=Math.sin((i/blen)*2*Math.PI*440*r1)*Math.sin((i/blen)*2*Math.PI*440*r2);
				dr[i]+=dd/8;
			  }
			}
			if(this.useReverb){
			  this.rev=this.actx.createGain();
			  this.rev.gain.value=this.reverbLev;
			  this.out.connect(this.conv);
			  this.conv.connect(this.rev);
			  this.rev.connect(this.comp);

			  if (this.comp && undefined == this.comp.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.comp.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  }
			  if (this.dest && undefined == this.dest.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.dest.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  }
			  if (this.out && undefined == this.out.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.out.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
					this.out.gain.__resource_id__ = this.out.__resource_id__ + 1;
			  }
			  if (this.conv && undefined == this.conv.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.conv.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  }
			  if (this.rev && undefined == this.rev.__resource_id__) {
					let min = Math.ceil(1);
					let max = Math.floor(1000);
					this.rev.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  }
			  let node1 = this.out.constructor.name + " " + this.out.__resource_id__;
			  let node2 = this.conv.constructor.name + " " + this.conv.__resource_id__;

			  this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			  this.audioNodesCtxPrm.push({"nodeName" : node1, "gain" : this.out});
			  this.audioNodesCtxPrm.push({"nodeName" : node2, "conv" : this.conv});

			  node1 = this.conv.constructor.name + " " + this.conv.__resource_id__;
			  node2 = this.rev.constructor.name + " " + this.rev.__resource_id__;

			  this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			  this.audioNodesCtxPrm.push({"nodeName" : node2, "gain" : this.rev});

			  node1 = this.rev.constructor.name + " " + this.rev.__resource_id__;
			  node2 = this.comp.constructor.name + " " + this.comp.__resource_id__;

			  this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			  this.audioNodesCtxPrm.push({"nodeName" : node2, "comp" : this.comp});
			}

			this.setMasterVol();
			this.out.connect(this.comp);
			this.comp.connect(this.dest);
			this.chvol=[]; this.chmod=[]; this.chpan=[];
			this.wave={"w9999":this._createWave("w9999")};
			this.lfo=this.actx.createOscillator();
			this.lfo.frequency.value=5;
			this.lfo.start(0);
			for(let i=0;i<16;++i){
			  this.chvol[i]=this.actx.createGain();
			  this.chvol[i].gain.value = 0.3;
			  if(this.actx.createStereoPanner){
			    this.chpan[i]=this.actx.createStereoPanner();
			    this.chvol[i].connect(this.chpan[i]);
			    this.chpan[i].connect(this.out);
			  }
			  else{
			    this.chpan[i]=null;
			    this.chvol[i].connect(this.out);
			  }
			  this.chmod[i]=this.actx.createGain();
			  this.lfo.connect(this.chmod[i]);
			  this.pg[i]=0;
			  this.resetAllControllers(i);
			}
			this.setReverbLev();
			this.reset();

			// Add Analyser.
			this.analysGain = this.actx.createGain();
			this.analys     = this.actx.createAnalyser();

			if (this.analysGain && undefined == this.analysGain.__resource_id__) {
			  let min = Math.ceil(1);
			  let max = Math.floor(1000);
			  this.analysGain.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			  this.analysGain.gain.__resource_id__ = this.analysGain.__resource_id__ + 1;
			}
			if (this.analys && undefined == this.analys.__resource_id__) {
			  let min = Math.ceil(1);
			  let max = Math.floor(1000);
			  this.analys.__resource_id__ = Math.floor(Math.random() * (max - min) + min);
			}

			this.comp.connect(this.analysGain);
			this.analysGain.connect(this.analys);

			let node1 = this.out.constructor.name + " " + this.out.__resource_id__;
			let node2 = this.comp.constructor.name + " " + this.comp.__resource_id__;
			this.audioNodesCtx.push({"node1" : node1, "node2" : node2});

			node1 = this.comp.constructor.name + " " + this.comp.__resource_id__;
			node2 = this.dest.constructor.name + " " + this.dest.__resource_id__;
			this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			this.audioNodesCtxPrm.push({"nodeName" : node2, "dest" : this.dest});

			node1 = this.comp.constructor.name + " " + this.comp.__resource_id__;
			node2 = this.analysGain.constructor.name + " " + this.analysGain.__resource_id__;
			this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			this.audioNodesCtxPrm.push({"nodeName" : node2, "gain" : this.analysGain});

			node1 = this.analysGain.constructor.name + " " + this.analysGain.__resource_id__;
			node2 = this.analys.constructor.name + " " + this.analys.__resource_id__;
			this.audioNodesCtx.push({"node1" : node1, "node2" : node2});
			this.audioNodesCtxPrm.push({"nodeName" : node2, "analys" : this.analys});
	  },
  });
}
if(window && window.customElements){
	/**
	 * Custom HTML element `<webaudio-tinysynth>` providing a compact built-in canvas player UI
	 * and declarative HTML attribute bindings for LiteWebSynth.
	 *
	 * @since 1.0.0
	 * @extends {HTMLElement}
	 */
  class WebAudioTinySynthElement extends HTMLElement {
		/**
		 * Creates a new WebAudioTinySynthElement custom element instance.
		 *
		 * @since 1.0.0
		 */
		constructor(){
			super();
		}

		/**
		 * Lifecycle callback invoked when `<webaudio-tinysynth>` is inserted into the DOM.
		 * Builds the shadow/light canvas UI, binds observable properties, and starts the 10 FPS render loop.
		 *
		 * @since 1.0.0
		 * @return {void}
		 */
		connectedCallback(){
			const div = document.createElement("div");
			div.innerHTML=
		  `<canvas
			id='wa-canvas' width='290' height='32'
			touch-action='none' tabindex='0'
			style='
			position:relative;
			margin:0;
			width:290px;
			height:32px;
			border: 1px solid rgb(72, 72, 72);
			'
		  ></canvas>
		  <div id='wa-logo'
			style='
			display:none;
			position:absolute;
			top:5px;
			left:5px;
			color:#D7D7D7;
			font-size:8px;
			background:rgba(0,0,0,0.5);
			border: 1px solid rgb(72, 72, 72);
			'
		  >TinySynth</div>`;

			this.getAttr = (n,def)=>{
			  let v=this.getAttribute(n);
			  if(v==""||v==null) return def;
			  switch(typeof(def)){
			  case "number":
				if(v=="true") return 1;
				v=+v;
				if(isNaN(v)) return 0;
				return v;
			  }
			  return v;
			};

			this.canvas = div.children[0];
			this.appendChild(div);
			WebAudioTinySynthCore.bind(this)(this);
			const plist=this.properties;
			for(let k in plist){
			  const v = plist[k];
			  if(v.observer){
					this["_"+k] = v.value;
					Object.defineProperty(this, k, {
						get:()=>{return this["_"+k]},
						set:(val)=>{
						  this["_"+k] = val;
						  this[v.observer]();
						}
					});
			  }else{
					this[k]=v;
			  }
			}
			for(let k in plist){
			  const v = plist[k];
			  this[k] = this.getAttr(k,v.value);
			}
			this.standMidi = "GM";
			this.setQuality(1);
			this.init();
			this._guiInit.bind(this)();
			setInterval(this._guiUpdate.bind(this),100);
		}
  }
  window.customElements.define('webaudio-tinysynth', WebAudioTinySynthElement);
}

/**
 * Standalone programmatic JavaScript wrapper class for the LiteWebSynth audio engine.
 *
 * @since 1.0.0
 */
class WebAudioTinySynth {
	/**
	 * Initializes a new WebAudioTinySynth synthesizer instance with optional configuration overrides.
	 *
	 * @since 1.0.0
	 *
	 * @param {Object} [opt]           Optional initialization settings.
	 * @param {number} [opt.useReverb] Enable (1) or disable (0) the convolver reverb send.
	 * @param {number} [opt.quality]   Synthesis quality mode: 0 (low/chip) or 1 (high/FM).
	 * @param {number} [opt.voices]    Maximum simultaneous polyphony voice limit.
	 */
  constructor(opt){
		WebAudioTinySynthCore.bind(this)(this);
		for(let k in this.properties){
			this[k]=this.properties[k].value;
		}
		this.standMidi = "GM";
		this.setQuality(1);
		if(opt){
			if(opt.useReverb!=undefined)
			  this.useReverb=opt.useReverb;
			if(opt.quality!=undefined)
			  this.setQuality(opt.quality);
			if(opt.voices!=undefined)
			  this.setVoices(opt.voices);
		}
		this.init();
  }
}

if(typeof exports === 'object' && typeof module !== 'undefined'){
  module.exports = WebAudioTinySynth;
}
else if(typeof define === 'function' && define.amd){
  define(function(){
		return WebAudioTinySynth;
  });
}
else{
  window.WebAudioTinySynth = WebAudioTinySynth;
}

})(this);
