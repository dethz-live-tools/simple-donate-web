import type { OverlayStatus } from '../../modules/events'
import { ControlLayout } from './layout'
import { t, type I18nKey, type Locale } from '../../i18n'

export function MusicControlPage({ overlayStatus, lang = 'th' }: { overlayStatus?: OverlayStatus; lang?: Locale }) {
  const T = (key: I18nKey, vars?: Record<string, string | number>) => t(lang, key, vars)

  return (
    <ControlLayout
      lang={lang}
      activeTab="music"
      title={T('ctrl_music_title')}
      subtitle={T('ctrl_music_subtitle')}
      overlayStatus={overlayStatus}
      openOverlayHref="/overlay/music"
      extraScript={`
        function bindMusicUrl() {
          const inputEl = document.getElementById('musicUrlInput');
          const btnEl = document.getElementById('copyMusicUrlBtn');
          const linkEl = document.getElementById('testMusicLink');
          bindCopy(inputEl, btnEl, '/overlay/music');

          function syncUrl() {
            const trans = document.getElementById('musicTransparent')?.checked;
            const sep = '/overlay/music'.includes('?') ? '&' : '?';
            const path = trans ? ('/overlay/music' + sep + 'transparent=1') : '/overlay/music';
            if (inputEl) inputEl.value = window.location.origin + path;
            if (linkEl) linkEl.href = path;
          }
          syncUrl();
          document.getElementById('musicTransparent')?.addEventListener('change', syncUrl);
        }
        bindMusicUrl();

        document.getElementById('musicPlayBtn')?.addEventListener('click', () => sendCommand('music', { play: true }));
        document.getElementById('musicPauseBtn')?.addEventListener('click', () => sendCommand('music', { play: false }));
        document.getElementById('musicToggleBtn')?.addEventListener('click', () => sendCommand('music', { play: 'toggle' }));
        document.getElementById('musicNextBtn')?.addEventListener('click', () => sendCommand('music', { next: true }));
        document.getElementById('musicPrevBtn')?.addEventListener('click', () => sendCommand('music', { prev: true }));
        document.getElementById('musicMuteBtn')?.addEventListener('click', () => sendCommand('music', { mute: true }));
        document.getElementById('musicUnmuteBtn')?.addEventListener('click', () => sendCommand('music', { mute: false }));
        document.getElementById('musicToggleMuteBtn')?.addEventListener('click', () => sendCommand('music', { mute: 'toggle' }));

        function safeMusicUrl(raw) {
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

        document.getElementById('musicApplyBtn')?.addEventListener('click', () => {
          const url = safeMusicUrl(document.getElementById('musicSongUrl')?.value);
          const title = document.getElementById('musicSongTitle')?.value?.trim() || 'Unknown';
          const artist = document.getElementById('musicSongArtist')?.value?.trim() || 'Unknown';
          const autoPlay = document.getElementById('musicAutoPlay')?.checked !== false;
          const vol = Number(document.getElementById('musicVolumeRange')?.value || 0.5);
          if (!url) { showStatus(__t('err_music_url_required'), true); return; }
          sendCommand('music', { song: { src: url, title, artist }, autoPlay, volume: vol });
          bindMusicUrl();
        });

        document.getElementById('musicRickrollBtn')?.addEventListener('click', () => {
          sendCommand('music', { 
            song: { 
              src: 'https://cdn.jsdelivr.net/gh/dethz/donate-tool@main/public/rickroll.mp3', 
              title: 'Never Gonna Give You Up', 
              artist: 'Rick Astley' 
            }, 
            autoPlay: true,
            volume: 0.5
          });
          bindMusicUrl();
        });

        document.getElementById('musicVolumeRange')?.addEventListener('input', (e) => {
          document.getElementById('musicVolumeVal').textContent = Math.round(e.target.value * 100) + '%';
        });
        document.getElementById('musicSetVolBtn')?.addEventListener('click', () => {
          const vol = Number(document.getElementById('musicVolumeRange')?.value || 0.5);
          sendCommand('music', { volume: vol });
        });

        // Playlist management
        let localPlaylist = [];
        function renderLocalPlaylist() {
          const el = document.getElementById('localPlaylistItems');
          const countEl = document.getElementById('localPlaylistCount');
          if (!el) return;
          el.innerHTML = '';
          localPlaylist.forEach((song, idx) => {
            const div = document.createElement('div');
            div.style.cssText = 'display:flex; align-items:center; gap:8px; padding:8px; background:var(--ctp-surface0); border-radius:6px; margin-bottom:4px;';
            const numSpan = document.createElement('span');
            numSpan.style.cssText = 'font-family:var(--font-mono); font-size:11px; color:var(--ctp-subtext0); min-width:24px;';
            numSpan.textContent = (idx + 1) + '.';
            const titleSpan = document.createElement('span');
            titleSpan.style.cssText = 'flex:1; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';
            titleSpan.textContent = song.title || 'Unknown';
            const artistSpan = document.createElement('span');
            artistSpan.style.cssText = 'font-size:12px; color:var(--ctp-subtext0); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:120px;';
            artistSpan.textContent = song.artist || 'Unknown';
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.style.cssText = 'width:auto; padding:4px 8px; font-size:11px; background:var(--ctp-red); border-color:var(--ctp-red); color:var(--ctp-crust); border-radius:4px;';
            rmBtn.textContent = 'Remove';
            rmBtn.addEventListener('click', () => {
              localPlaylist.splice(idx, 1);
              renderLocalPlaylist();
            });
            div.append(numSpan, titleSpan, artistSpan, rmBtn);
            el.appendChild(div);
          });
          if (countEl) countEl.textContent = String(localPlaylist.length);
        }
        document.getElementById('musicAddToPlaylistBtn')?.addEventListener('click', () => {
          const url = safeMusicUrl(document.getElementById('musicSongUrl')?.value);
          const title = document.getElementById('musicSongTitle')?.value?.trim() || 'Unknown';
          const artist = document.getElementById('musicSongArtist')?.value?.trim() || 'Unknown';
          if (!url) { showStatus(__t('err_music_url_required'), true); return; }
          localPlaylist.push({ src: url, title, artist });
          renderLocalPlaylist();
          // Clear inputs
          document.getElementById('musicSongUrl').value = '';
          document.getElementById('musicSongTitle').value = '';
          document.getElementById('musicSongArtist').value = '';
        });
        document.getElementById('musicSendPlaylistBtn')?.addEventListener('click', () => {
          if (localPlaylist.length === 0) { showStatus(__t('err_music_playlist_empty'), true); return; }
          const autoPlay = document.getElementById('musicAutoPlay')?.checked !== false;
          const vol = Number(document.getElementById('musicVolumeRange')?.value || 0.5);
          sendCommand('music', { playlist: localPlaylist, autoPlay, volume: vol });
        });
        document.getElementById('musicClearPlaylistBtn')?.addEventListener('click', () => {
          localPlaylist = [];
          renderLocalPlaylist();
        });
      `}
    >
      <div>
        <details class="card fold-block" style="margin-bottom:24px;" open>
          <summary>{T('ctrl_music_overlay_url')}</summary>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">
            <input
              type="text"
              id="musicUrlInput"
              readOnly
              value=""
              style="flex:1; min-width:200px; background:var(--ctp-crust);"
            />
            <button type="button" id="copyMusicUrlBtn" style="width:auto; padding:10px 16px;">
              {T('ctrl_copy')}
            </button>
            <a id="testMusicLink" href="/overlay/music" target="_blank" style="white-space:nowrap; font-size:12px;">
              {T('ctrl_test')}
            </a>
          </div>
          <label style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; color:var(--ctp-text);">
            <input type="checkbox" id="musicTransparent" style="width:auto; margin:0;" />
            <span>{T('ctrl_transparent_bg')}</span>
          </label>
        </details>

        <details class="card fold-block" style="margin-bottom:24px;" open>
          <summary>{T('ctrl_music_quick_controls')}</summary>
          <div class="grid-actions" style="margin-bottom:16px;">
            <button type="button" id="musicPlayBtn" style="font-size:14px; padding:12px 18px; background:var(--ctp-green); border-color:var(--ctp-green);">
              {T('ctrl_music_play')}
            </button>
            <button type="button" id="musicPauseBtn" style="font-size:14px; padding:12px 18px; background:var(--ctp-yellow); border-color:var(--ctp-yellow);">
              {T('ctrl_music_pause')}
            </button>
            <button type="button" id="musicToggleBtn" style="font-size:14px; padding:12px 18px;">
              {T('ctrl_music_toggle')}
            </button>
            <button type="button" id="musicPrevBtn" style="font-size:14px; padding:12px 18px;">
              {T('ctrl_music_prev')}
            </button>
            <button type="button" id="musicNextBtn" style="font-size:14px; padding:12px 18px;">
              {T('ctrl_music_next')}
            </button>
          </div>
          <div class="grid-actions" style="margin-bottom:0;">
            <button type="button" id="musicMuteBtn" style="font-size:14px; padding:12px 18px; background:var(--ctp-red); border-color:var(--ctp-red);">
              {T('ctrl_music_mute')}
            </button>
            <button type="button" id="musicUnmuteBtn" style="font-size:14px; padding:12px 18px; background:var(--ctp-green); border-color:var(--ctp-green);">
              {T('ctrl_music_unmute')}
            </button>
            <button type="button" id="musicToggleMuteBtn" style="font-size:14px; padding:12px 18px;">
              {T('ctrl_music_toggle_mute')}
            </button>
          </div>
        </details>

        <details class="card fold-block" style="margin-bottom:24px;" open>
          <summary>{T('ctrl_music_set_song')}</summary>
          <div style="display:grid; gap:12px; max-width:500px;">
            <div>
              <label style="display:block; margin-bottom:4px; font-size:13px;">{T('ctrl_music_url_label')}</label>
              <input
                type="url"
                id="musicSongUrl"
                placeholder="https://example.com/song.mp3"
                style="width:100%; padding:10px 12px; font-size:14px; background:var(--ctp-surface0); border:1px solid var(--ctp-surface1); border-radius:6px; color:var(--ctp-text);"
              />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
              <div>
                <label style="display:block; margin-bottom:4px; font-size:13px;">{T('ctrl_music_title_label')}</label>
                <input
                  type="text"
                  id="musicSongTitle"
                  placeholder="Song Title"
                  style="width:100%; padding:10px 12px; font-size:14px; background:var(--ctp-surface0); border:1px solid var(--ctp-surface1); border-radius:6px; color:var(--ctp-text);"
                />
              </div>
              <div>
                <label style="display:block; margin-bottom:4px; font-size:13px;">{T('ctrl_music_artist_label')}</label>
                <input
                  type="text"
                  id="musicSongArtist"
                  placeholder="Artist"
                  style="width:100%; padding:10px 12px; font-size:14px; background:var(--ctp-surface0); border:1px solid var(--ctp-surface1); border-radius:6px; color:var(--ctp-text);"
                />
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer;">
                <input type="checkbox" id="musicAutoPlay" checked style="width:auto;" />
                <span>{T('ctrl_music_autoplay')}</span>
              </label>
              <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer;">
                <span>{T('ctrl_music_volume')}:</span>
                <input type="range" id="musicVolumeRange" min="0" max="1" step="0.1" value="0.5" style="width:120px;" />
                <span id="musicVolumeVal">50%</span>
              </label>
              <button type="button" id="musicSetVolBtn" style="padding:8px 16px; font-size:13px;">{T('ctrl_music_set_volume')}</button>
            </div>
            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <button type="button" id="musicApplyBtn" style="padding:12px 24px; font-size:14px; background:var(--ctp-accent); border-color:var(--ctp-accent); color:var(--ctp-crust);">
                {T('ctrl_music_apply')}
              </button>
              <button type="button" id="musicRickrollBtn" style="padding:12px 24px; font-size:14px; background:var(--ctp-peach); border-color:var(--ctp-peach); color:var(--ctp-crust);">
                {T('ctrl_music_rickroll')}
              </button>
            </div>
          </div>
        </details>

        <details class="card fold-block" style="margin-bottom:24px;" open>
          <summary>{T('ctrl_music_playlist')}</summary>
          <div style="display:grid; gap:12px; max-width:500px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-size:13px; color:var(--ctp-subtext0);">Songs in playlist:</span>
              <span id="localPlaylistCount" style="font-family:var(--font-mono); font-size:13px; background:var(--ctp-surface1); padding:2px 8px; border-radius:10px;">0</span>
            </div>
            <div id="localPlaylistItems" style="max-height:200px; overflow-y:auto;"></div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
              <button type="button" id="musicAddToPlaylistBtn" style="padding:10px 16px; font-size:13px; background:var(--ctp-green); border-color:var(--ctp-green); color:var(--ctp-crust);">
                {T('ctrl_music_add_to_playlist')}
              </button>
              <button type="button" id="musicSendPlaylistBtn" style="padding:10px 16px; font-size:13px; background:var(--ctp-accent); border-color:var(--ctp-accent); color:var(--ctp-crust);">
                {T('ctrl_music_send_playlist')}
              </button>
              <button type="button" id="musicClearPlaylistBtn" style="padding:10px 16px; font-size:13px; background:var(--ctp-red); border-color:var(--ctp-red); color:var(--ctp-crust);">
                {T('ctrl_music_clear_playlist')}
              </button>
            </div>
          </div>
        </details>
      </div>
    </ControlLayout>
  )
}