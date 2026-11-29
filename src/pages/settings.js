import { api } from '../lib/api.js';
import { icon } from '../lib/icons.js';
import {
  airportDisplayName,
  dateTimeAt,
  esc,
  formatDistance,
  formatDuration,
  utcDateTime,
} from '../lib/format.js';
import {
  confirmDialog,
  errorMessage,
  toast,
} from '../ui/components.js';
import { openLegal } from '../ui/legal.js';
import { openAppreciation } from '../ui/appreciation.js';
import { LEGAL_VERSION } from '../data/legal.js';
import appreciationImage from '../assets/appreciation.jpg';
import { t } from '../lib/i18n.js';

export class SettingsPage {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.testResult = null;
    this.testError = '';
    this.testing = false;
    this.savingPilot = false;
    this.detectingGames = false;
  }

  mount() {
    this.root.innerHTML = this.html();
    this.bind();
    this.loadGames();
    this.loadTelemetryDiagnostics();
  }

  show() {
    this.mount();
  }

  update() {
    this.mount();
  }

  html() {
    const settings = this.app.settings;
    const info = this.app.appInfo || {};
    return `<div class="settings-page">
      <header class="page-head">
        <div>
          <p class="eyebrow">PREFERENCES</p>
          <h1>设置</h1>
          <p class="page-sub">SimBrief 连接、显示单位与本地数据管理。</p>
        </div>
        <div class="head-actions">
          <span class="settings-saved">${icon('checkCircle', 15)} 自动保存</span>
        </div>
      </header>

      <div class="settings-grid">
        <section class="panel settings-card settings-simbrief">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('link', 20)}</span>
            <div>
              <h2>SimBrief 连接</h2>
              <p>用 Pilot ID 读取你账号里最新的 OFP。</p>
            </div>
          </div>
          <div class="field-row">
            <label class="field-label" for="pilot-id-input">SimBrief Pilot ID</label>
            <div class="inline-field">
              <input id="pilot-id-input" class="field-input" name="pilotId" inputmode="numeric" autocomplete="off" placeholder="例如 123456" value="${esc(settings.pilotId || '')}" />
              <button class="btn btn-primary" type="button" data-action="save-pilot">保存</button>
            </div>
            <p class="field-help">在 SimBrief 的 Account Settings 页面可以找到 Pilot ID。只保存数字编号，不会保存密码。</p>
            <p class="field-error" id="pilot-error" hidden></p>
          </div>
          <div class="settings-test-row">
            <button class="btn btn-secondary" type="button" data-action="test-pilot">
              ${icon('refresh', 16)}<span>测试连接并读取</span>
            </button>
            <span class="settings-note">读取最新计划不会写入日志。</span>
          </div>
          <div id="simbrief-test">${this.testHtml()}</div>
        </section>

        <section class="panel settings-card settings-games">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('gamepad', 20)}</span>
            <div>
              <h2>${t('游戏与启动', 'Games & Launch')}</h2>
              <p>${t('自动检测 X-Plane 与微软模拟飞行，并从这里直接启动。', 'Detect X-Plane and Microsoft Flight Simulator, then launch from here.')}</p>
            </div>
          </div>
          <div id="games-body">${this.gamesHtml()}</div>
        </section>

        <section class="panel settings-card settings-storage">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('folder', 20)}</span>
            <div>
              <h2>${t('下载与社区文件夹', 'Downloads & Community')}</h2>
              <p>${t('下载的机模和插件会安装到这些目录。首次找不到时会提示选择。', 'Downloaded add-ons install here; SkyLog asks you to choose if a folder is missing.')}</p>
            </div>
          </div>
          <div class="storage-row">
            <div><span>${t('下载保存位置', 'Download folder')}</span><code>${esc(settings.downloadPath || info.downloadPath || '—')}</code></div>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="choose-download">${t('更改', 'Change')}</button>
          </div>
          <div class="storage-row">
            <div><span>MSFS Community</span><code>${esc(settings.communityFolders?.msfs || this.app.communityFolders?.msfs?.[0] || '—')}</code></div>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="choose-community-msfs">${t('选择', 'Choose')}</button>
          </div>
          <div class="storage-row">
            <div><span>X-Plane plugins</span><code>${esc(settings.communityFolders?.xplane || this.app.communityFolders?.xplane?.[0] || '—')}</code></div>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="choose-community-xplane">${t('选择', 'Choose')}</button>
          </div>
        </section>

        <section class="panel settings-card settings-telemetry">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('gauge', 20)}</span>
            <div>
              <h2>${t('飞行数据连接', 'Flight data connection')}</h2>
              <p>${t('MSFS 通过 SimConnect 直接读取；X-Plane 使用 UDP RREF，FlyWithLua 脚本作为备用。', 'MSFS uses SimConnect directly; X-Plane uses UDP RREF with a FlyWithLua fallback.')}</p>
            </div>
          </div>
          <div id="telemetry-diagnostics">${this.telemetryDiagnosticsHtml()}</div>
          <div class="diagnostic-actions">
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="telemetry-refresh">${icon('refresh', 14)} ${t('重新检测', 'Check again')}</button>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="components-install">${icon('plug', 14)} ${t('安装 / 修复组件', 'Install / repair components')}</button>
          </div>
          <div class="toggle-list" style="margin-top:10px">
            ${this.toggle(t('启动时自动安装遥测组件', 'Auto-install telemetry components'), t('检测到社区文件夹后，自动复制 X-Plane 脚本并配置 MSFS 自动启动。', 'Copy the X-Plane script and configure MSFS auto-launch when the community folder is found.'), 'autoInstallBridges', settings.autoInstallBridges !== false)}
          </div>
        </section>

        <section class="panel settings-card settings-close">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('power', 20)}</span>
            <div>
              <h2>${t('关闭与托盘', 'Close & tray')}</h2>
              <p>${t('选择关闭窗口时直接退出，还是收进系统托盘继续后台待命。', 'Choose whether closing quits SkyLog or keeps it in the system tray.')}</p>
            </div>
          </div>
          ${this.segment(t('关闭时默认行为', 'Default close action'), 'closeAction', settings.closeAction || 'ask', [
            ['ask', t('每次询问', 'Ask every time')],
            ['tray', t('收进托盘', 'Keep in tray')],
            ['quit', t('直接退出', 'Quit')],
          ])}
          <div class="toggle-list">
            ${this.toggle(t('关闭前弹窗询问', 'Prompt before closing'), t('弹窗内可勾选“保存我的选择”；保存后不再询问。', 'The dialog can remember your choice; saved choices skip the prompt.'), 'closePrompt', settings.closePrompt !== false)}
          </div>
          <p class="field-help">${t('关闭弹窗中同意保存后，会同时写入这里的默认行为与询问设置。', 'Saving in the close dialog updates both the default action and prompt setting here.')}</p>
        </section>

        <section class="panel settings-card settings-appreciation">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('heart', 20)}</span>
            <div>
              <h2>${t('我的赞赏码', 'Support SkyLog')}</h2>
              <p>${t('如果 SkyLog 帮到了你，欢迎请作者喝杯咖啡。赞赏完全自愿。', 'If SkyLog helps you, you are welcome to buy the author a coffee. Support is always optional.')}</p>
            </div>
          </div>
          <div class="appreciation-setting">
            <img src="${appreciationImage}" alt="SkyLog 赞赏码" />
            <div>
              <button class="btn btn-secondary" type="button" data-settings-action="open-appreciation">${icon('heart', 14)} ${t('打开赞赏与交流', 'Open support & community')}</button>
              <p class="field-help">${t('赞赏不会解锁功能，也不会影响日志数据。', 'Support does not unlock features or affect your log data.')}</p>
            </div>
          </div>
          <div class="thanks-marquee" aria-hidden="true"><div class="thanks-track"><span>感谢分享 / THANKS FOR SHARING</span><span>感谢开发 / THANKS FOR BUILDING</span><span>感谢每一次起飞 / THANKS FOR FLYING</span><span>感谢分享 / THANKS FOR SHARING</span><span>感谢开发 / THANKS FOR BUILDING</span><span>感谢每一次起飞 / THANKS FOR FLYING</span></div></div>
        </section>

        <section class="panel settings-card settings-legal">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('shield', 20)}</span>
            <div>
              <h2>${t('协议与免责声明', 'Terms & disclaimer')}</h2>
              <p>${t('用户使用协议与免责声明的当前版本。', 'The current user agreement and disclaimer.')}</p>
            </div>
          </div>
          <div class="storage-row">
            <div><span>${t('当前版本', 'Current version')}</span><code>v${LEGAL_VERSION} · 2026-11-22</code></div>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="read-agreement">${t('阅读', 'Read')}</button>
          </div>
          <div class="storage-row">
            <div><span>${t('免责声明', 'Disclaimer')}</span><code>${t('按现状提供 · 非官方项目', 'As-is · unofficial project')}</code></div>
            <button class="btn btn-secondary btn-small" type="button" data-settings-action="read-disclaimer">${t('阅读', 'Read')}</button>
          </div>
        </section>

        <section class="panel settings-card">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('sliders', 20)}</span>
            <div>
              <h2>显示偏好</h2>
              <p>单位、时间与地图标签。</p>
            </div>
          </div>
          ${this.segment('界面语言', 'language', settings.language, [
            ['zh', '中文'],
            ['en', 'English'],
          ])}
          ${this.segment('重量单位', 'weightUnit', settings.weightUnit, [
            ['kg', '千克 kg'],
            ['lb', '磅 lb'],
          ])}
          ${this.segment('距离单位', 'distanceUnit', settings.distanceUnit, [
            ['nm', '海里 nm'],
            ['km', '公里 km'],
          ])}
          ${this.segment('高度单位', 'altitudeUnit', settings.altitudeUnit, [
            ['ft', '英尺 ft'],
            ['m', '米 m'],
          ])}
          ${this.segment('时间显示', 'timeMode', settings.timeMode, [
            ['local', '当地时间'],
            ['utc', 'UTC'],
          ])}
          ${this.segment('地图标签', 'labelMode', settings.labelMode, [
            ['both', '代码 + 全称'],
            ['codes', '仅三 / 四字码'],
            ['name', '仅全称'],
          ])}
          ${this.segment('默认航线', 'routeMode', settings.routeMode, [
            ['waypoints', '航点连线'],
            ['direct', '起降直连'],
          ])}
          <div class="toggle-list">
            ${this.toggle('显示航点', '地图上标出每个航路点', 'showWaypoints', settings.showWaypoints)}
            ${this.toggle('显示备降场', '在主航线旁显示备降机场', 'showAlternates', settings.showAlternates)}
            ${this.toggle('显示全部航班', '在地图上叠加所有已存航段', 'showAllFlights', settings.showAllFlights)}
            ${this.toggle('全部航线高亮', '所有已存航线都使用完整颜色与线宽', 'highlightAllRoutes', settings.highlightAllRoutes)}
            ${this.toggle('界面动画', '路线绘制、面板与数字过渡', 'animations', settings.animations)}
          </div>
          <div class="setting-row">
            <span class="setting-label">${t('背景不透明度', 'Background opacity')}</span>
            <div class="range-field">
              <input id="settings-bg-opacity" type="range" min="0" max="100" step="1" value="${Math.round((Number(settings.backgroundOpacity) || 0) * 100)}" aria-label="${t('背景不透明度', 'Background opacity')}" />
              <span id="settings-bg-opacity-value">${Math.round((Number(settings.backgroundOpacity) || 0) * 100)}%</span>
            </div>
          </div>
          <button class="text-btn" type="button" data-route="toolbox">${t('打开工具箱 · 主题与背景图', 'Open Toolbox · themes and backgrounds')} ${icon('arrowRight', 14)}</button>
        </section>

        <section class="panel settings-card settings-data">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('database', 20)}</span>
            <div>
              <h2>本地数据</h2>
              <p>日志、计划详情和原始 OFP 都存在本机。</p>
            </div>
          </div>
          <div class="data-path">
            <span>${icon('folder', 15)} 数据文件夹</span>
            <code title="${esc(info.dataPath || '')}">${esc(info.dataPath || '读取中…')}</code>
            <button class="text-btn" type="button" data-action="open-folder">打开 ${icon('external', 13)}</button>
          </div>
          <div class="data-actions">
            <button class="btn btn-secondary" type="button" data-action="export-backup">${icon('download', 16)}<span>导出备份</span></button>
            <button class="btn btn-secondary" type="button" data-action="import-backup">${icon('upload', 16)}<span>导入备份</span></button>
            <button class="btn btn-secondary" type="button" data-action="export-csv">${icon('file', 16)}<span>导出 CSV</span></button>
          </div>
          <p class="field-help">备份包含已存航段的完整计划详情与备注，不包含原始 SimBrief JSON。原始数据可在航段详情中单独导出。</p>
          <div class="danger-row">
            <div>
              <strong>清空全部飞行记录</strong>
              <p>删除所有游戏会话、航段与计划文件，保留设置。</p>
            </div>
            <button class="btn btn-danger-soft" type="button" data-action="clear-logs">清空日志</button>
          </div>
        </section>

        <section class="panel settings-card settings-about">
          <div class="settings-card-head">
            <span class="settings-icon">${icon('info', 20)}</span>
            <div>
              <h2>关于 SkyLog</h2>
              <p>一个安静、本地的 SimBrief 飞行日志。</p>
            </div>
          </div>
          <div class="about-brand">
            <span class="about-logo">${icon('plane', 30)}</span>
            <div><strong>SkyLog 航迹</strong><span>版本 ${esc(info.version || '1.0.0')} · Electron ${esc(info.electron || '—')}</span></div>
          </div>
          <p class="about-copy">SkyLog 通过 SimBrief 提供的公开接口读取飞行计划。飞行计划内容归 SimBrief / Navigraph 所有。地图轮廓与国界来自 Natural Earth 的 1:50m 公共领域数据；中国台湾、香港、澳门按一个中国原则并入中国，南海诸岛与九段线按中国标准地图呈现，不依赖在线瓦片服务。</p>
          <div class="about-links">
            <button class="text-btn" type="button" data-link="https://github.com/Pe1ercn/SkyLog">GitHub ${icon('external', 13)}</button>
            <button class="text-btn" type="button" data-link="https://www.simbrief.com">SimBrief ${icon('external', 13)}</button>
            <button class="text-btn" type="button" data-link="https://www.navigraph.com">Navigraph ${icon('external', 13)}</button>
            <button class="text-btn" type="button" data-link="https://www.naturalearthdata.com/">Natural Earth ${icon('external', 13)}</button>
          </div>
          <p class="about-fineprint">SkyLog 不是 SimBrief 或 Navigraph 的官方产品。请遵守 SimBrief 的使用条款，不要高频批量读取计划。</p>
        </section>
      </div>
    </div>`;
  }

  telemetryDiagnosticsHtml() {
    const diagnostics = this.telemetryDiagnostics || {};
    const msfs = { ...(diagnostics.msfs || {}), ...(this.app.telemetryStatus?.msfs || {}) };
    const xplane = { ...(diagnostics.xplane || {}), ...(this.app.telemetryStatus?.xplane || {}) };
    const bridge = diagnostics.bridge || {};
    const stateLabel = (item) => {
      if (item.connected) return `<span class="diag-state is-ok">${icon('checkCircle', 13)} ${t('已连接', 'Connected')}</span>`;
      if (item.state === 'error') return `<span class="diag-state is-error">${icon('alert', 13)} ${t('连接失败', 'Failed')}</span>`;
      return `<span class="diag-state">${icon('loading', 13)} ${t('等待中', 'Waiting')}</span>`;
    };
    return `<div class="diagnostic-list">
      <div class="diagnostic-row">
        <div class="diagnostic-name"><strong>MSFS SimConnect</strong><span>${esc(msfs.message || t('尚未检测', 'Not checked'))}</span></div>
        ${stateLabel(msfs)}
      </div>
      <div class="diagnostic-row">
        <div class="diagnostic-name"><strong>X-Plane UDP RREF</strong><span>${esc(xplane.message || t('端口 49000，等待游戏数据', 'Port 49000, waiting for game data'))}</span></div>
        ${stateLabel(xplane)}
      </div>
      <div class="diagnostic-row">
        <div class="diagnostic-name"><strong>X-Plane FlyWithLua</strong><span>${xplane.pluginInstalled ? t('脚本已安装', 'Script installed') : t('可选备用方案', 'Optional fallback')}</span></div>
        <span class="diag-state ${xplane.pluginInstalled ? 'is-ok' : ''}">${xplane.pluginInstalled ? t('就绪', 'Ready') : t('未安装', 'Not installed')}</span>
      </div>
      <div class="diagnostic-meta">
        ${icon('wifi', 14)} ${t('本地数据端口', 'Local data port')} ${esc(String(bridge.port || this.app.appInfo?.telemetryPort || 42831))}
        ${msfs.game?.title ? ` · ${esc(msfs.game.title)}` : ''}
        ${xplane.game?.title ? ` · ${esc(xplane.game.title)}` : ''}
      </div>
    </div>`;
  }

  renderTelemetryDiagnostics() {
    const host = this.root.querySelector('#telemetry-diagnostics');
    if (host) host.innerHTML = this.telemetryDiagnosticsHtml();
  }

  async loadTelemetryDiagnostics() {
    try {
      this.telemetryDiagnostics = await api.getTelemetryDiagnostics();
      this.renderTelemetryDiagnostics();
    } catch (error) {
      this.telemetryDiagnostics = { msfs: { state: 'error', message: errorMessage(error) }, xplane: { state: 'error', message: errorMessage(error) } };
      this.renderTelemetryDiagnostics();
    }
  }

  gamesHtml() {
    const games = this.app.games || [];
    const selected = this.app.selectedGame;
    const scanning = this.app.gamesScanning;
    const detecting = this.detectingGames || this.app.gamesDetecting;
    const actions = `<div class="game-actions">
      <button class="btn btn-secondary" type="button" data-game-action="detect">${icon('refresh', 15)}<span>${t('自动检测', 'Auto-detect')}</span></button>
      <button class="btn btn-secondary" type="button" data-game-action="scan-all">${icon('scan', 15)}<span>${t('全盘搜索', 'Scan drives')}</span></button>
      <button class="btn btn-secondary" type="button" data-game-action="pick">${icon('folder', 15)}<span>${t('手动选择', 'Choose manually')}</span></button>
      <button class="btn btn-primary" type="button" data-game-action="launch" ${selected && !scanning ? '' : 'disabled'}>${icon('play', 15)}<span>${t('启动游戏', 'Launch game')}</span></button>
    </div>`;

    if (scanning) {
      return `<div class="game-current is-loading">
        <span class="game-current-icon">${icon('loading', 20)}</span>
        <div><strong>${t('正在全盘搜索游戏本体…', 'Scanning drives for games…')}</strong><span>${t('首次启动会完整扫描一次，避免游戏安装在非默认目录时漏检。', 'The first launch scans all drives so non-default install folders are not missed.')}</span></div>
      </div>${actions}`;
    }

    if (detecting && !games.length) {
      return `<div class="game-current is-loading">
        <span class="game-current-icon">${icon('loading', 20)}</span>
        <div><strong>${t('正在自动检测游戏…', 'Detecting games…')}</strong><span>${t('扫描 Steam、Microsoft Store 与常见安装位置。', 'Scanning Steam, Microsoft Store and common install locations.')}</span></div>
      </div>${actions}`;
    }

    if (!games.length) {
      return `<div class="game-current is-empty">
        <span class="game-current-icon">${icon('gamepad', 20)}</span>
        <div><strong>${t('没有检测到游戏', 'No games detected')}</strong><span>${t('支持 X-Plane 11/12 与微软模拟飞行 2020/2024。可以手动选择可执行文件。', 'Supports X-Plane 11/12 and Microsoft Flight Simulator 2020/2024. You can choose an executable manually.')}</span></div>
      </div>${actions}`;
    }

    const selectedTitle = selected?.title || games[0]?.title || '';
    const selectedSub = selected?.subtitle || (selected?.kind === 'appx' ? 'Microsoft Store' : selected?.source === 'steam' ? 'Steam' : '');
    return `<div class="game-current">
      <span class="game-current-icon">${icon('play', 20)}</span>
      <div class="game-current-copy">
        <small>${t('默认游戏', 'DEFAULT GAME')}</small>
        <strong>${esc(selectedTitle)}</strong>
        <span>${selectedSub ? esc(selectedSub) : t('已保存在本机', 'Saved locally')}</span>
      </div>
      <span class="game-ready">${t('就绪', 'READY')}</span>
    </div>
    ${actions}
    <div class="game-list">
      ${games
        .map((game, index) => {
          const isSelected = selected && (selected.target === game.target || selected.id === game.id);
          return `<button class="game-option ${isSelected ? 'is-selected' : ''}" type="button" data-game-action="select" data-game-index="${index}">
            <span class="game-option-icon">${icon(game.family === 'xplane' ? 'navigation' : 'plane', 16)}</span>
            <span class="game-option-copy"><strong>${esc(game.title)}</strong><small>${esc(game.subtitle || game.source || '')}</small></span>
            <span class="game-option-check">${isSelected ? icon('checkCircle', 16) : icon('chevronRight', 15)}</span>
          </button>`;
        })
        .join('')}
    </div>`;
  }

  renderGames() {
    const target = this.root.querySelector('#games-body');
    if (!target) return;
    target.innerHTML = this.gamesHtml();
  }

  async loadGames() {
    if (this.detectingGames) return;
    this.detectingGames = true;
    this.renderGames();
    await this.app.detectGames();
    this.detectingGames = false;
    this.renderGames();
  }

  segment(label, key, value, options) {
    return `<div class="setting-row">
      <span class="setting-label">${esc(label)}</span>
      <div class="segmented" role="group" aria-label="${esc(label)}">
        ${options
          .map(
            ([optionValue, optionLabel]) =>
              `<button type="button" class="${value === optionValue ? 'is-active' : ''}" data-setting="${key}" data-value="${optionValue}">${esc(optionLabel)}</button>`,
          )
          .join('')}
      </div>
    </div>`;
  }

  toggle(label, description, key, value) {
    return `<div class="toggle-row">
      <div><strong>${esc(label)}</strong><span>${esc(description)}</span></div>
      <button class="switch ${value ? 'is-on' : ''}" type="button" role="switch" aria-checked="${value ? 'true' : 'false'}" data-toggle="${key}" aria-label="${esc(label)}"><span></span></button>
    </div>`;
  }

  testHtml() {
    if (this.testing) {
      return `<div class="test-result is-loading">${icon('loading', 18)}<span>正在连接 SimBrief…</span></div>`;
    }
    if (this.testError) {
      return `<div class="test-result is-error">${icon('alert', 18)}<span>${esc(this.testError)}</span></div>`;
    }
    if (!this.testResult) {
      return '<div class="test-result is-idle">' + icon('wifi', 17) + '<span>还没有测试连接。</span></div>';
    }
    const { plan, meta } = this.testResult;
    return `<div class="test-result is-success">
      <span class="test-check">${icon('checkCircle', 18)}</span>
      <div>
        <strong>连接成功 · ${esc(plan.origin?.iata || plan.origin?.icao)} → ${esc(plan.destination?.iata || plan.destination?.icao)}</strong>
        <span>${esc(plan.flightNumber || plan.callsign)} · ${esc(plan.aircraft?.name || plan.aircraft?.icao)} · ${esc(formatDistance(plan.route?.distanceNm, this.app.settings.distanceUnit))} · 生成于 ${esc(utcDateTime(meta?.generatedAt))}Z</span>
      </div>
      <button class="text-btn" type="button" data-action="import-test">导入 ${icon('arrowRight', 14)}</button>
    </div>`;
  }

  bind() {
    if (!this.gameBound) {
      this.gameBound = true;
      this.root.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-game-action]');
        if (button) {
          const action = button.dataset.gameAction;
          if (action === 'detect') {
            this.detectingGames = true;
            this.renderGames();
            await this.app.detectGames({ force: true });
            this.detectingGames = false;
            this.renderGames();
          } else if (action === 'scan-all') {
            await this.app.scanAllGames({ force: true });
            this.renderGames();
          } else if (action === 'pick') {
            await this.app.pickGame();
            this.renderGames();
          } else if (action === 'launch') {
            await this.app.launchGame();
          } else if (action === 'select') {
            const game = this.app.games?.[Number(button.dataset.gameIndex)];
            if (game) await this.app.updateSettings({ game });
          }
          return;
        }
        const storage = event.target.closest('[data-settings-action]');
        if (!storage) return;
        if (storage.dataset.settingsAction === 'choose-download') {
          const result = await this.app.chooseDownloadFolder();
          if (!result.canceled) this.update();
        } else if (storage.dataset.settingsAction === 'choose-community-msfs') {
          const result = await this.app.chooseCommunityFolder('msfs');
          if (!result.canceled) this.update();
        } else if (storage.dataset.settingsAction === 'choose-community-xplane') {
          const result = await this.app.chooseCommunityFolder('xplane');
          if (!result.canceled) this.update();
        } else if (storage.dataset.settingsAction === 'telemetry-refresh') {
          await this.loadTelemetryDiagnostics();
        } else if (storage.dataset.settingsAction === 'components-install') {
          try {
            const result = await api.installComponents();
            const installed = (result.results || []).filter((item) => item.installed).length;
            toast(`遥测组件已处理 ${installed} 项`, { type: 'success', title: '组件' });
            await this.loadTelemetryDiagnostics();
          } catch (error) {
            toast(errorMessage(error), { type: 'error' });
          }
        } else if (storage.dataset.settingsAction === 'open-appreciation') {
          openAppreciation(this.app);
        } else if (storage.dataset.settingsAction === 'read-agreement') {
          openLegal(this.app, { tab: 'agreement' });
        } else if (storage.dataset.settingsAction === 'read-disclaimer') {
          openLegal(this.app, { tab: 'disclaimer' });
        }
      });
    }
    const savePilot = async () => {
      const input = this.root.querySelector('#pilot-id-input');
      const error = this.root.querySelector('#pilot-error');
      const value = input.value.trim();
      if (value && !/^[A-Za-z0-9_-]+$/.test(value)) {
        error.textContent = 'Pilot ID 只允许数字、字母、下划线和连字符。';
        error.hidden = false;
        input.focus();
        return;
      }
      error.hidden = true;
      this.savingPilot = true;
      try {
        const result = await api.updateSettings({ pilotId: value });
        this.app.library = result.library;
        this.app.refresh();
        toast(value ? 'Pilot ID 已保存' : 'Pilot ID 已清除', { type: 'success' });
      } catch (err) {
        error.textContent = errorMessage(err);
        error.hidden = false;
      } finally {
        this.savingPilot = false;
      }
    };
    this.root.querySelector('[data-action="save-pilot"]')?.addEventListener('click', savePilot);
    this.root.querySelector('#pilot-id-input')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        savePilot();
      }
    });

    this.root.querySelector('[data-action="test-pilot"]')?.addEventListener('click', () => this.testConnection());
    this.root.querySelector('[data-action="import-test"]')?.addEventListener('click', () => {
      const pilotId = this.testResult?.meta?.pilotId || this.app.settings.pilotId;
      this.app.openImport({ query: pilotId || '' });
    });

    this.root.querySelectorAll('[data-setting]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (button.classList.contains('is-active')) return;
        await this.app.updateSettings({ [button.dataset.setting]: button.dataset.value });
      });
    });
    this.root.querySelectorAll('[data-toggle]').forEach((button) => {
      button.addEventListener('click', async () => {
        const key = button.dataset.toggle;
        await this.app.updateSettings({ [key]: !this.app.settings[key] });
      });
    });

    const opacity = this.root.querySelector('#settings-bg-opacity');
    if (opacity) {
      opacity.addEventListener('input', () => {
        const value = Number(opacity.value);
        const label = this.root.querySelector('#settings-bg-opacity-value');
        if (label) label.textContent = `${value}%`;
        document.documentElement.style.setProperty('--theme-bg-opacity', String(value / 100));
      });
      opacity.addEventListener('change', async () => {
        await this.app.updateSettings({ backgroundOpacity: Number(opacity.value) / 100 });
      });
    }

    this.root.querySelector('[data-action="open-folder"]')?.addEventListener('click', async () => {
      try {
        const result = await api.openDataFolder();
        if (!result.opened) toast('无法打开数据文件夹', { type: 'error' });
      } catch (error) {
        toast(errorMessage(error), { type: 'error' });
      }
    });
    this.root.querySelector('[data-action="export-backup"]')?.addEventListener('click', async () => {
      try {
        const result = await api.exportBackup();
        if (!result.canceled) toast(`已导出 ${result.flights} 个航段`, { type: 'success', title: '备份完成' });
      } catch (error) {
        toast(errorMessage(error), { type: 'error' });
      }
    });
    this.root.querySelector('[data-action="import-backup"]')?.addEventListener('click', async () => {
      try {
        const result = await api.importBackup();
        if (result.canceled) return;
        this.app.library = result.library;
        this.app.pickInitialFlight();
        this.app.refresh();
        toast(`已导入 ${result.imported} 个航段`, { type: 'success', title: '备份已恢复' });
      } catch (error) {
        toast(errorMessage(error), { type: 'error' });
      }
    });
    this.root.querySelector('[data-action="export-csv"]')?.addEventListener('click', async () => {
      try {
        const result = await api.exportCsv();
        if (!result.canceled) toast('CSV 已导出', { type: 'success' });
      } catch (error) {
        toast(errorMessage(error), { type: 'error' });
      }
    });
    this.root.querySelector('[data-action="clear-logs"]')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: '清空全部飞行记录',
        message: '确定删除所有游戏会话与航段吗？',
        detail: '计划详情、原始 SimBrief 数据与备注都会删除。设置会保留，操作无法撤销。',
        confirmText: '永久删除',
        danger: true,
      });
      if (!ok) return;
      try {
        const result = await api.clearFlights();
        this.app.library = result.library;
        this.app.state.activeFlightId = null;
        this.app.refresh();
        toast('飞行记录已清空', { type: 'success' });
      } catch (error) {
        toast(errorMessage(error), { type: 'error' });
      }
    });

    this.root.querySelectorAll('[data-link]').forEach((button) => {
      button.addEventListener('click', () => this.app.openExternal(button.dataset.link));
    });
  }

  async testConnection() {
    const input = this.root.querySelector('#pilot-id-input');
    const query = input.value.trim() || this.app.settings.pilotId;
    const error = this.root.querySelector('#pilot-error');
    if (!query) {
      error.textContent = '请先填写 Pilot ID。';
      error.hidden = false;
      input.focus();
      return;
    }
    this.testing = true;
    this.testError = '';
    this.testResult = null;
    const target = this.root.querySelector('#simbrief-test');
    if (target) target.innerHTML = this.testHtml();
    try {
      const result = await api.fetchPlan(query);
      this.testResult = result;
      this.testing = false;
      if (target) target.innerHTML = this.testHtml();
      this.bindTestResult();
      toast('SimBrief 连接成功', { type: 'success' });
    } catch (err) {
      this.testing = false;
      this.testError = errorMessage(err);
      if (target) target.innerHTML = this.testHtml();
    }
  }

  bindTestResult() {
    this.root.querySelector('[data-action="import-test"]')?.addEventListener('click', () => {
      this.app.openImport();
    });
  }
}
