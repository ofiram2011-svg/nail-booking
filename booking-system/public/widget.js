/* ================================================================
   Nail Booking Widget  –  Embeddable, self-contained
   Usage:
     <div id="booking-system"></div>
     <script src="/booking/widget.js"
             data-api="http://localhost:3001/api"
             data-container="booking-system">
     </script>
   ================================================================ */

(function (global) {
  'use strict';

  // ── Config ────────────────────────────────────────────────────────────────
  const script      = document.currentScript;
  const API         = (script && script.getAttribute('data-api')) || '/api';
  const CONTAINER   = (script && script.getAttribute('data-container')) || 'booking-system';

  // Hebrew month / day names
  const HE_MONTHS = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  const HE_DAYS   = ['א׳','ב׳','ג׳','ד׳','ה׳','ו׳','ש׳'];

  // ── CSS injection ─────────────────────────────────────────────────────────
  const CSS = `
  .nb{direction:rtl;font-family:'Heebo',Arial,sans-serif;background:#FAFAF8;border-radius:24px;box-shadow:0 8px 48px rgba(0,0,0,.1);overflow:hidden;max-width:680px;margin:0 auto;color:#2C2C2C;}
  .nb *{box-sizing:border-box;}

  /* Stepper */
  .nb-stepper{display:flex;background:linear-gradient(135deg,#D4637A,#F4B8C8);padding:20px 28px;gap:0;position:relative;overflow:hidden;}
  .nb-stepper::after{content:'';position:absolute;inset:0;background:rgba(255,255,255,.08);}
  .nb-step-item{flex:1;text-align:center;position:relative;z-index:1;}
  .nb-step-item:not(:last-child)::after{content:'';position:absolute;top:18px;left:-50%;width:100%;height:2px;background:rgba(255,255,255,.35);z-index:-1;}
  .nb-step-circle{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.25);border:2px solid rgba(255,255,255,.6);display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-weight:700;font-size:14px;color:#fff;transition:all .3s;}
  .nb-step-item.active .nb-step-circle{background:#fff;color:#D4637A;border-color:#fff;}
  .nb-step-item.done .nb-step-circle{background:rgba(255,255,255,.6);color:#D4637A;}
  .nb-step-label{font-size:11px;color:rgba(255,255,255,.85);font-weight:600;}
  .nb-step-item.active .nb-step-label{color:#fff;}

  /* Body */
  .nb-body{padding:28px;}

  /* Title */
  .nb-title{font-size:1.25rem;font-weight:800;color:#D4637A;margin:0 0 20px;}
  .nb-subtitle{font-size:0.85rem;color:#888;margin:-16px 0 18px;}

  /* Loading */
  .nb-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:200px;gap:14px;color:#aaa;}
  .nb-spinner{width:42px;height:42px;border:4px solid #F4B8C8;border-top-color:#D4637A;border-radius:50%;animation:nb-spin .8s linear infinite;}
  @keyframes nb-spin{to{transform:rotate(360deg)}}

  /* Error */
  .nb-error-box{background:#fff5f5;border:1px solid #fed7d7;border-radius:16px;padding:20px;text-align:center;}
  .nb-error-box p{color:#c53030;font-weight:600;margin:8px 0 16px;}

  /* Service cards */
  .nb-services{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;}
  .nb-svc-card{background:#fff;border:2px solid rgba(244,184,200,.3);border-radius:16px;padding:18px 16px;cursor:pointer;transition:all .25s;position:relative;overflow:hidden;}
  .nb-svc-card:hover{border-color:#D4637A;transform:translateY(-3px);box-shadow:0 10px 28px rgba(212,99,122,.18);}
  .nb-svc-card.selected{border-color:#D4637A;background:linear-gradient(135deg,#fff5f7,#fff);}
  .nb-svc-card.selected::after{content:'✓';position:absolute;top:10px;left:12px;background:#D4637A;color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;}
  .nb-svc-dot{width:14px;height:14px;border-radius:50%;margin-bottom:10px;}
  .nb-svc-name{font-weight:700;font-size:.95rem;color:#2C2C2C;margin-bottom:6px;}
  .nb-svc-desc{font-size:.78rem;color:#888;margin-bottom:10px;line-height:1.4;}
  .nb-svc-meta{display:flex;justify-content:space-between;align-items:center;}
  .nb-svc-price{font-weight:800;color:#D4637A;font-size:1rem;}
  .nb-svc-dur{font-size:.75rem;color:#aaa;background:#f5f5f5;padding:2px 8px;border-radius:50px;}

  /* Calendar */
  .nb-cal-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;}
  .nb-cal-month{font-weight:800;font-size:1.05rem;}
  .nb-cal-nav{width:34px;height:34px;border:2px solid rgba(212,99,122,.3);border-radius:50%;background:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:16px;color:#D4637A;transition:all .2s;}
  .nb-cal-nav:hover{background:#D4637A;color:#fff;border-color:#D4637A;}
  .nb-cal-days-hdr{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;margin-bottom:8px;}
  .nb-cal-days-hdr span{font-size:.75rem;font-weight:700;color:#aaa;padding:4px 0;}
  .nb-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;}
  .nb-cal-day{aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:10px;font-size:.85rem;font-weight:600;cursor:pointer;transition:all .2s;border:2px solid transparent;user-select:none;}
  .nb-cal-day.empty{cursor:default;pointer-events:none;}
  .nb-cal-day.past{color:#ccc;background:#f5f5f5;cursor:not-allowed;pointer-events:none;opacity:.5;text-decoration:line-through;}
  .nb-cal-day.unavailable{color:#bbb;background:#f0f0f0;cursor:not-allowed;pointer-events:none;opacity:.55;position:relative;}
  .nb-cal-day.unavailable::after{content:'✕';position:absolute;font-size:.55rem;bottom:3px;right:4px;color:#ccc;}
  .nb-cal-day.available{color:#2C2C2C;background:#fff;border-color:rgba(244,184,200,.4);}
  .nb-cal-day.available:hover{background:#fdf0f4;border-color:#F4B8C8;transform:scale(1.05);}
  .nb-cal-day.today.available{border-color:#D4637A;font-weight:800;}
  .nb-cal-day.selected{background:#D4637A!important;color:#fff!important;border-color:#D4637A!important;box-shadow:0 4px 14px rgba(212,99,122,.4);transform:scale(1.08);}
  .nb-cal-day.loading-day{color:#ddd;background:#fafafa;cursor:wait;pointer-events:none;animation:nb-pulse 1.2s ease infinite;}
  @keyframes nb-pulse{0%,100%{opacity:1}50%{opacity:.4}}

  /* Time slots – same visual language as calendar days */
  .nb-times{display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:10px;}
  .nb-time-slot{border:2px solid rgba(244,184,200,.4);border-radius:12px;padding:10px 8px;text-align:center;cursor:pointer;transition:all .2s;background:#fff;user-select:none;}
  .nb-time-slot.nb-ts-avail:hover{border-color:#D4637A;background:#fdf0f4;transform:scale(1.04);}
  .nb-time-slot.selected{background:#D4637A!important;border-color:#D4637A!important;color:#fff!important;box-shadow:0 4px 14px rgba(212,99,122,.4);transform:scale(1.06);}
  .nb-time-slot.nb-ts-taken{background:#f0f0f0;border-color:transparent;color:#bbb;cursor:not-allowed;pointer-events:none;opacity:.55;position:relative;}
  .nb-time-slot.nb-ts-taken::after{content:'תפוס';display:block;font-size:.6rem;color:#ccc;margin-top:2px;}
  .nb-time-slot .nb-ts-start{font-weight:800;font-size:.95rem;display:block;}
  .nb-time-slot .nb-ts-end{font-size:.72rem;color:#aaa;display:block;margin-top:2px;}
  .nb-time-slot.selected .nb-ts-end{color:rgba(255,255,255,.75);}
  .nb-no-slots{text-align:center;padding:32px;color:#aaa;}
  .nb-no-slots svg{opacity:.3;margin-bottom:12px;}

  /* Payment box */
  .nb-payment-box{background:rgba(244,184,200,.12);border:1px solid rgba(244,184,200,.4);border-radius:16px;padding:18px 18px 14px;margin-bottom:2px;}
  .nb-payment-hdr{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}
  .nb-payment-title{color:#D4637A;font-weight:800;font-size:.95rem;display:flex;align-items:center;gap:6px;}
  .nb-payment-lock{color:#aaa;font-size:.72rem;display:flex;align-items:center;gap:4px;}
  .nb-payment-row{display:flex;gap:12px;}
  .nb-payment-row .nb-field{flex:1;}
  .nb-payment-note{text-align:center;font-size:.72rem;color:#bbb;margin-top:8px;}

  /* Form */
  .nb-form{display:flex;flex-direction:column;gap:14px;}
  .nb-field label{display:block;font-size:.82rem;font-weight:700;color:#555;margin-bottom:6px;}
  .nb-field input,.nb-field textarea{width:100%;border:2px solid rgba(244,184,200,.4);border-radius:12px;padding:11px 14px;font-size:.9rem;font-family:inherit;outline:none;transition:border-color .2s;background:#fff;direction:rtl;}
  .nb-field input:focus,.nb-field textarea:focus{border-color:#D4637A;}
  .nb-field textarea{resize:vertical;min-height:80px;}
  .nb-field.error input,.nb-field.error textarea{border-color:#E53E3E;background:#fff5f5;}
  .nb-field-err{font-size:.75rem;color:#E53E3E;margin-top:4px;display:flex;align-items:center;gap:4px;}
  .nb-field-err::before{content:'⚠';font-size:.7rem;}
  .nb-submit-err{background:#fff5f5;border:1px solid #fed7d7;border-radius:12px;padding:12px 16px;color:#c53030;font-size:.85rem;font-weight:600;text-align:center;margin-bottom:8px;}

  /* Success toast */
  .nb-toast{position:fixed;top:24px;left:50%;transform:translateX(-50%) translateY(-120px);background:linear-gradient(135deg,#D4637A,#F4B8C8);color:#fff;padding:14px 28px;border-radius:50px;font-weight:700;font-size:.95rem;box-shadow:0 8px 32px rgba(212,99,122,.45);z-index:99999;transition:transform .45s cubic-bezier(.175,.885,.32,1.275);display:flex;align-items:center;gap:10px;white-space:nowrap;pointer-events:none;}
  .nb-toast.nb-toast-show{transform:translateX(-50%) translateY(0);}

  /* Summary box */
  .nb-summary{background:linear-gradient(135deg,#FDF0F4,#fff);border:1px solid rgba(244,184,200,.4);border-radius:16px;padding:16px 18px;margin-bottom:18px;}
  .nb-summary-row{display:flex;justify-content:space-between;font-size:.85rem;padding:4px 0;}
  .nb-summary-row:not(:last-child){border-bottom:1px solid rgba(244,184,200,.25);}
  .nb-summary-row span:first-child{color:#888;}
  .nb-summary-row span:last-child{font-weight:700;}

  /* Confirmation */
  .nb-confirm{text-align:center;padding:10px 0;}
  .nb-confirm-icon{width:72px;height:72px;background:linear-gradient(135deg,#D4637A,#F4B8C8);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 18px;font-size:32px;box-shadow:0 8px 28px rgba(212,99,122,.4);}
  .nb-confirm h3{font-size:1.4rem;font-weight:800;color:#2C2C2C;margin:0 0 8px;}
  .nb-confirm p{color:#888;font-size:.9rem;margin:0 0 24px;}

  /* Manage appointment */
  .nb-manage{padding:4px 0;}
  .nb-manage-status{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:50px;font-weight:700;font-size:.82rem;margin-bottom:20px;}
  .nb-status-confirmed{background:#F0FFF4;color:#276749;}
  .nb-status-cancelled{background:#fff5f5;color:#c53030;}
  .nb-status-completed{background:#EBF8FF;color:#2c5282;}

  /* Buttons */
  .nb-btn{border:none;padding:13px 28px;border-radius:50px;font-weight:700;font-size:.95rem;cursor:pointer;transition:all .25s;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:8px;}
  .nb-btn-primary{background:linear-gradient(135deg,#D4637A,#F4B8C8);color:#fff;width:100%;box-shadow:0 4px 18px rgba(212,99,122,.35);}
  .nb-btn-primary:hover{filter:brightness(1.06);transform:translateY(-2px);box-shadow:0 8px 28px rgba(212,99,122,.45);}
  .nb-btn-primary:disabled{opacity:.55;transform:none;cursor:not-allowed;}
  .nb-btn-ghost{background:transparent;border:2px solid rgba(212,99,122,.4);color:#D4637A;padding:10px 22px;}
  .nb-btn-ghost:hover{border-color:#D4637A;background:#fdf0f4;}
  .nb-btn-danger{background:#E53E3E;color:#fff;padding:11px 22px;}
  .nb-btn-danger:hover{background:#c53030;}
  .nb-btn-sm{padding:8px 16px;font-size:.82rem;}

  /* Nav row */
  .nb-nav-row{display:flex;justify-content:space-between;align-items:center;margin-top:24px;gap:12px;}
  .nb-nav-row .nb-btn-primary{flex:1;}

  /* Divider */
  .nb-divider{height:1px;background:rgba(244,184,200,.35);margin:20px 0;}

  /* Responsive */
  @media(max-width:480px){
    .nb-body{padding:20px 16px;}
    .nb-stepper{padding:16px 12px;}
    .nb-step-label{display:none;}
    .nb-services{grid-template-columns:1fr 1fr;}
    .nb-times{grid-template-columns:repeat(3,1fr);}
  }
  `;

  function injectCSS() {
    if (document.getElementById('nb-styles')) return;
    const style = document.createElement('style');
    style.id = 'nb-styles';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  function esc(s) {
    return String(s || '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  function today() {
    return new Date().toISOString().split('T')[0];
  }

  function formatDate(d) {
    if (!d) return '';
    const [y, m, day] = d.split('-').map(Number);
    const dt = new Date(y, m - 1, day);
    return dt.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  async function api(path, opts = {}) {
    const r = await fetch(API + path, {
      headers: { 'Content-Type': 'application/json', ...opts.headers },
      ...opts,
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  // ── Widget class ──────────────────────────────────────────────────────────

  class NailBookingWidget {
    constructor(container) {
      this.el = container;

      // State
      this.services        = [];
      this.selectedService = null;
      const _n = new Date();
      this.currentMonth    = new Date(_n.getFullYear(), _n.getMonth(), 1);
      this.availableDates  = new Set();
      this.loadingMonth    = false;
      this.selectedDate    = null;
      this.slots           = [];
      this.loadingSlots    = false;
      this.selectedSlot    = null;
      this.form            = { name: '', email: '', notes: '' };
      this.formErrors      = {};
      this.submitting      = false;
      this.confirmation    = null;
      this.managedApt      = null;
      this.cancelling      = false;
      this.step            = 'loading'; // loading | services | date | time | form | confirm | manage | error
      this.globalError     = '';

      // Single persistent click listener on the container
      this._onClickBound  = this._onClick.bind(this);
      this._onSubmitBound = this._onSubmit.bind(this);
      this.el.addEventListener('click', this._onClickBound);

      this.init();
    }

    async init() {
      // Check for manage token in URL
      const params = new URLSearchParams(window.location.search);
      const manageToken = params.get('manage');
      if (manageToken) {
        await this.loadManagedAppointment(manageToken);
        return;
      }

      try {
        this.services = await api('/services');
        this.step     = 'services';
      } catch (e) {
        this.globalError = 'שגיאה בטעינת השירותים. נסה לרענן את הדף.';
        this.step = 'error';
      }
      this.render();
    }

    async loadManagedAppointment(token) {
      try {
        this.managedApt = await api(`/appointments/${token}`);
        this.step = 'manage';
      } catch {
        this.globalError = 'התור לא נמצא. ייתכן שהקישור לא תקין.';
        this.step = 'error';
      }
      this.render();
    }

    // ── Render dispatch ──────────────────────────────────────────────────────

    render() {
      const html = {
        loading:  this.renderLoading(),
        error:    this.renderError(),
        services: this.renderServices(),
        date:     this.renderDate(),
        time:     this.renderTime(),
        form:     this.renderForm(),
        confirm:  this.renderConfirm(),
        manage:   this.renderManage(),
      }[this.step] || this.renderLoading();

      this.el.innerHTML = `<div class="nb">${this.renderStepper()}${html}</div>`;
      this.attachEvents();
    }

    // ── Stepper ──────────────────────────────────────────────────────────────

    renderStepper() {
      if (['loading','error','confirm','manage'].includes(this.step)) return '';
      const steps = [
        { key: 'services', label: 'שירות',   icon: '💅' },
        { key: 'date',     label: 'תאריך',   icon: '📅' },
        { key: 'time',     label: 'שעה',     icon: '⏰' },
        { key: 'form',     label: 'פרטים',   icon: '👤' },
      ];
      const order = ['services','date','time','form'];
      const cur   = order.indexOf(this.step);

      return `<div class="nb-stepper">${steps.map((s, i) => {
        const done   = i < cur;
        const active = i === cur;
        return `<div class="nb-step-item ${done?'done':''} ${active?'active':''}">
          <div class="nb-step-circle">${done ? '✓' : s.icon}</div>
          <div class="nb-step-label">${s.label}</div>
        </div>`;
      }).join('')}</div>`;
    }

    // ── Screens ───────────────────────────────────────────────────────────────

    renderLoading() {
      return `<div class="nb-body"><div class="nb-loading">
        <div class="nb-spinner"></div><span>טוען...</span>
      </div></div>`;
    }

    renderError() {
      return `<div class="nb-body"><div class="nb-error-box">
        <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="#E53E3E" stroke-width="1.5">
          <path stroke-linecap="round" stroke-linejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
        </svg>
        <p>${esc(this.globalError)}</p>
        <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="retry">נסה שוב</button>
      </div></div>`;
    }

    renderServices() {
      const cards = this.services.map(s => `
        <div class="nb-svc-card ${this.selectedService?.id === s.id ? 'selected' : ''}"
             data-action="select-service" data-id="${s.id}">
          <div class="nb-svc-dot" style="background:${esc(s.color)};"></div>
          <div class="nb-svc-name">${esc(s.name)}</div>
          ${s.description ? `<div class="nb-svc-desc">${esc(s.description)}</div>` : ''}
          <div class="nb-svc-meta">
            <span class="nb-svc-price">₪${s.price}</span>
            <span class="nb-svc-dur">${s.duration} דק׳</span>
          </div>
        </div>
      `).join('');

      return `<div class="nb-body">
        <h3 class="nb-title">בחרי שירות</h3>
        <div class="nb-services">${cards}</div>
        <div class="nb-nav-row">
          <div></div>
          <button class="nb-btn nb-btn-primary" data-action="next-date"
                  ${!this.selectedService ? 'disabled' : ''}>
            המשך לבחירת תאריך ←
          </button>
        </div>
      </div>`;
    }

    renderDate() {
      const date = this.currentMonth;
      const y    = date.getFullYear();
      const m    = date.getMonth();

      const firstDay = new Date(y, m, 1).getDay();
      const daysInM  = new Date(y, m + 1, 0).getDate();
      const todayStr = today();

      let cells = Array(firstDay).fill('<div class="nb-cal-day empty"></div>');

      for (let d = 1; d <= daysInM; d++) {
        const dateStr = `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const isPast  = dateStr < todayStr;
        const isTod   = dateStr === todayStr;
        const isSel   = dateStr === this.selectedDate;

        let cls = 'nb-cal-day';
        if (isPast) cls += ' past';
        else if (this.loadingMonth) cls += ' loading-day';
        else if (this.availableDates.has(dateStr)) cls += ' available';
        else cls += ' unavailable';
        if (isTod && !isPast) cls += ' today';
        if (isSel) cls += ' selected';

        const action = (!isPast && !this.loadingMonth && this.availableDates.has(dateStr))
          ? `data-action="select-date" data-date="${dateStr}"` : '';

        cells.push(`<div class="${cls}" ${action}>${d}</div>`);
      }

      return `<div class="nb-body">
        <h3 class="nb-title">בחרי תאריך</h3>
        <p class="nb-subtitle">שירות: ${esc(this.selectedService?.name)} · ${this.selectedService?.duration} דק׳</p>
        <div class="nb-cal-header" style="direction:ltr;">
          <button class="nb-cal-nav" data-action="next-month">‹</button>
          <span class="nb-cal-month" style="direction:rtl;">${HE_MONTHS[m]} ${y}</span>
          <button class="nb-cal-nav" data-action="prev-month">›</button>
        </div>
        <div class="nb-cal-days-hdr">
          ${HE_DAYS.map(d => `<span>${d}</span>`).join('')}
        </div>
        <div class="nb-cal-grid">${cells.join('')}</div>
        <div class="nb-nav-row">
          <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="back-services">← חזרה</button>
          <button class="nb-btn nb-btn-primary" data-action="next-time"
                  ${!this.selectedDate ? 'disabled' : ''}>
            בחרי שעה ←
          </button>
        </div>
      </div>`;
    }

    renderTime() {
      const slotsHtml = this.loadingSlots
        ? `<div class="nb-loading"><div class="nb-spinner"></div></div>`
        : this.slots.length === 0
          ? `<div class="nb-no-slots">
               <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#D4637A" stroke-width="1.5">
                 <path stroke-linecap="round" stroke-linejoin="round"
                       d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
               </svg>
               <p>אין שעות פנויות בתאריך זה</p>
               <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="back-date">בחרי תאריך אחר</button>
             </div>`
          : `<div class="nb-times">${this.slots.map(s => `
               <div class="nb-time-slot ${s.available ? 'nb-ts-avail' : 'nb-ts-taken'} ${s.available && this.selectedSlot?.start_time === s.start_time ? 'selected' : ''}"
                    ${s.available ? `data-action="select-time" data-start="${s.start_time}" data-end="${s.end_time}"` : ''}>
                 <span class="nb-ts-start">${s.start_time}</span>
                 <span class="nb-ts-end">עד ${s.end_time}</span>
               </div>`).join('')}
             </div>`;

      return `<div class="nb-body">
        <h3 class="nb-title">בחרי שעה</h3>
        <p class="nb-subtitle">${formatDate(this.selectedDate)}</p>
        ${slotsHtml}
        <div class="nb-nav-row">
          <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="back-date">← חזרה</button>
          <button class="nb-btn nb-btn-primary" data-action="next-form"
                  ${!this.selectedSlot ? 'disabled' : ''}>
            המשך לפרטים ←
          </button>
        </div>
      </div>`;
    }

    renderForm() {
      const fe = this.formErrors;
      return `<div class="nb-body">
        <h3 class="nb-title">פרטי לקוחה</h3>

        <div class="nb-summary">
          <div class="nb-summary-row">
            <span>שירות</span><span>${esc(this.selectedService?.name)}</span>
          </div>
          <div class="nb-summary-row">
            <span>תאריך</span><span>${formatDate(this.selectedDate)}</span>
          </div>
          <div class="nb-summary-row">
            <span>שעה</span><span>${this.selectedSlot?.start_time} – ${this.selectedSlot?.end_time}</span>
          </div>
          <div class="nb-summary-row">
            <span>מחיר</span><span>₪${this.selectedService?.price}</span>
          </div>
        </div>

        <form class="nb-form" data-action="submit-form">
          ${fe._submit ? `<div class="nb-submit-err">⚠ ${esc(fe._submit)}</div>` : ''}
          <div class="nb-field ${fe.name ? 'error' : ''}">
            <label>שם מלא *</label>
            <input type="text" name="name" value="${esc(this.form.name)}"
                   placeholder="שם פרטי ושם משפחה" autocomplete="name"/>
            ${fe.name ? `<div class="nb-field-err">${fe.name}</div>` : ''}
          </div>
          <div class="nb-field ${fe.email ? 'error' : ''}">
            <label>אימייל *</label>
            <input type="email" name="email" value="${esc(this.form.email)}"
                   placeholder="your@email.com" dir="ltr" autocomplete="email"/>
            ${fe.email ? `<div class="nb-field-err">${fe.email}</div>` : ''}
          </div>
          <div class="nb-field">
            <label>הערות (אופציונלי)</label>
            <textarea name="notes" placeholder="העדפות צבע, אלרגיות, בקשות מיוחדות...">${esc(this.form.notes)}</textarea>
          </div>

          <div class="nb-payment-box">
            <div class="nb-payment-hdr">
              <span class="nb-payment-title">💳 פרטי תשלום</span>
              <span class="nb-payment-lock">🔒 תשלום מאובטח</span>
            </div>
            <div class="nb-field">
              <label>מספר כרטיס</label>
              <input type="text" name="card_number" placeholder="0000 0000 0000 0000"
                     dir="ltr" maxlength="19" inputmode="numeric" autocomplete="cc-number"/>
            </div>
            <div class="nb-payment-row">
              <div class="nb-field">
                <label>תוקף</label>
                <input type="text" name="card_expiry" placeholder="MM/YY"
                       dir="ltr" maxlength="5" inputmode="numeric" autocomplete="cc-exp"/>
              </div>
              <div class="nb-field">
                <label>CVV</label>
                <input type="text" name="card_cvv" placeholder="•••"
                       dir="ltr" maxlength="4" inputmode="numeric" autocomplete="cc-csc"/>
              </div>
            </div>
            <div class="nb-payment-note">🏦 מערכת סליקה בפיתוח — פרטי הכרטיס לא יישמרו</div>
          </div>

          <div class="nb-nav-row">
            <button type="button" class="nb-btn nb-btn-ghost nb-btn-sm" data-action="back-time">← חזרה</button>
            <button type="submit" class="nb-btn nb-btn-primary" ${this.submitting ? 'disabled' : ''}>
              ${this.submitting
                ? '<span class="nb-spinner" style="width:18px;height:18px;border-width:3px;display:inline-block;"></span> שולח...'
                : '✅ אישור קביעת תור'}
            </button>
          </div>
        </form>
      </div>`;
    }

    renderConfirm() {
      const c = this.confirmation;
      return `<div class="nb-body">
        <div class="nb-confirm">
          <div class="nb-confirm-icon">✅</div>
          <h3>התור אושר!</h3>
          <p>שלחנו אישור לכתובת האימייל שלך</p>

          <div class="nb-summary" style="text-align:right;">
            <div class="nb-summary-row">
              <span>שירות</span><span>${esc(c?.service?.name)}</span>
            </div>
            <div class="nb-summary-row">
              <span>תאריך</span><span>${formatDate(c?.date)}</span>
            </div>
            <div class="nb-summary-row">
              <span>שעה</span><span>${c?.start_time} – ${c?.end_time}</span>
            </div>
            <div class="nb-summary-row">
              <span>מחיר</span><span>₪${c?.service?.price}</span>
            </div>
          </div>

          <p style="font-size:.82rem;color:#aaa;margin-top:8px;">
            לביטול או שינוי תור — פתחי את הקישור שנשלח למייל
          </p>
          <button class="nb-btn nb-btn-ghost" data-action="new-booking" style="margin-top:16px;">
            + קביעת תור נוסף
          </button>
        </div>
      </div>`;
    }

    renderManage() {
      const a = this.managedApt;
      if (!a) return this.renderLoading();

      const statusLabel = { confirmed:'אושר', cancelled:'בוטל', completed:'הושלם', no_show:'לא הגיע' };
      const statusCls   = { confirmed:'nb-status-confirmed', cancelled:'nb-status-cancelled',
                            completed:'nb-status-completed', no_show:'nb-status-cancelled' };
      const canCancel   = a.status === 'confirmed' && a.date >= today();

      return `<div class="nb-body">
        <div class="nb-manage">
          <h3 class="nb-title">ניהול תור</h3>
          <div class="nb-manage-status ${statusCls[a.status] || ''}">
            ● ${statusLabel[a.status] || a.status}
          </div>
          <div class="nb-summary">
            <div class="nb-summary-row"><span>שירות</span><span>${esc(a.service?.name)}</span></div>
            <div class="nb-summary-row"><span>תאריך</span><span>${formatDate(a.date)}</span></div>
            <div class="nb-summary-row"><span>שעה</span><span>${a.start_time} – ${a.end_time}</span></div>
            <div class="nb-summary-row"><span>שם</span><span>${esc(a.client_name)}</span></div>
            <div class="nb-summary-row"><span>טלפון</span><span>${esc(a.client_phone)}</span></div>
          </div>
          ${canCancel ? `
            <div class="nb-divider"></div>
            ${this.cancelling ? `
              <p style="font-size:.9rem;color:#555;margin-bottom:12px;">
                האם אתה בטוח שברצונך לבטל את התור?
              </p>
              <div style="display:flex;gap:10px;">
                <button class="nb-btn nb-btn-danger nb-btn-sm" data-action="confirm-cancel">כן, בטל תור</button>
                <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="abort-cancel">לא, חזור</button>
              </div>
            ` : `
              <button class="nb-btn nb-btn-ghost nb-btn-sm" data-action="request-cancel"
                      style="color:#E53E3E;border-color:#E53E3E;">
                ❌ ביטול תור
              </button>
            `}
          ` : a.status === 'cancelled' ? `
            <div class="nb-divider"></div>
            <p style="color:#888;font-size:.85rem;">התור בוטל. <a href="#" data-action="new-booking" style="color:#D4637A;">קבעי תור חדש</a></p>
          ` : ''}
        </div>
      </div>`;
    }

    // ── Event wiring ──────────────────────────────────────────────────────────

    attachEvents() {
      // Form submit – re-attach each render since the form element is recreated
      const form = this.el.querySelector('[data-action="submit-form"]');
      if (form) form.addEventListener('submit', this._onSubmitBound, { once: true });

      // Persist form input values while user types
      ['name','email','notes'].forEach(field => {
        const input = this.el.querySelector(`[name="${field}"]`);
        if (input) input.addEventListener('input', e => { this.form[field] = e.target.value; });
      });
    }

    _onClick(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action = btn.dataset.action;

      if (action === 'select-service') {
        const svc = this.services.find(s => s.id === +btn.dataset.id);
        if (svc) {
          this.selectedService = svc;
          this.selectedDate    = null;
          this.selectedSlot    = null;
          this.availableDates  = new Set();
          this.render();
          return;
        }
      }

      if (action === 'next-date')     { this.goToDate(); return; }
      if (action === 'back-services') { this.step = 'services'; this.render(); return; }
      if (action === 'prev-month')    { this.changeMonth(-1); return; }
      if (action === 'next-month')    { this.changeMonth(1);  return; }

      if (action === 'select-date') {
        this.selectedDate = btn.dataset.date;
        this.selectedSlot = null;
        this.render();
        return;
      }

      if (action === 'next-time') {
        if (this.selectedDate) { this.goToTime(); return; }
      }
      if (action === 'back-date') { this.step = 'date'; this.render(); return; }

      if (action === 'select-time') {
        this.selectedSlot = { start_time: btn.dataset.start, end_time: btn.dataset.end };
        this.render();
        return;
      }

      if (action === 'next-form') {
        if (this.selectedSlot) { this.step = 'form'; this.render(); return; }
      }
      if (action === 'back-time') { this.step = 'time'; this.render(); return; }

      if (action === 'retry') {
        this.step = 'loading'; this.render();
        this.init();
        return;
      }

      if (action === 'new-booking') {
        this.step           = 'services';
        this.selectedService = null;
        this.selectedDate    = null;
        this.selectedSlot    = null;
        this.confirmation    = null;
        this.form            = { name:'', email:'', notes:'' };
        // Remove manage token from URL
        const url = new URL(window.location.href);
        url.searchParams.delete('manage');
        window.history.replaceState({}, '', url);
        this.render();
        return;
      }

      if (action === 'request-cancel') { this.cancelling = true; this.render(); return; }
      if (action === 'abort-cancel')   { this.cancelling = false; this.render(); return; }
      if (action === 'confirm-cancel') { this.cancelAppointment(); return; }
    }

    async _onSubmit(e) {
      e.preventDefault();
      if (!this.validateForm()) {
        this.render();
        // גלול לשדה השגוי הראשון
        const firstErr = this.el.querySelector('.nb-field.error');
        if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      this.submitting = true;
      this.render();

      try {
        const data = await api('/appointments', {
          method: 'POST',
          body: JSON.stringify({
            service_id:   this.selectedService.id,
            date:         this.selectedDate,
            start_time:   this.selectedSlot.start_time,
            client_name:  this.form.name.trim(),
            client_email: this.form.email.trim(),
            notes:        this.form.notes.trim(),
          }),
        });
        this.confirmation = data;
        this.step         = 'confirm';
        this.showToast('✅ קבעת תור בהצלחה! האישור נשלח לאימייל שלך');
      } catch (err) {
        this.formErrors._submit = err.message;
        this.step = 'form';
      } finally {
        this.submitting = false;
        this.render();
      }
    }

    showToast(msg) {
      const t = document.createElement('div');
      t.className = 'nb-toast';
      t.textContent = msg;
      document.body.appendChild(t);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => t.classList.add('nb-toast-show'));
      });
      setTimeout(() => {
        t.classList.remove('nb-toast-show');
        setTimeout(() => t.remove(), 500);
      }, 4500);
    }

    validateForm() {
      const f  = this.form;
      const fe = {};
      if (!f.name.trim())  fe.name  = 'שם חובה';
      if (!f.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) fe.email = 'אימייל לא תקין';
      this.formErrors = fe;
      return Object.keys(fe).length === 0;
    }

    // ── Navigation helpers ────────────────────────────────────────────────────

    async goToDate() {
      if (!this.selectedService) return;
      this.step = 'date';
      this.render();
      await this.loadMonthAvailability();
    }

    changeMonth(delta) {
      const now      = new Date();
      const minMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const maxMonth = new Date(now.getFullYear(), now.getMonth() + 12, 1);

      const next = new Date(
        this.currentMonth.getFullYear(),
        this.currentMonth.getMonth() + delta,
        1
      );

      if (next < minMonth || next > maxMonth) return; // guard: no past, max 1 year ahead
      this.currentMonth = next;
      this.loadMonthAvailability();
    }

    async loadMonthAvailability() {
      if (!this.selectedService) return;
      this.loadingMonth = true;
      this.render();

      try {
        const y = this.currentMonth.getFullYear();
        const m = this.currentMonth.getMonth() + 1;
        const { available } = await api(`/availability/month?serviceId=${this.selectedService.id}&year=${y}&month=${m}`);
        this.availableDates = new Set(available);
      } catch {
        this.availableDates = new Set();
      } finally {
        this.loadingMonth = false;
        this.render();
      }
    }

    async goToTime() {
      this.step         = 'time';
      this.loadingSlots = true;
      this.render();

      try {
        const { slots } = await api(
          `/availability/slots?serviceId=${this.selectedService.id}&date=${this.selectedDate}`
        );
        this.slots = slots;
      } catch {
        this.slots = [];
      } finally {
        this.loadingSlots = false;
        this.render();
      }
    }

    async cancelAppointment() {
      try {
        await api(`/appointments/${this.managedApt.manage_token}/cancel`, { method: 'POST' });
        this.managedApt = { ...this.managedApt, status: 'cancelled' };
        this.cancelling = false;
        this.render();
      } catch (err) {
        alert(err.message);
        this.cancelling = false;
        this.render();
      }
    }
  }

  // ── Bootstrap ─────────────────────────────────────────────────────────────

  function boot() {
    injectCSS();
    const container = document.getElementById(CONTAINER);
    if (container) {
      new NailBookingWidget(container);
    } else {
      console.warn(`[NailBooking] Container #${CONTAINER} not found`);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})(window);
