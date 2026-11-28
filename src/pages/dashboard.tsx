import type { DonateEvent, OverlayStatus } from '../modules/events'
import { formatDateKey, formatTimeInTz } from '../modules/config'
import type { DailyDonationSummary } from '../modules/db'
import { t, type I18nKey, type Locale } from '../i18n'
import { AdminNav } from './LangSwitch'

export function DashboardPage({
  items,
  overlayStatus,
  lang = 'th',
  dailyCounts: dailyCountsProp,
  totalStats,
  timezone = 'Asia/Bangkok'
}: {
  items: DonateEvent[]
  overlayStatus?: OverlayStatus
  lang?: Locale
  dailyCounts?: DailyDonationSummary[]
  totalStats?: { count: number; totalAmount: number }
  timezone?: string
}) {
  const T = (key: I18nKey, vars?: Record<string, string | number>) => t(lang, key, vars)
  const dailyCounts: DailyDonationSummary[] = dailyCountsProp ?? (() => {
    const map = new Map<string, DailyDonationSummary>()
    for (const d of items) {
      if (!d || d.type === 'test') continue
      const date = formatDateKey(d.createdAt, timezone)
      const cur = map.get(date)
      if (cur) {
        cur.count += 1
        cur.totalAmount += Number(d.amount || 0)
      } else {
        map.set(date, { date, count: 1, totalAmount: Number(d.amount || 0) })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
  })()
  const totalAmount = totalStats?.totalAmount ?? items.reduce((sum, h) => sum + h.amount, 0)
  const totalCount = totalStats?.count ?? items.length
  const overlayOnline = Boolean(overlayStatus?.online)
  const clientCount = overlayStatus?.count ?? (overlayOnline ? 1 : 0)
  const donateEnabled = overlayStatus?.donateEnabled ?? false

  return (
    <div class="container wide">
      <AdminNav active="dashboard" lang={lang} overlayStatus={overlayStatus} openOverlayHref="/overlay" />
        <div class="page-header-row">
          <h1>{T('dash_title')}</h1>
          <div class="nav-group">
            <button
              type="button"
              id="dashToggleDonateBtn"
              style={`width:auto; padding:8px 16px; font-size:13px; background:${donateEnabled ? 'var(--ctp-red)' : 'var(--ctp-green)'}; border-color:${donateEnabled ? 'var(--ctp-red)' : 'var(--ctp-green)'};`}
            >
              {donateEnabled ? T('dash_toggle_donate_close') : T('dash_toggle_donate_open')}
            </button>
            <button
              type="button"
              id="testDonateBtn"
              style="width:auto; padding:8px 16px; font-size:13px;"
            >
              {T('dash_test_donate_btn')}
            </button>
          </div>
        </div>
        <p class="subtitle">{T('dash_subtitle')}</p>

        <div id="testStatus" class="status" style="margin-bottom: 16px;"></div>

        <div class="card-grid" style="margin-bottom: 24px;">
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_total_volume')}</label>
            <div style="font-family:var(--font-head); font-size:32px;" id="totalAmount">
              {totalAmount.toLocaleString()} THB
            </div>
          </div>
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_count')}</label>
            <div style="font-family:var(--font-head); font-size:32px;" id="totalCount">
              {totalCount}
            </div>
          </div>
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_donate_receiving')}</label>
            <div
              style="font-family:var(--font-head); font-size:32px;"
              id="dashDonateStatus"
              class={donateEnabled ? 'status-online' : 'status-offline'}
            >
              {donateEnabled ? T('status_open') : T('status_closed')}
            </div>
          </div>
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_overlay_status')}</label>
            <div
              style="font-family:var(--font-head); font-size:32px;"
              id="overlayStatusText"
              class={overlayOnline ? 'status-online' : 'status-offline'}
            >
              {overlayOnline ? T('status_online') : T('status_offline')}
            </div>
            <div
              id="overlayDetailText"
              style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0); margin-top:4px;"
            >
              {overlayOnline
                ? T('dash_clients_connected', { count: clientCount })
                : T('dash_no_overlay')}
            </div>
          </div>
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_tts_label')}</label>
            <div
              style="font-family:var(--font-head); font-size:32px;"
              id="dashTtsStatus"
              class={overlayStatus?.ttsEnabled !== false ? 'status-online' : 'status-offline'}
            >
              {overlayStatus?.ttsEnabled !== false ? T('status_online') : T('status_muted')}
            </div>
            <div
              id="dashTtsVoice"
              style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0); margin-top:4px;"
            >
              {overlayStatus?.ttsVoice || 'th-TH-NiwatNeural'}
            </div>
          </div>
          <div class="card" style="margin-bottom:0;">
            <label>{T('dash_music_label')}</label>
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <div style="font-family:var(--font-head); font-size:24px;" id="dashMusicStatus">
                {T('status_offline')}
              </div>
              <button
                type="button"
                id="dashMusicBtn"
                style="padding:8px 16px; font-family:var(--font-head); font-size:13px; background:var(--ctp-peach); border-color:var(--ctp-peach); color:var(--ctp-crust);"
              >
                {T('dash_music_open')}
              </button>
            </div>
            <div
              id="dashMusicInfo"
              style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0); margin-top:4px; display:none;"
            >
              {T('dash_music_no_song')}
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom: 24px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
            <div>
              <div style="font-family:var(--font-head); font-size:20px;">{T('dash_chart_title')}</div>
              <p class="subtitle" style="margin:4px 0 0;">{T('dash_chart_subtitle', { tz: timezone })}</p>
            </div>
            <div class="export-controls" style="display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap;">
              <label style="margin-bottom:0; font-size:12px;">
                <span style="display:block; margin-bottom:4px;">{T('dash_export_from')}</span>
                <select id="exportFrom" style="width:auto; min-width:130px; margin-bottom:0;">
                  {dailyCounts.map((d, idx) => (
                    <option value={d.date} selected={idx === 0}>{d.date}</option>
                  ))}
                </select>
              </label>
              <label style="margin-bottom:0; font-size:12px;">
                <span style="display:block; margin-bottom:4px;">{T('dash_export_to')}</span>
                <select id="exportTo" style="width:auto; min-width:130px; margin-bottom:0;">
                  {dailyCounts.map((d, idx) => (
                    <option value={d.date} selected={idx === dailyCounts.length - 1}>{d.date}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                id="exportCsvBtn"
                disabled={dailyCounts.length === 0}
                style="width:auto; padding:8px 16px; font-size:13px;"
              >
                {T('dash_export_btn')}
              </button>
            </div>
          </div>
          <svg
            id="dailyTxChart"
            role="img"
            aria-label={T('dash_chart_title')}
            viewBox="0 0 720 220"
            style="width:100%; height:auto; display:block;"
          ></svg>
          <div
            id="chartReadout"
            aria-live="polite"
            style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0); margin-top:8px;"
          >
            {dailyCounts.length === 0 ? T('dash_chart_empty') : ''}
          </div>
        </div>

        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>{T('dash_th_time')}</th>
                <th>{T('dash_th_donor')}</th>
                <th>{T('dash_th_amount')}</th>
                <th>{T('dash_th_channel')}</th>
                <th>{T('dash_th_ref')}</th>
                <th>{T('dash_th_message')}</th>
              </tr>
            </thead>
            <tbody id="txBody">
              {items.length === 0 ? (
                <tr id="emptyRow">
                  <td colSpan={6} style="text-align:center; font-family:var(--font-mono);">
                    {T('dash_empty_tx')}
                  </td>
                </tr>
              ) : (
                items.map((h) => (
                  <tr data-id={h.id}>
                    <td style="font-family:var(--font-mono); font-size:14px; white-space:nowrap;">
                      {formatTimeInTz(h.createdAt, timezone)}
                    </td>
                    <td style="font-weight:700;">{h.donor}</td>
                    <td style="font-family:var(--font-mono); font-weight:700;">
                      {h.amount.toLocaleString()} THB
                    </td>
                    <td>
                      <span class="chip">{h.type === 'truemoney' ? 'TRUEMONEY' : 'BANK/PP'}</span>
                    </td>
                    <td style="font-family:var(--font-mono); font-size:13px;">
                      {h.transRef || '-'}
                    </td>
                    <td>{h.message || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
          let totalAmt = ${Number(totalAmount) || 0};
          let totalCnt = ${Number(totalCount) || 0};
          let lastSeen = ${Number(items[0]?.createdAt) || 'Date.now()'};
          const seenIds = new Set(${JSON.stringify(items.map((i) => i.id)).replace(/</g, '\\u003c')});
          const dailyCounts = ${JSON.stringify(dailyCounts).replace(/</g, '\\u003c')};
          const tbody = document.getElementById('txBody');
          const amtEl = document.getElementById('totalAmount');
          const cntEl = document.getElementById('totalCount');
          const testBtn = document.getElementById('testDonateBtn');
          const testStatus = document.getElementById('testStatus');
          const chartSvg = document.getElementById('dailyTxChart');
          const chartReadout = document.getElementById('chartReadout');
          const exportFromEl = document.getElementById('exportFrom');
          const exportToEl = document.getElementById('exportTo');
          const exportCsvBtn = document.getElementById('exportCsvBtn');

          function defaultChartReadout() {
            if (!dailyCounts.length) return __t('dash_chart_empty');
            const latest = dailyCounts[dailyCounts.length - 1];
            return latest.date + ' — ' + __t('dash_chart_tx_unit', { count: latest.count }) + ' (' + Number(latest.totalAmount || 0).toLocaleString() + ' THB)';
          }

          function renderDailyChart() {
            if (!chartSvg) return;
            while (chartSvg.firstChild) chartSvg.removeChild(chartSvg.firstChild);
            if (!dailyCounts.length) {
              if (chartReadout) chartReadout.textContent = __t('dash_chart_empty');
              return;
            }
            const ns = 'http://www.w3.org/2000/svg';
            const W = 720;
            const H = 220;
            const pad = { top: 24, right: 16, bottom: 32, left: 42 };
            const plotW = W - pad.left - pad.right;
            const plotH = H - pad.top - pad.bottom;
            const maxRaw = Math.max(1, ...dailyCounts.map((d) => Number(d.count || 0)));
            const tickCount = Math.min(4, maxRaw);
            const step = Math.max(1, Math.ceil(maxRaw / tickCount));
            const yMax = step * tickCount;

            for (let v = 0; v <= yMax; v += step) {
              const y = pad.top + plotH - (v / yMax) * plotH;
              const line = document.createElementNS(ns, 'line');
              line.setAttribute('x1', String(pad.left));
              line.setAttribute('x2', String(W - pad.right));
              line.setAttribute('y1', String(y));
              line.setAttribute('y2', String(y));
              line.setAttribute('stroke', v === 0 ? 'var(--ctp-overlay0)' : 'var(--ctp-surface1)');
              if (v > 0) line.setAttribute('stroke-dasharray', '3 3');
              chartSvg.appendChild(line);

              const label = document.createElementNS(ns, 'text');
              label.setAttribute('x', String(pad.left - 8));
              label.setAttribute('y', String(y + 4));
              label.setAttribute('text-anchor', 'end');
              label.setAttribute('fill', 'var(--ctp-subtext0)');
              label.setAttribute('font-size', '11');
              label.setAttribute('font-family', 'var(--font-mono)');
              label.textContent = String(v);
              chartSvg.appendChild(label);
            }

            const n = dailyCounts.length;
            const slotW = plotW / n;
            const barW = Math.max(8, Math.min(44, slotW * 0.62));
            const labelStep = Math.max(1, Math.ceil(n / 12));

            dailyCounts.forEach((d, i) => {
              const count = Number(d.count || 0);
              const barH = Math.max(2, (count / yMax) * plotH);
              const x = pad.left + i * slotW + (slotW - barW) / 2;
              const y = pad.top + plotH - barH;
              const summary = d.date + ' — ' + __t('dash_chart_tx_unit', { count }) + ' (' + Number(d.totalAmount || 0).toLocaleString() + ' THB)';

              const g = document.createElementNS(ns, 'g');
              g.setAttribute('class', 'chart-bar');
              g.setAttribute('tabindex', '0');

              const title = document.createElementNS(ns, 'title');
              title.textContent = summary;
              g.appendChild(title);

              const rect = document.createElementNS(ns, 'rect');
              rect.setAttribute('x', String(x));
              rect.setAttribute('y', String(y));
              rect.setAttribute('width', String(barW));
              rect.setAttribute('height', String(barH));
              rect.setAttribute('rx', '0');
              rect.setAttribute('fill', 'var(--ctp-accent)');
              rect.setAttribute('stroke', 'var(--ctp-crust)');
              rect.setAttribute('stroke-width', '2');
              g.appendChild(rect);

              const valText = document.createElementNS(ns, 'text');
              valText.setAttribute('x', String(x + barW / 2));
              valText.setAttribute('y', String(y - 6));
              valText.setAttribute('text-anchor', 'middle');
              valText.setAttribute('fill', 'var(--ctp-text)');
              valText.setAttribute('font-size', '11');
              valText.setAttribute('font-weight', '700');
              valText.setAttribute('font-family', 'var(--font-mono)');
              valText.textContent = String(count);
              g.appendChild(valText);

              if (i % labelStep === 0 || i === n - 1) {
                const xText = document.createElementNS(ns, 'text');
                xText.setAttribute('x', String(x + barW / 2));
                xText.setAttribute('y', String(pad.top + plotH + 18));
                xText.setAttribute('text-anchor', 'middle');
                xText.setAttribute('fill', 'var(--ctp-subtext0)');
                xText.setAttribute('font-size', '11');
                xText.setAttribute('font-family', 'var(--font-mono)');
                xText.textContent = String(d.date || '').slice(5);
                g.appendChild(xText);
              }

              const showReadout = () => {
                if (chartReadout) chartReadout.textContent = summary;
              };
              const resetReadout = () => {
                if (chartReadout) chartReadout.textContent = defaultChartReadout();
              };
              g.addEventListener('mouseenter', showReadout);
              g.addEventListener('focus', showReadout);
              g.addEventListener('mouseleave', resetReadout);
              g.addEventListener('blur', resetReadout);

              chartSvg.appendChild(g);
            });

            if (chartReadout) chartReadout.textContent = defaultChartReadout();
          }

          function syncExportSelects() {
            if (!exportFromEl || !exportToEl) return;
            const prevFrom = exportFromEl.value;
            const prevTo = exportToEl.value;
            const dates = dailyCounts.map((d) => d.date);

            for (const sel of [exportFromEl, exportToEl]) {
              while (sel.firstChild) sel.removeChild(sel.firstChild);
              for (const dt of dates) {
                const opt = document.createElement('option');
                opt.value = dt;
                opt.textContent = dt;
                sel.appendChild(opt);
              }
            }

            if (dates.length > 0) {
              exportFromEl.value = dates.includes(prevFrom) ? prevFrom : dates[0];
              exportToEl.value = dates.includes(prevTo) ? prevTo : dates[dates.length - 1];
            }
            if (exportCsvBtn) exportCsvBtn.disabled = dates.length === 0;
          }

          renderDailyChart();
          syncExportSelects();

          exportCsvBtn?.addEventListener('click', async () => {
            if (!dailyCounts.length) {
              testStatus.className = 'status err';
              testStatus.textContent = __t('dash_export_no_data');
              return;
            }
            let from = exportFromEl?.value || '';
            let to = exportToEl?.value || '';
            if (from && to && from > to) {
              const tmp = from;
              from = to;
              to = tmp;
            }
            exportCsvBtn.disabled = true;
            testStatus.className = 'status';
            try {
              const params = new URLSearchParams();
              if (from) params.set('from', from);
              if (to) params.set('to', to);
              const res = await fetch('/api/manage/donations/export?' + params.toString());
              if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || ('HTTP ' + res.status));
              }
              const blob = await res.blob();
              const cd = res.headers.get('Content-Disposition') || '';
              const match = /filename="([^"]+)"/.exec(cd);
              const filename = match ? match[1] : ('donations_' + (from || 'all') + '_to_' + (to || 'all') + '.csv');
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = filename;
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
            } catch (err) {
              testStatus.className = 'status err';
              testStatus.textContent = 'Error: ' + err.message;
            } finally {
              exportCsvBtn.disabled = dailyCounts.length === 0;
            }
          });

          function addRow(h) {
            if (!h || h.type === 'test' || seenIds.has(h.id)) return;
            seenIds.add(h.id);
            if (h.createdAt > lastSeen) lastSeen = h.createdAt;

            const empty = document.getElementById('emptyRow');
            if (empty) empty.remove();

            totalAmt += Number(h.amount || 0);
            totalCnt += 1;
            amtEl.textContent = totalAmt.toLocaleString() + ' THB';
            cntEl.textContent = String(totalCnt);

            const dateKey = new Intl.DateTimeFormat('en-CA', {
              timeZone: window.__TZ || 'Asia/Bangkok',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit'
            }).format(new Date(h.createdAt));
            const existingDay = dailyCounts.find((d) => d.date === dateKey);
            if (existingDay) {
              existingDay.count += 1;
              existingDay.totalAmount += Number(h.amount || 0);
            } else {
              dailyCounts.push({ date: dateKey, count: 1, totalAmount: Number(h.amount || 0) });
              dailyCounts.sort((a, b) => a.date.localeCompare(b.date));
            }
            renderDailyChart();
            syncExportSelects();

            const tr = document.createElement('tr');
            const label = h.type === 'truemoney' ? 'TRUEMONEY' : 'BANK/PP';
            const cells = [
              [new Date(h.createdAt).toLocaleTimeString('th-TH', { timeZone: window.__TZ || 'Asia/Bangkok' }), 'font-family:var(--font-mono);font-size:14px;white-space:nowrap;', false],
              [h.donor, 'font-weight:700;', false],
              [Number(h.amount).toLocaleString() + ' THB', 'font-family:var(--font-mono);font-weight:700;', false],
              [label, '', true],
              [h.transRef || '-', 'font-family:var(--font-mono);font-size:13px;', false],
              [h.message || '-', '', false]
            ];
            for (const [text, style, isChip] of cells) {
              const td = document.createElement('td');
              td.style.cssText = style;
              if (isChip) {
                const span = document.createElement('span');
                span.className = 'chip';
                span.textContent = text;
                td.appendChild(span);
              } else {
                td.textContent = text;
              }
              tr.appendChild(td);
            }
            tbody.prepend(tr);
          }

          testBtn.addEventListener('click', async () => {
            testBtn.disabled = true;
            testBtn.textContent = __t('dash_sending');
            testStatus.className = 'status';
            try {
              const res = await fetch('/api/donate/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ donor: 'TEST DONOR', amount: 99, message: __t('test_message') })
              });
              const data = await res.json();
              if (!res.ok || !data.ok) throw new Error(data.error || 'TEST FAILED');
              testStatus.className = 'status ok';
              testStatus.textContent = __t('dash_test_sent');
            } catch (err) {
              testStatus.className = 'status err';
              testStatus.textContent = 'Error: ' + err.message;
            } finally {
              testBtn.disabled = false;
              testBtn.textContent = __t('dash_test_donate_btn');
            }
          });

          function updateOverlayStatus(data) {
            const online = typeof data === 'boolean' ? data : Boolean(data?.online);
            const count = typeof data === 'object' && typeof data?.count === 'number'
              ? data.count
              : (online ? 1 : 0);

            const statText = document.getElementById('overlayStatusText');
            const navBadge = document.getElementById('overlayNavBadge');
            const navText = document.getElementById('overlayNavText');
            const detailText = document.getElementById('overlayDetailText');

            if (statText) {
              statText.textContent = online ? __t('status_online') : __t('status_offline');
              statText.className = online ? 'status-online' : 'status-offline';
            }
            if (detailText) {
              detailText.textContent = online
                ? __t('dash_clients_connected', { count })
                : __t('dash_no_overlay');
            }
            if (navBadge && navText) {
              if (online) {
                navBadge.classList.add('is-online');
                navText.textContent = __t('overlay_online') + (count > 1 ? ' (' + count + ')' : '');
              } else {
                navBadge.classList.remove('is-online');
                navText.textContent = __t('overlay_offline');
              }
            }

            const donateStatusEl = document.getElementById('dashDonateStatus');
            const toggleDonateBtn = document.getElementById('dashToggleDonateBtn');
            const ttsStatusEl = document.getElementById('dashTtsStatus');
            const ttsVoiceEl = document.getElementById('dashTtsVoice');

            if (typeof data === 'object') {
              if (window.__applyTheme && (data.themeFlavor || data.themeAccent)) {
                window.__applyTheme(data.themeFlavor, data.themeAccent);
              }
              if (typeof data.donateEnabled === 'boolean') {
                const dOn = data.donateEnabled;
                if (donateStatusEl) {
                  donateStatusEl.textContent = dOn ? __t('status_open') : __t('status_closed');
                  donateStatusEl.className = dOn ? 'status-online' : 'status-offline';
                }
                if (toggleDonateBtn) {
                  toggleDonateBtn.textContent = dOn ? __t('dash_toggle_donate_close') : __t('dash_toggle_donate_open');
                  toggleDonateBtn.style.background = dOn ? 'var(--ctp-red)' : 'var(--ctp-green)';
                  toggleDonateBtn.style.borderColor = dOn ? 'var(--ctp-red)' : 'var(--ctp-green)';
                }
              }
              if (typeof data.ttsEnabled === 'boolean') {
                const on = data.ttsEnabled;
                if (ttsStatusEl) {
                  ttsStatusEl.textContent = on ? __t('status_online') : __t('status_muted');
                  ttsStatusEl.className = on ? 'status-online' : 'status-offline';
                }
              }
            if (data.ttsVoice && ttsVoiceEl) ttsVoiceEl.textContent = data.ttsVoice;
            if (data.musicStatus && data.musicStatus.status !== undefined) {
              const musicStatusEl = document.getElementById('dashMusicStatus');
              const musicInfoEl = document.getElementById('dashMusicInfo');
              const isOnline = data.musicStatus.status === 'playing' || data.musicStatus.status === 'paused';
              if (musicStatusEl) {
                musicStatusEl.textContent = isOnline ? __t('status_online') : __t('status_offline');
                musicStatusEl.className = isOnline ? 'status-online' : 'status-offline';
              }
              if (musicInfoEl) {
                if (data.musicStatus.title) {
                  musicInfoEl.style.display = 'block';
                  musicInfoEl.textContent = __t('dash_music_playing', { title: data.musicStatus.title, artist: data.musicStatus.artist || '' });
                } else {
                  musicInfoEl.style.display = 'none';
                  musicInfoEl.textContent = __t('dash_music_no_song');
                }
              }
            }
          }
          }

          document.getElementById('dashToggleDonateBtn')?.addEventListener('click', async () => {
            const btn = document.getElementById('dashToggleDonateBtn');
            if (btn) btn.disabled = true;
            try {
              const res = await fetch('/api/manage/donate', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
              });
              const d = await res.json().catch(() => ({}));
              if (d.overlayStatus) updateOverlayStatus(d.overlayStatus);
            } catch (err) {
              console.error(err);
            } finally {
              if (btn) btn.disabled = false;
            }
          });
          document.getElementById('dashMusicBtn')?.addEventListener('click', () => {
            window.open('/overlay/control/music', '_blank');
          });

          const es = new EventSource('/api/events?client=dashboard');
          window.__es = es;
          window.addEventListener('pagehide', () => es.close());
          window.addEventListener('beforeunload', () => es.close());
          es.addEventListener('donate', (e) => addRow(JSON.parse(e.data)));
          es.addEventListener('overlay_status', (e) => {
            try {
              updateOverlayStatus(JSON.parse(e.data));
            } catch {}
          });
          es.addEventListener('heartbeat', (e) => {
            try {
              updateOverlayStatus(JSON.parse(e.data));
            } catch {}
          });

          setInterval(async () => {
            try {
              const r = await fetch('/api/events/poll?since=' + lastSeen);
              const d = await r.json();
              if (d.items) d.items.forEach(addRow);
              if (d.overlayStatus) {
                updateOverlayStatus(d.overlayStatus);
              } else if (typeof d.overlayOnline === 'boolean') {
                updateOverlayStatus(d.overlayOnline);
              }
            } catch {}
          }, 2500);
        `
        }}
      />
    </div>
  )
}
