(function(global) {
    var MidiClass = function() {
        // We define the header structure step by step to avoid parser errors.
        this.header = {};
        this.header.name = "";
        this.header.bpm = 120;
        this.header.timeSignature = [4, 4]; // 4/4 time signature
        this.header.tracks = [];

        this.tracks = [];
    };
    MidiClass.prototype.fromArray = function(arr) { return this; };
    MidiClass.prototype.toArray = function() { return new Uint8Array([]); };
    MidiClass.prototype.toJSON = function() { return this.header; };

    global.Midi = MidiClass;
})(typeof window !== 'undefined' ? window : this);