(() => {
  "use strict";

  const TARGET_EMAIL = "ramse@clinic";
  const CACHE_PREFIX = "medica:offline-context:";
  const LAST_USER_KEY = "medica:last-offline-user";
  const RESOLVED_PREFIX = "medica:ramazani-notice-resolved:";
  const NOTICE_ID = "medicaRamazaniAccountNotice";
  const NOTICE_CSS_ID = "medicaRamazaniAccountNoticeStyle";
  let notice = null;
  let repeatTimer = null;
  let activeUserKey = "";
  let savedNameOverride = null;
  let lastCachedDoctorName = null;

  const normalize = value => String(value || "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();

  function readAccount() {
    try {
      let authUser = null;
      const authKeyPart = "sb-kpnlechlpdpoivrafehl-auth-token";
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.includes(authKeyPart)) continue;
        try {
          const session = JSON.parse(localStorage.getItem(key) || "null");
          authUser = session?.user || session?.currentSession?.user || null;
        } catch (_) {}
        if (authUser) break;
      }

      if (authUser) {
        if (String(authUser.email || "").trim().toLowerCase() !== TARGET_EMAIL) return null;
        const userId = String(authUser.id || TARGET_EMAIL);
        let cached = null;
        try {
          cached = JSON.parse(localStorage.getItem(CACHE_PREFIX + userId) || "null");
        } catch (_) {}
        return {
          id: userId,
          email: TARGET_EMAIL,
          role: cached?.membership?.role || "",
          doctorName: cached?.clinic?.doctor_name || ""
        };
      }

      const userId = localStorage.getItem(LAST_USER_KEY);
      if (userId) {
        const raw = localStorage.getItem(CACHE_PREFIX + userId);
        if (raw) {
          const cached = JSON.parse(raw);
          if (String(cached.user_email || "").trim().toLowerCase() === TARGET_EMAIL) {
            return {
              id: String(cached.user_id || userId),
              email: TARGET_EMAIL,
              role: cached.membership?.role || "",
              doctorName: cached.clinic?.doctor_name || ""
            };
          }
        }
      }
    } catch (_) {}
    return null;
  }

  function addStyles() {
    if (document.getElementById(NOTICE_CSS_ID)) return;
    const style = document.createElement("style");
    style.id = NOTICE_CSS_ID;
    style.textContent = `
      #${NOTICE_ID}{
        position:fixed;top:96px;left:50%;transform:translateX(-50%);
        width:min(760px,calc(100vw - 28px));z-index:10001;
        display:flex;align-items:center;gap:15px;
        padding:17px 18px;border:1px solid #efc76f;border-right:6px solid #d99016;
        border-radius:17px;background:linear-gradient(115deg,#fff8e6 0%,#fffdf7 58%,#fff4d8 100%);
        color:#62440e;box-shadow:0 18px 48px rgba(111,75,12,.20),0 3px 10px rgba(111,75,12,.10);
        direction:rtl;text-align:right;animation:medicaRamzaniNoticeIn .28s ease-out;
      }
      #${NOTICE_ID}[hidden]{display:none!important}
      #${NOTICE_ID} .mrn-icon{
        flex:0 0 48px;width:48px;height:48px;border-radius:15px;
        display:grid;place-items:center;background:#ffedbd;color:#a96000;
        border:1px solid #f4d58c;animation:medicaRamzaniPulse 1.8s ease-in-out infinite;
      }
      #${NOTICE_ID} .mrn-icon svg{width:27px;height:27px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
      #${NOTICE_ID} .mrn-copy{flex:1;min-width:0}
      #${NOTICE_ID} .mrn-title{font-size:15px;font-weight:900;color:#8a4b00;margin:0 0 5px}
      #${NOTICE_ID} .mrn-text{font-size:13px;line-height:1.85;color:#71521b;margin:0}
      #${NOTICE_ID} .mrn-close{
        flex:0 0 auto;border:1px solid #e8c77d;border-radius:10px;background:#fff;
        color:#80520d;padding:8px 13px;min-height:38px;font-weight:800;cursor:pointer;
      }
      #${NOTICE_ID} .mrn-close:hover{background:#fff1cc;border-color:#dba947}
      @keyframes medicaRamzaniPulse{
        0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(217,144,22,.20)}
        50%{transform:scale(1.07);box-shadow:0 0 0 9px rgba(217,144,22,0)}
      }
      @keyframes medicaRamzaniNoticeIn{
        from{opacity:0;transform:translate(-50%,-10px)}
        to{opacity:1;transform:translate(-50%,0)}
      }
      @media(max-width:600px){
        #${NOTICE_ID}{top:76px;padding:13px 12px;gap:10px;border-radius:14px}
        #${NOTICE_ID} .mrn-icon{flex-basis:40px;width:40px;height:40px;border-radius:12px}
        #${NOTICE_ID} .mrn-icon svg{width:23px;height:23px}
        #${NOTICE_ID} .mrn-title{font-size:13px}
        #${NOTICE_ID} .mrn-text{font-size:11.5px;line-height:1.7}
        #${NOTICE_ID} .mrn-close{padding:7px 9px;min-height:35px;font-size:11px}
      }
      @media(prefers-reduced-motion:reduce){
        #${NOTICE_ID},#${NOTICE_ID} .mrn-icon{animation:none}
      }
    `;
    document.head.appendChild(style);
  }

  function createNotice() {
    if (notice) return notice;
    notice = document.createElement("section");
    notice.id = NOTICE_ID;
    notice.setAttribute("role", "alert");
    notice.setAttribute("aria-live", "assertive");
    notice.innerHTML = `
      <div class="mrn-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M12 3 2.8 19a1.4 1.4 0 0 0 1.2 2h16a1.4 1.4 0 0 0 1.2-2L12 3Z"/><path d="M12 9v5"/><path d="M12 17.5h.01"/></svg>
      </div>
      <div class="mrn-copy">
        <h2 class="mrn-title">تنبيه من إدارة MEDICA</h2>
        <p class="mrn-text">الاشتراك الحالي مخصص لطبيب واحد فقط، لذا يرجى إعادة بيانات الحساب إلى الطبيب الأصلي المسجل عند الاشتراك، وعدم استخدامه بالتناوب لأكثر من طبيب. لإضافة طبيب آخر، يرجى التواصل مع إدارة MEDICA. شكراً لتفهمكم.</p>
      </div>
      <button class="mrn-close" type="button">إغلاق</button>
    `;
    notice.querySelector(".mrn-close").addEventListener("click", () => {
      notice.hidden = true;
      if (repeatTimer) clearTimeout(repeatTimer);
      repeatTimer = setTimeout(() => {
        repeatTimer = null;
        const current = readAccount();
        if (current && current.id === activeUserKey && !isResolved(current.id)) {
          const name = getCurrentDoctorName(current);
          if (!isRamazani(name)) notice.hidden = false;
          else markResolved(current.id);
        }
      }, 120000);
    });
    document.body.appendChild(notice);
    return notice;
  }

  function getCurrentDoctorName(account) {
    if (savedNameOverride !== null) return savedNameOverride;
    if (account.doctorName) return account.doctorName;
    const field = document.getElementById("doctorNameInput");
    return field ? field.value.trim() : "";
  }

  function watchSavedClinicName() {
    const stack = document.getElementById("toastStack");
    if (!stack || stack.dataset.ramazaniWatch === "1") return;
    stack.dataset.ramazaniWatch = "1";
    new MutationObserver(records => {
      const addedText = records.flatMap(record => Array.from(record.addedNodes || []))
        .map(node => node.textContent || "").join(" ");
      if (!addedText.includes("تم حفظ هوية وبيانات العيادة")) return;
      const field = document.getElementById("doctorNameInput");
      if (!field) return;
      savedNameOverride = field.value.trim();
      if (isRamazani(savedNameOverride) && activeUserKey) markResolved(activeUserKey);
    }).observe(stack, { childList: true, subtree: true, characterData: true });
  }

  function isRamazani(name) {
    return normalize(name).includes("رمضاني");
  }

  function isResolved(userId) {
    try { return localStorage.getItem(RESOLVED_PREFIX + userId) === "1"; }
    catch (_) { return false; }
  }

  function markResolved(userId) {
    try { localStorage.setItem(RESOLVED_PREFIX + userId, "1"); } catch (_) {}
    if (repeatTimer) clearTimeout(repeatTimer);
    repeatTimer = null;
    if (notice) notice.hidden = true;
  }

  function tick() {
    const account = readAccount();
    if (!account || account.email !== TARGET_EMAIL) {
      if (notice) notice.hidden = true;
      return;
    }

    const staffApp = document.getElementById("staffApp");
    if (!staffApp || staffApp.classList.contains("hidden")) return;

    const secretaryMarker = staffApp.querySelector(".secretary-only");
    const isSecretary = account.role === "secretary" ||
      (secretaryMarker && getComputedStyle(secretaryMarker).display !== "none");
    if (!isSecretary) return;

    activeUserKey = account.id;
    if (account.doctorName !== lastCachedDoctorName) {
      lastCachedDoctorName = account.doctorName;
      savedNameOverride = null;
    }
    watchSavedClinicName();
    const name = getCurrentDoctorName(account);
    if (isRamazani(name)) {
      markResolved(account.id);
      return;
    }
    if (isResolved(account.id)) {
      if (notice) notice.hidden = true;
      return;
    }

    addStyles();
    createNotice();
    if (!repeatTimer) notice.hidden = false;
  }

  function start() {
    tick();
    setInterval(tick, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();