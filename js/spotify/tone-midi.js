(function(global) {
    var MidiClass = function() {
        // Задаем структуру заголовка пошагово, чтобы избежать ошибок парсера
        this.header = {};
        this.header.name = "";
        this.header.bpm = 120;
        this.header.timeSignature = [4, 4]; // Музыкальный размер 4/4
        this.header.tracks = [];

        this.tracks = [];
    };
    MidiClass.prototype.fromArray = function(arr) { return this; };
    MidiClass.prototype.toArray = function() { return new Uint8Array([]); };
    MidiClass.prototype.toJSON = function() { return this.header; };

    global.Midi = MidiClass;
})(typeof window !== 'undefined' ? window : this);