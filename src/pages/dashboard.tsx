import type { DonateEvent, OverlayStatus } from '../modules/events'
import { formatDateKey, formatDateTimeInTz } from '../modules/config'
import type { DailyDonationSummary } from '../modules/db'
import { t, type I18nKey, type Locale } from '../i18n'
import { AdminNav } from './LangSwitch'

export function DashboardPage({
  items,
  overlayStatus,
  lang = 'th',
  dailyCounts: dailyCountsProp,
  totalStats,
  timezone = 'Asia/Bangkok',
  page = 1,
  perPage = 20,
  totalPages = 1
}: {
  items: DonateEvent[]
  overlayStatus?: OverlayStatus
  lang?: Locale
  dailyCounts?: DailyDonationSummary[]
  totalStats?: { count: number; totalAmount: number }
  timezone?: string
  page?: number
  perPage?: number
  totalPages?: number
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
          <div style="margin-bottom:16px;">
            <div style="font-family:var(--font-head); font-size:20px;">{T('dash_chart_title')}</div>
            <p class="subtitle" style="margin:4px 0 0;">{T('dash_chart_subtitle', { tz: timezone })}</p>
          </div>
          <div class="chart-wrap" style="position:relative; height:260px;">
            <canvas id="monthlyIncomeChart" role="img" aria-label={T('dash_chart_title')}></canvas>
          </div>
          <div
            id="chartReadout"
            aria-live="polite"
            style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0); margin-top:8px;"
          >
            {dailyCounts.length === 0 ? T('dash_chart_empty') : ''}
          </div>
        </div>

        <div class="card" style="margin-bottom: 0;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
            <div style="font-family:var(--font-head); font-size:20px;">{T('dash_tx_list_title')}</div>
            <div class="export-controls" style="display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; margin-bottom:0;">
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
                      <td style="font-family:var(--font-mono); font-size:13px; white-space:nowrap;">
                        {formatDateTimeInTz(h.createdAt, timezone)}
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

          {(() => {
            const totalCount = totalStats?.count ?? items.length
            const startItem = totalCount === 0 ? 0 : (page - 1) * perPage + 1
            const endItem = Math.min(totalCount, (page - 1) * perPage + items.length)
            return (
              <div id="txPagination" class="tx-pagination">
                <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
                  <span style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0);">
                    {T('dash_page_showing', { start: startItem, end: endItem, total: totalCount })}
                  </span>
                  <label style="display:inline-flex; align-items:center; gap:6px; margin-bottom:0; font-family:var(--font-mono); font-size:12px; color:var(--ctp-subtext0);">
                    <span>{T('dash_per_page')}</span>
                    <select id="txPerPage" style="width:auto; min-width:72px; margin-bottom:0; padding:4px 8px; font-size:12px; border-width:2px;">
                      {[10, 20, 50, 100].map((n) => (
                        <option value={String(n)} selected={perPage === n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div class="nav-group">
                  {page > 1 ? (
                    <a href={`/dashboard?page=${page - 1}&perPage=${perPage}`} class="nav-pill">
                      &larr; {T('dash_page_prev')}
                    </a>
                  ) : (
                    <span class="nav-pill" style="opacity:0.4; pointer-events:none;">
                      &larr; {T('dash_page_prev')}
                    </span>
                  )}
                  <span style="font-family:var(--font-mono); font-size:12px; color:var(--ctp-text); padding:0 6px;">
                    {T('dash_page_info', { page, total: totalPages })}
                  </span>
                  {page < totalPages ? (
                    <a href={`/dashboard?page=${page + 1}&perPage=${perPage}`} class="nav-pill">
                      {T('dash_page_next')} &rarr;
                    </a>
                  ) : (
                    <span class="nav-pill" style="opacity:0.4; pointer-events:none;">
                      {T('dash_page_next')} &rarr;
                    </span>
                  )}
                </div>
              </div>
            )
          })()}
        </div>

      <script
        src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"
        integrity="sha384-vsrfeLOOY6KuIYKDlmVH5UiBmgIdB1oEf7p01YgWHuqmOHfZr374+odEv96n9tNC"
        crossOrigin="anonymous"
      ></script>
      <script
        dangerouslySetInnerHTML={{
          __html: `
          let totalAmt = ${Number(totalAmount) || 0};
          let totalCnt = ${Number(totalCount) || 0};
          let lastSeen = ${Number(items[0]?.createdAt) || 'Date.now()'};
          const seenIds = new Set(${JSON.stringify(items.map((i) => i.id)).replace(/</g, '\\u003c')});
          const dailyCounts = ${JSON.stringify(dailyCounts).replace(/</g, '\\u003c')};
          const currentPage = ${Number(page) || 1};
          const pageSize = ${Number(perPage) || 20};
          const tbody = document.getElementById('txBody');
          const amtEl = document.getElementById('totalAmount');
          const cntEl = document.getElementById('totalCount');
          const testBtn = document.getElementById('testDonateBtn');
          const testStatus = document.getElementById('testStatus');
          const chartCanvas = document.getElementById('monthlyIncomeChart');
          const chartReadout = document.getElementById('chartReadout');
          const exportFromEl = document.getElementById('exportFrom');
          const exportToEl = document.getElementById('exportTo');
          const exportCsvBtn = document.getElementById('exportCsvBtn');
          let incomeChart = null;

          function buildMonthlyIncome() {
            const map = new Map();
            for (const d of dailyCounts) {
              const month = String(d.date || '').slice(0, 7);
              if (!month) continue;
              const cur = map.get(month);
              const amt = Number(d.totalAmount || 0);
              const cnt = Number(d.count || 0);
              if (cur) {
                cur.totalAmount += amt;
                cur.count += cnt;
              } else {
                map.set(month, { month, totalAmount: amt, count: cnt });
              }
            }
            return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
          }

          function renderMonthlyChart() {
            const monthly = buildMonthlyIncome();
            if (!monthly.length) {
              if (incomeChart) {
                incomeChart.destroy();
                incomeChart = null;
              }
              if (chartReadout) chartReadout.textContent = __t('dash_chart_empty');
              return;
            }
            const latest = monthly[monthly.length - 1];
            if (chartReadout) {
              chartReadout.textContent = latest.month + ' — ' + Number(latest.totalAmount || 0).toLocaleString() + ' THB (' + __t('dash_chart_tx_unit', { count: latest.count }) + ')';
            }
            if (!chartCanvas || typeof Chart === 'undefined') return;

            const cs = getComputedStyle(document.documentElement);
            const ctpAccent = cs.getPropertyValue('--ctp-accent').trim() || '#7dc4e4';
            const ctpCrust = cs.getPropertyValue('--ctp-crust').trim() || '#181926';
            const ctpMantle = cs.getPropertyValue('--ctp-mantle').trim() || '#1e2030';
            const ctpText = cs.getPropertyValue('--ctp-text').trim() || '#cad3f5';
            const ctpSubtext = cs.getPropertyValue('--ctp-subtext0').trim() || '#a5adcb';
            const ctpSurface1 = cs.getPropertyValue('--ctp-surface1').trim() || '#494d64';
            const fontMono = cs.getPropertyValue('--font-mono').trim() || 'sans-serif';
            const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            if (incomeChart) {
              incomeChart.destroy();
              incomeChart = null;
            }

            incomeChart = new Chart(chartCanvas, {
              type: 'line',
              data: {
                labels: monthly.map((m) => m.month),
                datasets: [{
                  label: __t('dash_chart_title'),
                  data: monthly.map((m) => m.totalAmount),
                  borderColor: ctpAccent,
                  backgroundColor: ctpAccent,
                  borderWidth: 3,
                  tension: 0,
                  fill: false,
                  pointStyle: 'rect',
                  pointRadius: 5,
                  pointHoverRadius: 7,
                  pointBackgroundColor: ctpAccent,
                  pointBorderColor: ctpCrust,
                  pointBorderWidth: 2
                }]
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: reducedMotion ? false : { duration: 250 },
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    backgroundColor: ctpMantle,
                    titleColor: ctpText,
                    bodyColor: ctpText,
                    borderColor: ctpAccent,
                    borderWidth: 2,
                    cornerRadius: 0,
                    titleFont: { family: fontMono, weight: 'bold' },
                    bodyFont: { family: fontMono },
                    callbacks: {
                      label: (ctx) => {
                        const item = monthly[ctx.dataIndex];
                        const amt = Number(ctx.parsed.y || 0).toLocaleString() + ' THB';
                        return item ? amt + ' (' + __t('dash_chart_tx_unit', { count: item.count }) + ')' : amt;
                      }
                    }
                  }
                },
                scales: {
                  x: {
                    grid: { display: false },
                    border: { color: ctpSurface1, width: 2 },
                    ticks: { color: ctpSubtext, font: { family: fontMono, size: 11 } }
                  },
                  y: {
                    beginAtZero: true,
                    border: { color: ctpSurface1, width: 2 },
                    grid: { color: ctpSurface1 },
                    ticks: {
                      color: ctpSubtext,
                      font: { family: fontMono, size: 11 },
                      callback: (val) => Number(val).toLocaleString() + ' THB'
                    }
                  }
                }
              }
            });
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

          renderMonthlyChart();
          syncExportSelects();

          document.getElementById('txPerPage')?.addEventListener('change', (e) => {
            const nextPerPage = e.target?.value || '20';
            try { if (window.__es) window.__es.close(); } catch {}
            location.href = '/dashboard?page=1&perPage=' + encodeURIComponent(nextPerPage);
          });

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
            renderMonthlyChart();
            syncExportSelects();

            if (currentPage !== 1) return;

            const tr = document.createElement('tr');
            const label = h.type === 'truemoney' ? 'TRUEMONEY' : 'BANK/PP';
            const cells = [
              [new Date(h.createdAt).toLocaleString('th-TH', { timeZone: window.__TZ || 'Asia/Bangkok' }), 'font-family:var(--font-mono);font-size:13px;white-space:nowrap;', false],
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
            while (tbody.children.length > pageSize) {
              tbody.lastElementChild?.remove();
            }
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
                renderMonthlyChart();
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
