// Classic script. Load the HLS library and playlist only when a film is opened.
(() => {
  'use strict';
  const assets = '../assets/';
  const media = location.protocol === 'file:' ? 'https://mikita-tkachuk.github.io/konform/media/' : '../media/';
  let library;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!library) library = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = assets + 'hls.light.min.js';
      script.onload = () => window.Hls ? resolve(window.Hls) : script.onerror();
      script.onerror = () => {
        script.remove();
        library = undefined;
        reject(new Error('HLS library unavailable'));
      };
      document.head.appendChild(script);
    });
    return library;
  }
  const reel = {
    id: 'reel', title: 'Showreel', duration: '01:27', start: 0,
    file: media + 'reel/film.m3u8', poster: assets + 'konform.webp'
  };
  const films = [
    ['05', 'SUROR — Metropoliten', 'Album teaser', '00:32', '05.webp'],
    ['01', 'The Bookwalker', 'Cinematic trailer', '01:09', '01-youtube.jpg'],
    ['02', 'Critical Shift', 'Opening cinematic', '01:43', '02.webp'],
    ['03', 'The Legends of Bezogia', 'Theatrical trailer', '01:55', '03.webp', 7],
    ['04', 'Critical Shift', 'Announcement trailer', '02:03', '04-youtube.jpg'],
    ['06', 'NBSPLV — Delusion', 'Music video', '03:07', '06-youtube.jpg'],
    ['07', 'I Am Future', 'Cinematic trailer', '01:34', '07-youtube.jpg']
  ].map(([id, title, type, duration, poster, start = 0], i) => ({
    id, title, type, duration, poster: assets + poster, start, i,
    file: media + id + '/film.m3u8'
  }));
  const synopses = {
    '01': 'Etienne Quist has lost the ability to write. To get it back, he must step inside books and steal the legendary artifacts hidden in their pages.',
    '02': 'Deep in the Antarctic ice, an expedition comes face to face with a vast, glowing sphere.',
    '03': 'A series of comic encounters introduces the creatures of Bezogia and the strange powers that set them apart.',
    '04': 'A distress call leads a squad to ICE-1, a research station buried beneath Antarctica. The announcement trailer follows the team inside as they fight their way through the facility.',
    '07': 'A man wakes from cryosleep on a rooftop above a flooded city. With a seagull for company, he sets out to build a new home among the ruins.'
  };
  window.makePlayer = function makePlayer({onOpen, onClose} = {}) {
    const cinema = document.createElement('dialog');
    cinema.id = 'mtp-cinema';
    cinema.setAttribute('aria-labelledby', 'mtp-film-title');
    cinema.innerHTML = `
      <svg class="mtp-symbols" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>
        <path id="mtp-cinema-play" fill="currentColor" stroke="none" d="M5.5 4.9C5.5 3.2 7.1 2.4 8.6 3.3L20 10.1Q22.9 12 20 13.9L8.6 20.7C7.1 21.6 5.5 20.8 5.5 19.1Z"/>
        <path id="mtp-cinema-pause" stroke-width="4" d="M8 5v14m8-14v14"/>
        <path id="mtp-cinema-full" d="M3 9V3H9m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>
        <path id="mtp-cinema-shrink" d="M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3"/>
        <path id="mtp-cinema-sound" d="M3 9h4l5-4v14l-5-4H3ZM16 9q2 3 0 6m3-9q4 6 0 12"/>
        <path id="mtp-cinema-silent" d="M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5"/>
        <path id="mtp-cinema-close" d="M5 5l14 14m0-14L5 19"/>
        <path id="mtp-cinema-next" d="M5 5l9 7-9 7Zm13 0v14"/>
      </defs></svg>
      <div class="mtp-stage" tabindex="-1">
        <video class="mtp-screen" playsinline preload="none" disablepictureinpicture controlslist="nodownload noremoteplayback" aria-labelledby="mtp-film-title"></video>
        <div class="mtp-topbar mtp-hud">
          <div><h2 id="mtp-film-title"></h2><p class="mtp-byline">Direction · Screenwriting · 3D Animatics</p></div>
          <button type="button" class="mtp-circle" id="mtp-close-film" aria-label="Close player" autofocus><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-close"/></svg></button>
        </div>
        <button type="button" class="mtp-circle mtp-center" id="mtp-resume" aria-label="Play" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-play"/></svg></button>
        <div class="mtp-notice" role="status" hidden></div>
        <div class="mtp-bottombar mtp-hud">
          <input aria-label="Seek" class="mtp-scrub" disabled type="range" min="0" max="1" value="0" step="0.01">
          <div class="mtp-toolbar">
            <button type="button" id="mtp-play-film" aria-label="Play"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-play"/></svg></button>
            <span class="mtp-clock"><span id="mtp-current">00:00</span> <span>/</span> <span id="mtp-end">00:00</span></span>
            <button type="button" id="mtp-reset-film" hidden>From 00:07</button>
            <button type="button" id="mtp-next-film" aria-label="Next film" title="Next film"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-next"/></svg></button>
            <span class="mtp-spacer"></span>
            <button type="button" id="mtp-mute" aria-label="Mute"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-sound"/></svg></button>
            <input type="range" id="mtp-volume" aria-label="Volume" value="1" max="1" min="0" step="0.01">
            <button type="button" id="mtp-expand" aria-label="Enter fullscreen"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mtp-cinema-full"/></svg></button>
          </div>
        </div>
      </div>
      <aside class="mtp-film-info" aria-labelledby="mtp-project-title" hidden>
        <div class="mtp-film-meta"><span class="mtp-film-type"></span><span class="mtp-film-duration"></span></div>
        <h2 id="mtp-project-title"></h2>
        <p class="mtp-synopsis" hidden></p>
        <p class="mtp-role-note" hidden>This opening is one of 39 cutscenes I directed and animated at Rhinotales.</p>
        <div class="mtp-credits">
          <span>Direction</span>
          <span>Screenwriting</span>
          <span>3D Animatics</span>
        </div>
      </aside>`;
    const info = document.createElement('dialog');
    info.id = 'mtp-info';
    info.setAttribute('aria-labelledby', 'mtp-info-page mtp-name');
    info.innerHTML = `
      <article>
        <button type="button" aria-label="Close" autofocus>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14m0-14L5 19"/></svg>
        </button>
        <p id="mtp-info-page"></p>
        <h2 id="mtp-name">MIKITA TKACHUK</h2>
        <div class="mtp-bio">
          <p>I’m a director and screenwriter working on cinematics and cutscenes for video games. My favorite genres are horror and science fiction.</p>
          <p>I direct from my own screenplays and those of other writers. I develop original stories within established fictional universes, respecting their lore and internal logic, or build entirely new worlds from scratch.</p>
          <p>I can oversee a film or game cinematic from the first draft and 3D animatics through to the final sound mix.</p>
        </div>
        <a href="mailto:tkachukmikita@gmail.com">tkachukmikita@gmail.com
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>
        </a>
      </article>`;
    document.body.append(cinema, info);

    function showInfo(page) {
      if (cinema.open) return;
      info.querySelector('#mtp-info-page').textContent = page;
      info.querySelector('.mtp-bio').hidden = page === 'Contact';
      if (!info.open) {
        info.showModal();
        onOpen?.();
      }
      info.scrollTop = 0;
    }
    function close() {
      if (info.open) {
        info.close();
        onClose?.();
      } else closeCinema();
    }
    info.querySelector('button').addEventListener('click', close);
    info.addEventListener('cancel', e => { e.preventDefault(); close() });
    info.addEventListener('click', e => { if (e.target === info) close() });
    info.addEventListener('keydown', e => e.stopPropagation());

    const $ = selector => cinema.querySelector(selector);
    const stage = $('.mtp-stage'), screen = $('.mtp-screen');
    const playButton = $('#mtp-play-film'), resume = $('#mtp-resume'), expand = $('#mtp-expand');
    const notice = $('.mtp-notice'), scrub = $('.mtp-scrub'), volume = $('#mtp-volume');
    const pad = n => String(n).padStart(2, '0');
    const time = t => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60));
    const fullscreen = () => (document.fullscreenElement || document.webkitFullscreenElement) === stage;
    let stream = null, initialSeek = null;
    let active = null, stamp = 0, hideTimer, bufferingTimer, wasFull = false;
    let seeking = false, resumeSeek = false, failed = false, previousGain = 1;
    let pending = null, lastGood = 0, clickTimer = 0, firstScreenClick = false, openingClick = null;

    function icon(button, id, label) {
      button.querySelector('use').setAttribute('href', '#mtp-cinema-' + id);
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    function syncFull() {
      const actual = fullscreen();
      if (wasFull && !actual && active === reel) return closeCinema();
      wasFull = actual;
      const full = actual || cinema.classList.contains('mtp-fill');
      icon(expand, full ? 'shrink' : 'full', full ? 'Exit fullscreen' : 'Enter fullscreen');
    }
    function reveal() {
      stage.classList.remove('mtp-idle');
      clearTimeout(hideTimer);
      if (!active || screen.paused || seeking) return;
      hideTimer = setTimeout(() => {
        if (!screen.paused && !seeking && !stage.querySelector(':focus-visible:not(.mtp-stage)')) {
          stage.classList.add('mtp-idle');
        }
      }, 2400);
    }
    function requestFull() {
      if (active === reel) cinema.classList.add('mtp-fill');
      const enter = stage.requestFullscreen || stage.webkitRequestFullscreen;
      const key = stamp;
      const native = () => {
        if (!cinema.open || key !== stamp) return;
        if (screen.webkitEnterFullscreen && screen.readyState > 0) {
          try { screen.webkitEnterFullscreen(); return } catch {}
        }
        cinema.classList.add('mtp-fill');
        syncFull();
      };
      if (!enter) return native();
      try { enter.call(stage)?.catch(native) } catch { native() }
    }
    function exitFull() {
      const leave = document.exitFullscreen || document.webkitExitFullscreen;
      if (fullscreen() && leave) {
        try { leave.call(document)?.catch(() => {}) } catch {}
      }
      cinema.classList.remove('mtp-fill');
      icon(expand, 'full', 'Enter fullscreen');
    }
    function releaseMedia() {
      ++stamp;
      clearTimeout(clickTimer);
      clearTimeout(hideTimer);
      clearTimeout(bufferingTimer);
      firstScreenClick = false;
      initialSeek = null;
      stream?.destroy();
      stream = null;
      if (screen.hasAttribute('src') || screen.hasAttribute('poster')) {
        screen.pause();
        screen.removeAttribute('src');
        screen.removeAttribute('poster');
        screen.load();
      }
      stage.classList.remove('mtp-idle');
      notice.hidden = resume.hidden = scrub.disabled = true;
      failed = seeking = resumeSeek = false;
      pending = null;
    }
    function closeCinema() {
      if (!active) return;
      active = openingClick = null;
      wasFull = false;
      exitFull();
      releaseMedia();
      if (cinema.open) cinema.close();
      onClose?.();
    }
    function report(message) {
      notice.textContent = message;
      notice.hidden = !message;
    }
    function mediaError() {
      if (!active || failed) return;
      failed = true;
      clearTimeout(bufferingTimer);
      seeking = resumeSeek = false;
      screen.pause();
      stream?.stopLoad();
      scrub.disabled = true;
      icon(playButton, 'play', 'Retry');
      resume.hidden = false;
      report('Playback interrupted. Press play to retry.');
      stage.classList.remove('mtp-idle');
    }
    function playMedia() {
      if (!active) return;
      if (failed) return openMovie(active, false, pending ?? lastGood);
      const key = stamp;
      if (screen.ended && pending === null) screen.currentTime = active.start;
      screen.play().catch(err => {
        if (key !== stamp || err.name === 'AbortError' || !active) return;
        if (screen.error) return mediaError();
        resume.hidden = false;
        report('');
        reveal();
      });
    }
    function togglePlay() {
      if (screen.paused) playMedia();
      else screen.pause();
    }
    function audioState() {
      const off = screen.muted || screen.volume === 0;
      volume.value = off ? 0 : screen.volume;
      volume.style.setProperty('--pos', (Number(volume.value) * 100) + '%');
      icon($('#mtp-mute'), off ? 'silent' : 'sound', off ? 'Unmute' : 'Mute');
    }
    function setVolume(value) {
      const level = Math.min(1, Math.max(0, value));
      try { screen.volume = level } catch {}
      if (level > 0) previousGain = level;
      screen.muted = level === 0;
      audioState();
    }
    function drawTime(t) {
      scrub.value = t;
      scrub.style.setProperty('--pos', (t / Number(scrub.max) * 100) + '%');
      scrub.setAttribute('aria-valuetext', time(t) + ' of ' + time(screen.duration));
      $('#mtp-current').textContent = time(t);
    }
    function timeline() {
      if (!active || failed || seeking || !screen.readyState || !Number.isFinite(screen.duration) || screen.duration <= 0) return;
      scrub.disabled = false;
      scrub.max = screen.duration;
      $('#mtp-end').textContent = time(Math.round(screen.duration));
      if (pending !== null) {
        if (screen.seeking || screen.currentTime < pending - .6) return drawTime(pending);
        pending = null;
      }
      lastGood = screen.currentTime;
      drawTime(lastGood);
    }
    function seekTo(t, play) {
      if (!active || scrub.disabled) return;
      pending = Math.max(0, Math.min(t, screen.duration - .05));
      drawTime(pending);
      screen.currentTime = pending;
      if (play) playMedia();
      else resume.hidden = false;
      reveal();
    }
    function openMovie(movie, full = false, start = movie.start) {
      const opening = !cinema.open;
      active = null;
      releaseMedia();
      active = movie;
      wasFull = fullscreen();
      const isReel = movie === reel;
      cinema.classList.toggle('mtp-is-film', !isReel);
      $('.mtp-film-info').hidden = isReel;
      $('.mtp-film-info').scrollTop = 0;
      cinema.scrollTop = 0;
      $('#mtp-project-title').textContent = movie.title;
      $('.mtp-film-type').textContent = movie.type || '';
      $('.mtp-film-duration').textContent = movie.duration;
      $('.mtp-synopsis').textContent = synopses[movie.id] || '';
      $('.mtp-synopsis').hidden = !synopses[movie.id];
      $('#mtp-film-title').textContent = isReel ? 'MIKITA TKACHUK — Showreel' : movie.title + ' · ' + movie.type;
      $('.mtp-role-note').hidden = movie.id !== '02';
      $('#mtp-next-film').hidden = isReel;
      $('#mtp-reset-film').hidden = !movie.start;
      $('#mtp-current').textContent = time(start);
      $('#mtp-end').textContent = movie.duration;
      scrub.value = 0;
      scrub.style.setProperty('--pos', '0%');
      if (opening) {
        cinema.showModal();
        onOpen?.();
        setVolume(1);
      }
      screen.defaultMuted = false;
      lastGood = start;
      screen.poster = movie.poster;
      initialSeek = start;
      icon(playButton, 'play', 'Play');
      showBuffering();
      mount(movie, start, stamp);
      if (full) requestFull();
      stage.focus({preventScroll: true});
      reveal();
    }

    async function mount(movie, start, key) {
      const native = screen.canPlayType('application/vnd.apple.mpegurl');
      const playNative = () => {
        screen.src = movie.file;
        playMedia();
      };
      // Some desktop browsers advertise HLS but only handle a subset of playlists.
      if (native && (!window.MediaSource || screen.webkitSupportsPresentationMode)) return playNative();
      try {
        const Hls = await loadHls();
        if (key !== stamp) return;
        if (!Hls.isSupported()) return native ? playNative() : mediaError();
        stream = new Hls({startPosition: start, enableWorker: false, maxBufferLength: 15,
          maxMaxBufferLength: 24, backBufferLength: 14, maxBufferSize: 20000000});
        stream.on(Hls.Events.ERROR, (_, event) => {
          if (key === stamp && event.fatal) mediaError();
        });
        stream.loadSource(new URL(movie.file, document.baseURI).href);
        stream.attachMedia(screen);
        playMedia();
      } catch {
        if (key === stamp) {
          if (native && !stream) playNative();
          else mediaError();
        }
      }
    }

    $('#mtp-close-film').addEventListener('click', closeCinema);
    cinema.addEventListener('cancel', e => { e.preventDefault(); closeCinema() });
    cinema.addEventListener('close', () => { if (!cinema.open) closeCinema() });
    cinema.addEventListener('click', e => { if (e.target === cinema) closeCinema() });
    $('#mtp-next-film').addEventListener('click', () => {
      if (active && active !== reel) openMovie(films[(active.i + 1) % films.length]);
    });
    $('#mtp-reset-film').addEventListener('click', () => seekTo(active.start, true));
    $('#mtp-mute').addEventListener('click', () => setVolume(screen.muted || screen.volume === 0 ? previousGain : 0));
    volume.addEventListener('input', () => setVolume(Number(volume.value)));
    screen.addEventListener('volumechange', audioState);
    expand.addEventListener('click', () => {
      if (fullscreen() || cinema.classList.contains('mtp-fill')) {
        if (active === reel) closeCinema();
        else exitFull();
      } else requestFull();
    });
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, syncFull);
    screen.addEventListener('webkitendfullscreen', () => { if (active === reel) closeCinema() });
    screen.addEventListener('loadedmetadata', () => {
      if (initialSeek > 0 && Math.abs(screen.currentTime - initialSeek) > .15) screen.currentTime = initialSeek;
      initialSeek = null;
    });
    for (const event of ['loadedmetadata', 'timeupdate', 'seeked', 'canplay']) screen.addEventListener(event, timeline);
    screen.addEventListener('error', () => { if (screen.error) mediaError() });
    screen.addEventListener('play', () => {
      icon(playButton, 'pause', 'Pause');
      resume.hidden = true;
      reveal();
    });
    function showBuffering() {
      clearTimeout(bufferingTimer);
      bufferingTimer = setTimeout(() => {
        if (active && !failed && (!screen.paused || !screen.readyState) && screen.readyState < 3) report('Loading…');
      }, 850);
    }
    screen.addEventListener('waiting', showBuffering);
    screen.addEventListener('playing', () => {
      clearTimeout(bufferingTimer);
      report('');
      resume.hidden = true;
      reveal();
    });
    screen.addEventListener('pause', () => {
      if (!active || !screen.paused) return;
      icon(playButton, 'play', 'Play');
      if (!failed) report('');
      resume.hidden = seeking;
      reveal();
    });
    playButton.addEventListener('click', togglePlay);
    resume.addEventListener('click', playMedia);
    // The second click of a double click can land on the newly opened video.
    screen.addEventListener('click', e => {
      if (openingClick && e.timeStamp - openingClick.timeStamp < 500 &&
          Math.hypot(e.clientX - openingClick.clientX, e.clientY - openingClick.clientY) < 9 && e.detail > 0) {
        openingClick = null;
        return;
      }
      openingClick = null;
      clearTimeout(clickTimer);
      if (e.detail > 1 && firstScreenClick) return;
      firstScreenClick = true;
      const wasIdle = stage.classList.contains('mtp-idle');
      reveal();
      clickTimer = setTimeout(() => {
        if (active && !wasIdle) togglePlay();
      }, 245);
    });
    stage.addEventListener('dblclick', e => {
      if (e.target !== screen && e.target !== resume) return;
      e.preventDefault();
      clearTimeout(clickTimer);
      if (!firstScreenClick && e.target === screen) return;
      firstScreenClick = false;
      expand.click();
    });
    stage.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') reveal() });
    stage.addEventListener('focusin', reveal);
    cinema.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      reveal();
      if (e.target === volume && e.key.startsWith('Arrow')) return;
      if (e.target.matches('button') && ['Enter', ' '].includes(e.key)) return;
      switch (e.key.toLowerCase()) {
        case ' ': case 'k': togglePlay(); break;
        case 'f': expand.click(); break;
        case 'm': $('#mtp-mute').click(); break;
        case 'arrowright': case 'arrowleft':
          seekTo((pending ?? screen.currentTime) + (e.key === 'ArrowRight' ? 5 : -5), !screen.paused);
          break;
        case 'arrowup': case 'arrowdown':
          setVolume(screen.volume + (e.key === 'ArrowUp' ? .05 : -.05));
          break;
        default: return;
      }
      e.preventDefault();
    });

    // During a drag update the display only, then perform one seek on release.
    scrub.addEventListener('pointerdown', e => {
      if (scrub.disabled || !e.isPrimary || e.button !== 0) return;
      seeking = true;
      resumeSeek = !screen.paused;
      screen.pause();
      resume.hidden = true;
      reveal();
    });
    scrub.addEventListener('input', () => {
      if (seeking) drawTime(Number(scrub.value));
      else seekTo(Number(scrub.value), !screen.paused);
    });
    function finishSeek() {
      if (!seeking) return;
      seeking = false;
      seekTo(Number(scrub.value), resumeSeek);
      resumeSeek = false;
    }
    for (const event of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(event, finishSeek);
    scrub.addEventListener('change', finishSeek);

    return {
      open(id, event) {
        const movie = id === reel.id ? reel : films.find(film => film.id === id);
        if (!movie || cinema.open || info.open) return;
        openingClick = event;
        openMovie(movie, movie === reel);
      },
      close,
      about: () => showInfo('About'),
      contact: () => showInfo('Contact'),
      isOpen: () => cinema.open || info.open
    };
  };
})();
