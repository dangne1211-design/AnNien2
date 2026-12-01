/* ==========================================================================
   AN NIÊN — STANDALONE VANILLA JS CONTROLLER (Zero Dependencies)
   Đồng bộ trực tiếp giữa 4 vai trò: Người cao tuổi · Con cháu · CTV · Admin
   ========================================================================== */

(function () {
  'use strict';

  const PHONE_OUTER_W = 416;
  const PHONE_OUTER_H = 875;
  const HOURLY_RATE = 120000;
  const REQUIRED_COMMUNITY_HOURS = 3;

  const TIERS = [
    { id: 'bronze', name: 'Hạng Đồng', rate: 0.80, minHours: 0, desc: 'Mới tham gia · 80% giá ca' },
    { id: 'silver', name: 'Hạng Bạc', rate: 0.85, minHours: 20, desc: '≥ 20 giờ & 4.7★ · 85% giá ca' },
    { id: 'gold', name: 'Hạng Vàng', rate: 0.90, minHours: 60, desc: '≥ 60 giờ & 4.85★ · 90% giá ca' },
    { id: 'diamond', name: 'Hạng Kim Cương', rate: 0.95, minHours: 120, desc: '≥ 120 giờ & 4.95★ · 95% giá ca' },
  ];

  const SESSIONS = [
    { key: 'morning', label: 'Sáng', time: '07:30' },
    { key: 'noon', label: 'Trưa', time: '12:00' },
    { key: 'afternoon', label: 'Chiều', time: '17:00' },
    { key: 'evening', label: 'Tối', time: '21:00' },
  ];

  const PILL_SHAPES = {
    'round-white': { label: 'Viên tròn trắng', cls: 'pill-shape--round-white' },
    'capsule-amber': { label: 'Viên nang cam-kem', cls: 'pill-shape--capsule-amber' },
    'oval-blue': { label: 'Viên bầu dục xanh', cls: 'pill-shape--oval-blue' },
    'round-yellow': { label: 'Viên tròn vàng', cls: 'pill-shape--round-yellow' },
  };

  function createInitialState() {
    return {
      activeRole: 'senior',
      activeTabs: {
        senior: 'home',
        family: 'overview',
        volunteer: 'shifts',
        admin: 'dashboard',
      },
      selectedPillSession: 'morning',
      seniorSettings: {
        theme: 'warm',       // warm | night | contrast
        fontScale: 'normal', // normal | large | xlarge
        voiceSpeed: 'normal',// slow | normal | fast
      },
      elderBattery: 88,
      sosActive: false,
      pillbox: {
        morning: {
          taken: false,
          takenAt: null,
          meds: [
            { id: 'm1', name: 'Amlodipin 5mg', dose: '1 viên tròn trắng · Sau ăn sáng', shape: 'round-white' },
            { id: 'm2', name: 'Vitamin D3 & Canxi', dose: '1 viên nang cam-kem · Uống nước ấm', shape: 'capsule-amber' },
          ],
        },
        noon: {
          taken: true,
          takenAt: '12:05',
          meds: [
            { id: 'm3', name: 'Glucosamine 1500mg', dose: '1 viên bầu dục xanh · Sau ăn trưa', shape: 'oval-blue' },
          ],
        },
        afternoon: {
          taken: false,
          takenAt: null,
          meds: [
            { id: 'm4', name: 'Hoạt huyết dưỡng não', dose: '2 viên tròn vàng · Trước ăn 30 phút', shape: 'round-yellow' },
          ],
        },
        evening: {
          taken: false,
          takenAt: null,
          meds: [
            { id: 'm5', name: 'Atorvastatin 10mg', dose: '1 viên tròn trắng · Trước khi ngủ', shape: 'round-white' },
          ],
        },
      },
      volunteer: {
        name: 'Nguyễn Minh Anh',
        school: 'ĐH Y Dược TP.HCM · Năm 3',
        tierId: 'silver',
        rating: 4.92,
        totalHours: 34,
        weeklyCommunityHours: 2.0, // Còn thiếu 1.0 giờ CTXH tuần này
        walletBalance: 1428000,
        activeShiftId: null,
      },
      shifts: [
        {
          id: 's1',
          elderName: 'Bà Minh Hương (76 tuổi)',
          district: 'Quận 3 · Cách 1.2 km',
          timeWindow: 'Hôm nay · 09:00 – 11:00',
          hours: 2,
          activity: 'Đọc báo, pha trà & đi dạo công viên Lê Văn Tám',
          isCommunity: true, // Ca công ích 0đ khách trả — nền tảng trả đủ theo hạng
          status: 'open',
        },
        {
          id: 's2',
          elderName: 'Ông Hoàng Văn Bình (81 tuổi)',
          district: 'Quận Phú Nhuận · Cách 2.4 km',
          timeWindow: 'Hôm nay · 14:30 – 17:30',
          hours: 3,
          activity: 'Chơi cờ tướng, hỗ trợ tái khám mắt & ghi chép đơn thuốc',
          isCommunity: false,
          status: 'open',
        },
        {
          id: 's3',
          elderName: 'Bà Lê Thị Kim Hoa (73 tuổi)',
          district: 'Quận 1 · Cách 1.8 km',
          timeWindow: 'Ngày mai · 08:30 – 10:30',
          hours: 2,
          activity: 'Hướng dẫn gọi video Zalo cho cháu nội ở nước ngoài',
          isCommunity: false,
          status: 'open',
        },
      ],
      adminQueue: [
        {
          id: 'q1',
          type: 'payout',
          title: 'Rút tiền CTV · Trần Quốc Bảo (Hạng Vàng 90%)',
          detail: 'Vietcombank · 864.000đ · Đã đủ 3.0/3.0 giờ CTXH tuần',
          amount: 864000,
          status: 'pending',
        },
        {
          id: 'q2',
          type: 'payment',
          title: 'Xác nhận chuyển khoản · Gia đình Chị Lan Anh',
          detail: 'Gói Đồng hành 3 giờ · 360.000đ · Mã CK AN9241',
          amount: 360000,
          status: 'pending',
        },
        {
          id: 'q3',
          type: 'dispute',
          title: 'Khiếu nại Đánh giá (Rating Shield)',
          detail: 'Ca #AN-408 · Đánh giá 3★ do kẹt xe 8 phút, CTV gửi ảnh minh chứng',
          amount: 0,
          status: 'pending',
        },
      ],
      bookingDraft: {
        hours: 2,
        isCommunity: false,
        note: 'Đọc báo sáng & tập đi bộ nhẹ 30 phút',
      },
      locketLiked: false,
    };
  }

  let state = createInitialState();
  let toastTimer = null;

  /* ========================================================================
     HELPERS
     ======================================================================== */

  function formatVnd(amount) {
    return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + 'đ';
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrentTier() {
    return TIERS.find((t) => t.id === state.volunteer.tierId) || TIERS[1];
  }

  function showToast(message, tone = 'default') {
    const el = document.getElementById('phoneToast');
    const textEl = document.getElementById('phoneToastText');
    if (!el || !textEl) return;

    textEl.textContent = message;
    el.className = 'phone-toast is-visible' + (tone === 'safe' ? ' phone-toast--safe' : tone === 'sos' ? ' phone-toast--sos' : '');

    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.classList.remove('is-visible');
    }, 3400);
  }

  function openSheet(sheetId) {
    const backdrop = document.getElementById(sheetId);
    if (backdrop) backdrop.classList.add('is-open');
  }

  function closeAllSheets() {
    document.querySelectorAll('.sheet-backdrop.is-open').forEach((el) => {
      el.classList.remove('is-open');
    });
  }

  function speakVietnamese(text) {
    if (!('speechSynthesis' in window)) {
      showToast('Trình duyệt không hỗ trợ đọc giọng nói trực tiếp.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate =
      state.seniorSettings.voiceSpeed === 'slow'
        ? 0.82
        : state.seniorSettings.voiceSpeed === 'fast'
          ? 1.18
          : 0.98;
    window.speechSynthesis.speak(utter);
    showToast('Đang đọc to hướng dẫn bằng giọng tiếng Việt...', 'safe');
  }

  /* ========================================================================
     VIEWPORT AUTO-SCALE (EXACT 19.5:9 HARDWARE PROPORTIONS)
     ======================================================================== */

  function updatePhoneScale() {
    const root = document.documentElement;
    if (window.innerWidth < 640) {
      root.style.setProperty('--phone-scale', '1');
      return;
    }
    const chrome = document.getElementById('studioChrome');
    const chromeH = chrome ? chrome.getBoundingClientRect().height : 98;
    const availH = Math.max(440, window.innerHeight - chromeH - 42);
    const availW = Math.max(320, window.innerWidth - 52);
    const scale = Math.max(0.62, Math.min(1, availH / PHONE_OUTER_H, availW / (PHONE_OUTER_W + 12)));
    root.style.setProperty('--phone-scale', scale.toFixed(3));
  }

  function updateClock() {
    const clock = document.getElementById('statusClock');
    if (!clock) return;
    clock.textContent = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  /* ========================================================================
     RENDERERS (SYNCED ACROSS ALL 4 ROLES)
     ======================================================================== */

  function syncThemeAndStatusBar() {
    const screen = document.getElementById('phoneScreen');
    const batteryText = document.getElementById('statusBatteryText');
    const batteryFill = document.getElementById('statusBatteryFill');
    if (!screen) return;

    if (state.activeRole === 'senior') {
      screen.setAttribute('data-senior-theme', state.seniorSettings.theme);
      screen.setAttribute('data-senior-scale', state.seniorSettings.fontScale);
    } else {
      screen.setAttribute('data-senior-theme', 'warm');
      screen.setAttribute('data-senior-scale', 'normal');
    }

    const level = state.activeRole === 'senior' ? state.elderBattery : 94;
    if (batteryText) batteryText.textContent = level + '%';
    if (batteryFill) batteryFill.style.width = level + '%';
  }

  function renderRoleBadges() {
    const pendingDoses = SESSIONS.filter((s) => !state.pillbox[s.key].taken).length;
    const openShifts = state.shifts.filter((s) => s.status === 'open').length;
    const pendingAdmin = state.adminQueue.filter((q) => q.status === 'pending').length;

    const badges = {
      senior: pendingDoses,
      family: pendingDoses,
      volunteer: state.volunteer.activeShiftId ? 1 : openShifts,
      admin: pendingAdmin,
    };

    ['senior', 'family', 'volunteer', 'admin'].forEach((role) => {
      const badgeEl = document.getElementById('roleBadge-' + role);
      if (!badgeEl) return;
      if (state.sosActive && (role === 'family' || role === 'admin')) {
        badgeEl.textContent = 'SOS';
        badgeEl.className = 'role-badge role-badge--sos';
        badgeEl.hidden = false;
      } else if (badges[role] > 0) {
        badgeEl.textContent = String(badges[role]);
        badgeEl.className = 'role-badge';
        badgeEl.hidden = false;
      } else {
        badgeEl.hidden = true;
      }
    });
  }

  function renderSeniorPillbox() {
    const tabsHost = document.getElementById('seniorSessionTabs');
    const listHost = document.getElementById('seniorPillList');
    const confirmBtn = document.getElementById('seniorConfirmDoseBtn');
    const countLabel = document.getElementById('seniorDoseSummary');
    if (!tabsHost || !listHost || !confirmBtn || !countLabel) return;

    const takenCount = SESSIONS.filter((s) => state.pillbox[s.key].taken).length;
    countLabel.textContent = `${takenCount} / 4 buổi đã uống`;

    tabsHost.innerHTML = SESSIONS.map((s) => {
      const data = state.pillbox[s.key];
      const isActive = state.selectedPillSession === s.key;
      const cls = ['session-tab', data.taken ? 'is-done' : '', isActive ? 'is-active' : ''].filter(Boolean).join(' ');
      return `
        <button type="button" class="${cls}" data-pill-session="${s.key}" role="tab" aria-selected="${isActive}">
          <span>${s.label}${data.taken ? ' ✓' : ''}</span>
          <span class="session-tab__time">${s.time}</span>
        </button>
      `;
    }).join('');

    const currentSession = SESSIONS.find((s) => s.key === state.selectedPillSession) || SESSIONS[0];
    const currentData = state.pillbox[currentSession.key];

    if (currentData.meds.length === 0) {
      listHost.innerHTML = `<div class="pill-item"><div class="pill-info"><div class="pill-name">Chưa có thuốc buổi ${currentSession.label}</div><div class="pill-desc">Con cháu có thể thêm thuốc trực tiếp ở màn hình Gia đình.</div></div></div>`;
    } else {
      listHost.innerHTML = currentData.meds.map((med) => {
        const shapeMeta = PILL_SHAPES[med.shape] || PILL_SHAPES['round-white'];
        return `
          <div class="pill-item">
            <div class="pill-visual-slot" aria-hidden="true">
              <span class="pill-shape ${shapeMeta.cls}"></span>
            </div>
            <div class="pill-info">
              <div class="pill-name">${escapeHtml(med.name)}</div>
              <div class="pill-desc">${escapeHtml(med.dose)}</div>
            </div>
          </div>
        `;
      }).join('');
    }

    if (currentData.taken) {
      confirmBtn.className = 'btn btn--safe-soft';
      confirmBtn.textContent = `Đã uống buổi ${currentSession.label} (${currentData.takenAt || 'Vừa xong'}) ✓`;
    } else {
      confirmBtn.className = 'btn btn--safe';
      confirmBtn.textContent = `Bà đã uống thuốc buổi ${currentSession.label}`;
    }

    // Also mirror into Senior's dedicated "Hộp thuốc" sub-tab summary
    const fullPillboxList = document.getElementById('seniorFullPillboxSchedule');
    if (fullPillboxList) {
      fullPillboxList.innerHTML = SESSIONS.map((s) => {
        const d = state.pillbox[s.key];
        return `
          <div class="card">
            <div class="card-head">
              <div class="card-title">Buổi ${s.label} · ${s.time}</div>
              <span class="tag ${d.taken ? 'tag--safe' : 'tag--warm'}">${d.taken ? 'Đã uống' : 'Chưa uống'}</span>
            </div>
            <div class="pill-list" style="margin-bottom:0">
              ${d.meds.map((m) => {
                const shapeMeta = PILL_SHAPES[m.shape] || PILL_SHAPES['round-white'];
                return `
                  <div class="pill-item">
                    <div class="pill-visual-slot"><span class="pill-shape ${shapeMeta.cls}"></span></div>
                    <div class="pill-info">
                      <div class="pill-name">${escapeHtml(m.name)}</div>
                      <div class="pill-desc">${escapeHtml(m.dose)}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  function renderFamilyView() {
    const sosBanner = document.getElementById('familySosBanner');
    if (sosBanner) sosBanner.hidden = !state.sosActive;

    const syncGrid = document.getElementById('familyPillSyncGrid');
    const syncProgress = document.getElementById('familyPillProgress');
    if (syncGrid && syncProgress) {
      const takenCount = SESSIONS.filter((s) => state.pillbox[s.key].taken).length;
      syncProgress.textContent = `${takenCount}/4 buổi hoàn thành`;
      syncGrid.innerHTML = SESSIONS.map((s) => {
        const d = state.pillbox[s.key];
        return `
          <div class="sync-session-card ${d.taken ? 'is-done' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:13px">${s.label} (${s.time})</strong>
              <span class="tag ${d.taken ? 'tag--safe' : 'tag--warm'}">${d.taken ? 'Đã uống' : 'Chờ uống'}</span>
            </div>
            <span class="screen-sub" style="margin-top:2px">
              ${d.meds.length} loại thuốc ${d.takenAt ? '· Lúc ' + d.takenAt : ''}
            </span>
          </div>
        `;
      }).join('');
    }

    // Update Family Booking Price Calculator
    const hours = state.bookingDraft.hours;
    const baseTotal = hours * HOURLY_RATE;
    const customerPay = state.bookingDraft.isCommunity ? 0 : baseTotal;
    const elBase = document.getElementById('bookBasePrice');
    const elCustomer = document.getElementById('bookCustomerPay');
    const elCtvNote = document.getElementById('bookCtvNote');
    if (elBase) elBase.textContent = `${formatVnd(HOURLY_RATE)} × ${hours} giờ = ${formatVnd(baseTotal)}`;
    if (elCustomer) elCustomer.textContent = state.bookingDraft.isCommunity ? '0đ (Quỹ An Niên trợ giá)' : formatVnd(customerPay);
    if (elCtvNote) {
      elCtvNote.textContent = state.bookingDraft.isCommunity
        ? 'CTV đủ 3 giờ CTXH/tuần vẫn được nền tảng trả đủ thù lao theo hạng.'
        : '100% minh bạch, không phụ phí ẩn.';
    }
  }

  function renderShiftPayoutStrip(shift) {
    const tier = getCurrentTier();
    const fullValue = shift.hours * HOURLY_RATE;
    const ctvReceive = Math.round(fullValue * tier.rate);
    const remainingCommunity = Math.max(0, REQUIRED_COMMUNITY_HOURS - state.volunteer.weeklyCommunityHours);

    const communityNote = shift.isCommunity
      ? remainingCommunity > 0
        ? `Ca Công ích (Khách trả 0đ) · Nền tảng chi trả đủ ${formatVnd(ctvReceive)} theo ${tier.name} khi bạn hoàn thành thêm ${remainingCommunity.toFixed(1)} giờ CTXH trong tuần.`
        : `Ca Công ích (Khách trả 0đ) · Bạn đã đủ 3/3 giờ CTXH nên nhận ngay ${formatVnd(ctvReceive)} từ Quỹ An Niên.`
      : remainingCommunity > 0
        ? `Đang còn thiếu ${remainingCommunity.toFixed(1)} giờ CTXH tuần này để mở khóa chi trả tự động cuối tuần.`
        : `Đã đạt đủ 3.0/3.0 giờ CTXH tuần này · Thù lao cộng thẳng vào Ví sau khi hoàn thành ca.`;

    return `
      <div class="shift-payout-strip">
        <div class="payout-grid">
          <div>
            <div class="payout-cell-label">Giá trị ca (${formatVnd(HOURLY_RATE)} × ${shift.hours}h)</div>
            <div class="payout-cell-value">${formatVnd(fullValue)}</div>
          </div>
          <div>
            <div class="payout-cell-label">Thực nhận (${tier.name} ${Math.round(tier.rate * 100)}%)</div>
            <div class="payout-cell-value payout-cell-value--accent">${formatVnd(ctvReceive)}</div>
          </div>
        </div>
        <div class="payout-note">${communityNote}</div>
      </div>
    `;
  }

  function renderVolunteerView() {
    const tier = getCurrentTier();
    const v = state.volunteer;

    const tierNameEl = document.getElementById('ctvTierBadge');
    const ctvHoursEl = document.getElementById('ctvCommunityText');
    const ctvBarEl = document.getElementById('ctvCommunityBar');
    const walletEl = document.getElementById('ctvWalletBalance');
    if (tierNameEl) tierNameEl.textContent = `${tier.name} · ${Math.round(tier.rate * 100)}% thù lao`;
    if (ctvHoursEl) {
      const rem = Math.max(0, REQUIRED_COMMUNITY_HOURS - v.weeklyCommunityHours);
      ctvHoursEl.textContent =
        rem > 0
          ? `${v.weeklyCommunityHours.toFixed(1)} / 3.0 giờ CTXH tuần · Còn thiếu ${rem.toFixed(1)} giờ`
          : `${v.weeklyCommunityHours.toFixed(1)} / 3.0 giờ CTXH tuần · Đã mở khóa chi trả ✓`;
    }
    if (ctvBarEl) {
      ctvBarEl.style.width = `${Math.min(100, (v.weeklyCommunityHours / REQUIRED_COMMUNITY_HOURS) * 100)}%`;
    }
    if (walletEl) walletEl.textContent = formatVnd(v.walletBalance);

    // Open Shifts List
    const listHost = document.getElementById('ctvShiftList');
    if (listHost) {
      const openShifts = state.shifts.filter((s) => s.status === 'open');
      if (openShifts.length === 0) {
        listHost.innerHTML = `<div class="card card--soft"><div class="card-title">Đã nhận hết ca phù hợp gần bạn</div><p class="screen-sub">Hãy chuyển sang tab "Đang làm" để hoàn thành ca hiện tại hoặc đặt lại dữ liệu mẫu.</p></div>`;
      } else {
        listHost.innerHTML = openShifts.map((s) => `
          <article class="card">
            <div class="card-head" style="margin-bottom:6px">
              <div class="card-title">${escapeHtml(s.elderName)}</div>
              <span class="tag ${s.isCommunity ? 'tag--info' : 'tag--gold'}">
                ${s.isCommunity ? 'Ca Công ích · 0đ' : 'Ca Tiêu chuẩn'}
              </span>
            </div>
            <p class="screen-sub" style="margin-top:0">${escapeHtml(s.district)} · ${escapeHtml(s.timeWindow)}</p>
            <p class="screen-sub" style="margin-top:4px;color:var(--ink-secondary);font-weight:600">${escapeHtml(s.activity)}</p>
            ${renderShiftPayoutStrip(s)}
            <button type="button" class="btn btn--primary btn--block" data-accept-shift="${s.id}">
              Nhận ca đồng hành (${s.hours} giờ)
            </button>
          </article>
        `).join('');
      }
    }

    // Active Shift Tab
    const activeHost = document.getElementById('ctvActiveShiftContainer');
    if (activeHost) {
      const activeShift = state.shifts.find((s) => s.id === v.activeShiftId);
      if (!activeShift) {
        activeHost.innerHTML = `
          <div class="card card--soft">
            <div class="card-title">Chưa có ca nào đang thực hiện</div>
            <p class="screen-sub">Chọn một ca ở mục "Ca mới" để bắt đầu Check-in và theo dõi thù lao thực nhận trực tiếp tại đây.</p>
          </div>
        `;
      } else {
        activeHost.innerHTML = `
          <article class="card">
            <div class="card-head">
              <div class="card-title">${escapeHtml(activeShift.elderName)}</div>
              <span class="tag tag--safe">Đang Check-in</span>
            </div>
            <p class="screen-sub">${escapeHtml(activeShift.district)} · ${escapeHtml(activeShift.timeWindow)}</p>
            <p class="screen-sub" style="margin-top:5px;color:var(--ink-primary);font-weight:600">${escapeHtml(activeShift.activity)}</p>
            ${renderShiftPayoutStrip(activeShift)}
            <button type="button" class="btn btn--safe btn--block" data-complete-shift="${activeShift.id}">
              Hoàn thành ca &amp; Gửi nhật ký cho Gia đình
            </button>
          </article>
        `;
      }
    }

    // Tier Ladder Tab
    const ladderHost = document.getElementById('ctvTierLadder');
    if (ladderHost) {
      ladderHost.innerHTML = TIERS.map((t) => {
        const isCurrent = t.id === v.tierId;
        return `
          <div class="tier-row ${isCurrent ? 'is-current' : ''}">
            <div>
              <strong style="font-size:13.5px">${t.name} ${isCurrent ? '(Hiện tại)' : ''}</strong>
              <div class="screen-sub" style="margin-top:1px">${t.desc}</div>
            </div>
            <span class="tag ${isCurrent ? 'tag--gold' : 'tag--safe'}">${Math.round(t.rate * 100)}%</span>
          </div>
        `;
      }).join('');
    }
  }

  function renderQueueItems(items, emptyTitle, emptySub) {
    if (items.length === 0) {
      return `<div class="card card--soft"><div class="card-title">${emptyTitle}</div><p class="screen-sub">${emptySub}</p></div>`;
    }
    return items.map((item) => `
      <div class="queue-item">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
          <div>
            <strong style="font-size:13px">${escapeHtml(item.title)}</strong>
            <div class="screen-sub" style="margin-top:2px">${escapeHtml(item.detail)}</div>
          </div>
          <span class="tag ${item.type === 'dispute' ? 'tag--sos' : 'tag--gold'}">
            ${item.type === 'payout' ? 'Rút tiền' : item.type === 'payment' ? 'Thanh toán' : 'Rating Shield'}
          </span>
        </div>
        <div class="queue-actions">
          <button type="button" class="btn btn--safe btn--sm" data-admin-approve="${item.id}">Phê duyệt</button>
          <button type="button" class="btn btn--outline btn--sm" data-admin-reject="${item.id}">Yêu cầu bổ sung</button>
        </div>
      </div>
    `).join('');
  }

  function renderAdminView() {
    const sosCard = document.getElementById('adminSosCard');
    if (sosCard) sosCard.hidden = !state.sosActive;

    const pendingItems = state.adminQueue.filter((q) => q.status === 'pending');
    const pendingKpi = document.getElementById('adminPendingKpi');
    if (pendingKpi) pendingKpi.textContent = String(pendingItems.length + (state.sosActive ? 1 : 0));

    const queueHost = document.getElementById('adminQueueList');
    if (queueHost) {
      queueHost.innerHTML = renderQueueItems(
        pendingItems,
        'Tất cả hồ sơ đã được xử lý ✓',
        'Không còn yêu cầu rút tiền hay khiếu nại chờ duyệt.'
      );
    }

    const financeHost = document.getElementById('adminFinanceList');
    if (financeHost) {
      financeHost.innerHTML = renderQueueItems(
        pendingItems.filter((q) => q.type === 'payout' || q.type === 'payment'),
        'Tài chính đã đối soát xong ✓',
        'Không còn lệnh chuyển khoản hay rút tiền chờ duyệt.'
      );
    }

    const safetyHost = document.getElementById('adminSafetyList');
    if (safetyHost) {
      safetyHost.innerHTML = renderQueueItems(
        pendingItems.filter((q) => q.type === 'dispute'),
        'Không có khiếu nại mở ✓',
        'Mọi đánh giá và quy trình an toàn đều ổn định.'
      );
    }
  }

  function syncSettingsSheetUI() {
    document.querySelectorAll('[data-setting-theme]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-setting-theme') === state.seniorSettings.theme);
    });
    document.querySelectorAll('[data-setting-scale]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-setting-scale') === state.seniorSettings.fontScale);
    });
    document.querySelectorAll('[data-setting-voice]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-setting-voice') === state.seniorSettings.voiceSpeed);
    });
  }

  function renderAll() {
    // Role views
    document.querySelectorAll('.role-tab').forEach((btn) => {
      const isActive = btn.getAttribute('data-role') === state.activeRole;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    document.querySelectorAll('.role-view').forEach((view) => {
      view.classList.toggle('is-active', view.getAttribute('data-role-view') === state.activeRole);
    });

    // Sub-tabs within each role
    Object.keys(state.activeTabs).forEach((role) => {
      const currentSub = state.activeTabs[role];
      document.querySelectorAll(`[data-subtab-btn="${role}"]`).forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-subtab-target') === currentSub);
      });
      document.querySelectorAll(`[data-subtab-pane="${role}"]`).forEach((pane) => {
        pane.classList.toggle('is-active', pane.getAttribute('data-subtab-name') === currentSub);
      });
    });

    syncThemeAndStatusBar();
    renderRoleBadges();
    renderSeniorPillbox();
    renderFamilyView();
    renderVolunteerView();
    renderAdminView();
    syncSettingsSheetUI();
  }

  /* ========================================================================
     EVENT DELEGATION & INTERACTIONS
     ======================================================================== */

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target) return;

    // 1. Switch Top Role (1–4)
    const role = target.getAttribute('data-role');
    if (role) {
      state.activeRole = role;
      renderAll();
      return;
    }

    // 2. Switch Bottom Sub-Tab
    const subRole = target.getAttribute('data-subtab-btn');
    if (subRole) {
      state.activeTabs[subRole] = target.getAttribute('data-subtab-target');
      renderAll();
      return;
    }

    // 3. Senior Pillbox Session Switch
    const pillSession = target.getAttribute('data-pill-session');
    if (pillSession) {
      state.selectedPillSession = pillSession;
      renderSeniorPillbox();
      return;
    }

    // 4. Senior Confirm Medication Dose (Syncs live to Family)
    if (target.id === 'seniorConfirmDoseBtn') {
      const s = state.pillbox[state.selectedPillSession];
      const sessionMeta = SESSIONS.find((item) => item.key === state.selectedPillSession);
      s.taken = !s.taken;
      s.takenAt = s.taken
        ? new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })
        : null;
      renderAll();
      showToast(
        s.taken
          ? `Đã xác nhận uống thuốc buổi ${sessionMeta.label} và đồng bộ ngay sang máy Con cháu!`
          : `Đã bỏ chọn buổi ${sessionMeta.label}.`,
        s.taken ? 'safe' : 'default'
      );
      return;
    }

    // 5. Read Pillbox Aloud in Vietnamese
    if (target.id === 'seniorReadPillboxBtn') {
      const sessionMeta = SESSIONS.find((item) => item.key === state.selectedPillSession);
      const meds = state.pillbox[state.selectedPillSession].meds;
      const summary = meds.length
        ? `Khay thuốc buổi ${sessionMeta.label} gồm: ` + meds.map((m) => `${m.name}, ${m.dose}`).join('. ')
        : `Buổi ${sessionMeta.label} hiện chưa có thuốc cần uống.`;
      speakVietnamese(summary);
      return;
    }

    // 6. Open & Close Bottom Sheets
    if (target.id === 'openSeniorSettingsBtn') {
      openSheet('seniorSettingsSheet');
      return;
    }
    if (target.id === 'openSosSheetBtn') {
      openSheet('sosConfirmSheet');
      return;
    }
    if (target.hasAttribute('data-close-sheet')) {
      closeAllSheets();
      return;
    }

    // 7. Senior Display Settings Controls
    const themeVal = target.getAttribute('data-setting-theme');
    if (themeVal) {
      state.seniorSettings.theme = themeVal;
      renderAll();
      return;
    }
    const scaleVal = target.getAttribute('data-setting-scale');
    if (scaleVal) {
      state.seniorSettings.fontScale = scaleVal;
      renderAll();
      return;
    }
    const voiceVal = target.getAttribute('data-setting-voice');
    if (voiceVal) {
      state.seniorSettings.voiceSpeed = voiceVal;
      renderAll();
      return;
    }

    // 8. Trigger / Resolve SOS
    if (target.id === 'triggerSosConfirmBtn') {
      state.sosActive = true;
      closeAllSheets();
      renderAll();
      showToast('ĐÃ PHÁT TÍN HIỆU SOS tới Con cháu & Trung tâm Điều phối!', 'sos');
      return;
    }
    if (target.hasAttribute('data-resolve-sos')) {
      state.sosActive = false;
      renderAll();
      showToast('Đã xác nhận Ông/Bà an toàn và tắt cảnh báo SOS.', 'safe');
      return;
    }

    // 9. Locket Heart Reaction
    if (target.id === 'locketHeartBtn') {
      state.locketLiked = !state.locketLiked;
      target.textContent = state.locketLiked ? 'Đã thả tim gửi cháu ♥' : 'Thả tim gửi cháu ♡';
      showToast(state.locketLiked ? 'Đã gửi trái tim tới máy Cháu Minh Anh!' : 'Đã hủy thả tim.', 'safe');
      return;
    }

    // 10. Volunteer Accept Shift
    const acceptShiftId = target.getAttribute('data-accept-shift');
    if (acceptShiftId) {
      if (state.volunteer.activeShiftId) {
        showToast('Bạn đang có một ca chưa hoàn thành ở tab Đang làm.');
        return;
      }
      const shift = state.shifts.find((s) => s.id === acceptShiftId);
      if (!shift) return;
      shift.status = 'active';
      state.volunteer.activeShiftId = shift.id;
      state.activeTabs.volunteer = 'active';
      renderAll();
      showToast(`Đã nhận ca cùng ${shift.elderName}! Chuyển sang màn hình Đang làm.`, 'safe');
      return;
    }

    // 11. Volunteer Complete Shift
    const completeShiftId = target.getAttribute('data-complete-shift');
    if (completeShiftId) {
      const shift = state.shifts.find((s) => s.id === completeShiftId);
      if (!shift) return;
      const tier = getCurrentTier();
      const earned = Math.round(shift.hours * HOURLY_RATE * tier.rate);
      shift.status = 'completed';
      state.volunteer.activeShiftId = null;
      state.volunteer.totalHours += shift.hours;
      if (shift.isCommunity) {
        state.volunteer.weeklyCommunityHours += shift.hours;
      }
      state.volunteer.walletBalance += earned;
      state.activeTabs.volunteer = 'wallet';
      renderAll();
      showToast(`Hoàn thành ca! Đã cộng ${formatVnd(earned)} vào Ví CTV.`, 'safe');
      return;
    }

    // 12. Admin Approve / Reject Queue Item
    const approveId = target.getAttribute('data-admin-approve');
    if (approveId) {
      const item = state.adminQueue.find((q) => q.id === approveId);
      if (item) {
        item.status = 'approved';
        renderAll();
        showToast(`Đã phê duyệt: ${item.title}`, 'safe');
      }
      return;
    }
    const rejectId = target.getAttribute('data-admin-reject');
    if (rejectId) {
      const item = state.adminQueue.find((q) => q.id === rejectId);
      if (item) {
        item.status = 'rejected';
        renderAll();
        showToast(`Đã yêu cầu bổ sung hồ sơ: ${item.title}`);
      }
      return;
    }

    // 13. Top Reset Demo Button
    if (target.id === 'resetDemoBtn') {
      state = createInitialState();
      closeAllSheets();
      renderAll();
      showToast('Đã khôi phục toàn bộ dữ liệu mẫu 4 vai trò ban đầu.', 'safe');
      return;
    }

    // 14. Dismiss Toast
    if (target.id === 'phoneToast') {
      target.classList.remove('is-visible');
    }
  });

  // Close sheet when tapping dark backdrop
  document.querySelectorAll('.sheet-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAllSheets();
    });
  });

  // Family: Add Medication Form (Syncs immediately to Senior Pillbox)
  const addMedForm = document.getElementById('familyAddMedForm');
  addMedForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const sessionKey = document.getElementById('medSessionSelect').value;
    const name = document.getElementById('medNameInput').value.trim();
    const dose = document.getElementById('medDoseInput').value.trim();
    const shape = document.getElementById('medShapeSelect').value;
    if (!name || !dose) return;

    state.pillbox[sessionKey].meds.push({
      id: 'm-' + Date.now(),
      name,
      dose,
      shape,
    });
    state.pillbox[sessionKey].taken = false;
    state.pillbox[sessionKey].takenAt = null;
    addMedForm.reset();
    renderAll();
    const label = SESSIONS.find((s) => s.key === sessionKey)?.label || '';
    showToast(`Đã thêm "${name}" vào buổi ${label} · Đồng bộ ngay sang máy Ông/Bà!`, 'safe');
  });

  // Family: Booking Form live pricing & submit
  const bookHoursSelect = document.getElementById('bookHoursSelect');
  const bookTypeSelect = document.getElementById('bookTypeSelect');
  const familyBookingForm = document.getElementById('familyBookingForm');

  bookHoursSelect?.addEventListener('change', () => {
    state.bookingDraft.hours = Number(bookHoursSelect.value) || 2;
    renderFamilyView();
  });
  bookTypeSelect?.addEventListener('change', () => {
    state.bookingDraft.isCommunity = bookTypeSelect.value === 'community';
    renderFamilyView();
  });
  familyBookingForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const note = document.getElementById('bookNoteInput').value.trim() || 'Trò chuyện & đi dạo công viên';
    state.shifts.unshift({
      id: 's-' + Date.now(),
      elderName: 'Bà Minh Hương (76 tuổi)',
      district: 'Quận 3 · Vừa đặt từ Gia đình',
      timeWindow: 'Hôm nay · 15:00 – ' + (15 + state.bookingDraft.hours) + ':00',
      hours: state.bookingDraft.hours,
      activity: note,
      isCommunity: state.bookingDraft.isCommunity,
      status: 'open',
    });
    renderAll();
    showToast('Đã tạo ca đồng hành mới và gửi ngay sang danh sách CTV Sinh viên!', 'safe');
  });

  // Boot
  updateClock();
  window.setInterval(updateClock, 15000);
  updatePhoneScale();
  window.addEventListener('resize', updatePhoneScale);
  renderAll();
})();
