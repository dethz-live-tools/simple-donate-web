export function MusicOverlayPage({
  transparent = false,
  defaultSong = 'https://cdn.jsdelivr.net/gh/dethz/donate-tool@main/public/rickroll.mp3',
  defaultTitle = 'Never Gonna Give You Up',
  defaultArtist = 'Rick Astley'
}: {
  transparent?: boolean
  defaultSong?: string
  defaultTitle?: string
  defaultArtist?: string
}) {
  return (
    <div class={`music-overlay${transparent ? ' transparent-bg' : ''}`}>
      <div class="music-card">
        <div class="music-info">
          <div class="music-title" id="musicTitle">{defaultTitle}</div>
          <div class="music-artist" id="musicArtist">{defaultArtist}</div>
        </div>
        <div class="music-progress">
          <span class="music-time" id="musicCurrent">0:00</span>
          <div class="music-bar">
            <div class="music-fill" id="musicFill"></div>
          </div>
          <span class="music-time" id="musicDuration">0:00</span>
        </div>
        <div class="music-controls">
          <button class="music-btn" id="musicPrev" title="Previous">⏮</button>
          <button class="music-btn play-btn" id="musicPlay" title="Play/Pause">▶</button>
          <button class="music-btn" id="musicNext" title="Next">⏭</button>
          <button class="music-btn volume-btn" id="musicMute" title="Mute">🔊</button>
          <input type="range" class="volume-slider" id="musicVolume" min="0" max="1" step="0.1" value="0.5" />
        </div>
        <div class="music-playlist" id="musicPlaylist">
          <div class="playlist-header">
            <span class="playlist-title">Playlist</span>
            <span class="playlist-count" id="playlistCount">1</span>
          </div>
          <ul class="playlist-items" id="playlistItems"></ul>
        </div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
          document.body.classList.add('overlay-body');
          function setTransparentBg(enabled) {
            const card = document.querySelector('.music-card');
            if (card) card.classList.toggle('transparent-bg', Boolean(enabled));
            document.body.classList.toggle('overlay-transparent', Boolean(enabled));
          }
          if (${Boolean(transparent)}) setTransparentBg(true);

          function safeAudioUrl(raw) {
            const s = String(raw || '').trim();
            if (!s) return '';
            if (s.startsWith('/') && !s.startsWith('//')) return s;
            try {
              const u = new URL(s);
              return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
            } catch {
              return '';
            }
          }

          let audio = new Audio();
          audio.crossOrigin = 'anonymous';
          audio.volume = 0.5;
          const initialMusic = ${JSON.stringify({
            src: defaultSong,
            title: defaultTitle,
            artist: defaultArtist
          }).replace(/</g, '\\u003c')};
          let currentSong = {
            src: safeAudioUrl(initialMusic.src),
            title: String(initialMusic.title || 'Unknown'),
            artist: String(initialMusic.artist || 'Unknown')
          };
          let playlist = currentSong.src ? [currentSong] : [];
          let currentIndex = 0;
          let isPlaying = false;

          const titleEl = document.getElementById('musicTitle');
          const artistEl = document.getElementById('musicArtist');
          const playBtn = document.getElementById('musicPlay');
          const prevBtn = document.getElementById('musicPrev');
          const nextBtn = document.getElementById('musicNext');
          const muteBtn = document.getElementById('musicMute');
          const volumeSlider = document.getElementById('musicVolume');
          const fillEl = document.getElementById('musicFill');
          const currentEl = document.getElementById('musicCurrent');
          const durationEl = document.getElementById('musicDuration');
          const playlistEl = document.getElementById('playlistItems');
          const playlistCountEl = document.getElementById('playlistCount');

          function formatTime(sec) {
            if (!sec || isNaN(sec)) return '0:00';
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60).toString().padStart(2, '0');
            return m + ':' + s;
          }

          function renderPlaylist() {
            if (!playlistEl) return;
            playlistEl.innerHTML = '';
            playlist.forEach((song, idx) => {
              const li = document.createElement('li');
              li.className = 'playlist-item' + (idx === currentIndex ? ' playing' : '');
              const tSpan = document.createElement('span');
              tSpan.className = 'playlist-item-title';
              tSpan.textContent = song.title || 'Unknown';
              const aSpan = document.createElement('span');
              aSpan.className = 'playlist-item-artist';
              aSpan.textContent = song.artist || 'Unknown';
              li.append(tSpan, aSpan);
              li.addEventListener('click', () => {
                currentIndex = idx;
                loadSong(playlist[currentIndex]);
              });
              playlistEl.appendChild(li);
            });
            if (playlistCountEl) playlistCountEl.textContent = String(playlist.length);
          }

          function loadSong(song, autoPlay = true) {
            const safeSrc = safeAudioUrl(song && song.src);
            if (!safeSrc) return;
            currentSong = {
              src: safeSrc,
              title: String((song && song.title) || 'Unknown'),
              artist: String((song && song.artist) || 'Unknown')
            };
            audio.src = safeSrc;
            audio.load();
            if (titleEl) titleEl.textContent = currentSong.title;
            if (artistEl) artistEl.textContent = currentSong.artist;
            renderPlaylist();
            if (autoPlay) play();
          }

          function play() {
            audio.play().then(() => {
              isPlaying = true;
              if (playBtn) playBtn.textContent = '⏸';
            }).catch(err => {
              console.error('[music] play failed', err);
            });
          }

          function pause() {
            audio.pause();
            isPlaying = false;
            if (playBtn) playBtn.textContent = '▶';
          }

          function togglePlay() {
            if (isPlaying) pause(); else play();
          }

          function nextSong() {
            if (playlist.length > 1) {
              currentIndex = (currentIndex + 1) % playlist.length;
              loadSong(playlist[currentIndex]);
            }
          }

          function prevSong() {
            if (playlist.length > 1) {
              currentIndex = (currentIndex - 1 + playlist.length) % playlist.length;
              loadSong(playlist[currentIndex]);
            }
          }

          function setVolume(v) {
            audio.volume = Math.max(0, Math.min(1, v));
            if (volumeSlider) volumeSlider.value = audio.volume;
            if (muteBtn) muteBtn.textContent = audio.volume === 0 || audio.muted ? '🔇' : '🔊';
          }

          function toggleMute() {
            audio.muted = !audio.muted;
            if (muteBtn) muteBtn.textContent = audio.muted ? '🔇' : '🔊';
          }

          audio.addEventListener('timeupdate', () => {
            if (audio.duration) {
              const pct = (audio.currentTime / audio.duration) * 100;
              if (fillEl) fillEl.style.width = pct + '%';
              if (currentEl) currentEl.textContent = formatTime(audio.currentTime);
            }
          });

          audio.addEventListener('loadedmetadata', () => {
            if (durationEl) durationEl.textContent = formatTime(audio.duration);
          });

          audio.addEventListener('ended', () => {
            nextSong();
          });

          audio.addEventListener('error', (e) => {
            console.error('[music] audio error', e);
          });

          playBtn?.addEventListener('click', togglePlay);
          prevBtn?.addEventListener('click', prevSong);
          nextBtn?.addEventListener('click', nextSong);
          muteBtn?.addEventListener('click', toggleMute);
          volumeSlider?.addEventListener('input', (e) => setVolume(Number(e.target.value)));

          // Initial load
          loadSong(currentSong, false);
          renderPlaylist();

          const es = new EventSource('/api/events/overlay');
          es.addEventListener('control', (e) => {
            try {
              const cmd = JSON.parse(e.data);
              console.log('[music] control command received', cmd);
              if (cmd.action === 'reload') {
                window.location.reload();
              } else if (cmd.action === 'music') {
                if (cmd.play === true) play();
                else if (cmd.play === false) pause();
                else if (cmd.play === 'toggle') togglePlay();
                
                if (typeof cmd.volume === 'number') setVolume(cmd.volume);
                if (cmd.mute === true) { audio.muted = true; if (muteBtn) muteBtn.textContent = '🔇'; }
                else if (cmd.mute === false) { audio.muted = false; if (muteBtn) muteBtn.textContent = '🔊'; }
                if (cmd.mute === 'toggle') toggleMute();
                
                if (cmd.next === true) nextSong();
                if (cmd.prev === true) prevSong();
                
                if (cmd.song) {
                  const rawSong = typeof cmd.song === 'string' ? { src: cmd.song } : cmd.song;
                  const safeSrc = safeAudioUrl(rawSong && rawSong.src);
                  if (safeSrc) {
                    const nextSong = {
                      src: safeSrc,
                      title: String((rawSong && rawSong.title) || 'Unknown'),
                      artist: String((rawSong && rawSong.artist) || 'Unknown')
                    };
                    playlist = [nextSong, ...playlist.filter(s => s.src !== safeSrc)];
                    currentIndex = 0;
                    loadSong(nextSong, cmd.autoPlay !== false);
                  }
                }
                if (cmd.playlist && Array.isArray(cmd.playlist)) {
                  const nextList = cmd.playlist
                    .map(s => (typeof s === 'string' ? { src: s } : s))
                    .map(s => ({
                      src: safeAudioUrl(s && s.src),
                      title: String((s && s.title) || 'Unknown'),
                      artist: String((s && s.artist) || 'Unknown')
                    }))
                    .filter(s => Boolean(s.src));
                  if (nextList.length > 0) {
                    playlist = nextList;
                    currentIndex = 0;
                    loadSong(playlist[0], cmd.autoPlay !== false);
                  }
                }
                if (typeof cmd.transparent === 'boolean') {
                  setTransparentBg(cmd.transparent);
                }
              } else if (cmd.action === 'theme' && window.__applyTheme) {
                window.__applyTheme(cmd.flavor, cmd.accent);
              }
            } catch (err) {
              console.error('[music] control error', err);
            }
          });

          setInterval(async () => {
            try {
              const r = await fetch('/api/events/poll?client=music&since=' + Date.now());
              const d = await r.json();
            } catch {}
          }, 5000);
        `
        }}
      />
    </div>
  )
}