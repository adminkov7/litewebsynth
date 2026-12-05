/**
 * Description: This library is able to play soundfonts (sf2 files) with the Web Audio API.
 *
 * @package    LiteWebSynth
 * @author     Oleg Klenitsky <https://adminkov.bcr.by/midi/>
 * @author     felixroos <https://github.com/felixroos/sfumato>
 * @license    GPL-2.0-or-later
 * @copyright  2024-2026 Oleg Klenitsky
 * @since      2.0.0
 */

if (typeof AudioParam !== "undefined") {
  /**
  * Schedules a DAHDSR (Delay, Attack, Hold, Decay, Sustain, Release) envelope on an AudioParam.
  *
  * @since 1.0.0
  *
  * @param {number} time    The start time of the envelope in seconds.
  * @param {number} min     The minimum parameter value (floor).
  * @param {number} max     The maximum peak parameter value.
  * @param {number} delay   The delay phase duration in seconds.
  * @param {number} attack  The attack phase duration in seconds.
  * @param {number} hold    The hold phase duration in seconds.
  * @param {number} decay   The decay phase duration in seconds.
  * @param {number} sustain The sustain level multiplier (0.0 to 1.0).
  * @param {number} release The release phase duration in seconds.
  * @return {Function} Callback function `(end, value)` to trigger the release phase.
  */
  AudioParam.prototype.dahdsr = function(
    time,
    min,
    max,
    delay,
    attack,
    hold,
    decay,
    sustain,
    release
  ) {
    attack = Math.max(precision(attack, 4), 0.001)
    decay = Math.max(precision(decay, 4), 0.001)
    release = precision(release, 4)
    min = Math.max(min, 0.001)
    // console.log(min, '-', max);
    // console.log('A', attack, 'H', hold, 'D', decay, 'S', sustain, 'R', release);
    let t = time
    this.setValueAtTime(min, t) // origin time
    // delay
    this.setValueAtTime(min, (t += delay))
    // attack
    if(0 < max)this.exponentialRampToValueAtTime(max, (t += attack)) // attack
    // hold
    if(0 < max)this.setValueAtTime(max, (t += hold))
    // decay
    if(0 < max)this.exponentialRampToValueAtTime(
      Math.max(sustain * max, 0.001),
      (t += decay)
    )

    /*
    When 96 dB (0.04) of attenuation is reached in the final gain amplifier, an abrupt jump to zero gain (infinite dB
    of attenuation) occurs. In a 16-bit system, this jump is inaudible.
    */
    // release function
    return (end, value) => {
      if (!navigator.userAgent.includes("Firefox"))this.cancelAndHoldAtTime(end)
      const target = Math.max(value ?? min, 0.001) // 0 is not allowed here..
      this.exponentialRampToValueAtTime(target, end + release) // release
    }
  }
}
