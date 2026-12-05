/**
 * Description: WebAudio Controls of Synthesizer.
 * Documentation: https://g200kg.github.io/webaudio-controls/docs/detailspecs.html
 * For edit knobs: https://www.g200kg.com/en/webknobman/index.html?f=vernier.knob&n=77
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     g200kg <https://github.com/g200kg/webaudio-controls>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

"use strict";

/**
 * Default global configuration values for WebAudioControls.
 *
 * @since 1.0.0
 * @type {Object}
 */
var WebAudioControlsOptions = {
  useMidi: 1,
  midilearn: 1,
  preserveMidiLearn: 1,
};

if ( window.customElements ) {
  let styles = document.createElement( "style" );
  styles.innerHTML =
`#webaudioctrl-context-menu {
  display: none;
  position: absolute;
  z-index: 10;
  padding: 0;
  width: 100px;
  color: #eee;
  background-color: #268;
  border: solid 1px #888;
  box-shadow: 1px 1px 2px #888;
  font-family: sans-serif;
  font-size: 11px;
  line-height: 1.7em;
  text-align: center;
  cursor: pointer;
  color: #fff;
  list-style: none;
}
#webaudioctrl-context-menu.active {
  display: block;
}
.webaudioctrl-context-menu__item {
  display: block;
  margin: 0;
  padding: 0;
  color: #000;
  background-color: #eee;
  text-decoration: none;
}
.webaudioctrl-context-menu__title {
  font-weight: bold;
}
.webaudioctrl-context-menu__item:last-child {
  margin-bottom: 0;
}
.webaudioctrl-context-menu__item:hover {
  background-color: #b8b8b8;
}
`;
  document.head.appendChild( styles );

  let midimenu = document.createElement( "ul" );
  midimenu.id = "webaudioctrl-context-menu";
  midimenu.innerHTML =
`<li class="webaudioctrl-context-menu__title">MIDI Learn</li>
<li class="webaudioctrl-context-menu__item" id="webaudioctrl-context-menu-learn" onclick="webAudioControlsWidgetManager.contextMenuLearn()">Learn</li>
<li class="webaudioctrl-context-menu__item" onclick="webAudioControlsWidgetManager.contextMenuClear()">Clear</li>
<li class="webaudioctrl-context-menu__item" onclick="webAudioControlsWidgetManager.contextMenuClose()">Close</li>
`;

  /**
   * Internal merged options for WebAudioControls widgets.
   *
   * @since 1.0.0
   * @type {Object}
   */
  let opt = {
    useMidi: 0,
    preserveMidiLearn: 0,
    preserveValue: 0,
    midilearn: 0,
    mididump: 0,
    outline: null,
    knobSrc: null,
    knobSprites: null,
    knobWidth: null,
    knobHeight: null,
    knobDiameter: null,
    knobColors: "#e00;#000;#fff",
    sliderSrc: null,
    sliderWidth: null,
    sliderHeight: null,
    sliderKnobSrc: null,
    sliderKnobWidth: null,
    sliderKnobHeight: null,
    sliderDitchlength: null,
    sliderColors: "#e00;#333;#fcc",
    switchWidth: null,
    switchHeight: null,
    switchDiameter: null,
    switchColors: "#e00;#000;#fcc",
    paramWidth: null,
    paramSrc: null,
    paramHeight: null,
    paramFontSize: 9,
    paramColors: "#fff;#000",
    valuetip: 0,
    xypadColors: "#e00;#000;#fcc",
  };

  if ( window.WebAudioControlsOptions ) {
    Object.assign( opt, window.WebAudioControlsOptions );
  }

  /**
   * Manages Web MIDI API access, widget registration, MIDI Learn state,
   * and the floating MIDI Learn context menu across all WebAudioControls widgets.
   *
   * @since 1.0.0
   */
  class WebAudioControlsWidgetManager {
    /**
     * Initializes widget registries, restores persisted MIDI Learn mappings from
     * localStorage if enabled, and requests Web MIDI access.
     *
     * @since 1.0.0
     */
    constructor() {
      this.midiAccess = null;
      this.listOfWidgets = [];
      this.listOfExternalMidiListeners = [];
      this.updateWidgets();
      if ( opt.preserveMidiLearn ) {
        this.midiLearnTable = JSON.parse( localStorage.getItem( "WebAudioControlsMidiLearn" ) );
      } else {
        this.midiLearnTable = null;
      }
      this.initWebAudioControls();
    }

    /**
     * Registers a WebAudioControls widget instance for incoming MIDI routing.
     *
     * @since 1.0.0
     *
     * @param {WebAudioControlsWidget} w Widget instance to register.
     * @return {void}
     */
    addWidget( w ) {
      this.listOfWidgets.push( w );
    }

    /**
     * Placeholder hook for refreshing the widget collection.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    updateWidgets() {
      // this.listOfWidgets = document.querySelectorAll( "webaudio-knob,webaudio-slider,webaudio-switch" );
    }

    /**
     * Requests Web MIDI API access from the browser and binds available MIDI inputs.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    initWebAudioControls() {
      if ( navigator.requestMIDIAccess ) {
        navigator.requestMIDIAccess().then(
          ( ma ) => {
            this.midiAccess = ma;
            this.enableInputs();
          },
          ( err ) => {
            console.log( "MIDI not initialized - error encountered:" + err.code );
          }
        );
      }
    }

    /**
     * Iterates through all connected MIDI input ports and attaches the message handler.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    enableInputs() {
      let inputs = this.midiAccess.inputs.values();
      console.log( "Found " + this.midiAccess.inputs.size + " MIDI input(s)" );
      for ( let input = inputs.next(); input && ! input.done; input = inputs.next() ) {
        console.log( "Connected input: " + input.value.name );
        input.value.onmidimessage = this.handleMIDIMessage.bind( this );
      }
    }

    /**
     * Handles MIDI port connection or disconnection state changes.
     *
     * @since 1.0.0
     *
     * @param {MIDIConnectionEvent} e MIDI connection state change event.
     * @return {void}
     */
    midiConnectionStateChange( e ) {
      console.log( "connection: " + e.port.name + " " + e.port.connection + " " + e.port.state );
      this.enableInputs();
    }

    /**
     * Callback invoked when Web MIDI access is granted externally.
     *
     * @since 1.0.0
     *
     * @param {MIDIAccess} midi Granted MIDIAccess interface instance.
     * @return {void}
     */
    onMIDIStarted( midi ) {
      this.midiAccess = midi;
      midi.onstatechange = this.midiConnectionStateChange.bind( this );
      this.enableInputs();
    }

    /**
     * Registers an external listener function to receive raw MIDI messages.
     *
     * @since 1.0.0
     *
     * @param {Function} callback External MIDI event callback.
     * @return {void}
     */
    addMidiListener( callback ) {
      this.listOfExternalMidiListeners.push( callback );
    }

    /**
     * Serializes the current configuration to a JSON string.
     *
     * @since 1.0.0
     *
     * @return {string} JSON representation of current configuration.
     */
    getCurrentConfigAsJSON() {
      return currentConfig.stringify();
    }

    /**
     * Routes incoming MIDI messages to external listeners and all registered widgets.
     *
     * @since 1.0.0
     *
     * @param {MIDIMessageEvent} event Incoming Web MIDI message event.
     * @return {void}
     */
    handleMIDIMessage( event ) {
      this.listOfExternalMidiListeners.forEach( function( externalListener ) {
        externalListener( event );
      } );
      if ( ( ( event.data[0] & 0xf0 ) == 0xf0 ) || ( ( event.data[0] & 0xf0 ) == 0xb0 && event.data[1] >= 120 ) ) {
        return;
      }
      for ( let w of this.listOfWidgets ) {
        if ( w.processMidiEvent ) {
          w.processMidiEvent( event );
        }
      }
      if ( opt.mididump ) {
        console.log( event.data );
      }
    }

    /**
     * Displays the MIDI Learn context menu at the pointer coordinates for a target widget.
     *
     * @since 1.0.0
     *
     * @param {MouseEvent}             e    Context menu mouse event.
     * @param {WebAudioControlsWidget} knob Target control widget instance.
     * @return {void}
     */
    contextMenuOpen( e, knob ) {
      if ( ! this.midiAccess ) {
        return;
      }
      let menu = document.getElementById( "webaudioctrl-context-menu" );
      menu.style.left = e.pageX + "px";
      menu.style.top = e.pageY + "px";
      menu.knob = knob;
      menu.classList.add( "active" );
      menu.knob.focus();
      this._boundCloseByKey = this.contextMenuCloseByKey.bind( this );
      menu.knob.addEventListener( "keydown", this._boundCloseByKey );
    }

    /**
     * Closes the MIDI Learn context menu when the Escape key (keyCode 27) is pressed.
     *
     * @since 1.0.0
     *
     * @param {KeyboardEvent} e Keyboard event object.
     * @return {void}
     */
    contextMenuCloseByKey( e ) {
      if ( e.keyCode == 27 ) {
        this.contextMenuClose();
      }
    }

    /**
     * Hides the MIDI Learn context menu and resets the active widget's MIDI mode to normal.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    contextMenuClose() {
      let menu = document.getElementById( "webaudioctrl-context-menu" );
      if ( this._boundCloseByKey && menu.knob ) {
        menu.knob.removeEventListener( "keydown", this._boundCloseByKey );
      }
      menu.classList.remove( "active" );
      let menuItemLearn = document.getElementById( "webaudioctrl-context-menu-learn" );
      menuItemLearn.innerHTML = "Learn";
      if ( menu.knob ) {
        menu.knob.midiMode = "normal";
      }
    }

    /**
     * Puts the active context-menu widget into MIDI Learn listening mode.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    contextMenuLearn() {
      let menu = document.getElementById( "webaudioctrl-context-menu" );
      let menuItemLearn = document.getElementById( "webaudioctrl-context-menu-learn" );
      menuItemLearn.innerHTML = "Listening...";
      menu.knob.midiMode = "learn";
    }

    /**
     * Clears the assigned MIDI CC mapping from the active context-menu widget.
     *
     * @since 1.0.0
     *
     * @param {Event} [e] Triggering UI event.
     * @return {void}
     */
    contextMenuClear( e ) {
      let menu = document.getElementById( "webaudioctrl-context-menu" );
      menu.knob.midiController = {};
      this.contextMenuClose();
    }

    /**
     * Saves all widget ID-to-MIDI-CC mappings into browser localStorage.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    preserveMidiLearn() {
      if ( ! opt.preserveMidiLearn ) {
        return;
      }
      const v = [];
      for ( let w of this.listOfWidgets ) {
        if ( w.id ) {
          v.push( { "id": w.id, "cc": w.midiController } );
        }
      }
      const s = JSON.stringify( v );
      localStorage.setItem( "WebAudioControlsMidiLearn", s );
    }
  }

  if ( window.UseWebAudioControlsMidi || opt.useMidi ) {
    window.webAudioControlsWidgetManager = window.webAudioControlsMidiManager = new WebAudioControlsWidgetManager();
  }

  /**
   * Base Custom Element class providing shared event handling, attribute parsing,
   * tooltip rendering, label positioning, and MIDI CC binding for all controls.
   *
   * @since 1.0.0
   */
  class WebAudioControlsWidget extends HTMLElement {
    /**
     * Attaches base pointer/keyboard listeners, focus outline handlers,
     * and shared tooltip stylesheet definitions.
     *
     * @since 1.0.0
     */
    constructor() {
      super();
      this.addEventListener( "keydown", this.keydown );
      this.addEventListener( "mousedown", this.pointerdown, { passive: false } );
      this.addEventListener( "touchstart", this.pointerdown, { passive: false } );
      this.addEventListener( "wheel", this.wheel, { passive: false } );
      this.addEventListener( "mouseover", this.pointerover );
      this.addEventListener( "mouseout", this.pointerout );
      this.addEventListener( "contextmenu", this.contextMenu );
      this.hover = this.drag = 0;
      document.body.appendChild( midimenu );
      this.basestyle = `
.webaudioctrl-tooltip {
  display: inline-block;
  position: absolute;
  margin: 0 -1000px;
  z-index: 999;
  background: #eee;
  color: #000;
  border: 1px solid #666;
  border-radius: 4px;
  padding: 5px 10px;
  text-align: center;
  left: 0; top: 0;
  font-size: 11px;
  opacity: 0;
  visibility: hidden;
}
.webaudioctrl-tooltip:before {
  content: "";
  position: absolute;
  top: 100%;
  left: 50%;
  margin-left: -8px;
  border: 8px solid transparent;
  border-top: 8px solid #666;
}
.webaudioctrl-tooltip:after {
  content: "";
  position: absolute;
  top: 100%;
  left: 50%;
  margin-left: -6px;
  border: 6px solid transparent;
  border-top: 6px solid #eee;
}
`;
      this.onblur = () => {
        this.elem.style.outline = "none";
      };
      this.onfocus = () => {
        switch ( +this.outline ) {
          case null:
          case 0:
            this.elem.style.outline = "none";
            break;
          case 1:
            this.elem.style.outline = "1px solid #444";
            break;
          default:
            this.elem.style.outline = this.outline;
        }
      };
    }

    /**
     * Dispatches a synthetic DOM event (such as 'input' or 'change') on the widget.
     *
     * @since 1.0.0
     *
     * @param {string} ev Event type name.
     * @return {void}
     */
    sendEvent( ev ) {
      let event;
      event = document.createEvent( "HTMLEvents" );
      event.initEvent( ev, false, true );
      this.dispatchEvent( event );
    }

    /**
     * Reads an HTML attribute and coerces it to match the type of the default value.
     *
     * @since 1.0.0
     *
     * @param {string}          n   Attribute name.
     * @param {number|string|*} def Default fallback value.
     * @return {number|string|*} Parsed attribute value or default.
     */
    getAttr( n, def ) {
      let v = this.getAttribute( n );
      if ( v == null ) {
        return def;
      }
      switch ( typeof( def ) ) {
        case "number":
          if ( v == "true" ) {
            return 1;
          }
          v = +v;
          if ( isNaN( v ) ) {
            return 0;
          }
          return v;
      }
      return v;
    }

    /**
     * Formats and displays or hides the floating value tooltip bubble.
     *
     * @since 1.0.0
     *
     * @param {number} d CSS transition delay in seconds.
     * @return {void}
     */
    showtip( d ) {
      /**
       * Formats a numeric or string value according to printf-style format specifiers.
       *
       * @since 1.0.0
       *
       * @param {number|string} x    Value to format.
       * @param {number}        c    Decimal precision count.
       * @param {string}        type Format specifier ('x', 'X', 'd', 'f', 's').
       * @return {string} Formatted value string.
       */
      function valstr( x, c, type ) {
        switch ( type ) {
          case "x":
            return ( x | 0 ).toString( 16 );
          case "X":
            return ( x | 0 ).toString( 16 ).toUpperCase();
          case "d":
            return ( x | 0 ).toString();
          case "f":
            return parseFloat( x ).toFixed( c );
          case "s":
            return x.toString();
        }
        return "";
      }

      /**
       * Replaces a printf-style placeholder inside a tooltip template string.
       *
       * @since 1.0.0
       *
       * @param {string}        s Tooltip format string.
       * @param {number|string} x Current converted widget value.
       * @return {string} Rendered tooltip text.
       */
      function numformat( s, x ) {
        let i = s.indexOf( "%" );
        let j = i + 1;
        if ( i < 0 ) {
          j = s.length;
        }
        let c = [ 0, 0 ], type = 0, m = 0, r = "";
        if ( s.indexOf( "%s" ) >= 0 ) {
          return s.replace( "%s", x );
        }
        for ( ; j < s.length; ++j ) {
          if ( "dfxXs".indexOf( s[j] ) >= 0 ) {
            type = s[j];
            break;
          }
          if ( s[j] == "." ) {
            m = 1;
          } else {
            c[m] = c[m] * 10 + parseInt( s[j] );
          }
        }
        r = valstr( x, c[1], type );
        if ( c[0] > 0 ) {
          r = ( "               " + r ).slice( -c[0] );
        }
        r = s.replace( /%.*[xXdfs]/, r );
        return r;
      }

      let s = this.tooltip;
      if ( this.drag || this.hover ) {
        if ( this.valuetip ) {
          if ( s == null ) {
            s = `%s`;
          } else if ( s.indexOf( "%" ) < 0 ) {
            s += ` : %s`;
          }
        }
        if ( s ) {
          this.ttframe.innerHTML = numformat( s, this.convValue );
          this.ttframe.style.display = "inline-block";
          this.ttframe.style.width = "auto";
          this.ttframe.style.height = "auto";
          this.ttframe.style.transition = "opacity 0.5s " + d + "s,visibility 0.5s " + d + "s";
          this.ttframe.style.opacity = 0.9;
          this.ttframe.style.visibility = "visible";
          let rc = this.getBoundingClientRect(), rc2 = this.ttframe.getBoundingClientRect();
          this.ttframe.style.left = ( ( rc.width - rc2.width ) * 0.5 + 1000 ) + "px";
          this.ttframe.style.top = ( -rc2.height - 8 ) + "px";
          return;
        }
      }
      this.ttframe.style.transition = "opacity 0.1s " + d + "s,visibility 0.1s " + d + "s";
      this.ttframe.style.opacity = 0;
      this.ttframe.style.visibility = "hidden";
    }

    /**
     * Positions the slotted widget label according to the `labelpos` attribute.
     *
     * @since 1.0.0
     *
     * @return {void}
     */
    setupLabel() {
      this.labelpos = this.getAttr( "labelpos", "bottom 0px" );
      const lpos = this.labelpos.split( " " );
      let offs = "";
      if ( lpos.length == 3 ) {
        offs = `translate(${lpos[1]},${lpos[2]})`;
      }
      this.label.style.position = "absolute";
      switch ( lpos[0] ) {
        case "center":
          this.label.style.top = "50%";
          this.label.style.left = "50%";
          this.label.style.transform = `translate(-50%,-50%) ${offs}`;
          break;
        case "right":
          this.label.style.top = "50%";
          this.label.style.left = "100%";
          this.label.style.transform = `translateY(-50%) ${offs}`;
          break;
        case "left":
          this.label.style.top = "50%";
          this.label.style.left = "0%";
          this.label.style.transform = `translate(-100%,-50%) ${offs}`;
          break;
        case "bottom":
          this.label.style.top = "100%";
          this.label.style.left = "50%";
          this.label.style.transform = `translateX(-50%) ${offs}`;
          break;
        case "top":
          this.label.style.top = "0%";
          this.label.style.left = "50%";
          this.label.style.transform = `translate(-50%,-100%) ${offs}`;
          break;
      }
    }

    /**
     * Handles pointer hover enter to schedule tooltip display.
     *
     * @since 1.0.0
     *
     * @param {MouseEvent} e Mouse over event.
     * @return {void}
     */
    pointerover( e ) {
      this.hover = 1;
      this.showtip( 0.6 );
    }

    /**
     * Handles pointer hover exit to hide the tooltip.
     *
     * @since 1.0.0
     *
     * @param {MouseEvent} e Mouse out event.
     * @return {void}
     */
    pointerout( e ) {
      this.hover = 0;
      this.showtip( 0 );
    }

    /**
     * Opens the MIDI Learn context menu on right-click if enabled.
     *
     * @since 1.0.0
     *
     * @param {MouseEvent} e Context menu event.
     * @return {void}
     */
    contextMenu( e ) {
      if ( window.webAudioControlsWidgetManager && this.midilearn ) {
        webAudioControlsWidgetManager.contextMenuOpen( e, this );
      }
      e.preventDefault();
      e.stopPropagation();
    }

    /**
     * Binds this widget to a specific MIDI channel and Control Change number.
     *
     * @since 1.0.0
     *
     * @param {number} channel Zero-based MIDI channel (0-15) or -1 for omni.
     * @param {number} cc      MIDI Control Change number (0-127).
     * @return {void}
     */
    setMidiController( channel, cc ) {
      if ( this.listeningToThisMidiController( channel, cc ) ) {
        return;
      }
      this.midiController = { "channel": channel, "cc": cc };
      console.log( "Added mapping for channel=" + channel + " cc=" + cc + " tooltip=" + this.tooltip );
    }

    /**
     * Checks whether this widget is currently mapped to the given MIDI channel and CC.
     *
     * @since 1.0.0
     *
     * @param {number} channel Zero-based MIDI channel (0-15).
     * @param {number} cc      MIDI Control Change number (0-127).
     * @return {boolean} True if mapped, false otherwise.
     */
    listeningToThisMidiController( channel, cc ) {
      const c = this.midiController;
      if ( ( c.channel === channel || c.channel < 0 ) && c.cc === cc ) {
        return true;
      }
      return false;
    }

    /**
     * Processes an incoming MIDI message for MIDI Learn assignment or value updates.
     *
     * @since 1.0.0
     *
     * @param {MIDIMessageEvent} event Incoming Web MIDI message event.
     * @return {void}
     */
    processMidiEvent( event ) {
      const channel = event.data[0] & 0xf;
      const controlNumber = event.data[1];
      if ( this.midiMode == "learn" ) {
        this.setMidiController( channel, controlNumber );
        webAudioControlsWidgetManager.contextMenuClose();
        this.midiMode = "normal";
        webAudioControlsWidgetManager.preserveMidiLearn();
      }
      if ( this.listeningToThisMidiController( channel, controlNumber ) ) {
        if ( this.tagName == "WEBAUDIO-SWITCH" ) {
          switch ( this.type ) {
            case "toggle":
              if ( event.data[2] >= 64 ) {
                this.setValue( 1 - this.value, true );
              }
              break;
            case "kick":
              this.setValue( event.data[2] >= 64 ? 1 : 0 );
              break;
            case "radio":
              let els = document.querySelectorAll( "webaudio-switch[type='radio'][group='" + this.group + "']" );
              for ( let i = 0; i < els.length; ++i ) {
                if ( els[i] == this ) {
                  els[i].setValue( 1 );
                } else {
                  els[i].setValue( 0 );
                }
              }
              break;
          }
        } else {
          const val = this.min + ( this.max - this.min ) * event.data[2] / 127;
          this.setValue( val, true );
        }
      }
    }
  }

  try {
    /**
     * Rotary knob custom element (`<webaudio-knob>`) supporting sprite sheets,
     * procedural SVG rendering, logarithmic scaling, and pointer/wheel/MIDI control.
     *
     * @since 1.0.0
     */
    customElements.define( "webaudio-knob", class WebAudioKnob extends WebAudioControlsWidget {
      /**
       * Initializes a new WebAudioKnob element instance.
       *
       * @since 1.0.0
       */
      constructor() {
        super();
      }

      /**
       * Lifecycle callback invoked when `<webaudio-knob>` is inserted into the DOM.
       * Sets up Shadow DOM, reactive properties, MIDI Learn bindings, and initial graphics.
       *
       * @since 1.0.0
       *
       * @return {void}
       */
      connectedCallback() {
        let root;
        if ( this.attachShadow ) {
          root = this.attachShadow( { mode: "open" } );
        } else {
          root = this;
        }
        root.innerHTML =
`<style>
${this.basestyle}
:host {
  display: inline-block;
  margin: 0;
  padding: 0;
  cursor: pointer;
  font-family: sans-serif;
  font-size: 11px;
}
.webaudio-knob-body {
  display: inline-block;
  position: relative;
  margin: 0;
  padding: 0;
  vertical-align: bottom;
  white-space: pre;
}
</style>
<div class='webaudio-knob-body' tabindex='1' touch-action='none'><div class='webaudioctrl-tooltip'></div><div part="label" class="webaudioctrl-label"><slot></slot></div></div>
`;
        this.elem = root.childNodes[2];
        this.ttframe = this.elem.firstChild;
        this.label = this.ttframe.nextSibling;
        this.enable = this.getAttr( "enable", 1 );
        this._src = this.getAttr( "src", opt.knobSrc );
        if ( ! this.hasOwnProperty( "src" ) ) {
          Object.defineProperty( this, "src", { get: () => { return this._src; }, set: ( v ) => { this._src = v; this.setupImage(); } } );
        }
        this._value = this.getAttr( "value", 0 );
        if ( ! this.hasOwnProperty( "value" ) ) {
          Object.defineProperty( this, "value", { get: () => { return this._value; }, set: ( v ) => { this._value = v; this.redraw(); } } );
        }
        this.defvalue = this.getAttr( "defvalue", this._value );
        this._min = this.getAttr( "min", 0 );
        if ( ! this.hasOwnProperty( "min" ) ) {
          Object.defineProperty( this, "min", { get: () => { return this._min; }, set: ( v ) => { this._min = +v; this.redraw(); } } );
        }
        this._max = this.getAttr( "max", 127 );
        if ( ! this.hasOwnProperty( "max" ) ) {
          Object.defineProperty( this, "max", { get: () => { return this._max; }, set: ( v ) => { this._max = +v; this.redraw(); } } );
        }
        this._step = this.getAttr( "step", 1 );
        if ( ! this.hasOwnProperty( "step" ) ) {
          Object.defineProperty( this, "step", { get: () => { return this._step; }, set: ( v ) => { this._step = +v; this.redraw(); } } );
        }
        this._sprites = this.getAttr( "sprites", opt.knobSprites );
        if ( ! this.hasOwnProperty( "sprites" ) ) {
          Object.defineProperty( this, "sprites", { get: () => { return this._sprites; }, set: ( v ) => { this._sprites = v; this.setupImage(); } } );
        }
        this._width = this.getAttr( "width", null );
        if ( ! this.hasOwnProperty( "width" ) ) {
          Object.defineProperty( this, "width", { get: () => { return this._width; }, set: ( v ) => { this._width = v; this.setupImage(); } } );
        }
        this._height = this.getAttr( "height", null );
        if ( ! this.hasOwnProperty( "height" ) ) {
          Object.defineProperty( this, "height", { get: () => { return this._height; }, set: ( v ) => { this._height = v; this.setupImage(); } } );
        }
        this._diameter = this.getAttr( "diameter", null );
        if ( ! this.hasOwnProperty( "diameter" ) ) {
          Object.defineProperty( this, "diameter", { get: () => { return this._diameter; }, set: ( v ) => { this._diameter = v; this.setupImage(); } } );
        }
        this._colors = this.getAttr( "colors", opt.knobColors );
        if ( ! this.hasOwnProperty( "colors" ) ) {
          Object.defineProperty( this, "colors", { get: () => { return this._colors; }, set: ( v ) => { this._colors = v; this.setupImage(); } } );
        }
        this.outline = this.getAttr( "outline", opt.outline );
        this.setupLabel();
        this.log = this.getAttr( "log", 0 );
        this.sensitivity = this.getAttr( "sensitivity", 1 );
        this.valuetip = this.getAttr( "valuetip", opt.valuetip );
        this.tooltip = this.getAttr( "tooltip", null );
        this.conv = this.getAttr( "conv", null );
        if ( this.conv ) {
          const x = this._value;
          this.convValue = eval( this.conv );
          if ( typeof( this.convValue ) == "function" ) {
            this.convValue = this.convValue( x );
          }
        } else {
          this.convValue = this._value;
        }
        this.midilearn = this.getAttr( "midilearn", opt.midilearn );
        this.midicc = this.getAttr( "midicc", null );
        this.midiController = {};
        this.midiMode = "normal";
        if ( this.midicc ) {
          let ch = parseInt( this.midicc.substring( 0, this.midicc.lastIndexOf( "." ) ) ) - 1;
          let cc = parseInt( this.midicc.substring( this.midicc.lastIndexOf( "." ) + 1 ) );
          this.setMidiController( ch, cc );
        }
        if ( this.midilearn && this.id ) {
          if ( webAudioControlsWidgetManager && webAudioControlsWidgetManager.midiLearnTable ) {
            const ml = webAudioControlsWidgetManager.midiLearnTable;
            for ( let i = 0; i < ml.length; ++i ) {
              if ( ml[i].id == this.id ) {
                this.setMidiController( ml[i].cc.channel, ml[i].cc.cc );
                break;
              }
            }
          }
        }
        this.setupImage();
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }
        this._setValue( this._value );
        this.coltab = [ "#e00", "#000", "#000" ];
        if ( window.webAudioControlsWidgetManager ) {
          window.webAudioControlsWidgetManager.addWidget( this );
        }
      }

      /**
       * Lifecycle callback invoked when `<webaudio-knob>` is removed from the DOM.
       *
       * @since 1.0.0
       *
       * @return {void}
       */
      disconnectedCallback() {}

      /**
       * Builds the procedural 101-frame SVG sprite sheet or loads an external sprite image.
       *
       * @since 1.0.0
       *
       * @return {void}
       */
      setupImage() {
        this.kw = this._width || this._diameter || opt.knobWidth || opt.knobDiameter;
        this.kh = this._height || this._diameter || opt.knobHeight || opt.knobDiameter;
        if ( ! this.src ) {
          if ( this.colors ) {
            this.coltab = this.colors.split( ";" );
          }
          if ( ! this.coltab ) {
            this.coltab = [ "#e00", "#000", "#000" ];
          }
          let svg =
`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="6464" preserveAspectRatio="none">
<defs>
  <filter id="f1">
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" />
  </filter>
  <radialGradient id="g1" cx="50%" cy="10%">
    <stop offset="0%" stop-color="${this.coltab[2]}"/>
    <stop offset="100%" stop-color="${this.coltab[1]}"/>
  </radialGradient>
  <linearGradient id="g2" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.3"/>
  </linearGradient>
  <g id="B">
    <circle cx="32" cy="32" r="31" fill="#000"/>
    <circle cx="32" cy="32" r="29" fill="url(#g1)"/>
    <circle cx="32" cy="32" r="29" fill="url(#g2)"/>
    <circle cx="32" cy="32" r="25" fill="${this.coltab[1]}" filter="url(#f1)"/>
    <circle cx="32" cy="32" r="29" fill="url(#g2)"/>
  </g>
  <line id="K" x1="32" y1="25" x2="32" y2="11" stroke-linecap="round" stroke-width="6" stroke="${this.coltab[0]}"/>
</defs>`;
          for ( let i = 0; i < 101; ++i ) {
            svg += `<use href="#B" y="${64 * i}"/><use href="#K" y="${64 * i}" transform="rotate(${( -135 + 270 * i / 101 ).toFixed( 2 )},32,${64 * i + 32})"/>`;
          }
          svg += "</svg>";
          this.elem.style.backgroundImage = "url(data:image/svg+xml;base64," + btoa( svg ) + ")";
          if ( this.kw == null ) {
            this.kw = 64;
          }
          if ( this.kh == null ) {
            this.kh = 64;
          }
          this.elem.style.backgroundSize = `${this.kw}px ${this.kh * 101}px`;
          this.elem.style.width = this.kw + "px";
          this.elem.style.height = this.kh + "px";
          this.style.height = this.kh + "px";
          this.fireflag = true;
          this.redraw();
          return;
        } else {
          this.img = new Image();
          this.img.onload = () => {
            this.elem.style.backgroundImage = "url(" + ( this.src ) + ")";
            if ( this._sprites == null ) {
              this._sprites = this.img.height / this.img.width - 1;
            } else {
              this._sprites = +this._sprites;
            }
            if ( this.kw == null ) {
              this.kw = this.img.width;
            }
            if ( this.kh == null ) {
              this.kh = this.img.height / ( this.sprites + 1 );
            }
            if ( ! this.sprites ) {
              this.elem.style.backgroundSize = "100% 100%";
            } else {
              this.elem.style.backgroundSize = `${this.kw}px ${this.kh * ( this.sprites + 1 )}px`;
            }
            this.elem.style.width = this.kw + "px";
            this.elem.style.height = this.kh + "px";
            this.style.height = this.kh + "px";
            this.redraw();
          };
          this.img.src = this.src;
        }
      }

      /**
       * Updates the sprite sheet vertical offset or CSS rotation angle to reflect current value.
       *
       * @since 1.0.0
       *
       * @return {void}
       */
      redraw() {
        let ratio;
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }
        if ( this.value < this.min ) {
          this.value = this.min;
        }
        if ( this.value > this.max ) {
          this.value = this.max;
        }
        if ( this.log ) {
          ratio = Math.log( this.value / this.min ) / Math.log( this.max / this.min );
        } else {
          ratio = ( this.value - this.min ) / ( this.max - this.min );
        }
        let style = this.elem.style;
        let sp = this.src ? this.sprites : 100;
        if ( sp >= 1 ) {
          let offset = ( sp * ratio ) | 0;
          style.backgroundPosition = "0px " + ( -offset * this.kh ) + "px";
          style.transform = "rotate(0deg)";
        } else {
          let deg = 270 * ( ratio - 0.5 );
          style.backgroundPosition = "0px 0px";
          style.transform = "rotate(" + deg + "deg)";
        }
      }

      /**
       * Quantizes and clamps a candidate value, updates display conversion, and redraws.
       *
       * @since 1.0.0
       *
       * @param {number} v Candidate numeric value.
       * @return {number} 1 if the value changed, 0 otherwise.
       */
      _setValue( v ) {
        if ( this.step ) {
          v = ( Math.round( ( v - this.min ) / this.step ) ) * this.step + this.min;
        }
        this._value = Math.min( this.max, Math.max( this.min, v ) );
        if ( this._value != this.oldvalue ) {
          this.fireflag = true;
          this.oldvalue = this._value;
          if ( this.conv ) {
            const x = this._value;
            this.convValue = eval( this.conv );
            if ( typeof( this.convValue ) == "function" ) {
              this.convValue = this.convValue( x );
            }
          } else {
            this.convValue = this._value;
          }
          if ( typeof( this.convValue ) == "number" ) {
            this.convValue = this.convValue.toFixed( this.digits );
          }
          this.redraw();
          this.showtip( 0 );
          return 1;
        }
        return 0;
      }

      /**
       * Sets the knob value programmatically and optionally dispatches 'input' and 'change' events.
       *
       * @since 1.0.0
       *
       * @param {number}  v Target numeric value.
       * @param {boolean} f Whether to fire DOM 'input' and 'change' events.
       * @return {void}
       */
      setValue( v, f ) {
        if ( this._setValue( v ) && f ) {
          this.sendEvent( "input" );
          this.sendEvent( "change" );
        }
      }

      /**
       * Handles ArrowUp and ArrowDown keyboard steps when the knob is focused.
       *
       * @since 1.0.0
       *
       * @param {KeyboardEvent} e Keyboard event object.
       * @return {void}
       */
      keydown( e ) {
        let delta = this.step;
        if ( delta == 0 ) {
          delta = 1;
        }
        switch ( e.key ) {
          case "ArrowUp":
            this.setValue( this.value + delta, true );
            break;
          case "ArrowDown":
            this.setValue( this.value - delta, true );
            break;
          default:
            return;
        }
        e.preventDefault();
        e.stopPropagation();
      }

      /**
       * Adjusts the knob value on mouse wheel scroll, supporting Shift fine-tuning and log mode.
       *
       * @since 1.0.0
       *
       * @param {WheelEvent} e Mouse wheel event object.
       * @return {void}
       */
      wheel( e ) {
        if ( ! this.enable ) {
          return;
        }
        if ( this.log ) {
          let r = Math.log( this.value / this.min ) / Math.log( this.max / this.min );
          let d = ( e.deltaY > 0 ? -0.01 : 0.01 );
          if ( ! e.shiftKey ) {
            d *= 5;
          }
          r += d;
          this.setValue( this.min * Math.pow( this.max / this.min, r ), true );
        } else {
          let delta = Math.max( this.step, ( this.max - this.min ) * 0.05 );
          if ( e.shiftKey ) {
            delta = this.step ? this.step : 1;
          }
          delta = e.deltaY > 0 ? -delta : delta;
          this.setValue( +this.value + delta, true );
        }
        e.preventDefault();
        e.stopPropagation();
      }

      /**
       * Initiates mouse or touch drag tracking on the knob, including Ctrl/Meta reset to default.
       *
       * @since 1.0.0
       *
       * @param {MouseEvent|TouchEvent} ev Pointer down event object.
       * @return {boolean|void} False when pointer capture begins.
       */
      pointerdown( ev ) {
        if ( ! this.enable ) {
          return;
        }
        let e = ev;
        if ( ev.touches ) {
          e = ev.changedTouches[0];
          this.identifier = e.identifier;
        } else {
          if ( e.buttons != 1 && e.button != 0 ) {
            return;
          }
        }
        this.elem.focus();
        this.drag = 1;
        this.showtip( 0 );
        this.oldvalue = this._value;

        let pointermove = ( ev ) => {
          let e = ev;
          if ( ev.touches ) {
            for ( let i = 0; i < ev.touches.length; ++i ) {
              if ( ev.touches[i].identifier == this.identifier ) {
                e = ev.touches[i];
                break;
              }
            }
          }
          if ( this.lastShift !== e.shiftKey ) {
            this.lastShift = e.shiftKey;
            this.startPosX = e.pageX;
            this.startPosY = e.pageY;
            this.startVal = this.value;
          }
          let offset = ( this.startPosY - e.pageY - this.startPosX + e.pageX ) * this.sensitivity;
          if ( this.log ) {
            let r = Math.log( this.startVal / this.min ) / Math.log( this.max / this.min );
            r += offset / ( ( e.shiftKey ? 4 : 1 ) * 128 );
            if ( r < 0 ) {
              r = 0;
            }
            if ( r > 1 ) {
              r = 1;
            }
            this._setValue( this.min * Math.pow( this.max / this.min, r ) );
          } else {
            this._setValue( this.min + ( ( ( ( this.startVal + ( this.max - this.min ) * offset / ( ( e.shiftKey ? 4 : 1 ) * 128 ) ) - this.min ) / this.step ) | 0 ) * this.step );
          }
          if ( this.fireflag ) {
            this.sendEvent( "input" );
            this.fireflag = false;
          }
          if ( e.preventDefault ) {
            e.preventDefault();
          }
          if ( e.stopPropagation ) {
            e.stopPropagation();
          }
          return false;
        };

        let pointerup = ( ev ) => {
          let e = ev;
          if ( ev.touches ) {
            for ( let i = 0; ; ) {
              if ( ev.changedTouches[i].identifier == this.identifier ) {
                break;
              }
              if ( ++i >= ev.changedTouches.length ) {
                return;
              }
            }
          }
          this.drag = 0;
          this.showtip( 0 );
          this.startPosX = this.startPosY = null;
          window.removeEventListener( "mousemove", pointermove );
          window.removeEventListener( "touchmove", pointermove, { passive: false } );
          window.removeEventListener( "mouseup", pointerup );
          window.removeEventListener( "touchend", pointerup );
          window.removeEventListener( "touchcancel", pointerup );
          document.body.removeEventListener( "touchstart", preventScroll, { passive: false } );
          this.sendEvent( "change" );
        };

        let preventScroll = ( e ) => {
          e.preventDefault();
        };

        if ( e.ctrlKey || e.metaKey ) {
          this.setValue( this.defvalue, true );
        } else {
          this.startPosX = e.pageX;
          this.startPosY = e.pageY;
          this.startVal = this.value;
          window.addEventListener( "mousemove", pointermove );
          window.addEventListener( "touchmove", pointermove, { passive: false } );
        }
        window.addEventListener( "mouseup", pointerup );
        window.addEventListener( "touchend", pointerup );
        window.addEventListener( "touchcancel", pointerup );
        document.body.addEventListener( "touchstart", preventScroll, { passive: false } );
        ev.preventDefault();
        ev.stopPropagation();
        return false;
      }
    } );
  } catch ( error ) {
    console.log( "webaudio-knob already defined" );
  }

/**
 * Custom element `<webaudio-slider>` providing a horizontal or vertical audio fader control.
 *
 * @since 1.0.0
 */
try {
  customElements.define(
    'webaudio-slider',
    /**
     * WebAudioSlider component class.
     *
     * @since 1.0.0
     * @extends WebAudioControlsWidget
     */
    class WebAudioSlider extends WebAudioControlsWidget {
      /**
       * Initializes a new WebAudioSlider instance.
       *
       * @since 1.0.0
       */
      constructor() {
        super();
      }

      /**
       * Lifecycle callback invoked when the slider element is inserted into the DOM.
       * Builds Shadow DOM markup, initializes reactive properties, and registers MIDI Learn bindings.
       *
       * @since 1.0.0
       * @return {void}
       */
      connectedCallback() {
        let root;
        if ( this.attachShadow ) {
          root = this.attachShadow( { mode: 'open' } );
        } else {
          root = this;
        }
        root.innerHTML =
`<style>
${ this.basestyle }
:host{
  display:inline-block;
  position:relative;
  margin:0;
  padding:0;
  font-family: sans-serif;
  font-size: 11px;
  cursor:pointer;
}
.webaudio-slider-body{
  display:inline-block;
  position:relative;
  margin:0;
  padding:0;
  vertical-align:bottom;
  white-space:pre;
}
.webaudio-slider-knob{
  display:inline-block;
  position:absolute;
  margin:0;
  padding:0;
}
</style>
<div class='webaudio-slider-body' tabindex='1' touch-action='none'><div class='webaudio-slider-knob' touch-action='none'></div><div class='webaudioctrl-tooltip'></div><div part="label" class="webaudioctrl-label"><slot></slot></div></div>
`;
        this.elem    = root.childNodes[ 2 ];
        this.knob    = this.elem.firstChild;
        this.ttframe = this.knob.nextSibling;
        this.label   = this.ttframe.nextSibling;
        this.enable  = this.getAttr( 'enable', 1 );
        this.tracking = this.getAttr( 'tracking', 'rel' );

        this._src = this.getAttr( 'src', opt.sliderSrc );
        if ( ! this.hasOwnProperty( 'src' ) ) {
          Object.defineProperty(
            this,
            'src',
            {
              get: () => {
                return this._src;
              },
              set: ( v ) => {
                this._src = v;
                this.setupImage();
              },
            }
          );
        }

        this._knobsrc = this.getAttr( 'knobsrc', opt.sliderKnobSrc );
        if ( ! this.hasOwnProperty( 'knobsrc' ) ) {
          Object.defineProperty(
            this,
            'knobsrc',
            {
              get: () => {
                return this._knobsrc;
              },
              set: ( v ) => {
                this._knobsrc = v;
                this.setupImage();
              },
            }
          );
        }

        this._value = this.getAttr( 'value', 0 );
        if ( ! this.hasOwnProperty( 'value' ) ) {
          Object.defineProperty(
            this,
            'value',
            {
              get: () => {
                return this._value;
              },
              set: ( v ) => {
                this._value = v;
                this.redraw();
              },
            }
          );
        }

        this.defvalue = this.getAttr( 'defvalue', this._value );

        this._min = this.getAttr( 'min', 0 );
        if ( ! this.hasOwnProperty( 'min' ) ) {
          Object.defineProperty(
            this,
            'min',
            {
              get: () => {
                return this._min;
              },
              set: ( v ) => {
                this._min = v;
                this.redraw();
              },
            }
          );
        }

        this._max = this.getAttr( 'max', 100 );
        if ( ! this.hasOwnProperty( 'max' ) ) {
          Object.defineProperty(
            this,
            'max',
            {
              get: () => {
                return this._max;
              },
              set: ( v ) => {
                this._max = v;
                this.redraw();
              },
            }
          );
        }

        this._step = this.getAttr( 'step', 1 );
        if ( ! this.hasOwnProperty( 'step' ) ) {
          Object.defineProperty(
            this,
            'step',
            {
              get: () => {
                return this._step;
              },
              set: ( v ) => {
                this._step = v;
                this.redraw();
              },
            }
          );
        }

        this._sprites = this.getAttr( 'sprites', 0 );
        if ( ! this.hasOwnProperty( 'sprites' ) ) {
          Object.defineProperty(
            this,
            'sprites',
            {
              get: () => {
                return this._sprites;
              },
              set: ( v ) => {
                this._sprites = v;
                this.setupImage();
              },
            }
          );
        }

        this._direction = this.getAttr( 'direction', null );
        if ( ! this.hasOwnProperty( 'direction' ) ) {
          Object.defineProperty(
            this,
            'direction',
            {
              get: () => {
                return this._direction;
              },
              set: ( v ) => {
                this._direction = v;
                this.setupImage();
              },
            }
          );
        }

        this.log = this.getAttr( 'log', 0 );

        this._width = this.getAttr( 'width', opt.sliderWidth );
        if ( ! this.hasOwnProperty( 'width' ) ) {
          Object.defineProperty(
            this,
            'width',
            {
              get: () => {
                return this._width;
              },
              set: ( v ) => {
                this._width = v;
                this.setupImage();
              },
            }
          );
        }

        this._height = this.getAttr( 'height', opt.sliderHeight );
        if ( ! this.hasOwnProperty( 'height' ) ) {
          Object.defineProperty(
            this,
            'height',
            {
              get: () => {
                return this._height;
              },
              set: ( v ) => {
                this._height = v;
                this.setupImage();
              },
            }
          );
        }

        this._knobwidth = this.getAttr( 'knobwidth', opt.sliderKnobWidth );
        if ( ! this.hasOwnProperty( 'knobwidth' ) ) {
          Object.defineProperty(
            this,
            'knobwidth',
            {
              get: () => {
                return this._knobwidth;
              },
              set: ( v ) => {
                this._knobwidth = v;
                this.setupImage();
              },
            }
          );
        }

        this._knobheight = this.getAttr( 'knobheight', opt.sliderKnobHeight );
        if ( ! this.hasOwnProperty( 'knobheight' ) ) {
          Object.defineProperty(
            this,
            'knobheight',
            {
              get: () => {
                return this._knobheight;
              },
              set: ( v ) => {
                this._knobheight = v;
                this.setupImage();
              },
            }
          );
        }

        this._ditchlength = this.getAttr( 'ditchlength', opt.sliderDitchlength );
        if ( ! this.hasOwnProperty( 'ditchlength' ) ) {
          Object.defineProperty(
            this,
            'ditchlength',
            {
              get: () => {
                return this._ditchlength;
              },
              set: ( v ) => {
                this._ditchlength = v;
                this.setupImage();
              },
            }
          );
        }

        this._colors = this.getAttr( 'colors', opt.sliderColors );
        if ( ! this.hasOwnProperty( 'colors' ) ) {
          Object.defineProperty(
            this,
            'colors',
            {
              get: () => {
                return this._colors;
              },
              set: ( v ) => {
                this._colors = v;
                this.setupImage();
              },
            }
          );
        }

        this.outline = this.getAttr( 'outline', opt.outline );
        this.setupLabel();
        this.sensitivity = this.getAttr( 'sensitivity', 1 );
        this.valuetip    = this.getAttr( 'valuetip', opt.valuetip );
        this.tooltip     = this.getAttr( 'tooltip', null );
        this.conv        = this.getAttr( 'conv', null );
        if ( this.conv ) {
          const x = this._value;
          this.convValue = eval( this.conv );
          if ( typeof this.convValue === 'function' ) {
            this.convValue = this.convValue( x );
          }
        } else {
          this.convValue = this._value;
        }

        this.midilearn      = this.getAttr( 'midilearn', opt.midilearn );
        this.midicc         = this.getAttr( 'midicc', null );
        this.midiController = {};
        this.midiMode       = 'normal';
        if ( this.midicc ) {
          const ch = parseInt( this.midicc.substring( 0, this.midicc.lastIndexOf( '.' ) ) ) - 1;
          const cc = parseInt( this.midicc.substring( this.midicc.lastIndexOf( '.' ) + 1 ) );
          this.setMidiController( ch, cc );
        }
        if ( this.midilearn && this.id ) {
          if ( webAudioControlsWidgetManager && webAudioControlsWidgetManager.midiLearnTable ) {
            const ml = webAudioControlsWidgetManager.midiLearnTable;
            for ( let i = 0; i < ml.length; ++i ) {
              if ( ml[ i ].id == this.id ) {
                this.setMidiController( ml[ i ].cc.channel, ml[ i ].cc.cc );
                break;
              }
            }
          }
        }

        this.setupImage();
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }
        this.fireflag = true;
        if ( window.webAudioControlsWidgetManager ) {
          window.webAudioControlsWidgetManager.addWidget( this );
        }
        this.elem.onclick = ( e ) => {
          e.stopPropagation();
        };
      }

      /**
       * Lifecycle callback invoked when the slider element is removed from the DOM.
       *
       * @since 1.0.0
       * @return {void}
       */
      disconnectedCallback() {}

      /**
       * Configures the background track and fader thumb images, falling back to procedurally
       * generated inline SVG graphics when custom image URLs are not provided.
       *
       * @since 1.0.0
       * @return {void}
       */
      setupImage() {
        this.coltab  = this.colors.split( ';' );
        this.bodyimg = new Image();
        this.knobimg = new Image();
        this.srcurl  = null;
        if ( this.src == null || this.src == '' ) {
          this.sw = +this._width;
          this.sh = +this.height;
          if ( this._direction == 'horz' ) {
            if ( this._width == null ) {
              this.sw = 128;
            }
            if ( this._height == null ) {
              this.sh = 24;
            }
          } else if ( this._direction == 'vert' ) {
            if ( this._width == null ) {
              this.sw = 24;
            }
            if ( this._height == null ) {
              this.sh = 128;
            }
          } else {
            if ( this._width == null ) {
              this.sw = 128;
            }
            if ( this._height == null ) {
              this.sh = 24;
            }
          }
          const r       = Math.min( this.sw, this.sh ) * 0.5;
          const svgbody =
`<svg xmlns="http://www.w3.org/2000/svg" width="${ this.sw }" height="${ this.sh }" preserveAspectRatio="none">
<defs>
  <filter id="f1">
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" />
  </filter>
  <linearGradient id="g1" x1="0%" y1="0%" ${ ( this.sw > this.sh ) ? 'x2="0%" y2="100%"' : 'x2="100%" y2="0%"' }>
    <stop offset="0%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.3"/>
  </linearGradient>
</defs>
<rect x="1" y="1" rx="${ r }" ry="${ r }" width="${ this.sw - 2 }" height="${ this.sh - 2 }" fill="#000"/>
<rect x="3" y="3" rx="${ r }" ry="${ r }" width="${ this.sw - 6 }" height="${ this.sh - 6 }" fill="${ this.coltab[ 1 ] }" filter="url(#f1)"/>
<rect x="1" y="1" rx="${ r }" ry="${ r }" width="${ this.sw - 2 }" height="${ this.sh - 2 }" fill="url(#g1)"/>
</svg>`;
          this.srcurl = 'data:image/svg+xml;base64,' + btoa( svgbody );
        } else {
          this.srcurl = this.src;
        }

        this.bodyimg.onload = () => {
          if ( this.src != '' ) {
            this.elem.style.backgroundImage = 'url(' + this.srcurl + ')';
          }
          this.sw = +this._width;
          this.sh = +this._height;
          if ( this._width == null ) {
            this.sw = this.bodyimg.width;
          }
          if ( this._height == null ) {
            this.sh = this.bodyimg.height;
          }
          if ( this.dr == null ) {
            if ( this.sw > this.sh ) {
              this.dr = 'horz';
            } else {
              this.dr = 'vert';
            }
          }
          this.kw = +this._knobwidth;
          this.kh = +this._knobheight;
          if ( this._knobsrc == null ) {
            if ( this._knobwidth == null ) {
              this.kw = Math.min( this.sw, this.sh );
            }
            if ( this._knobheight == null ) {
              this.kh = Math.min( this.sw, this.sh );
            }
            const mm      = Math.min( this.kw, this.kh ) * 0.5;
            const kw2     = Math.max( 1, this.kw - 12 );
            const kh2     = Math.max( 1, this.kh - 12 );
            const svgknob =
`<svg xmlns="http://www.w3.org/2000/svg" width="${ this.kw }" height="${ this.kh }" preserveAspectRatio="none">
<defs>
  <filter id="f1">
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" />
  </filter>
  <linearGradient id="g1" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="${ this.coltab[ 2 ] }"/>
    <stop offset="50%" stop-color="${ this.coltab[ 0 ] }"/>
    <stop offset="100%" stop-color="${ this.coltab[ 0 ] }" stop-opacity="0.5"/>
  </linearGradient>
  <linearGradient id="g2" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="${ this.coltab[ 0 ] }"/>
    <stop offset="100%" stop-color="${ this.coltab[ 0 ] }"/>
  </linearGradient>
  <linearGradient id="g3" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.3"/>
  </linearGradient>
</defs>
<rect x="2" y="2" width="${ this.kw - 4 }" height="${ this.kh - 4 }" rx="${ mm }" ry="${ mm }" fill="#000"/>
<rect x="3" y="3" width="${ this.kw - 6 }" height="${ this.kh - 6 }" rx="${ mm }" ry="${ mm }" fill="url(#g1)"/>
<rect x="6" y="6" width="${ kw2 }" height="${ kh2 }" rx="${ mm }" ry="${ mm }" fill="url(#g2)" filter="url(#f1)"/>
<rect x="3" y="3" width="${ this.kw - 6 }" height="${ this.kh - 6 }" rx="${ mm }" ry="${ mm }" fill="url(#g3)"/>
</svg>`;
            this.knobsrcurl = 'data:image/svg+xml;base64,' + btoa( svgknob );
          } else {
            this.knobsrcurl = this.knobsrc;
          }

          this.knobimg.onload = () => {
            this.knob.style.backgroundImage = 'url(' + this.knobsrcurl + ')';
            if ( this._knobwidth == null ) {
              this.kw = this.knobimg.width;
            }
            if ( this._knobheight == null ) {
              this.kh = this.knobimg.height;
            }
            this.dlen = this.ditchlength;
            if ( this.dlen == null ) {
              if ( this.dr == 'horz' ) {
                this.dlen = this.sw - this.kw;
              } else {
                this.dlen = this.sh - this.kh;
              }
            }
            this.knob.style.backgroundSize = '100% 100%';
            this.knob.style.width          = this.kw + 'px';
            this.knob.style.height         = this.kh + 'px';
            this.elem.style.backgroundSize = '100% 100%';
            this.elem.style.width          = this.sw + 'px';
            this.elem.style.height         = this.sh + 'px';
            this.redraw();
          };
          this.knobimg.src = this.knobsrcurl;
        };
        this.bodyimg.src = this.srcurl;
      }

      /**
       * Recalculates and updates the fader thumb position along the horizontal or vertical axis.
       *
       * @since 1.0.0
       * @return {void}
       */
      redraw() {
        let ratio;
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }
        if ( this.value < this.min ) {
          this.value = this.min;
        }
        if ( this.value > this.max ) {
          this.value = this.max;
        }
        if ( this.log ) {
          ratio = Math.log( this.value / this.min ) / Math.log( this.max / this.min );
        } else {
          ratio = ( this.value - this.min ) / ( this.max - this.min );
        }
        const style = this.knob.style;
        if ( this.dr == 'horz' ) {
          style.top   = ( this.sh - this.kh ) * 0.5 + 'px';
          style.left  = ( ( this.sw - this.kw - this.dlen ) * 0.5 + ratio * this.dlen ) + 'px';
          this.sensex = 1;
          this.sensey = 0;
        } else {
          style.left  = ( this.sw - this.kw ) * 0.5 + 'px';
          style.top   = ( ( this.sh - this.kh - this.dlen ) * 0.5 + ( 1 - ratio ) * this.dlen ) + 'px';
          this.sensex = 0;
          this.sensey = 1;
        }
      }

      /**
       * Quantizes and clamps the slider value, updating converted display text and visual state.
       *
       * @since 1.0.0
       * @param {number} v Target raw value.
       * @return {number} 1 if the value changed, 0 otherwise.
       */
      _setValue( v ) {
        v           = ( Math.round( ( v - this.min ) / this.step ) ) * this.step + this.min;
        this._value = Math.min( this.max, Math.max( this.min, v ) );
        if ( this._value != this.oldvalue ) {
          this.oldvalue = this._value;
          this.fireflag = true;
          if ( this.conv ) {
            const x        = this._value;
            this.convValue = eval( this.conv );
            if ( typeof this.convValue === 'function' ) {
              this.convValue = this.convValue( x );
            }
          } else {
            this.convValue = this._value;
          }
          if ( typeof this.convValue === 'number' ) {
            this.convValue = this.convValue.toFixed( this.digits );
          }
          this.redraw();
          this.showtip( 0 );
          return 1;
        }
        return 0;
      }

      /**
       * Sets the slider value programmatically and optionally dispatches input/change events.
       *
       * @since 1.0.0
       * @param {number}  v New slider value.
       * @param {boolean} f Whether to dispatch `input` and `change` DOM events.
       * @return {void}
       */
      setValue( v, f ) {
        if ( this._setValue( v ) && f ) {
          this.sendEvent( 'input' );
          this.sendEvent( 'change' );
        }
      }

      /**
       * Handles ArrowUp and ArrowDown keyboard navigation to step the slider value.
       *
       * @since 1.0.0
       * @param {KeyboardEvent} e Keyboard event object.
       * @return {void}
       */
      keydown( e ) {
        let delta = this.step;
        if ( delta == 0 ) {
          delta = 1;
        }
        switch ( e.key ) {
          case 'ArrowUp':
            this.setValue( this.value + delta, true );
            break;
          case 'ArrowDown':
            this.setValue( this.value - delta, true );
            break;
          default:
            return;
        }
        e.preventDefault();
        e.stopPropagation();
      }

      /**
       * Adjusts the slider value using mouse wheel scroll events, supporting Shift fine-tuning.
       *
       * @since 1.0.0
       * @param {WheelEvent} e Mouse wheel event object.
       * @return {void}
       */
      wheel( e ) {
        if ( ! this.enable ) {
          return;
        }
        if ( this.log ) {
          let r = Math.log( this.value / this.min ) / Math.log( this.max / this.min );
          let d = ( e.deltaY > 0 ? -0.01 : 0.01 );
          if ( ! e.shiftKey ) {
            d *= 5;
          }
          r += d;
          this.setValue( this.min * Math.pow( this.max / this.min, r ), true );
        } else {
          let delta = Math.max( this.step, ( this.max - this.min ) * 0.05 );
          if ( e.shiftKey ) {
            delta = this.step ? this.step : 1;
          }
          delta = e.deltaY > 0 ? -delta : delta;
          this.setValue( +this.value + delta, true );
        }
        e.preventDefault();
        e.stopPropagation();
      }

      /**
       * Handles mouse and touch pointer-down interactions in either relative or absolute tracking mode.
       *
       * @since 1.0.0
       * @param {MouseEvent|TouchEvent} ev Pointer down event object.
       * @return {boolean|undefined} False when handled, undefined when ignored.
       */
      pointerdown( ev ) {
        if ( ! this.enable ) {
          return;
        }
        let e = ev;
        if ( ev.touches ) {
          e               = ev.changedTouches[ 0 ];
          this.identifier = e.identifier;
        } else if ( e.buttons != 1 && e.button != 0 ) {
          return;
        }
        this.elem.focus();
        this.drag = 1;
        this.showtip( 0 );

        /**
         * Updates the slider value as the pointer moves.
         *
         * @since 1.0.0
         * @param {MouseEvent|TouchEvent} ev Move event object.
         * @return {boolean} Always false to suppress default browser drag behavior.
         */
        const pointermove = ( ev ) => {
          let e = ev;
          if ( ev.touches ) {
            for ( let i = 0; i < ev.touches.length; ++i ) {
              if ( ev.touches[ i ].identifier == this.identifier ) {
                e = ev.touches[ i ];
                break;
              }
            }
          }
          if ( this.lastShift !== e.shiftKey ) {
            this.lastShift = e.shiftKey;
            this.startPosX = e.pageX;
            this.startPosY = e.pageY;
            this.startVal  = this.value;
          }
          if ( this.tracking == 'abs' ) {
            const rc = this.getBoundingClientRect();
            let val;
            if ( this.dr == 'horz' ) {
              val = Math.max( 0, Math.min( 1, ( e.pageX - rc.left - window.pageXOffset - this.kw * 0.5 ) / ( this.width - this.kw ) ) );
            } else {
              val = 1 - Math.max( 0, Math.min( 1, ( e.pageY - rc.top - window.pageYOffset - this.kh * 0.5 ) / ( this.height - this.kh ) ) );
            }
            if ( this.log ) {
              this._setValue( this.min * Math.pow( this.max / this.min, val ) );
            } else {
              this._setValue( this.min + ( this.max - this.min ) * val );
            }
          } else {
            const offset = ( ( this.startPosY - e.pageY ) * this.sensey - ( this.startPosX - e.pageX ) * this.sensex ) * this.sensitivity;
            if ( this.log ) {
              let r = Math.log( this.startVal / this.min ) / Math.log( this.max / this.min );
              r    += offset / ( ( e.shiftKey ? 4 : 1 ) * 128 );
              if ( r < 0 ) {
                r = 0;
              }
              if ( r > 1 ) {
                r = 1;
              }
              this._setValue( this.min * Math.pow( this.max / this.min, r ) );
            } else {
              this._setValue( this.min + ( ( ( ( this.startVal + ( this.max - this.min ) * offset / ( ( e.shiftKey ? 4 : 1 ) * this.dlen ) ) - this.min ) / this.step ) | 0 ) * this.step );
            }
          }
          if ( this.fireflag ) {
            this.sendEvent( 'input' );
            this.fireflag = false;
          }
          if ( e.preventDefault ) {
            e.preventDefault();
          }
          if ( e.stopPropagation ) {
            e.stopPropagation();
          }
          return false;
        };

        /**
         * Cleans up drag listeners and dispatches the final `change` event on pointer release.
         *
         * @since 1.0.0
         * @param {MouseEvent|TouchEvent} ev Release event object.
         * @return {void}
         */
        const pointerup = ( ev ) => {
          if ( ev.touches ) {
            for ( let i = 0; ; ) {
              if ( ev.changedTouches[ i ].identifier == this.identifier ) {
                break;
              }
              if ( ++i >= ev.changedTouches.length ) {
                return;
              }
            }
          }
          this.drag = 0;
          this.showtip( 0 );
          this.startPosX = this.startPosY = null;
          window.removeEventListener( 'mousemove', pointermove );
          window.removeEventListener( 'touchmove', pointermove, { passive: false } );
          window.removeEventListener( 'mouseup', pointerup );
          window.removeEventListener( 'touchend', pointerup );
          window.removeEventListener( 'touchcancel', pointerup );
          document.body.removeEventListener( 'touchstart', preventScroll, { passive: false } );
          this.sendEvent( 'change' );
        };

        /**
         * Prevents viewport touch scrolling while dragging the slider.
         *
         * @since 1.0.0
         * @param {TouchEvent} e Touch event object.
         * @return {void}
         */
        const preventScroll = ( e ) => {
          e.preventDefault();
        };

        if ( e.touches ) {
          e = e.touches[ 0 ];
        }
        if ( e.ctrlKey || e.metaKey ) {
          this.setValue( this.defvalue, true );
        } else {
          this.startPosX = e.pageX;
          this.startPosY = e.pageY;
          this.startVal  = this.value;
          window.addEventListener( 'mousemove', pointermove );
          window.addEventListener( 'touchmove', pointermove, { passive: false } );
          pointermove( ev );
        }
        window.addEventListener( 'mouseup', pointerup );
        window.addEventListener( 'touchend', pointerup );
        window.addEventListener( 'touchcancel', pointerup );
        document.body.addEventListener( 'touchstart', preventScroll, { passive: false } );
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }
  );
} catch ( error ) {
  console.log( 'webaudio-slider already defined' );
}
try {
  customElements.define(
    'webaudio-switch',
    /**
     * Custom HTML element implementing a rotary/push switch control (`<webaudio-switch>`).
     *
     * Supports `toggle`, `kick` (momentary), and `radio` group operating modes,
     * procedural dual-state SVG generation, sprite sheets, and MIDI CC mapping.
     *
     * @since 1.0.0
     * @extends WebAudioControlsWidget
     */
    class WebAudioSwitch extends WebAudioControlsWidget {
      /**
       * Initializes the switch custom element instance.
       *
       * @since 1.0.0
       */
      constructor() {
        super();
      }

      /**
       * Lifecycle callback invoked when the element is inserted into the DOM.
       *
       * Builds the Shadow DOM structure, defines reactive attribute accessors,
       * restores MIDI Learn mappings, and registers the switch with the manager.
       *
       * @since 1.0.0
       * @return {void}
       */
      connectedCallback() {
        let root;
        if ( this.attachShadow ) {
          root = this.attachShadow( { mode: 'open' } );
        } else {
          root = this;
        }
        root.innerHTML =
`<style>
${ this.basestyle }
:host{
  display:inline-block;
  position:relative;
  margin:0;
  padding:0;
  font-family: sans-serif;
  font-size: 11px;
  cursor:pointer;
}
.webaudio-switch-body{
  display:inline-block;
  position:relative;
  margin:0;
  padding:0;
  vertical-align:bottom;
  white-space:pre;
}
.webaudioctrl-label{
  position:absolute;
  left:50%;
  top:50%;
}
</style>
<div class='webaudio-switch-body' tabindex='1' touch-action='none'><div class='webaudioctrl-tooltip'></div><div part="label" class="webaudioctrl-label"><slot></slot></div></div>
`;
        this.elem    = root.childNodes[ 2 ];
        this.ttframe = this.elem.firstChild;
        this.label   = this.ttframe.nextSibling;
        this.enable  = this.getAttr( 'enable', 1 );

        this._src = this.getAttr( 'src', null );
        if ( ! this.hasOwnProperty( 'src' ) ) {
          Object.defineProperty(
            this,
            'src',
            {
              get: () => {
                return this._src;
              },
              set: ( v ) => {
                this._src = v;
                this.setupImage();
              },
            }
          );
        }

        this._value = this.getAttr( 'value', 0 );
        if ( ! this.hasOwnProperty( 'value' ) ) {
          Object.defineProperty(
            this,
            'value',
            {
              get: () => {
                return this._value;
              },
              set: ( v ) => {
                this._value = v;
                this.redraw();
              },
            }
          );
        }

        this.defvalue = this.getAttr( 'defvalue', this._value );
        this.type     = this.getAttr( 'type', 'toggle' );
        this.group    = this.getAttr( 'group', '' );

        this._width = this.getAttr( 'width', null );
        if ( ! this.hasOwnProperty( 'width' ) ) {
          Object.defineProperty(
            this,
            'width',
            {
              get: () => {
                return this._width;
              },
              set: ( v ) => {
                this._width = v;
                this.setupImage();
              },
            }
          );
        }

        this._height = this.getAttr( 'height', null );
        if ( ! this.hasOwnProperty( 'height' ) ) {
          Object.defineProperty(
            this,
            'height',
            {
              get: () => {
                return this._height;
              },
              set: ( v ) => {
                this._height = v;
                this.setupImage();
              },
            }
          );
        }

        this._diameter = this.getAttr( 'diameter', null );
        if ( ! this.hasOwnProperty( 'diameter' ) ) {
          Object.defineProperty(
            this,
            'diameter',
            {
              get: () => {
                return this._diameter;
              },
              set: ( v ) => {
                this._diameter = v;
                this.setupImage();
              },
            }
          );
        }

        this.invert = this.getAttr( 'invert', 0 );

        this._colors = this.getAttr( 'colors', opt.switchColors );
        if ( ! this.hasOwnProperty( 'colors' ) ) {
          Object.defineProperty(
            this,
            'colors',
            {
              get: () => {
                return this._colors;
              },
              set: ( v ) => {
                this._colors = v;
                this.setupImage();
              },
            }
          );
        }

        this.outline = this.getAttr( 'outline', opt.outline );
        this.setupLabel();
        this.valuetip       = 0;
        this.tooltip        = this.getAttr( 'tooltip', null );
        this.midilearn      = this.getAttr( 'midilearn', opt.midilearn );
        this.midicc         = this.getAttr( 'midicc', null );
        this.midiController = {};
        this.midiMode       = 'normal';

        if ( this.midicc ) {
          const ch = parseInt( this.midicc.substring( 0, this.midicc.lastIndexOf( '.' ) ) ) - 1;
          const cc = parseInt( this.midicc.substring( this.midicc.lastIndexOf( '.' ) + 1 ) );
          this.setMidiController( ch, cc );
        }

        if ( this.midilearn && this.id ) {
          if ( webAudioControlsWidgetManager && webAudioControlsWidgetManager.midiLearnTable ) {
            const ml = webAudioControlsWidgetManager.midiLearnTable;
            for ( let i = 0; i < ml.length; ++i ) {
              if ( ml[ i ].id == this.id ) {
                this.setMidiController( ml[ i ].cc.channel, ml[ i ].cc.cc );
                break;
              }
            }
          }
        }

        this.setupImage();
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }

        if ( window.webAudioControlsWidgetManager ) {
          window.webAudioControlsWidgetManager.addWidget( this );
        }

        this.elem.onclick = ( e ) => {
          e.stopPropagation();
        };
      }

      /**
       * Lifecycle callback invoked when the element is removed from the DOM.
       *
       * @since 1.0.0
       * @return {void}
       */
      disconnectedCallback() {}

      /**
       * Loads an external 2-frame sprite image or generates an inline SVG
       * representing the off and on states of the switch.
       *
       * @since 1.0.0
       * @return {void}
       */
      setupImage() {
        this.coltab = this.colors.split( ';' );
        this.kw     = this._width || this._diameter || opt.switchWidth || opt.switchDiameter;
        this.kh     = this._height || this._diameter || opt.switchHeight || opt.switchDiameter;
        this.img    = new Image();
        this.srcurl = null;

        if ( this.src == null || this.src == '' ) {
          if ( this.kw == null ) {
            this.kw = 32;
          }
          if ( this.kh == null ) {
            this.kh = 32;
          }
          const mm  = Math.min( this.kw, this.kh );
          const kw  = this.kw;
          const kh  = this.kh;
          const svg =
`<svg xmlns="http://www.w3.org/2000/svg" width="${ this.kw }" height="${ this.kh * 2 }" preserveAspectRatio="none">
<defs>
<linearGradient id="g1" x1="0%" y1="0%" x2="0%" y2="100%">
  <stop offset="0%" stop-color="#000" stop-opacity="0"/>
  <stop offset="100%" stop-color="#000" stop-opacity="0.2"/>
</linearGradient>
<radialGradient id="g2" cx="50%" cy="30%">
    <stop offset="0%" stop-color="${ this.coltab[ 2 ] }"/>
    <stop offset="100%" stop-color="${ this.coltab[ 0 ] }"/>
  </radialGradient>
  <filter id="f1">
    <feGaussianBlur in="SourceGraphic" stdDeviation=".4" />
  </filter>
</defs>
<g id="p1">
  <rect x="${ kw * 0.075 }" y="${ kh * 0.075 }" width="${ kw * 0.85 }" height="${ kh * 0.85 }" rx="${ mm * 0.1 }" ry="${ mm * 0.1 }" fill="#000"/>
  <rect x="${ kw * 0.1 }" y="${ kh * 0.1 }" width="${ kw * 0.8 }" height="${ kh * 0.8 }" rx="${ mm * 0.1 }" ry="${ mm * 0.1 }" fill="${ this.coltab[ 1 ] }"/>
</g>
<g id="p2">
  <circle cx="${ kw * 0.5 }" cy="${ kh * 0.5 }" r="${ mm * 0.35 }" stroke="#000" stroke-width="${ mm * 0.03 }" fill="${ this.coltab[ 0 ] }" filter="url(#f1)"/>
  <circle cx="${ kw * 0.5 }" cy="${ kh * 0.5 }" r="${ mm * 0.27 }" stroke="#000" stroke-width="${ mm * 0.03 }" fill="#000" filter="url(#f1)"/>
  <rect x="${ kw * 0.075 }" y="${ kh * 0.075 }" width="${ kw * 0.85 }" height="${ kh * 0.85 }" rx="${ mm * 0.1 }" ry="${ mm * 0.1 }" fill="url(#g1)"/>
</g>
<use href="#p1" y="${ kh }"/>
<use href="#p2" y="${ kh }"/>
<circle cx="${ kw * 0.5 }" cy="${ kh * 1.5 }" r="${ mm * 0.25 }" fill="url(#g2)" filter="url(#f1)"/>
<circle cx="${ kw * 0.5 }" cy="${ kh * 1.5 }" r="${ mm * 0.25 }" fill="url(#g1)"/>
</svg>`;
          this.srcurl = 'data:image/svg+xml;base64,' + btoa( svg );
        } else {
          this.srcurl = this.src;
        }

        this.img.onload = () => {
          if ( this.kw == null ) {
            this.kw = this.img.width;
          }
          if ( this.kh == null ) {
            this.kh = this.img.height * 0.5;
          }
          this.elem.style.backgroundImage = 'url(' + this.srcurl + ')';
          this.elem.style.backgroundSize  = '100% 200%';
          this.elem.style.width           = this.kw + 'px';
          this.elem.style.height          = this.kh + 'px';
          this.redraw();
        };
        this.img.src = this.srcurl;
      }

      /**
       * Updates the vertical background sprite offset based on the switch state
       * and `invert` flag.
       *
       * @since 1.0.0
       * @return {void}
       */
      redraw() {
        const style = this.elem.style;
        if ( this.value ^ this.invert ) {
          style.backgroundPosition = '0px -100%';
        } else {
          style.backgroundPosition = '0px 0px';
        }
      }

      /**
       * Updates the switch state, synchronizes `checked`, redraws the sprite,
       * and optionally dispatches `input` and `change` DOM events.
       *
       * @since 1.0.0
       *
       * @param {number|boolean} v New switch state (0 or 1).
       * @param {boolean}        f Whether to dispatch `input` and `change` events.
       * @return {void}
       */
      setValue( v, f ) {
        this.value   = v;
        this.checked = ( !! v );
        if ( this.value != this.oldvalue ) {
          this.redraw();
          this.showtip( 0 );
          if ( f ) {
            this.sendEvent( 'input' );
            this.sendEvent( 'change' );
          }
          this.oldvalue = this.value;
        }
      }

      /**
       * Handles mouse button down and touch start interactions according to the
       * switch mode (`kick`, `toggle`, or `radio`).
       *
       * @since 1.0.0
       *
       * @param {MouseEvent|TouchEvent} ev Pointer event object.
       * @return {boolean|undefined} Returns `false` when interaction is handled.
       */
      pointerdown( ev ) {
        if ( ! this.enable ) {
          return;
        }
        let e = ev;
        if ( ev.touches ) {
          e               = ev.changedTouches[ 0 ];
          this.identifier = e.identifier;
        } else if ( e.buttons != 1 && e.button != 0 ) {
          return;
        }

        this.elem.focus();
        this.drag = 1;
        this.showtip( 0 );

        /**
         * Suppresses default pointer move behavior while pressing the switch.
         *
         * @since 1.0.0
         *
         * @param {MouseEvent|TouchEvent} moveEv Pointer move event.
         * @return {boolean} Always returns `false`.
         */
        const pointermove = ( moveEv ) => {
          moveEv.preventDefault();
          moveEv.stopPropagation();
          return false;
        };

        /**
         * Finalizes switch interaction on pointer release and resets `kick` switches.
         *
         * @since 1.0.0
         *
         * @param {MouseEvent|TouchEvent} upEv Pointer release event.
         * @return {void}
         */
        const pointerup = ( upEv ) => {
          this.drag = 0;
          this.showtip( 0 );
          window.removeEventListener( 'mousemove', pointermove );
          window.removeEventListener( 'touchmove', pointermove, { passive: false } );
          window.removeEventListener( 'mouseup', pointerup );
          window.removeEventListener( 'touchend', pointerup );
          window.removeEventListener( 'touchcancel', pointerup );
          document.body.removeEventListener( 'touchstart', preventScroll, { passive: false } );
          if ( this.type == 'kick' ) {
            this.value   = 0;
            this.checked = false;
            this.redraw();
            this.sendEvent( 'change' );
          }
          this.sendEvent( 'click' );
          upEv.preventDefault();
          upEv.stopPropagation();
        };

        /**
         * Prevents page scrolling during active touch interaction.
         *
         * @since 1.0.0
         *
         * @param {TouchEvent} touchEv Touch event object.
         * @return {void}
         */
        const preventScroll = ( touchEv ) => {
          touchEv.preventDefault();
        };

        switch ( this.type ) {
          case 'kick':
            this.setValue( 1 );
            this.sendEvent( 'change' );
            break;
          case 'toggle':
            if ( e.ctrlKey || e.metaKey ) {
              this.value = this.defvalue;
            } else {
              this.value = 1 - this.value;
            }
            this.checked = !! this.value;
            this.sendEvent( 'change' );
            break;
          case 'radio': {
            const els = document.querySelectorAll( "webaudio-switch[type='radio'][group='" + this.group + "']" );
            for ( let i = 0; i < els.length; ++i ) {
              if ( els[ i ] == this ) {
                els[ i ].setValue( 1 );
              } else {
                els[ i ].setValue( 0 );
              }
            }
            this.sendEvent( 'change' );
            break;
          }
        }

        window.addEventListener( 'mouseup', pointerup );
        window.addEventListener( 'touchend', pointerup );
        window.addEventListener( 'touchcancel', pointerup );
        document.body.addEventListener( 'touchstart', preventScroll, { passive: false } );
        this.redraw();
        ev.preventDefault();
        ev.stopPropagation();
        return false;
      }
    }
  );
} catch ( error ) {
  console.log( 'webaudio-switch already defined' );
}
try {

  /**
   * Custom Element representing a numeric parameter display and input field (`<webaudio-param>`).
   *
   * Can be linked to another WebAudioControls widget via the `link` attribute to bidirectionally
   * synchronize and format parameter values.
   *
   * @since   1.0.0
   * @extends WebAudioControlsWidget
   */
  customElements.define(
    'webaudio-param',
    class WebAudioParam extends WebAudioControlsWidget {
      /**
       * Initializes event listeners for keyboard, mouse, touch, wheel, and context menu interactions.
       *
       * @since 1.0.0
       */
      constructor() {
        super();
        this.addEventListener( 'keydown', this.keydown );
        this.addEventListener( 'mousedown', this.pointerdown, { passive: false } );
        this.addEventListener( 'touchstart', this.pointerdown, { passive: false } );
        this.addEventListener( 'wheel', this.wheel );
        this.addEventListener( 'mouseover', this.pointerover );
        this.addEventListener( 'mouseout', this.pointerout );
        this.addEventListener( 'contextmenu', this.contextMenu );
      }

      /**
       * Lifecycle callback invoked when the element is inserted into the DOM.
       *
       * Sets up the Shadow DOM input field, defines reactive property accessors,
       * binds MIDI CC settings, and registers change listeners for linked controls.
       *
       * @since  1.0.0
       * @return {void}
       */
      connectedCallback() {
        let root;
        if ( this.attachShadow ) {
          root = this.attachShadow( { mode: 'open' } );
        } else {
          root = this;
        }
        root.innerHTML =
`<style>
${ this.basestyle }
:host{
  display:inline-block;
  user-select:none;
  margin:0;
  padding:0;
  font-family: sans-serif;
  font-size: 8px;
  cursor:pointer;
  position:relative;
  vertical-align:baseline;
}
.webaudio-param-body{
  display:inline-block;
  position:relative;
  text-align:center;
  background:none;
  margin:0;
  padding:0;
  font-family:sans-serif;
  font-size:11px;
  vertical-align:bottom;
  border:none;
}
</style>
<input class='webaudio-param-body' name='webaudio-prm' value='0' tabindex='1' touch-action='none'/><div class='webaudioctrl-tooltip'></div>
`;
        this.elem    = root.childNodes[2];
        this.ttframe = root.childNodes[3];
        this.enable  = this.getAttr( 'enable', 1 );

        this._value = this.getAttr( 'value', 0 );
        if ( ! this.hasOwnProperty( 'value' ) ) {
          Object.defineProperty(
            this,
            'value',
            {
              get: () => {
                return this._value;
              },
              set: ( v ) => {
                this._value = v;
                this.redraw();
              },
            }
          );
        }

        this.defvalue  = this.getAttr( 'defvalue', 0 );
        this._fontsize = this.getAttr( 'fontsize', 9 );
        if ( ! this.hasOwnProperty( 'fontsize' ) ) {
          Object.defineProperty(
            this,
            'fontsize',
            {
              get: () => {
                return this._fontsize;
              },
              set: ( v ) => {
                this._fontsize = v;
                this.setupImage();
              },
            }
          );
        }

        this._src = this.getAttr( 'src', opt.paramSrc );
        if ( ! this.hasOwnProperty( 'src' ) ) {
          Object.defineProperty(
            this,
            'src',
            {
              get: () => {
                return this._src;
              },
              set: ( v ) => {
                this._src = v;
                this.setupImage();
              },
            }
          );
        }

        this.link   = this.getAttr( 'link', '' );
        this._width = this.getAttr( 'width', opt.paramWidth );
        if ( ! this.hasOwnProperty( 'width' ) ) {
          Object.defineProperty(
            this,
            'width',
            {
              get: () => {
                return this._width;
              },
              set: ( v ) => {
                this._width = v;
                this.setupImage();
              },
            }
          );
        }

        this._height = this.getAttr( 'height', opt.paramHeight );
        if ( ! this.hasOwnProperty( 'height' ) ) {
          Object.defineProperty(
            this,
            'height',
            {
              get: () => {
                return this._height;
              },
              set: ( v ) => {
                this._height = v;
                this.setupImage();
              },
            }
          );
        }

        this._colors = this.getAttr( 'colors', opt.paramColors );
        if ( ! this.hasOwnProperty( 'colors' ) ) {
          Object.defineProperty(
            this,
            'colors',
            {
              get: () => {
                return this._colors;
              },
              set: ( v ) => {
                this._colors = v;
                this.setupImage();
              },
            }
          );
        }

        this.outline        = this.getAttr( 'outline', opt.outline );
        this.rconv          = this.getAttr( 'rconv', null );
        this.midiController = {};
        this.midiMode       = 'normal';
        this.currentLink    = null;

        if ( this.midicc ) {
          const ch = parseInt( this.midicc.substring( 0, this.midicc.lastIndexOf( '.' ) ) ) - 1;
          const cc = parseInt( this.midicc.substring( this.midicc.lastIndexOf( '.' ) + 1 ) );
          this.setMidiController( ch, cc );
        }

        this.setupImage();

        if ( window.webAudioControlsWidgetManager ) {
          window.webAudioControlsWidgetManager.addWidget( this );
        }

        this.fromLink = ( ( e ) => {
          this.setValue( e.target.convValue.toFixed( e.target.digits ) );
        } ).bind( this );

        this.elem.onchange = () => {
          if ( this.currentLink && ( ! this.currentLink.target.conv || ( this.currentLink.target.conv && this.rconv ) ) ) {
            let val = ( this.value = this.elem.value );
            if ( this.rconv ) {
              const x = +this.elem.value;
              val     = eval( this.rconv );
            }
            this.currentLink.target.setValue( val, true );
          }
        };
      }

      /**
       * Lifecycle callback invoked when the element is removed from the DOM.
       *
       * @since  1.0.0
       * @return {void}
       */
      disconnectedCallback() {}

      /**
       * Configures background styling, dimensions, font size, and event synchronization with a linked control.
       *
       * @since  1.0.0
       * @return {void}
       */
      setupImage() {
        /**
         * Finalizes dimensions and attaches input event listeners to the linked control once background image loads.
         *
         * @since  1.0.0
         * @return {void}
         */
        this.imgloaded = () => {
          if ( '' !== this.src && null !== this.src && undefined !== this.src ) {
            this.elem.style.backgroundImage = 'url(' + this.src + ')';
            this.elem.style.backgroundSize  = '100% 100%';
            if ( null === this._width ) {
              this._width = this.img.width;
            }
            if ( null === this._height ) {
              this._height = this.img.height;
            }
          } else {
            if ( null === this._width ) {
              this._width = 32;
            }
            if ( null === this._height ) {
              this._height = 20;
            }
          }
          this.elem.style.width    = this._width + 'px';
          this.elem.style.height   = this._height + 'px';
          this.elem.style.fontSize = this.fontsize + 'px';

          const l = document.getElementById( this.link );
          if ( l && 'undefined' !== typeof l.value ) {
            if ( 'number' === typeof l.convValue ) {
              this.setValue( l.convValue.toFixed( l.digits ) );
            } else {
              this.setValue( l.convValue );
            }
            if ( this.currentLink ) {
              this.currentLink.target.removeEventListener( 'input', this.currentLink.func );
            }
            this.currentLink = {
              target: l,
              func:   () => {
                if ( 'number' === typeof l.convValue ) {
                  this.setValue( l.convValue.toFixed( l.digits ) );
                } else {
                  this.setValue( l.convValue );
                }
              },
            };
            this.currentLink.target.addEventListener( 'input', this.currentLink.func );
          }
          this.redraw();
        };

        this.coltab           = this.colors.split( ';' );
        this.elem.style.color = this.coltab[0];
        this.img              = new Image();
        this.img.onload       = this.imgloaded.bind( this );

        if ( null === this.src || undefined === this.src ) {
          this.elem.style.backgroundColor = this.coltab[1];
          this.imgloaded();
        } else if ( '' === this.src ) {
          this.elem.style.background = 'none';
          this.imgloaded();
        } else {
          this.img.src = this.src;
        }
      }

      /**
       * Synchronizes the inner input element's displayed text with the current value.
       *
       * @since  1.0.0
       * @return {void}
       */
      redraw() {
        this.elem.value = this.value;
      }

      /**
       * Sets the parameter display value and optionally dispatches a `change` event.
       *
       * @since  1.0.0
       * @param  {number|string} v New parameter value.
       * @param  {boolean}       f Whether to dispatch a `change` event on update.
       * @return {void}
       */
      setValue( v, f ) {
        this.value = v;
        if ( this.value !== this.oldvalue ) {
          this.redraw();
          this.showtip( 0 );
          if ( f ) {
            const event = document.createEvent( 'HTMLEvents' );
            event.initEvent( 'change', false, true );
            this.dispatchEvent( event );
          }
          this.oldvalue = this.value;
        }
      }

      /**
       * Handles mouse down and touch start events to focus the input field.
       *
       * @since  1.0.0
       * @param  {MouseEvent|TouchEvent} ev Pointer event object.
       * @return {void}
       */
      pointerdown( ev ) {
        if ( ! this.enable ) {
          return;
        }
        let e = ev;
        if ( ev.touches ) {
          e = ev.touches[0];
        } else if ( 1 !== e.buttons && 0 !== e.button ) {
          return;
        }
        this.elem.focus();
        this.redraw();
      }
    }
  );
} catch ( error ) {
  console.log( 'webaudio-param already defined' );
}
try {
  customElements.define(
    'webaudio-keyboard',
    /**
     * Virtual MIDI keyboard custom HTML element.
     *
     * Renders an interactive polyphonic piano keyboard on an HTML5 Canvas with
     * mouse, multi-touch, and QWERTY computer keyboard input support.
     *
     * @since 1.0.0
     * @extends WebAudioControlsWidget
     */
    class WebAudioKeyboard extends WebAudioControlsWidget {

      /**
       * Initializes a new WebAudioKeyboard instance.
       *
       * @since 1.0.0
       */
      constructor() {
        super();
      }

      /**
       * Lifecycle callback invoked when the element is inserted into the DOM.
       *
       * Initializes Shadow DOM, canvas context, QWERTY key maps, and widget attributes.
       *
       * @since 1.0.0
       * @return {void}
       */
      connectedCallback() {
        let root;
        if ( this.attachShadow ) {
          root = this.attachShadow( { mode: 'open' } );
        } else {
          root = this;
        }
        root.innerHTML =
`<style>
${ this.basestyle }
:host{
  display:inline-block;
  position:relative;
  margin:0;
  padding:0;
  font-family: sans-serif;
  font-size: 11px;
}
.webaudio-keyboard-body{
  display:inline-block;
  margin:0;
  padding:0;
  vertical-align:bottom;
}
</style>
<canvas class='webaudio-keyboard-body' tabindex='1' touch-action='none'></canvas><div class='webaudioctrl-tooltip'></div>
`;
        this.elem    = this.cv = root.childNodes[2];
        this.ttframe = root.childNodes[3];
        this.ctx     = this.cv.getContext( '2d' );
        this._values = [];
        this.enable  = this.getAttr( 'enable', 1 );

        this._width = this.getAttr( 'width', 480 );
        if ( ! this.hasOwnProperty( 'width' ) ) {
          Object.defineProperty(
            this,
            'width',
            {
              get: () => {
                return this._width;
              },
              set: ( v ) => {
                this._width = v;
                this.setupImage();
              },
            }
          );
        }

        this._height = this.getAttr( 'height', 128 );
        if ( ! this.hasOwnProperty( 'height' ) ) {
          Object.defineProperty(
            this,
            'height',
            {
              get: () => {
                return this._height;
              },
              set: ( v ) => {
                this._height = v;
                this.setupImage();
              },
            }
          );
        }

        this._min = this.getAttr( 'min', 0 );
        if ( ! this.hasOwnProperty( 'min' ) ) {
          Object.defineProperty(
            this,
            'min',
            {
              get: () => {
                return this._min;
              },
              set: ( v ) => {
                this._min = +v;
                this.redraw();
              },
            }
          );
        }

        this._keys = this.getAttr( 'keys', 25 );
        if ( ! this.hasOwnProperty( 'keys' ) ) {
          Object.defineProperty(
            this,
            'keys',
            {
              get: () => {
                return this._keys;
              },
              set: ( v ) => {
                this._keys = +v;
                this.setupImage();
              },
            }
          );
        }

        this._colors = this.getAttr( 'colors', '#222;#eee;#ccc;#333;#000;#e88;#c44;#c33;#800' );
        if ( ! this.hasOwnProperty( 'colors' ) ) {
          Object.defineProperty(
            this,
            'colors',
            {
              get: () => {
                return this._colors;
              },
              set: ( v ) => {
                this._colors = v;
                this.setupImage();
              },
            }
          );
        }

        this.outline   = this.getAttr( 'outline', opt.outline );
        this.midilearn = this.getAttr( 'midilearn', 0 );
        this.midicc    = this.getAttr( 'midicc', null );
        this.press     = 0;
        this.keycodes1 = [ 90, 83, 88, 68, 67, 86, 71, 66, 72, 78, 74, 77, 188, 76, 190, 187, 191, 226 ];
        this.keycodes2 = [ 81, 50, 87, 51, 69, 82, 53, 84, 54, 89, 55, 85, 73, 57, 79, 48, 80, 192, 222, 219 ];
        this.addEventListener( 'keyup', this.keyup );
        this.midiController = {};
        this.midiMode       = 'normal';
        if ( this.midicc ) {
          const ch = parseInt( this.midicc.substring( 0, this.midicc.lastIndexOf( '.' ) ), 10 ) - 1;
          const cc = parseInt( this.midicc.substring( this.midicc.lastIndexOf( '.' ) + 1 ), 10 );
          this.setMidiController( ch, cc );
        }
        this.setupImage();
        this.digits = 0;
        if ( this.step && this.step < 1 ) {
          for ( let n = this.step; n < 1; n *= 10 ) {
            ++this.digits;
          }
        }
        if ( window.webAudioControlsWidgetManager ) {
          window.webAudioControlsWidgetManager.addWidget( this );
        }
      }

      /**
       * Lifecycle callback invoked when the element is removed from the DOM.
       *
       * @since 1.0.0
       * @return {void}
       */
      disconnectedCallback() {}

      /**
       * Configures canvas dimensions, chromatic key geometry tables, and note boundaries.
       *
       * @since 1.0.0
       * @return {void}
       */
      setupImage() {
        this.cv.style.width  = this.width + 'px';
        this.cv.style.height = this.height + 'px';
        this.bheight         = this.height * 0.55;
        this.kp              = [ 0, 7 / 12, 1, 3 * 7 / 12, 2, 3, 6 * 7 / 12, 4, 8 * 7 / 12, 5, 10 * 7 / 12, 6 ];
        this.kf              = [ 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0 ];
        this.ko              = [ 0, 0, ( 7 * 2 ) / 12 - 1, 0, ( 7 * 4 ) / 12 - 2, ( 7 * 5 ) / 12 - 3, 0, ( 7 * 7 ) / 12 - 4, 0, ( 7 * 9 ) / 12 - 5, 0, ( 7 * 11 ) / 12 - 6 ];
        this.kn              = [ 0, 2, 4, 5, 7, 9, 11 ];
        this.coltab          = this.colors.split( ';' );
        this.cv.width        = this.width;
        this.cv.height       = this.height;
        this.cv.style.width  = this.width + 'px';
        this.cv.style.height = this.height + 'px';
        this.style.height    = this.height + 'px';
        this.cv.style.outline = this.outline ? '' : 'none';
        this.bheight         = this.height * 0.6;
        this.max             = this.min + this.keys - 1;
        this.dispvalues      = [];
        this.valuesold       = [];
        if ( this.kf[ this.min % 12 ] ) {
          --this.min;
        }
        if ( this.kf[ this.max % 12 ] ) {
          ++this.max;
        }
        this.redraw();
      }

      /**
       * Renders white and black piano keys and active note highlights onto the canvas.
       *
       * @since 1.0.0
       * @return {void}
       */
      redraw() {
        /**
         * Draws a rectangle with bottom rounded corners and optional linear gradient fill.
         *
         * @since 1.0.0
         * @param {CanvasRenderingContext2D} ctx Canvas 2D rendering context.
         * @param {number}                   x   Top-left X coordinate.
         * @param {number}                   y   Top-left Y coordinate.
         * @param {number}                   w   Rectangle width in pixels.
         * @param {number}                   h   Rectangle height in pixels.
         * @param {number}                   r   Bottom corner radius in pixels.
         * @param {string}                   c1  Primary/start fill color.
         * @param {string}                   [c2] Optional end gradient color.
         * @return {void}
         */
        function rrect( ctx, x, y, w, h, r, c1, c2 ) {
          if ( c2 ) {
            const g = ctx.createLinearGradient( x, y, x + w, y );
            g.addColorStop( 0, c1 );
            g.addColorStop( 1, c2 );
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = c1;
          }
          ctx.beginPath();
          ctx.moveTo( x, y );
          ctx.lineTo( x + w, y );
          ctx.lineTo( x + w, y + h - r );
          ctx.quadraticCurveTo( x + w, y + h, x + w - r, y + h );
          ctx.lineTo( x + r, y + h );
          ctx.quadraticCurveTo( x, y + h, x, y + h - r );
          ctx.lineTo( x, y );
          ctx.fill();
        }

        this.ctx.fillStyle = this.coltab[0];
        this.ctx.fillRect( 0, 0, this.width, this.height );
        const x0 = 7 * ( ( this.min / 12 ) | 0 ) + this.kp[ this.min % 12 ];
        const x1 = 7 * ( ( this.max / 12 ) | 0 ) + this.kp[ this.max % 12 ];
        const n  = x1 - x0;
        this.wwidth = ( this.width - 1 ) / ( n + 1 );
        this.bwidth = this.wwidth * 7 / 12;
        const h2    = this.bheight;
        let r       = Math.min( 8, this.wwidth * 0.2 );

        for ( let i = this.min, j = 0; i <= this.max; ++i ) {
          if ( 0 == this.kf[ i % 12 ] ) {
            const x = this.wwidth * ( j++ ) + 1;
            if ( this.dispvalues.indexOf( i ) >= 0 ) {
              rrect( this.ctx, x, 1, this.wwidth - 1, this.height - 2, r, this.coltab[5], this.coltab[6] );
            } else {
              rrect( this.ctx, x, 1, this.wwidth - 1, this.height - 2, r, this.coltab[1], this.coltab[2] );
            }
          }
        }

        r = Math.min( 8, this.bwidth * 0.3 );
        for ( let i = this.min; i < this.max; ++i ) {
          if ( this.kf[ i % 12 ] ) {
            const x = this.wwidth * this.ko[ this.min % 12 ] + this.bwidth * ( i - this.min ) + 1;
            if ( this.dispvalues.indexOf( i ) >= 0 ) {
              rrect( this.ctx, x, 1, this.bwidth, h2, r, this.coltab[7], this.coltab[8] );
            } else {
              rrect( this.ctx, x, 1, this.bwidth, h2, r, this.coltab[3], this.coltab[4] );
            }
            this.ctx.strokeStyle = this.coltab[0];
            this.ctx.stroke();
          }
        }
      }

      /**
       * Clamps and quantizes the internal widget value.
       *
       * @since 1.0.0
       * @param {number} v Target numeric value.
       * @return {number} Returns 1 if the value changed, 0 otherwise.
       */
      _setValue( v ) {
        if ( this.step ) {
          v = ( Math.round( ( v - this.min ) / this.step ) ) * this.step + this.min;
        }
        this._value = Math.min( this.max, Math.max( this.min, v ) );
        if ( this._value != this.oldvalue ) {
          this.oldvalue = this._value;
          this.redraw();
          this.showtip( 0 );
          return 1;
        }
        return 0;
      }

      /**
       * Sets the widget value and optionally dispatches input and change events.
       *
       * @since 1.0.0
       * @param {number}  v Target numeric value.
       * @param {boolean} f Whether to fire DOM events on change.
       * @return {void}
       */
      setValue( v, f ) {
        if ( this._setValue( v ) && f ) {
          this.sendEvent( 'input' );
          this.sendEvent( 'change' );
        }
      }

      /**
       * Handles mouse wheel events (no-op for keyboard widget).
       *
       * @since 1.0.0
       * @param {WheelEvent} e Wheel event object.
       * @return {void}
       */
      wheel( e ) {}

      /**
       * Handles computer keyboard keydown events to trigger MIDI note-on messages.
       *
       * @since 1.0.0
       * @param {KeyboardEvent} e Keyboard event object.
       * @return {void}
       */
      keydown( e ) {
        const m = Math.floor( ( this.min + 11 ) / 12 ) * 12;
        let k   = this.keycodes1.indexOf( e.keyCode );
        if ( k < 0 ) {
          k = this.keycodes2.indexOf( e.keyCode );
          if ( k >= 0 ) {
            k += 12;
          }
        }
        if ( k >= 0 ) {
          k += m;
          if ( this.currentKey != k ) {
            this.currentKey = k;
            this.sendEventFromKey( 1, k );
            this.setNote( 1, k );
          }
        }
      }

      /**
       * Handles computer keyboard keyup events to trigger MIDI note-off messages.
       *
       * @since 1.0.0
       * @param {KeyboardEvent} e Keyboard event object.
       * @return {void}
       */
      keyup( e ) {
        const m = Math.floor( ( this.min + 11 ) / 12 ) * 12;
        let k   = this.keycodes1.indexOf( e.keyCode );
        if ( k < 0 ) {
          k = this.keycodes2.indexOf( e.keyCode );
          if ( k >= 0 ) {
            k += 12;
          }
        }
        if ( k >= 0 ) {
          k += m;
          this.currentKey = -1;
          this.sendEventFromKey( 0, k );
          this.setNote( 0, k );
        }
      }

      /**
       * Initiates mouse or multi-touch interaction with the piano keys.
       *
       * @since 1.0.0
       * @param {MouseEvent|TouchEvent} ev Pointer down event object.
       * @return {void}
       */
      pointerdown( ev ) {
        this.cv.focus();
        if ( this.enable ) {
          ++this.press;
        }

        /**
         * Tracks active pointer coordinates to compute pressed piano keys.
         *
         * @since 1.0.0
         * @param {MouseEvent|TouchEvent} ev Pointer move event object.
         * @return {void}
         */
        const pointermove = ( ev ) => {
          if ( ! this.enable ) {
            return;
          }
          const r = this.getBoundingClientRect();
          const v = [];
          let p;
          if ( ev.touches ) {
            p = ev.targetTouches;
          } else if ( this.press ) {
            p = [ ev ];
          } else {
            p = [];
          }
          if ( p.length > 0 ) {
            this.drag = 1;
          }
          for ( let i = 0; i < p.length; ++i ) {
            const px = p[ i ].clientX - r.left;
            const py = p[ i ].clientY - r.top;
            let x, k, ko;
            if ( py >= 0 && py < this.height ) {
              if ( py < this.bheight ) {
                x = px - this.wwidth * this.ko[ this.min % 12 ];
                k = this.min + ( ( x / this.bwidth ) | 0 );
              } else {
                k  = ( px / this.wwidth ) | 0;
                ko = this.kp[ this.min % 12 ];
                k += ko;
                k  = this.min + ( ( k / 7 ) | 0 ) * 12 + this.kn[ k % 7 ] - this.kn[ ko % 7 ];
              }
              if ( k >= this.min && k <= this.max ) {
                v.push( k );
              }
            }
          }
          v.sort();
          this.values = v;
          this.sendevent();
          this.redraw();
        };

        /**
         * Finalizes pointer interaction and releases held notes when all touches end.
         *
         * @since 1.0.0
         * @param {MouseEvent|TouchEvent} ev Pointer up event object.
         * @return {void}
         */
        const pointerup = ( ev ) => {
          if ( this.enable ) {
            if ( ev.touches ) {
              this.press = ev.touches.length;
            } else {
              this.press = 0;
            }
            pointermove( ev );
            this.sendevent();
            if ( 0 == this.press ) {
              window.removeEventListener( 'mousemove', pointermove );
              window.removeEventListener( 'touchmove', pointermove, { passive: false } );
              window.removeEventListener( 'mouseup', pointerup );
              window.removeEventListener( 'touchend', pointerup );
              window.removeEventListener( 'touchcancel', pointerup );
              document.body.removeEventListener( 'touchstart', preventScroll, { passive: false } );
            }
            this.redraw();
          }
          this.drag = 0;
          ev.preventDefault();
        };

        /**
         * Prevents default browser touch scrolling while playing the keyboard.
         *
         * @since 1.0.0
         * @param {TouchEvent} ev Touch event object.
         * @return {void}
         */
        const preventScroll = ( ev ) => {
          ev.preventDefault();
        };

        window.addEventListener( 'mousemove', pointermove );
        window.addEventListener( 'touchmove', pointermove, { passive: false } );
        window.addEventListener( 'mouseup', pointerup );
        window.addEventListener( 'touchend', pointerup );
        window.addEventListener( 'touchcancel', pointerup );
        document.body.addEventListener( 'touchstart', preventScroll, { passive: false } );
        pointermove( ev );
        ev.preventDefault();
        ev.stopPropagation();
      }

      /**
       * Dispatches a custom 'change' event carrying note state and MIDI note number.
       *
       * @since 1.0.0
       * @param {number} s Note state (1 for note-on, 0 for note-off).
       * @param {number} k MIDI note number (0-127).
       * @return {void}
       */
      sendEventFromKey( s, k ) {
        const ev = document.createEvent( 'HTMLEvents' );
        ev.initEvent( 'change', true, true );
        ev.note = [ s, k ];
        this.dispatchEvent( ev );
      }

      /**
       * Computes note-on/note-off diffs from active pointer touches and dispatches change events.
       *
       * @since 1.0.0
       * @return {void}
       */
      sendevent() {
        const notes = [];
        for ( let i = 0, j = this.valuesold.length; i < j; ++i ) {
          if ( this.values.indexOf( this.valuesold[ i ] ) < 0 ) {
            notes.push( [ 0, this.valuesold[ i ] ] );
          }
        }
        for ( let i = 0, j = this.values.length; i < j; ++i ) {
          if ( this.valuesold.indexOf( this.values[ i ] ) < 0 ) {
            notes.push( [ 1, this.values[ i ] ] );
          }
        }
        if ( notes.length ) {
          this.valuesold = this.values;
          for ( let i = 0; i < notes.length; ++i ) {
            this.setdispvalues( notes[ i ][0], notes[ i ][1] );
            const ev = document.createEvent( 'HTMLEvents' );
            ev.initEvent( 'change', true, true );
            ev.note = notes[ i ];
            this.dispatchEvent( ev );
          }
        }
      }

      /**
       * Updates the internal list of visually highlighted MIDI notes.
       *
       * @since 1.0.0
       * @param {number} state Note highlight state (1 for active, 0 for inactive).
       * @param {number} note  MIDI note number (0-127).
       * @return {void}
       */
      setdispvalues( state, note ) {
        const n = this.dispvalues.indexOf( note );
        if ( state ) {
          if ( n < 0 ) {
            this.dispvalues.push( note );
          }
        } else {
          if ( n >= 0 ) {
            this.dispvalues.splice( n, 1 );
          }
        }
      }

      /**
       * Visually presses or releases a key on the keyboard, optionally scheduled via AudioContext.
       *
       * @since 1.0.0
       * @param {number}       state Note state (1 for on, 0 for off).
       * @param {number}       note  MIDI note number (0-127).
       * @param {AudioContext} [actx] Optional Web Audio API AudioContext for scheduled timing.
       * @param {number}       [when] Optional AudioContext timestamp in seconds.
       * @return {void}
       */
      setNote( state, note, actx, when ) {
        const t = ( actx && when - actx.currentTime );
        if ( t > 0 ) {
          setTimeout(
            () => {
              this.setNote( state, note );
            },
            t * 1000
          );
        } else {
          this.setdispvalues( state, note );
          this.redraw();
        }
      }
    }
  );
} catch ( error ) {
  console.log( 'webaudio-keyboard already defined' );
}

}
