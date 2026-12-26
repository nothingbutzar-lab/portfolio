/* Progressive enhancements. The page reads and navigates fine without this file. */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var store = {
    get: function (key) {
      try { return window.localStorage.getItem(key); } catch (e) { return null; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, value); } catch (e) { /* private mode */ }
    }
  };

  /* ------------------------------------------------------------------------
     Theme toggle. The button label names what a click switches to.
     ------------------------------------------------------------------------ */

  var themeBtn = document.getElementById('theme-toggle');
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function currentTheme() {
    return root.dataset.theme || (systemDark.matches ? 'dark' : 'light');
  }

  function renderTheme() {
    var dark = currentTheme() === 'dark';
    if (themeBtn) {
      themeBtn.querySelector('[data-label]').textContent = dark ? 'Light' : 'Dark';
      themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    }
    if (themeMeta) {
      themeMeta.content = getComputedStyle(root).getPropertyValue('--paper').trim();
    }
  }

  var savedTheme = store.get('theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    root.dataset.theme = savedTheme;
  }

  if (themeBtn) {
    themeBtn.hidden = false;
    themeBtn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.classList.add('theme-switching');
      root.dataset.theme = next;
      store.set('theme', next);
      renderTheme();
      window.setTimeout(function () { root.classList.remove('theme-switching'); }, 350);
    });
  }

  if (systemDark.addEventListener) {
    systemDark.addEventListener('change', renderTheme);
  }
  renderTheme();

  /* ------------------------------------------------------------------------
     Sound. On by default; the header button shows the current state and
     turns it off. Everything is synthesised with Web Audio, so there are no
     audio files. Browsers stay silent until the first click or key press.
     To start with sound off instead, change the next line to:
       var soundOn = store.get('sound') === 'on';
     ------------------------------------------------------------------------ */

  var soundOn = store.get('sound') !== 'off';
  var soundBtn = document.getElementById('sound-toggle');
  var AudioCtx = window.AudioContext || window.webkitAudioContext;
  var audio = null;
  var hasGesture = false;
  var lastTickAt = 0;

  function audioReady() {
    if (!soundOn || !AudioCtx || !hasGesture) return false;
    audio = audio || new AudioCtx();
    if (audio.state === 'suspended') audio.resume();
    return audio.state !== 'closed';
  }

  /* Soft sine blip, used for hover and press feedback. */
  function blip(freq, duration, volume) {
    if (!audioReady()) return;
    var now = audio.currentTime;
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.7, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /* Dial tick: a 12ms burst of noise with a sharp decay, band-passed so it
     sounds like a small mechanical detent rather than a beep. */
  function tick() {
    if (!audioReady()) return;
    var now = audio.currentTime;
    if (now - lastTickAt < 0.02) return; // fast scrolling: do not stack ticks
    lastTickAt = now;

    var length = Math.floor(audio.sampleRate * 0.012);
    var buffer = audio.createBuffer(1, length, audio.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 6);
    }

    var source = audio.createBufferSource();
    var filter = audio.createBiquadFilter();
    var gain = audio.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 0.6;
    gain.gain.value = 0.045; // tick loudness: raise or lower this to taste
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    source.start(now);
  }

  /* Whoosh for the page wipe: about three quarters of a second of noise through a band-pass
     filter that sweeps upwards, swelling and fading, so it sounds like air moving past.
     On a page reached through the wipe there has been no click yet, so the browser may
     refuse to play it; "withoutGesture" lets it try, and it stays silent if refused. */
  function whoosh(withoutGesture) {
    if (!soundOn || !AudioCtx) return;
    if (!hasGesture && !withoutGesture) return;
    audio = audio || new AudioCtx();
    if (audio.state === 'closed') return;

    var askedAt = performance.now();
    var play = function () {
      // If the browser only lets audio start later (at the first click), the moment has passed.
      if (performance.now() - askedAt > 400) return;
      var now = audio.currentTime;
      var duration = 0.8;
      var length = Math.floor(audio.sampleRate * duration);
      var buffer = audio.createBuffer(1, length, audio.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      var source = audio.createBufferSource();
      var filter = audio.createBiquadFilter();
      var gain = audio.createGain();
      source.buffer = buffer;
      filter.type = 'bandpass';
      filter.Q.value = 0.9;
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + duration * 0.75);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + duration * 0.4); // whoosh loudness
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      source.start(now);
      source.stop(now + duration);
    };

    if (audio.state === 'running') {
      play();
    } else if (audio.resume) {
      var resumed = audio.resume();
      if (resumed && resumed.then) resumed.then(play, function () { /* not allowed yet */ });
    }
  }

  function renderSound() {
    soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off';
    soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  }

  if (soundBtn && AudioCtx) {
    soundBtn.hidden = false;
    renderSound();

    var markGesture = function () { hasGesture = true; };
    document.addEventListener('pointerdown', markGesture, true);
    document.addEventListener('keydown', markGesture, true);

    soundBtn.addEventListener('click', function () {
      soundOn = !soundOn;
      store.set('sound', soundOn ? 'on' : 'off');
      renderSound();
      blip(880, 0.12, 0.05);
    });

    document.addEventListener('pointerdown', function (event) {
      if (event.target.closest('a, button')) blip(520, 0.07, 0.04);
    });

    document.addEventListener('pointerover', function (event) {
      if (event.pointerType !== 'mouse') return;
      var target = event.target.closest('a, button');
      if (!target || (event.relatedTarget && target.contains(event.relatedTarget))) return;
      blip(1400, 0.035, 0.015);
    });
  } else {
    soundOn = false;
  }

  /* ------------------------------------------------------------------------
     Section dial (the ruler on the left).
     Scroll position maps to a point along the 16 ticks. Ticks near that point
     stretch and darken in a wave, the label of the current section slides
     right, and each time the point passes a tick it clicks.
     ------------------------------------------------------------------------ */

  var ruler = document.getElementById('ruler');
  var sections = Array.prototype.slice.call(document.querySelectorAll('[data-section]'));
  var links = ruler ? Array.prototype.slice.call(ruler.querySelectorAll('a')) : [];
  var ticks = ruler ? Array.prototype.slice.call(ruler.querySelectorAll('.ruler__tick')) : [];
  var dialVisible = window.matchMedia('(min-width: 1040px)');

  var TICK_PITCH = 10;        // px between ticks, matches the CSS
  var TICKS_PER_SECTION = 5;  // one long tick plus four short ones
  var WAVE_RADIUS = 28;       // px either side of the point that ticks react
  var WAVE_POWER = 1.1;       // falloff curve of the wave
  var TRIGGER = 0.3;          // a section counts as reached 30% down the viewport

  var nearestTick = -1;
  var activeLink = -1;
  var dialQueued = false;

  /* Scroll offsets at which each section's long tick is reached. The first is
     the top of the page and the last is capped at the bottom, so the dial
     travels its full length over the full scroll. */
  function sectionStops() {
    var maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
    var offset = window.innerHeight * TRIGGER;
    return sections.map(function (section, i) {
      if (i === 0) return 0;
      return Math.min(Math.max(0, section.offsetTop - offset), maxScroll);
    });
  }

  function updateDial() {
    dialQueued = false;

    var stops = sectionStops();
    var y = window.scrollY;
    var last = sections.length - 1;
    var index = 0;
    for (var i = 0; i <= last; i++) {
      if (stops[i] <= y) index = i;
    }

    var progress = 0;
    if (index < last) {
      var span = stops[index + 1] - stops[index];
      progress = span > 0 ? Math.min(1, (y - stops[index]) / span) : 1;
    }

    var sectionLength = TICKS_PER_SECTION * TICK_PITCH;
    var point = (index + progress) * sectionLength; // px along the dial
    var nearest = Math.round(point / TICK_PITCH);
    var still = reducedMotion.matches;

    ticks.forEach(function (el, i) {
      var influence;
      if (still) {
        influence = i === nearest ? 1 : 0;
      } else {
        var distance = Math.abs(point - i * TICK_PITCH);
        influence = Math.pow(Math.max(0, 1 - distance / WAVE_RADIUS), WAVE_POWER);
      }
      el.style.setProperty('--i', influence.toFixed(3));
    });

    if (nearest !== nearestTick) {
      // Skip the very first run so the page does not click on load.
      if (nearestTick !== -1 && dialVisible.matches) tick();
      nearestTick = nearest;
    }

    // A label lights up once the wave settles on its long tick.
    var current = Math.min(last, Math.floor((point + TICK_PITCH / 2) / sectionLength));
    if (current !== activeLink) {
      activeLink = current;
      links.forEach(function (link, i) {
        if (i === current) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }
  }

  function queueDial() {
    if (!ruler || !sections.length || dialQueued) return;
    dialQueued = true;
    window.requestAnimationFrame(updateDial);
  }

  if (ruler && sections.length) {
    window.addEventListener('scroll', queueDial, { passive: true });
    window.addEventListener('resize', queueDial);
    window.addEventListener('load', queueDial);
    updateDial();
  }

  /* ------------------------------------------------------------------------
     Works rail. The row of cards pins to the middle of the screen and page
     scroll moves it sideways until the last card, then the page carries on.
     It stays a normal sideways scroller too: swipe it, or drag with the mouse.
     ------------------------------------------------------------------------ */

  var track = document.getElementById('works-track');
  var rail = document.getElementById('works-rail');

  if (track && rail) {
    var sticky = track.querySelector('.works-sticky');
    var siteHeader = document.querySelector('.site-header');
    var travel = 0;        // px of sideways movement, and of extra page height
    var stickTop = 0;      // px from the top of the viewport where the row pins
    var cardStep = 0;      // px from one card to the next
    var expectedLeft = 0;  // where this script last put the rail
    var leadCard = 0;
    var railQueued = false;
    var drag = null;
    var suppressClick = false;
    // Lets a manual swipe or drag stick: page scroll continues from where the visitor left the rail.
    var anchor = { progress: 0, left: 0 };

    var railProgress = function () {
      if (!travel) return 0;
      return Math.min(1, Math.max(0, (stickTop - track.getBoundingClientRect().top) / travel));
    };

    // Soft note when the mouse lands on a different project card, whether the mouse
    // moved onto it or the card slid under a still cursor.
    var hoverPoint = null;
    var hoverCard = null;
    var checkHoverCard = function () {
      if (!hoverPoint) return;
      var under = document.elementFromPoint(hoverPoint.x, hoverPoint.y);
      var card = under && under.closest ? under.closest('.work') : null;
      if (card && !rail.contains(card)) card = null;
      if (card && card !== hoverCard) blip(440, 0.14, 0.035);
      hoverCard = card;
    };

    var syncRail = function () {
      railQueued = false;
      if (!travel) {
        checkHoverCard();
        return;
      }
      var progress = railProgress();
      rail.scrollLeft = progress >= anchor.progress
        ? anchor.left + (progress - anchor.progress) * travel
        : anchor.left * (progress / anchor.progress);
      expectedLeft = rail.scrollLeft;
      if (cardStep) leadCard = Math.round(expectedLeft / cardStep);
      if (progress >= 1 && anchor.progress < 1) anchor = { progress: 1, left: expectedLeft };
      else if (progress <= 0 && anchor.progress > 0) anchor = { progress: 0, left: 0 };
      checkHoverCard();
    };

    var measureRail = function () {
      var cards = rail.querySelectorAll('.work');
      var headerHeight = siteHeader ? siteHeader.offsetHeight : 0;
      cardStep = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 0;
      travel = reducedMotion.matches || cards.length < 2
        ? 0
        : Math.max(0, rail.scrollWidth - rail.clientWidth);
      // Centre the row in the space under the header.
      stickTop = Math.round(headerHeight + Math.max(16, (window.innerHeight - headerHeight - sticky.offsetHeight) / 2));
      track.style.setProperty('--travel', travel + 'px');
      track.style.setProperty('--stick', stickTop + 'px');
      syncRail();
      queueDial(); // the page just changed height
    };

    var queueRail = function () {
      if (railQueued) return;
      railQueued = true;
      window.requestAnimationFrame(syncRail);
    };

    measureRail();
    window.addEventListener('scroll', queueRail, { passive: true });
    window.addEventListener('resize', measureRail);
    window.addEventListener('load', measureRail);
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', measureRail);
    if ('ResizeObserver' in window) new ResizeObserver(measureRail).observe(sticky);

    window.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'mouse') return;
      hoverPoint = { x: event.clientX, y: event.clientY };
      checkHoverCard();
    }, { passive: true });

    root.addEventListener('mouseleave', function () {
      hoverPoint = null;
      hoverCard = null;
    });

    // The visitor moved the rail themselves (swipe, drag, arrow keys).
    rail.addEventListener('scroll', function () {
      checkHoverCard();
      if (Math.abs(rail.scrollLeft - expectedLeft) <= 1) return;
      expectedLeft = rail.scrollLeft;
      anchor = { progress: railProgress(), left: expectedLeft };
      if (!cardStep) return;
      var lead = Math.round(expectedLeft / cardStep);
      if (lead !== leadCard) {
        leadCard = lead;
        tick();
      }
    }, { passive: true });

    // Drag with the mouse.
    rail.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = { x: event.clientX, left: rail.scrollLeft, moved: false };
    });

    window.addEventListener('pointermove', function (event) {
      if (!drag) return;
      var dx = event.clientX - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      if (drag.moved) rail.scrollLeft = drag.left - dx;
    });

    var endDrag = function () {
      suppressClick = !!(drag && drag.moved);
      drag = null;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // A drag that ends on a linked card should not open it.
    rail.addEventListener('click', function (event) {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    }, true);
  }

  /* ------------------------------------------------------------------------
     Page wipe, between the home page and a project page.
     Leaving: a panel rises over the page while the page drifts up; on the way
     to a project it shows the project's name, then the browser navigates.
     Arriving: the inline script in <head> has already covered the page, so the
     panel is put back in place and lifts off once the cover picture is ready.
     A project page opened directly plays the whole sequence on itself.
     Links opt in with data-wipe (its value is the name to show, if any).
     With reduced motion none of this runs and links behave normally.
     ------------------------------------------------------------------------ */

  var WIPE_MS = 750;         // panel travel, in and out
  var TITLE_IN_MS = 400;
  var TITLE_HOLD_MS = 850;
  var TITLE_OUT_MS = 350;
  var WIPE_EASE = 'cubic-bezier(0.6, 0, 0.15, 1)';
  var TITLE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var WIPE_KEY = 'wipe';     // sessionStorage flag read by the inline script on the next page
  var PUSH = 0.15;           // share of the screen height the page drifts by

  var pageMain = document.getElementById('main');
  var canWipe = !!pageMain && typeof pageMain.animate === 'function';
  var wipeBusy = false;

  // The panel has curved caps above and below it, so it travels a little more than one screen.
  function wipeTravel() {
    return Math.round(window.innerHeight + 0.08 * window.innerWidth);
  }

  function slideY(el, from, to, fill) {
    return el.animate(
      [{ transform: 'translate3d(0, ' + from + 'px, 0)' }, { transform: 'translate3d(0, ' + to + 'px, 0)' }],
      { duration: WIPE_MS, easing: WIPE_EASE, fill: fill }
    );
  }

  function buildWipe(title, covering) {
    var panel = document.createElement('div');
    panel.className = 'wipe';
    panel.setAttribute('aria-hidden', 'true');
    if (!covering) panel.style.transform = 'translate3d(0, ' + wipeTravel() + 'px, 0)';
    var label = null;
    if (title) {
      label = document.createElement('p');
      label.className = 'wipe__title';
      label.textContent = title;
      panel.appendChild(label);
    }
    document.body.appendChild(panel);
    return { panel: panel, label: label };
  }

  // Fade the name in, hold it, fade it out, then carry on.
  function playTitle(label, done) {
    label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: TITLE_IN_MS, easing: TITLE_EASE, fill: 'forwards' });
    window.setTimeout(function () {
      label.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TITLE_OUT_MS, easing: TITLE_EASE, fill: 'forwards' });
    }, TITLE_IN_MS + TITLE_HOLD_MS);
    window.setTimeout(done, TITLE_IN_MS + TITLE_HOLD_MS + TITLE_OUT_MS);
  }

  function clearWipes() {
    Array.prototype.forEach.call(document.querySelectorAll('.wipe'), function (panel) {
      panel.parentNode.removeChild(panel);
    });
    if (pageMain && pageMain.getAnimations) {
      pageMain.getAnimations().forEach(function (animation) { animation.cancel(); });
    }
    wipeBusy = false;
  }

  // Lift the panel off the page while the page settles into place from slightly below.
  function liftWipe(wipe) {
    var drift = Math.round(PUSH * window.innerHeight);
    var done = false;
    var finish = function () {
      if (done) return;
      done = true;
      clearWipes();
    };
    slideY(pageMain, drift, 0, 'backwards');
    slideY(wipe.panel, 0, -wipeTravel(), 'forwards').addEventListener('finish', finish);
    whoosh(true);
    window.setTimeout(finish, WIPE_MS + 200);
  }

  // Run "then" once the picture has loaded, or after five seconds at most.
  function whenPictureReady(picture, then) {
    var called = false;
    var go = function () {
      if (called) return;
      called = true;
      window.setTimeout(then, 50);
    };
    if (!picture || picture.complete) {
      go();
      return;
    }
    picture.addEventListener('load', go);
    picture.addEventListener('error', go);
    window.setTimeout(go, 5000);
  }

  function leaveThroughWipe(href, title) {
    if (wipeBusy) return;
    wipeBusy = true;

    // Start fetching the next page now, so it is ready when the panel has finished.
    var hint = document.createElement('link');
    hint.rel = 'prefetch';
    hint.href = href;
    document.head.appendChild(hint);

    var wipe = buildWipe(title, false);
    var go = function () {
      try { window.sessionStorage.setItem(WIPE_KEY, '1'); } catch (e) { /* the next page simply opens uncovered */ }
      window.location.href = href;
    };
    slideY(wipe.panel, wipeTravel(), 0, 'forwards');
    slideY(pageMain, 0, -Math.round(PUSH * window.innerHeight), 'forwards');
    whoosh(false);
    window.setTimeout(function () {
      if (wipe.label) playTitle(wipe.label, go);
      else window.setTimeout(go, 80);
    }, WIPE_MS);
  }

  if (canWipe) {
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest ? event.target.closest('a[data-wipe]') : null;
      if (!link || reducedMotion.matches) return;
      event.preventDefault();
      leaveThroughWipe(link.getAttribute('href'), link.getAttribute('data-wipe'));
    });

    // Coming back with the browser's Back button can restore this page exactly as it was left,
    // panel included. Clear it.
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) clearWipes();
    });
  }

  var projectHero = document.querySelector('[data-project-hero]');
  var heroPicture = projectHero ? projectHero.querySelector('img') : null;
  var arrivedThroughWipe = window.__wipeIn === true;

  if (arrivedThroughWipe) {
    if (canWipe && root.classList.contains('wipe-boot')) {
      // Swap the plain cover for the real panel, then lift it.
      var arrivalWipe = buildWipe('', true);
      wipeBusy = true;
      window.requestAnimationFrame(function () { root.classList.remove('wipe-boot'); });
      whenPictureReady(heroPicture, function () { liftWipe(arrivalWipe); });
    } else {
      root.classList.remove('wipe-boot');
    }
  } else if (projectHero && canWipe && !reducedMotion.matches) {
    // Opened directly (typed address, shared link, reload): play the whole sequence here.
    // Not when stepping back or forward through history.
    var navEntry = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (!navEntry || navEntry.type === 'navigate' || navEntry.type === 'reload') {
      var heading = document.querySelector('h1');
      var introWipe = buildWipe(heading ? heading.textContent : '', false);
      wipeBusy = true;
      slideY(introWipe.panel, wipeTravel(), 0, 'forwards');
      whoosh(true);
      window.setTimeout(function () {
        var reveal = function () {
          whenPictureReady(heroPicture, function () { liftWipe(introWipe); });
        };
        if (introWipe.label) playTitle(introWipe.label, reveal);
        else reveal();
      }, WIPE_MS);
    }
  }

  /* ------------------------------------------------------------------------
     Project page cover: shrinks from 100% to 95% over the first fifth of a
     screen of scrolling, while CSS keeps it pinned.
     ------------------------------------------------------------------------ */

  if (projectHero) {
    var heroFrame = projectHero.querySelector('.project-hero__frame');
    var heroQueued = false;

    var scaleHero = function () {
      heroQueued = false;
      var range = Math.max(0.2 * window.innerHeight, 1);
      var progress = reducedMotion.matches
        ? 0
        : Math.min(1, Math.max(0, -projectHero.getBoundingClientRect().top / range));
      heroFrame.style.setProperty('--hero-scale', (1 - 0.05 * progress).toFixed(4));
    };

    var queueHero = function () {
      if (heroQueued) return;
      heroQueued = true;
      window.requestAnimationFrame(scaleHero);
    };

    scaleHero();
    window.addEventListener('scroll', queueHero, { passive: true });
    window.addEventListener('resize', queueHero);
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', queueHero);
  }

  /* ------------------------------------------------------------------------
     Floating header (project page): slides away while scrolling down and
     comes back on the way up, or near the top of the page.
     ------------------------------------------------------------------------ */

  var floatHeader = document.querySelector('.site-header--float');

  if (floatHeader) {
    var lastScrollY = window.scrollY;

    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      var delta = y - lastScrollY;
      if (y < 32) {
        floatHeader.classList.remove('is-hidden');
        lastScrollY = y;
        return;
      }
      if (Math.abs(delta) < 10) return;
      floatHeader.classList.toggle('is-hidden', delta > 0);
      lastScrollY = y;
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     Numbers that count up when they scroll into view. The markup holds the
     final text, so nothing is lost without this.
       <dd data-count="1500" data-suffix="+">1,500+</dd>
     ------------------------------------------------------------------------ */

  var COUNT_MS = 1600;

  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (!isFinite(target)) return;
      var suffix = el.getAttribute('data-suffix') || '';
      var finalText = el.textContent;
      var format = function (value) {
        return Math.round(value).toLocaleString('en-US') + suffix;
      };

      // Screen readers get the real figure, not the numbers ticking past.
      el.setAttribute('aria-label', finalText);
      // Only start from zero if it is still well below the fold.
      if (el.getBoundingClientRect().top > 0.4 * window.innerHeight) el.textContent = format(0);

      var counter = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        counter.disconnect();
        var startedAt = performance.now();
        var step = function (now) {
          var t = Math.min(1, (now - startedAt) / COUNT_MS);
          el.textContent = t < 1 ? format(target * (1 - Math.pow(1 - t, 3))) : finalText;
          if (t < 1) window.requestAnimationFrame(step);
        };
        window.requestAnimationFrame(step);
      }, { threshold: 0.6 });
      counter.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     Custom cursor: a dot that follows the mouse and opens into a ring over
     links and buttons. Only on devices with a real mouse; touch screens keep
     their normal behaviour.
     ------------------------------------------------------------------------ */

  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var cursor = null;
  var cursorLabel = null;
  var cursorX = 0;
  var cursorY = 0;
  var cursorQueued = false;
  var HOT = 'a[href], button, [role="button"], input, textarea, select, summary, label[for], .works-rail';

  function drawCursor() {
    cursorQueued = false;
    cursor.style.transform = 'translate3d(' + cursorX + 'px, ' + cursorY + 'px, 0)';
  }

  /* What the cursor is over decides its shape: a labelled disc over anything with
     data-cursor-label, a ring over links and buttons, otherwise the plain dot. */
  function shapeCursor(target) {
    var labelled = target.closest ? target.closest('[data-cursor-label]') : null;
    var text = labelled ? labelled.getAttribute('data-cursor-label') : '';
    if (text && cursorLabel.textContent !== text) cursorLabel.textContent = text;
    cursor.classList.toggle('has-label', !!text);
    cursor.classList.toggle('is-hot', !text && !!(target.closest && target.closest(HOT)));
  }

  function onCursorMove(event) {
    if (event.pointerType === 'touch') {
      cursor.classList.remove('is-visible');
      return;
    }
    cursorX = event.clientX;
    cursorY = event.clientY;
    cursor.classList.add('is-visible');
    shapeCursor(event.target);
    if (!cursorQueued) {
      cursorQueued = true;
      window.requestAnimationFrame(drawCursor);
    }
  }

  function onCursorOver(event) {
    if (event.pointerType === 'touch') return;
    shapeCursor(event.target);
  }

  function onCursorDown() { cursor.classList.add('is-down'); }
  function onCursorUp() { cursor.classList.remove('is-down'); }
  function onCursorLeave() { cursor.classList.remove('is-visible'); }

  function enableCursor() {
    if (cursor) return;
    cursor = document.createElement('div');
    cursor.className = 'cursor';
    cursor.setAttribute('aria-hidden', 'true');
    var dot = cursor.appendChild(document.createElement('div'));
    dot.className = 'cursor__dot';
    cursorLabel = dot.appendChild(document.createElement('span'));
    cursorLabel.className = 'cursor__label';
    document.body.appendChild(cursor);
    root.classList.add('has-custom-cursor');

    window.addEventListener('pointermove', onCursorMove, { passive: true });
    window.addEventListener('pointerover', onCursorOver, { passive: true });
    window.addEventListener('pointerdown', onCursorDown, { passive: true });
    window.addEventListener('pointerup', onCursorUp, { passive: true });
    root.addEventListener('mouseleave', onCursorLeave);
  }

  function disableCursor() {
    if (!cursor) return;
    window.removeEventListener('pointermove', onCursorMove);
    window.removeEventListener('pointerover', onCursorOver);
    window.removeEventListener('pointerdown', onCursorDown);
    window.removeEventListener('pointerup', onCursorUp);
    root.removeEventListener('mouseleave', onCursorLeave);
    root.classList.remove('has-custom-cursor');
    cursor.remove();
    cursor = null;
  }

  function syncCursor() {
    if (finePointer.matches) enableCursor();
    else disableCursor();
  }

  syncCursor();
  if (finePointer.addEventListener) {
    finePointer.addEventListener('change', syncCursor);
  }

  /* ------------------------------------------------------------------------
     Magnetic links ([data-magnet]). When the mouse comes within a few pixels,
     the link leans toward it and, if it has data-preview, a small image card
     opens above the cursor and follows it. Mouse only.
     ------------------------------------------------------------------------ */

  var MAGNET_RANGE = 10;   // px from the link's edge at which it reacts
  var MAGNET_PULL = 0.4;   // share of the cursor's offset the link moves by; data-magnet="0.25" overrides it per element
  var MAGNET_RATE = 11;    // how quickly it catches up (higher is snappier)

  var magnetPointer = null;
  var magnetFrame = 0;
  var magnetLast = 0;

  var magnets = Array.prototype.map.call(document.querySelectorAll('[data-magnet]'), function (el) {
    var pull = parseFloat(el.dataset.magnet) || MAGNET_PULL;
    return { el: el, pull: pull, x: 0, y: 0, targetX: 0, targetY: 0, hot: false, preview: null, previewX: 0, previewY: 0 };
  });

  function buildPreview(src) {
    var wrap = document.createElement('div');
    var card = document.createElement('div');
    var img = new Image();
    wrap.className = 'preview';
    wrap.setAttribute('aria-hidden', 'true');
    card.className = 'preview__card';
    img.alt = '';
    img.width = 200;
    img.height = 112;
    img.decoding = 'async';
    img.draggable = false;
    img.src = src;
    card.appendChild(img);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    return wrap;
  }

  function placePreview(item) {
    item.preview.style.transform = 'translate3d(' + item.previewX.toFixed(1) + 'px, ' + item.previewY.toFixed(1) + 'px, 0)';
  }

  function aimMagnet(item) {
    var hot = false;
    item.targetX = 0;
    item.targetY = 0;

    if (magnetPointer) {
      // Measure the link where it rests, not where it has been pulled to.
      var rect = item.el.getBoundingClientRect();
      var left = rect.left - item.x;
      var top = rect.top - item.y;
      var gapX = Math.max(left - magnetPointer.x, 0, magnetPointer.x - (left + rect.width));
      var gapY = Math.max(top - magnetPointer.y, 0, magnetPointer.y - (top + rect.height));
      hot = Math.sqrt(gapX * gapX + gapY * gapY) < MAGNET_RANGE;

      if (hot && !reducedMotion.matches) {
        item.targetX = (magnetPointer.x - (left + rect.width / 2)) * item.pull;
        item.targetY = (magnetPointer.y - (top + rect.height / 2)) * item.pull;
      }
    }

    if (hot === item.hot) return;
    item.hot = hot;
    item.el.classList.toggle('is-hot', hot);

    if (hot && !item.preview && item.el.dataset.preview) {
      item.preview = buildPreview(item.el.dataset.preview);
    }
    if (item.preview) {
      if (hot) {
        // Open at the cursor instead of flying in from the corner.
        item.previewX = magnetPointer.x;
        item.previewY = magnetPointer.y;
        placePreview(item);
        void item.preview.offsetWidth; // let the closed state paint first so the opening animates
      }
      item.preview.classList.toggle('is-open', hot);
    }
  }

  function stepMagnets(now) {
    var dt = Math.min(0.05, (now - magnetLast) / 1000);
    var ease = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * MAGNET_RATE);
    var moving = false;
    magnetLast = now;

    magnets.forEach(function (item) {
      item.x += (item.targetX - item.x) * ease;
      item.y += (item.targetY - item.y) * ease;
      var resting = Math.abs(item.targetX - item.x) < 0.05 && Math.abs(item.targetY - item.y) < 0.05;

      if (resting && !item.hot) {
        item.x = 0;
        item.y = 0;
        item.el.style.transform = '';
      } else {
        item.el.style.transform = 'translate3d(' + item.x.toFixed(2) + 'px, ' + item.y.toFixed(2) + 'px, 0)';
        moving = true;
      }

      if (item.preview && magnetPointer) {
        item.previewX += (magnetPointer.x - item.previewX) * ease;
        item.previewY += (magnetPointer.y - item.previewY) * ease;
        placePreview(item);
      }
    });

    magnetFrame = moving ? window.requestAnimationFrame(stepMagnets) : 0;
  }

  function updateMagnets() {
    magnets.forEach(aimMagnet);
    if (!magnetFrame) {
      magnetLast = performance.now();
      magnetFrame = window.requestAnimationFrame(stepMagnets);
    }
  }

  if (magnets.length) {
    window.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'mouse' || !finePointer.matches) return;
      magnetPointer = { x: event.clientX, y: event.clientY };
      updateMagnets();
    }, { passive: true });

    // The page can move under a still cursor.
    window.addEventListener('scroll', function () {
      if (magnetPointer) updateMagnets();
    }, { passive: true });

    root.addEventListener('mouseleave', function () {
      magnetPointer = null;
      updateMagnets();
    });
  }

  /* ------------------------------------------------------------------------
     Reveal blocks as they scroll into view.
     ------------------------------------------------------------------------ */

  var reveals = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ------------------------------------------------------------------------
     Copy email button.
     ------------------------------------------------------------------------ */

  if (navigator.clipboard) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (button) {
      var label = button.textContent;
      button.hidden = false;
      button.addEventListener('click', function () {
        navigator.clipboard.writeText(button.dataset.copy).then(function () {
          button.textContent = 'Copied';
          window.setTimeout(function () { button.textContent = label; }, 1600);
        }, function () {
          button.textContent = 'Press Ctrl+C';
          window.setTimeout(function () { button.textContent = label; }, 1600);
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     Local time in Tehran, next to the location in the contact section.
     ------------------------------------------------------------------------ */

  var timeEl = document.getElementById('local-time');

  if (timeEl && window.Intl) {
    try {
      var formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Tehran',
        hour: '2-digit',
        minute: '2-digit'
      });
      var renderTime = function () {
        timeEl.textContent = ' · ' + formatter.format(new Date()) + ' local time';
      };
      renderTime();
      window.setInterval(renderTime, 30000);
    } catch (e) { /* time zone data unavailable: leave the location on its own */ }
  }
})();
