/*
 * Liveness: is this a real person in front of the camera and microphone, not a photo, a replayed video
 * or an AI-generated voice? Used when making the avatar and the voice, so nobody can clone someone
 * else from their pictures or recordings.
 *
 * These are on-device checks, not guarantees:
 * - face: the person must blink (a printed or on-screen photo can't), the head must show the small,
 *   natural motion of a living person, and the camera must not be a known virtual camera (OBS,
 *   ManyCam, …) that could feed in a picture or video;
 * - voice: while the passage is read, the lips (seen by the camera) must move with the sound, so a
 *   voice played from a speaker or a file doesn't pass; the microphone must not be a virtual audio
 *   device (VB-Cable, BlackHole, Voicemod, …) and the recording must have a real room's background
 *   noise, not the digital silence of injected audio.
 */
(function (global) {
  'use strict';
  // only software that can feed in a picture, a video or a recording (phone cameras and noise-cancelling
  // microphones such as Krisp pass real video and sound, so they are fine)
  var VIRTUAL_CAM = /obs virtual|obs-camera|virtual ?cam|manycam|snap camera|xsplit|camtwist|e2esoft|splitcam|youcam/i;
  var VIRTUAL_MIC = /vb-audio|cable (input|output)|blackhole|soundflower|voicemeeter|voicemod|voice ?changer|elevenlabs|stereo mix|what u hear/i;

  function trackLabel(stream, kind) {
    var t = stream && stream.getTracks().filter(function (x) { return x.kind === kind; })[0];
    return t ? String(t.label || '') : '';
  }
  /* Known virtual devices: a reason string, or ''. */
  function deviceCheck(stream) {
    var cam = trackLabel(stream, 'video'), mic = trackLabel(stream, 'audio');
    if (VIRTUAL_CAM.test(cam)) return 'The camera "' + cam + '" is a virtual camera, which can show a photo or video. Use your real webcam.';
    if (VIRTUAL_MIC.test(mic)) return 'The microphone "' + mic + '" is a virtual audio device, which can play in a recording or an AI voice. Use your real microphone.';
    return '';
  }

  var D = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
  // eye openness (both eyes), relative to eye width
  function eyeOpen(lm) { return (D(lm[159], lm[145]) + D(lm[386], lm[374])) / (D(lm[33], lm[133]) + D(lm[362], lm[263])); }
  function mouthOpen(lm) { return D(lm[13], lm[14]) / D(lm[10], lm[152]); }

  // a small mirrored frame, enough for landmarks
  function frameOf(video) {
    var w = 320, h = Math.round(320 * (video.videoHeight || 240) / (video.videoWidth || 320));
    var c = frameOf.c || (frameOf.c = document.createElement('canvas'));
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(video, 0, 0, w, h);
    return c;
  }

  /*
   * Watches the face until it blinks (at least `min` ms, at most `max` ms; a printed or on-screen photo
   * can't blink). Samples every video frame it can. onBlink() is called at the first blink.
   * Resolves to { ok, reason, blinks }.
   */
  function watchFace(video, min, max, onBlink) {
    var FM = global.ZoopeFaceMesh, eyes = [], start = Date.now(), blinks = 0, shut = false, seen = 0, tries = 0;
    return FM.load().then(function () {
      return new Promise(function (resolve) {
        var next = function (fn) { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(function () { fn(); }); else setTimeout(fn, 30); };
        (function step() {
          tries++;
          FM.detect(frameOf(video)).then(function (lm) {
            if (!lm) return;
            seen++;
            var e = eyeOpen(lm);
            eyes.push(e);
            // open-eye level: the upper part of what's been seen so far; a blink is a clear dip below it
            var sorted = eyes.slice(-60).sort(function (a, b) { return a - b; }), open = sorted[Math.floor(sorted.length * 0.8)];
            if (eyes.length > 4 && !shut && e < open * 0.7) { shut = true; blinks++; if (blinks === 1 && onBlink) onBlink(); }
            else if (shut && e > open * 0.82) shut = false;
          }).catch(function () {}).then(function () {
            var t = Date.now() - start;
            if ((t >= min && blinks) || t >= max) return resolve(judge());
            next(step);
          });
        })();
      });
    });
    function judge() {
      if (seen < 5) return { ok: false, reason: 'I couldn\'t see your face clearly. Face the camera in good light and try again.' };
      if (!blinks) return { ok: false, blinks: 0, reason: 'I didn\'t see you blink, so this may be a photo. Look at the camera, blink once or twice during the countdown, and try again.' };
      return { ok: true, blinks: blinks };
    }
  }

  /*
   * While the voice is recorded: samples the lips from the camera with the sound level.
   * start(video) → { level(v), stop() → { ok, reason, corr, faceShare } }
   */
  function watchTalking(video) {
    var FM = global.ZoopeFaceMesh, pairs = [], level = 0, frames = 0, seen = 0, running = true;
    FM.load().then(function () {
      (function step() {
        if (!running) return;
        frames++;
        var lv = level;
        FM.detect(frameOf(video)).then(function (lm) {
          if (lm) { seen++; pairs.push([mouthOpen(lm), lv]); }
        }).catch(function () {}).then(function () { if (running) setTimeout(step, 80); });
      })();
    }).catch(function () { running = false; });
    return {
      level: function (v) { level = v; },
      stop: function () {
        running = false;
        var faceShare = frames ? seen / frames : 0;
        // the face wasn't in view enough to compare: not a failure, the app asks the user to confirm instead
        if (pairs.length < 15 || faceShare < 0.5) return { ok: false, unsure: true, faceShare: faceShare, reason: 'I couldn\'t see your face well enough while you read.' };
        var gaps = pairs.map(function (p) { return p[0]; }), lv = pairs.map(function (p) { return p[1]; });
        var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
        var mg = mean(gaps), mouthStd = Math.sqrt(mean(gaps.map(function (g) { return (g - mg) * (g - mg); })));
        // the lips follow the sound with a small delay: the best match over a few steps of lag
        var corrAt = function (lag) {
          var a = gaps.slice(lag), b = lv.slice(0, lv.length - lag), ma = mean(a), mb = mean(b), sab = 0, saa = 0, sbb = 0;
          for (var i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) * (a[i] - ma); sbb += (b[i] - mb) * (b[i] - mb); }
          return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
        };
        var corr = Math.max(corrAt(0), corrAt(1), corrAt(2), corrAt(3));
        if (mouthStd < 0.003 || corr < 0.02) return { ok: false, corr: corr, faceShare: faceShare, reason: 'Your lips didn\'t move with the voice that was recorded, as happens with a recording or an AI voice played to the microphone. Read the passage aloud yourself, facing the camera.' };
        return { ok: true, corr: corr, faceShare: faceShare };
      }
    };
  }

  /* The recording itself: a real microphone never gives exact digital silence; injected audio often does. */
  function audioCheck(samples, rate) {
    var n = Math.round(rate * 0.05), frames = 0, zero = 0;
    for (var i = 0; i + n <= samples.length; i += n) {
      var any = false;
      for (var j = i; j < i + n; j++) if (samples[j] !== 0) { any = true; break; }
      frames++;
      if (!any) zero++;
    }
    if (frames && zero / frames > 0.03) return { ok: false, zero: zero / frames, reason: 'The recording has stretches of perfect digital silence, which a real microphone never makes. This happens when audio is played in digitally (for example an AI voice). Record with your real microphone.' };
    return { ok: true };
  }

  global.ZoopeLiveness = { deviceCheck: deviceCheck, watchFace: watchFace, watchTalking: watchTalking, audioCheck: audioCheck };
})(window);
