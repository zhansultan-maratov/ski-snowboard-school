// ============================================================================
// SKI & SNOWBOARD SCHOOL — COMPLETE APPLICATION & INTERACTIVE STATE ENGINE
// - Browser Back/Forward History API (pushState + popstate + #hash)
// - Zero-disappearing-text Reveal Engine (fixes Screenshot 4)
// - Semantic routing for every button, breadcrumb, step & FAQ CTA
// - Dual Gmail Delivery (to School Owner Gmail & Buyer Email)
// ============================================================================

const VALID_ROUTES = [
  "home",
  "lessons",
  "ski-details",
  "snow-details",
  "find-lesson",
  "recommendation",
  "school",
  "faq",
  "book",
  "contact",
  "search",
  "account"
];

const APP_STATE = {
  lang: "eu",
  pendingLang: "eu",
  route: "home",
  lessonsFilter: "all",

  quiz: {
    discipline: "ski",
    levelIdx: 0,
    format: "private"
  },

  faqCat: "all",
  faqOpenIds: { q1: true, q2: true, q3: true, q4: true, q5: true, q6: true, q7: true },

  book: {
    discipline: "ski",
    levelIdx: 0,
    formatIdx: 0,
    partIdx: 0,
    dateDay: null,
    calYear: 2027,
    calMonth: 0,
    tempCalDay: 12,
    openDropdown: null,
    name: "",
    email: "",
    phone: "",
    notes: "",
    consent: false,
    errors: {},
    sending: false,
    submitted: false,
    emailResult: null
  },

  contact: {
    name: "",
    email: "",
    topicIdx: -1,
    openTopic: false,
    question: "",
    consent: false,
    errors: {},
    sending: false,
    sent: false,
    emailResult: null
  },

  searchQuery: "ski",

  account: {
    email: "",
    error: false,
    inboxSent: false,
    emailResult: null
  },

  cookies: {
    analytics: false,
    personalisation: false
  },

  gmail: {
    ownerEmail: localStorage.getItem("ski_gmail_owner") || "",
    appPassword: "",
    hasServerPassword: false
  }
};

function t() {
  return window.I18N[APP_STATE.lang] || window.I18N.eu;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBreadcrumbs(segments) {
  // segments: [{ label, route }, ..., { label }]
  return `
    <div class="breadcrumb">
      ${segments
        .map((seg, i) => {
          const isLast = i === segments.length - 1;
          if (!isLast && seg.route) {
            return `<button type="button" onclick="navigate('${seg.route}')">${escapeHtml(seg.label)}</button><span class="crumb-sep">/</span>`;
          }
          return `<span>${escapeHtml(seg.label)}</span>`;
        })
        .join("")}
    </div>
  `;
}

/* ============================================================================
   VIEWPORT SCALING (1920px PIXEL-EXACT CANVAS)
   ============================================================================ */
// Phones/tablets (< 820px) switch to a 600px mobile canvas with a single-column layout
const MOBILE_BREAKPOINT = 820;
const MOBILE_CANVAS = 560;
function isMobileLayout() {
  return (document.documentElement.clientWidth || window.innerWidth) < MOBILE_BREAKPOINT;
}
function swapHeavyImagesForMobile() {
  if (!document.body.classList.contains("is-mobile")) return;
  document.querySelectorAll('img[src="assets/hero-skier-pro.png"]').forEach((img) => {
    img.src = "assets/hero-skier-hd.jpg";
  });
}
function applyViewportZoom() {
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const mobile = vw < MOBILE_BREAKPOINT;
  document.body.classList.toggle("is-mobile", mobile);
  const canvas = mobile ? MOBILE_CANVAS : 1920;
  const z = vw > 0 ? vw / canvas : 1;
  document.documentElement.style.setProperty("--zoom", z.toString());
  document.documentElement.style.setProperty("--canvas-w", canvas + "px");
  document.body.style.zoom = z.toString();
  swapHeavyImagesForMobile();
}
if ("MutationObserver" in window) {
  new MutationObserver(() => swapHeavyImagesForMobile()).observe(document.documentElement, {
    childList: true,
    subtree: true
  });
}
window.addEventListener("resize", applyViewportZoom);

/* ============================================================================
   RELIABLE APPLE REVEAL ENGINE (NEVER HIDES TEXT ON IN-PLACE STATE CHANGES!)
   ============================================================================ */
let revealObserver = null;
function observeAppleReveals(forceImmediate = false) {
  const activeEls = document.querySelectorAll(".screen.active .apple-reveal");
  if (forceImmediate || !("IntersectionObserver" in window)) {
    activeEls.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  if (revealObserver) revealObserver.disconnect();
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
        }
      });
    },
    { threshold: 0.04, rootMargin: "120px 0px 120px 0px" }
  );

  const vh = window.innerHeight || document.documentElement.clientHeight || 1080;
  activeEls.forEach((el) => {
    const rect = el.getBoundingClientRect();
    // Anything already above or inside the viewport becomes visible right away!
    if (rect.top < vh * 1.15) {
      el.classList.add("is-visible");
    } else {
      revealObserver.observe(el);
    }
  });
}

/* ============================================================================
   AUTOMATIC PASSWORDLESS EMAIL DELIVERY (OWNER GMAIL + CC BUYER)
   No UI modals, no App Passwords — sends directly via FormSubmit AJAX!
   ============================================================================ */
const SCHOOL_OWNER_EMAIL = "ildar070809@gmail.com"; // owner's @gmail.com

async function dispatchGmailNotification(payload) {
  const buyer = (payload.customerEmail || "").trim();
  const primary = (SCHOOL_OWNER_EMAIL || buyer).trim();
  if (!primary || !primary.includes("@")) return { ok: false };

  const isRu = payload.lang === "ru";
  const body = {
    _subject: payload.subject || (isRu ? "Заявка — Ski & Snowboard School" : "Enquiry — Ski & Snowboard School"),
    _template: "box",
    _captcha: "false"
  };

  if (SCHOOL_OWNER_EMAIL && buyer && SCHOOL_OWNER_EMAIL.toLowerCase() !== buyer.toLowerCase()) {
    body._cc = buyer;
  }

  if (isRu) {
    body["Тип обращения"] = payload.kind || "Заявка на урок";
    body["Имя клиента"] = payload.name || "—";
    body["Email клиента"] = buyer || "—";
    if (payload.phone) body["Телефон"] = payload.phone;
    body["Программа"] = payload.summary || "—";
    if (payload.date && payload.date !== "—") body["Желаемая дата"] = payload.date;
    if (payload.details) body["Комментарий / Вопрос"] = payload.details;
  } else {
    body["Submission_Type"] = payload.kind || "Lesson Enquiry";
    body["Guest_Name"] = payload.name || "—";
    body["Guest_Email"] = buyer || "—";
    if (payload.phone) body["Phone"] = payload.phone;
    body["Programme"] = payload.summary || "—";
    if (payload.date && payload.date !== "—") body["Preferred_Date"] = payload.date;
    if (payload.details) body["Notes_or_Question"] = payload.details;
  }

  // Also log locally on server if running
  fetch("/api/send-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }).catch(() => {});

  try {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(primary)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body)
    });
    if (res.ok) {
      return { ok: true, primary, buyer };
    }
  } catch (_) {}

  return { ok: false, primary, buyer };
}

function renderEmailDeliveryStatusHtml() {
  return "";
}

/* ============================================================================
   LANGUAGE & REGION POPOVER
   ============================================================================ */
function toggleLangPopover(e) {
  if (e) e.stopPropagation();
  const pop = document.getElementById("lang-popover");
  const btn = document.getElementById("nav-lang-trigger");
  if (pop.classList.contains("open")) {
    closeLangPopover();
  } else {
    APP_STATE.pendingLang = APP_STATE.lang;
    syncLangPopoverUI();
    pop.classList.add("open");
    btn.classList.add("open");
  }
}

function closeLangPopover() {
  const pop = document.getElementById("lang-popover");
  const btn = document.getElementById("nav-lang-trigger");
  if (pop) pop.classList.remove("open");
  if (btn) btn.classList.remove("open");
}

function scrollToAndOpenLang() {
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => {
    APP_STATE.pendingLang = APP_STATE.lang;
    syncLangPopoverUI();
    document.getElementById("lang-popover").classList.add("open");
    document.getElementById("nav-lang-trigger").classList.add("open");
  }, 550);
}

function selectPendingLang(code) {
  APP_STATE.pendingLang = code;
  syncLangPopoverUI();
}

function syncLangPopoverUI() {
  const dict = window.I18N[APP_STATE.pendingLang] || t();
  document.getElementById("lp-opt-eu").classList.toggle("selected", APP_STATE.pendingLang === "eu");
  document.getElementById("lp-opt-ru").classList.toggle("selected", APP_STATE.pendingLang === "ru");
  document.getElementById("lp-title").textContent = dict.nav.langTitle;
  document.getElementById("lp-lang-lbl").textContent = dict.nav.langLabel;
  document.getElementById("lp-reg-lbl").textContent = dict.nav.regionLabel;
  document.getElementById("lp-reg-val").textContent = dict.nav.regionValue;
  document.getElementById("lp-apply-lbl").textContent = dict.nav.applyPrefs;
}

function applyLanguageChoice() {
  const next = APP_STATE.pendingLang;
  closeLangPopover();
  if (next === APP_STATE.lang) return;
  setLanguage(next);
}

function setLanguage(code) {
  document.body.classList.add("lang-switching");
  setTimeout(() => {
    APP_STATE.lang = code;
    APP_STATE.pendingLang = code;
    document.documentElement.lang = t().htmlLang;
    renderAll(true);
    observeAppleReveals(true);
    document.body.classList.remove("lang-switching");
  }, 160);
}

document.addEventListener("click", () => {
  closeLangPopover();
  if (APP_STATE.book.openDropdown) {
    APP_STATE.book.openDropdown = null;
    renderBookScreen(true);
  }
  if (APP_STATE.contact.openTopic) {
    APP_STATE.contact.openTopic = false;
    renderContactScreen(true);
  }
});

/* ============================================================================
   BROWSER HISTORY API ROUTER (BACK & FORWARD ARROWS SUPPORT!)
   ============================================================================ */
function navigate(route, opts = {}) {
  closeLangPopover();

  if (route === "faq-equip") {
    APP_STATE.faqCat = "equip";
    route = "faq";
  }
  if (!VALID_ROUTES.includes(route)) {
    route = "home";
  }

  if (opts.faqCat) APP_STATE.faqCat = opts.faqCat;
  if (opts.faqOpenId) {
    APP_STATE.faqOpenIds[opts.faqOpenId] = true;
  }
  if (opts.discipline) APP_STATE.book.discipline = opts.discipline;
  if (typeof opts.levelIdx === "number") APP_STATE.book.levelIdx = opts.levelIdx;
  if (typeof opts.formatIdx === "number") APP_STATE.book.formatIdx = opts.formatIdx;
  if (typeof opts.contactTopicIdx === "number") APP_STATE.contact.topicIdx = opts.contactTopicIdx;

  if (route === "book" && !opts.fromPopState && !opts.keepSubmitted) {
    APP_STATE.book.submitted = false;
    APP_STATE.book.errors = {};
  }
  if (route === "contact" && !opts.fromPopState && !opts.keepSent) {
    APP_STATE.contact.sent = false;
    APP_STATE.contact.errors = {};
  }
  if (route === "account" && !opts.fromPopState && !opts.keepInbox) {
    APP_STATE.account.inboxSent = false;
    APP_STATE.account.error = false;
  }

  const prevRoute = APP_STATE.route;
  APP_STATE.route = route;
  document.body.classList.toggle("on-home", route === "home");

  // Push browser history state so Back / Forward arrows work naturally!
  if (!opts.fromPopState && !opts.replaceHistory) {
    const hashUrl = route === "home" ? "#home" : `#${route}`;
    if (prevRoute !== route || window.location.hash !== hashUrl) {
      window.history.pushState(
        {
          route,
          lessonsFilter: APP_STATE.lessonsFilter,
          faqCat: APP_STATE.faqCat
        },
        "",
        hashUrl
      );
    }
  } else if (opts.replaceHistory) {
    const hashUrl = route === "home" ? "#home" : `#${route}`;
    window.history.replaceState(
      {
        route,
        lessonsFilter: APP_STATE.lessonsFilter,
        faqCat: APP_STATE.faqCat
      },
      "",
      hashUrl
    );
  }

  // Update active nav highlights
  document.getElementById("nav-link-lessons").classList.toggle(
    "active",
    ["lessons", "ski-details", "snow-details", "find-lesson", "recommendation"].includes(route)
  );
  document.getElementById("nav-link-school").classList.toggle("active", route === "school");
  document.getElementById("nav-link-faq").classList.toggle("active", route === "faq");
  document.getElementById("nav-search-btn").classList.toggle("active", route === "search");
  document.getElementById("nav-account-btn").classList.toggle("active", route === "account");

  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  const target = document.getElementById(`screen-${route}`);
  if (target) {
    target.classList.add("active");
  }

  renderActiveRoute(false);
  if (!opts.skipScroll) {
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  requestAnimationFrame(() => {
    applyViewportZoom();
    observeAppleReveals(false);
    if (window.initLiquidChrome) window.initLiquidChrome();
    if (route === "search" && opts.focusSearch) {
      const inp = document.getElementById("search-query-input");
      if (inp) inp.focus();
    }
  });
}

window.addEventListener("popstate", (e) => {
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
  let targetRoute = "home";
  if (e.state && e.state.route && VALID_ROUTES.includes(e.state.route)) {
    targetRoute = e.state.route;
    if (e.state.lessonsFilter) APP_STATE.lessonsFilter = e.state.lessonsFilter;
    if (e.state.faqCat) APP_STATE.faqCat = e.state.faqCat;
  } else {
    const h = (window.location.hash || "").replace(/^#/, "");
    if (VALID_ROUTES.includes(h)) targetRoute = h;
  }
  navigate(targetRoute, { fromPopState: true });
});

/* ============================================================================
   RENDERERS FOR NAVBAR, HOME & ALL SUBPAGES
   ============================================================================ */
function renderNavbarAndHome() {
  const d = t();

  document.getElementById("nav-brand-1").textContent = d.nav.brand1;
  document.getElementById("nav-brand-2").textContent = d.nav.brand2;
  document.getElementById("nav-link-lessons").textContent = d.nav.lessons;
  document.getElementById("nav-link-school").textContent = d.nav.school;
  document.getElementById("nav-link-faq").textContent = d.nav.faq;
  document.getElementById("nav-book-lbl").textContent = d.nav.book;
  document.getElementById("nav-lang-trigger").textContent = d.langCode;

  document.getElementById("halo-top-echo").textContent = d.home.haloTop;
  document.getElementById("halo-top-main").textContent = d.home.haloTop;
  document.getElementById("halo-bot-echo").textContent = d.home.haloBottom;
  document.getElementById("halo-bot-main").textContent = d.home.haloBottom;

  document.getElementById("home-hero-left").textContent = d.home.heroLeft;
  document.getElementById("home-hero-btn").textContent = d.home.heroBtn;
  document.getElementById("home-hero-right").textContent = d.home.heroRight;

  const mq = document.getElementById("home-marquee-track");
  mq.innerHTML = Array(4)
    .fill(`<span class="marquee-item">${escapeHtml(d.home.marquee)}</span>`)
    .join("");

  // Section 01 + Two Ways to Fall Arch Offers
  document.getElementById("home-s1-eyebrow").textContent = d.home.s1Eyebrow;
  document.getElementById("home-s1-title").textContent = d.home.s1Title;
  document.getElementById("home-s1-p1").textContent = d.home.s1P1;
  document.getElementById("home-s1-p2").textContent = d.home.s1P2;
  document.getElementById("home-s1-sub-eyebrow").textContent = d.home.s1SubEyebrow;
  document.getElementById("home-s1-sub-title").textContent = d.home.s1SubTitle;
  document.getElementById("home-s1-btn").textContent = d.home.s1Btn;

  document.getElementById("arch1-badge").textContent = d.home.arch1Badge;
  document.getElementById("arch1-title").textContent = d.home.arch1Title;
  document.getElementById("arch1-meta").textContent = d.home.arch1Meta;
  document.getElementById("arch1-desc").textContent = d.home.arch1Desc;
  document.getElementById("arch1-btn").textContent = d.home.arch1Btn;

  document.getElementById("arch2-badge").textContent = d.home.arch2Badge;
  document.getElementById("arch2-title").textContent = d.home.arch2Title;
  document.getElementById("arch2-meta").textContent = d.home.arch2Meta;
  document.getElementById("arch2-desc").textContent = d.home.arch2Desc;
  document.getElementById("arch2-btn").textContent = d.home.arch2Btn;

  // Section 02
  document.getElementById("home-s2-eyebrow").textContent = d.home.s2Eyebrow;
  document.getElementById("home-s2-title").textContent = d.home.s2Title;
  document.getElementById("home-s2-lead").textContent = d.home.s2Lead;
  document.getElementById("home-s2-c1-t").textContent = d.home.s2Col1Title;
  document.getElementById("home-s2-c1-p").textContent = d.home.s2Col1Text;
  document.getElementById("home-s2-c2-t").textContent = d.home.s2Col2Title;
  document.getElementById("home-s2-c2-p").textContent = d.home.s2Col2Text;
  document.getElementById("home-s2-c3-t").textContent = d.home.s2Col3Title;
  document.getElementById("home-s2-c3-p").textContent = d.home.s2Col3Text;

  // Section 03
  document.getElementById("home-s3-eyebrow").textContent = d.home.s3Eyebrow;
  document.getElementById("home-s3-title").textContent = d.home.s3Title;
  document.getElementById("home-s3-st1-t").textContent = d.home.s3Step1Title;
  document.getElementById("home-s3-st1-p").textContent = d.home.s3Step1Text;
  document.getElementById("home-s3-st1-l").textContent = d.home.s3Step1Link;
  document.getElementById("home-s3-st2-t").textContent = d.home.s3Step2Title;
  document.getElementById("home-s3-st2-p").textContent = d.home.s3Step2Text;
  document.getElementById("home-s3-st2-l").textContent = d.home.s3Step2Link;
  document.getElementById("home-s3-st3-t").textContent = d.home.s3Step3Title;
  document.getElementById("home-s3-st3-p").textContent = d.home.s3Step3Text;
  document.getElementById("home-s3-st3-l").textContent = d.home.s3Step3Link;

  // Section 04
  document.getElementById("home-s4-eyebrow").textContent = d.home.s4Eyebrow;
  document.getElementById("home-s4-title").textContent = d.home.s4Title;
  document.getElementById("home-s4-text").textContent = d.home.s4Text;
  document.getElementById("home-s4-m1-t").textContent = d.home.s4Mini1Title;
  document.getElementById("home-s4-m1-p").textContent = d.home.s4Mini1Text;
  document.getElementById("home-s4-m2-t").textContent = d.home.s4Mini2Title;
  document.getElementById("home-s4-btn").textContent = d.home.s4Btn;

  // Section 05 (FAQ Preview -> navigates to FAQ with exact category!)
  document.getElementById("home-s5-eyebrow").textContent = d.home.s5Eyebrow;
  document.getElementById("home-s5-title").textContent = d.home.s5Title;
  document.getElementById("home-s5-lead").textContent = d.home.s5Lead;
  document.getElementById("home-s5-btn").textContent = d.home.s5Btn;

  const homeQaItems = d.faq.items.slice(0, 4);
  document.getElementById("home-qa-list").innerHTML = homeQaItems
    .map(
      (it) => `
      <div class="home-qa-row clickable" onclick="navigate('faq', { faqCat: '${it.cat}', faqOpenId: '${it.id}' })">
        <div class="home-qa-q">
          <span>${escapeHtml(it.q)}</span>
          <span style="color:var(--lime); font-size:20px;">&rarr;</span>
        </div>
        <div class="home-qa-a">${escapeHtml(it.a)}</div>
      </div>`
    )
    .join("");

  // Section 06 + Home Footer
  document.getElementById("home-s6-title").textContent = d.home.s6Title;
  document.getElementById("home-s6-lead").textContent = d.home.s6Lead;
  document.getElementById("home-s6-book").textContent = d.home.s6BtnBook;
  document.getElementById("home-s6-ask").textContent = d.home.s6BtnAsk;
  document.getElementById("home-s6-explore").textContent = d.home.s6BtnExplore;

  document.getElementById("hf-brand").textContent = d.footer.brandFull;
  document.getElementById("hf-region").textContent = d.footerRegion;
  document.getElementById("hf-c1-t").textContent = d.footer.col1Title;
  document.getElementById("hf-ski").textContent = d.footer.skiLessons;
  document.getElementById("hf-snow").textContent = d.footer.snowLessons;
  document.getElementById("hf-first").textContent = d.footer.firstLesson;
  document.getElementById("hf-c2-t").textContent = d.footer.col2Title;
  document.getElementById("hf-approach").textContent = d.footer.ourApproach;
  document.getElementById("hf-coaching").textContent = d.footer.coaching;
  document.getElementById("hf-qa").textContent = d.footer.qa;
  document.getElementById("hf-c3-t").textContent = d.footer.col3Title;
  document.getElementById("hf-book").textContent = d.footer.bookLesson;
  document.getElementById("hf-ask").textContent = d.footer.askQuestion;
  document.getElementById("hf-choose").textContent = d.footer.chooseLesson;
  document.getElementById("hf-c4-t").textContent = d.footer.col4Title;
  document.getElementById("hf-offer").textContent = d.footer.publicOffer;
  document.getElementById("hf-privacy").textContent = d.footer.privacyPolicy;
  document.getElementById("hf-consent").textContent = d.footer.personalData;
  document.getElementById("hf-cancel").textContent = d.footer.cancellation;
  document.getElementById("hf-copy").textContent = d.footer.copyright;
  document.getElementById("hf-made").textContent = d.footer.madeFor;
  document.getElementById("hf-cookie").textContent = d.footer.cookieSettings;

  const subFooterHtml = `
    <div class="sub-footer-inner">
      <div class="sub-footer-top">
        <div class="sub-footer-brand clickable" onclick="navigate('home')">
          ${escapeHtml(d.footer.brandLine1)}<br>${escapeHtml(d.footer.brandLine2)}
        </div>
        <div class="sub-footer-nav">
          <button onclick="navigate('lessons')">${escapeHtml(d.nav.lessons)}</button>
          <button onclick="navigate('school')">${escapeHtml(d.nav.school)}</button>
          <button onclick="navigate('faq')">${escapeHtml(d.nav.faq)}</button>
          <button onclick="navigate('book')">${escapeHtml(d.nav.book)}</button>
        </div>
      </div>
      <div class="sub-footer-legal">
        <button onclick="openLegalModal('offer')">${escapeHtml(d.footer.publicOffer)}</button>
        <button onclick="openLegalModal('privacy')">${escapeHtml(d.footer.privacyPolicy)}</button>
        <button onclick="openLegalModal('consent')">${escapeHtml(d.footer.personalData)}</button>
      </div>
      <div class="sub-footer-copy">
        <span>${escapeHtml(d.footer.copyright)}</span>
        <button class="footer-cookie-btn" onclick="openCookieModal()">${escapeHtml(d.footer.cookieSettings)}</button>
      </div>
    </div>
  `;
  document.querySelectorAll("[data-subfooter]").forEach((el) => {
    el.innerHTML = subFooterHtml;
  });
}

/* ============================================================================
   2. LESSONS CATALOGUE
   ============================================================================ */
function setLessonsFilter(f) {
  APP_STATE.lessonsFilter = f;
  renderLessonsScreen(true);
}

function renderLessonsScreen(inPlace = false) {
  const N = t().nav;
  const L = t().lessons;
  const f = APP_STATE.lessonsFilter;
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal";
  const metaText = f === "ski" ? L.metaSki : f === "snow" ? L.metaSnow : L.metaAll;

  let cardsAreaHtml = "";
  if (f === "all") {
    cardsAreaHtml = `
      <div class="lessons-grid-all">
        <div>
          <div class="lesson-card-photo" onclick="navigate('ski-details')">
            <img src="assets/hero-skier-pro.png" alt="Ski lessons" />
          </div>
          <div class="eyebrow-lime">${escapeHtml(L.skiEyebrow)}</div>
          <h2 class="lesson-card-title" onclick="navigate('ski-details')">${escapeHtml(L.skiTitle)}</h2>
          <p class="lesson-card-desc pre-line">${escapeHtml(L.skiDesc)}</p>
          <div class="lesson-card-meta">${escapeHtml(L.skiMeta)}</div>
          <div>
            <button class="btn-chrome lesson-enquire-btn" onclick="navigate('ski-details')">
              <span>${escapeHtml(L.skiBtn)}</span>
              <span class="arrow-ne">&#8599;</span>
            </button>
          </div>
          <button class="lesson-quick-book-link" onclick="navigate('book', { discipline: 'ski' })">${escapeHtml(L.skiQuickBook)}</button>
        </div>

        <div>
          <div class="lesson-card-photo" onclick="navigate('snow-details')">
            <img src="assets/snowboard-sun.jpg" alt="Snowboard lessons" />
          </div>
          <div class="eyebrow-lime">${escapeHtml(L.snowEyebrow)}</div>
          <h2 class="lesson-card-title" onclick="navigate('snow-details')">${escapeHtml(L.snowTitle)}</h2>
          <p class="lesson-card-desc pre-line">${escapeHtml(L.snowDesc)}</p>
          <div class="lesson-card-meta">${escapeHtml(L.snowMeta)}</div>
          <div>
            <button class="btn-chrome lesson-enquire-btn" onclick="navigate('snow-details')">
              <span>${escapeHtml(L.snowBtn)}</span>
              <span class="arrow-ne">&#8599;</span>
            </button>
          </div>
          <button class="lesson-quick-book-link" onclick="navigate('book', { discipline: 'snow' })">${escapeHtml(L.snowQuickBook)}</button>
        </div>
      </div>
    `;
  } else if (f === "ski") {
    cardsAreaHtml = `
      <div class="lessons-single-feature">
        <div class="lessons-single-photo" onclick="navigate('ski-details')">
          <img src="assets/hero-skier-pro.png" alt="Ski lessons" />
        </div>
        <div>
          <div class="eyebrow-lime">${escapeHtml(L.skiEyebrow)}</div>
          <h2 class="lesson-card-title" style="font-size:66px; margin-bottom:26px;" onclick="navigate('ski-details')">${escapeHtml(L.skiTitle)}</h2>
          <p class="lesson-card-desc pre-line" style="margin-bottom:34px;">${escapeHtml(L.skiDesc)}</p>
          <div class="lesson-card-meta" style="margin-bottom:36px;">${escapeHtml(L.skiMeta)}</div>
          <div>
            <button class="btn-chrome lesson-enquire-btn" onclick="navigate('ski-details')">
              <span>${escapeHtml(L.skiBtn)}</span>
              <span class="arrow-ne">&#8599;</span>
            </button>
          </div>
          <button class="lesson-quick-book-link" onclick="navigate('book', { discipline: 'ski' })">${escapeHtml(L.skiQuickBook)}</button>
        </div>
      </div>
    `;
  } else {
    cardsAreaHtml = `
      <div class="lessons-single-feature">
        <div class="lessons-single-photo" onclick="navigate('snow-details')">
          <img src="assets/snowboard-sun.jpg" alt="Snowboard lessons" />
        </div>
        <div>
          <div class="eyebrow-lime">${escapeHtml(L.snowEyebrow)}</div>
          <h2 class="lesson-card-title" style="font-size:66px; margin-bottom:26px;" onclick="navigate('snow-details')">${escapeHtml(L.snowTitle)}</h2>
          <p class="lesson-card-desc pre-line" style="margin-bottom:34px;">${escapeHtml(L.snowDesc)}</p>
          <div class="lesson-card-meta" style="margin-bottom:36px;">${escapeHtml(L.snowMeta)}</div>
          <div>
            <button class="btn-chrome lesson-enquire-btn" onclick="navigate('snow-details')">
              <span>${escapeHtml(L.snowBtn)}</span>
              <span class="arrow-ne">&#8599;</span>
            </button>
          </div>
          <button class="lesson-quick-book-link" onclick="navigate('book', { discipline: 'snow' })">${escapeHtml(L.snowQuickBook)}</button>
        </div>
      </div>
    `;
  }

  document.getElementById("lessons-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: L.crumbSelf }])}
    <div class="sub-hero-split ${rev}">
      <h1 class="sub-hero-title pre-line">${escapeHtml(L.title)}</h1>
      <p class="sub-hero-lead pre-line">${escapeHtml(L.lead)}</p>
    </div>

    <div class="lessons-filter-bar ${rev}">
      <div class="filter-pills">
        <button class="filter-pill ${f === "all" ? "active" : ""}" onclick="setLessonsFilter('all')">${escapeHtml(L.filterAll)}</button>
        <button class="filter-pill ${f === "ski" ? "active" : ""}" onclick="setLessonsFilter('ski')">${escapeHtml(L.filterSki)}</button>
        <button class="filter-pill ${f === "snow" ? "active" : ""}" onclick="setLessonsFilter('snow')">${escapeHtml(L.filterSnow)}</button>
      </div>
      <div class="filter-meta-label">${escapeHtml(metaText)}</div>
    </div>

    ${cardsAreaHtml}

    <div class="lessons-lime-band" style="margin-left:-156px;">
      <div class="${rev}">
        <div class="eyebrow-dark">${escapeHtml(L.limeEyebrow)}</div>
        <div class="lessons-lime-grid">
          <h2 class="lessons-lime-title pre-line">${escapeHtml(L.limeTitle)}</h2>
          <div>
            <div class="sec02-col-title">${escapeHtml(L.limeCol1Title)}</div>
            <p class="sec02-col-text pre-line">${escapeHtml(L.limeCol1Text)}</p>
          </div>
          <div>
            <div class="sec02-col-title">${escapeHtml(L.limeCol2Title)}</div>
            <p class="sec02-col-text pre-line">${escapeHtml(L.limeCol2Text)}</p>
          </div>
        </div>
        <div class="lessons-lime-note">${escapeHtml(L.limeNote)}</div>
      </div>
    </div>

    <div class="lessons-help-strip ${rev}" style="margin-left:-156px;">
      <h3 class="lessons-help-title">${escapeHtml(L.bottomTitle)}</h3>
      <button class="btn-chrome" onclick="navigate('find-lesson')">
        <span>${escapeHtml(L.bottomBtn)}</span>
        <span class="arrow-ne">&#8599;</span>
      </button>
    </div>
  `;
  if (inPlace) observeAppleReveals(true);
}

/* ============================================================================
   3 & 4. SKI & SNOWBOARD DETAILS
   ============================================================================ */
function renderDisciplineDetail(type, inPlace = false) {
  const N = t().nav;
  const L = t().lessons;
  const isSki = type === "ski";
  const D = isSki ? t().skiDetails : t().snowDetails;
  const mountId = isSki ? "ski-details-mount" : "snow-details-mount";
  const imgSrc = isSki ? "assets/hero-skier-pro.png" : "assets/snowboard-sun.jpg";
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal";

  document.getElementById(mountId).innerHTML = `
    ${buildBreadcrumbs([
      { label: N.home, route: "home" },
      { label: L.crumbSelf, route: "lessons" },
      { label: D.crumbSelf }
    ])}

    <div class="detail-hero-grid ${rev}">
      <div>
        <h1 class="sub-hero-title pre-line" style="margin-bottom:32px;">${escapeHtml(D.title)}</h1>
        <p class="sub-hero-lead pre-line" style="margin-bottom:38px;">${escapeHtml(D.lead)}</p>
        <div class="eyebrow-lime" style="margin-bottom:28px;">${escapeHtml(D.eyebrow)}</div>
        <button class="btn-chrome detail-book-btn" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}' })">
          <span>${escapeHtml(D.bookBtn)}</span>
          <span class="arrow-ne">&#8599;</span>
        </button>
      </div>
      <div class="detail-hero-photo">
        <img src="${imgSrc}" alt="${escapeHtml(D.title)}" />
      </div>
    </div>

    <div class="${rev}">
      <div class="eyebrow-lime">${escapeHtml(D.levelsEyebrow)}</div>
      <h2 class="detail-section-title">${escapeHtml(D.levelsTitle)}</h2>
      <div class="level-cards-grid">
        <div class="dark-surface-card clickable" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}', levelIdx: 0 })">
          <div class="step-num">01</div>
          <div class="step-title">${escapeHtml(D.lvl1Title)}</div>
          <p class="step-text pre-line">${escapeHtml(D.lvl1Text)}</p>
        </div>
        <div class="dark-surface-card clickable" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}', levelIdx: 1 })">
          <div class="step-num">02</div>
          <div class="step-title">${escapeHtml(D.lvl2Title)}</div>
          <p class="step-text pre-line">${escapeHtml(D.lvl2Text)}</p>
        </div>
        <div class="dark-surface-card clickable" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}', levelIdx: 2 })">
          <div class="step-num">03</div>
          <div class="step-title">${escapeHtml(D.lvl3Title)}</div>
          <p class="step-text pre-line">${escapeHtml(D.lvl3Text)}</p>
        </div>
      </div>
    </div>

    <div class="detail-work-grid ${rev}">
      <div>
        <div class="eyebrow-lime">${escapeHtml(D.workEyebrow)}</div>
        <h2 class="detail-section-title pre-line" style="margin-bottom:0;">${escapeHtml(D.workTitle)}</h2>
      </div>
      <div class="detail-work-list">
        <div class="detail-work-item"><span class="num">01</span><span>${escapeHtml(D.work1)}</span></div>
        <div class="detail-work-item"><span class="num">02</span><span>${escapeHtml(D.work2)}</span></div>
        <div class="detail-work-item"><span class="num">03</span><span>${escapeHtml(D.work3)}</span></div>
      </div>
    </div>

    <div class="detail-bottom-cards ${rev}">
      <div class="dark-surface-card">
        <div class="eyebrow-lime" style="margin-bottom:16px;">${escapeHtml(D.formatEyebrow)}</div>
        <div class="detail-format-cols">
          <div class="clickable" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}', formatIdx: 0 })">
            <div class="step-title" style="font-size:34px;">${escapeHtml(D.privateTitle)}</div>
            <p class="step-text pre-line">${escapeHtml(D.privateText)}</p>
          </div>
          <div class="clickable" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}', formatIdx: 1 })">
            <div class="step-title" style="font-size:34px;">${escapeHtml(D.friendsTitle)}</div>
            <p class="step-text pre-line">${escapeHtml(D.friendsText)}</p>
          </div>
        </div>
      </div>

      <div class="dark-surface-card">
        <div class="eyebrow-lime" style="margin-bottom:18px;">${escapeHtml(D.nextEyebrow)}</div>
        <div class="step-title">${escapeHtml(D.nextTitle)}</div>
        <p class="step-text pre-line" style="margin-bottom:28px;">${escapeHtml(D.nextText)}</p>
        <button class="btn-chrome" style="width:100%;" onclick="navigate('book', { discipline: '${isSki ? "ski" : "snow"}' })">
          <span>${escapeHtml(D.bookBtn)}</span>
          <span class="arrow-ne">&#8599;</span>
        </button>
      </div>
    </div>
  `;
}

/* ============================================================================
   5 & 6. FIND A LESSON QUIZ & RECOMMENDATION (Fixes Screenshot 4!)
   ============================================================================ */
function setQuizChoice(key, val) {
  APP_STATE.quiz[key] = val;
  renderQuizScreen(true); // inPlace=true -> keeps FIND YOUR FIRST TURNS 100% visible!
}

function renderQuizScreen(inPlace = false) {
  const N = t().nav;
  const L = t().lessons;
  const Q = t().quiz;
  const qz = APP_STATE.quiz;
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal is-visible";

  document.getElementById("quiz-mount").innerHTML = `
    ${buildBreadcrumbs([
      { label: N.home, route: "home" },
      { label: L.crumbSelf, route: "lessons" },
      { label: Q.crumbSelf }
    ])}
    <div class="sub-hero-split ${rev}">
      <h1 class="sub-hero-title pre-line">${escapeHtml(Q.title)}</h1>
      <p class="sub-hero-lead pre-line">${escapeHtml(Q.lead)}</p>
    </div>

    <div class="quiz-progress-head">
      <div class="eyebrow-lime" style="margin-bottom:0;">${escapeHtml(Q.prefsLabel)}</div>
      <div style="font-size:18px; font-weight:700; letter-spacing:0.04em;">${escapeHtml(Q.answeredOf.replace("{n}", 3))}</div>
    </div>
    <div class="quiz-progress-track">
      <div class="quiz-progress-fill" style="width:100%;"></div>
    </div>

    <div class="quiz-row-card">
      <div class="step-num" style="margin-bottom:0;">01</div>
      <div class="quiz-q-title">${escapeHtml(Q.q1)}</div>
      <div class="quiz-opts">
        <button type="button" class="quiz-opt-pill ${qz.discipline === "ski" ? "selected" : ""}" onclick="setQuizChoice('discipline','ski')">
          <span>${escapeHtml(Q.optSki)} ${qz.discipline === "ski" ? "&#10003;" : ""}</span>
        </button>
        <button type="button" class="quiz-opt-pill ${qz.discipline === "snow" ? "selected" : ""}" onclick="setQuizChoice('discipline','snow')">
          <span>${escapeHtml(Q.optSnow)} ${qz.discipline === "snow" ? "&#10003;" : ""}</span>
        </button>
      </div>
    </div>

    <div class="quiz-row-card">
      <div class="step-num" style="margin-bottom:0;">02</div>
      <div class="quiz-q-title">${escapeHtml(Q.q2)}</div>
      <div class="quiz-opts three-opts">
        <button type="button" class="quiz-opt-pill ${qz.levelIdx === 0 ? "selected" : ""}" onclick="setQuizChoice('levelIdx',0)">
          <span>${escapeHtml(Q.optFirst)} ${qz.levelIdx === 0 ? "&#10003;" : ""}</span>
        </button>
        <button type="button" class="quiz-opt-pill ${qz.levelIdx === 1 ? "selected" : ""}" onclick="setQuizChoice('levelIdx',1)">
          <span>${escapeHtml(Q.optBuild)} ${qz.levelIdx === 1 ? "&#10003;" : ""}</span>
        </button>
        <button type="button" class="quiz-opt-pill ${qz.levelIdx === 2 ? "selected" : ""}" onclick="setQuizChoice('levelIdx',2)">
          <span>${escapeHtml(Q.optImprove)} ${qz.levelIdx === 2 ? "&#10003;" : ""}</span>
        </button>
      </div>
    </div>

    <div class="quiz-row-card">
      <div class="step-num" style="margin-bottom:0;">03</div>
      <div class="quiz-q-title">${escapeHtml(Q.q3)}</div>
      <div class="quiz-opts">
        <button type="button" class="quiz-opt-pill ${qz.format === "private" ? "selected" : ""}" onclick="setQuizChoice('format','private')">
          <span>${escapeHtml(Q.optPrivate)} ${qz.format === "private" ? "&#10003;" : ""}</span>
        </button>
        <button type="button" class="quiz-opt-pill ${qz.format === "friends" ? "selected" : ""}" onclick="setQuizChoice('format','friends')">
          <span>${escapeHtml(Q.optFriends)} ${qz.format === "friends" ? "&#10003;" : ""}</span>
        </button>
      </div>
    </div>

    <div class="quiz-bottom-bar">
      <div style="font-size:23px; color:var(--text-muted); padding-top:14px;">${escapeHtml(Q.noteLeft)}</div>
      <div>
        <button type="button" class="btn-chrome" style="min-width:600px;" onclick="navigate('recommendation')">
          <span>${escapeHtml(Q.cta)}</span>
          <span class="arrow-ne">&#8599;</span>
        </button>
        <div style="font-size:19px; color:var(--text-muted); margin-top:16px;">${escapeHtml(Q.noteUnder)}</div>
      </div>
    </div>
  `;
}

function renderRecommendationScreen(inPlace = false) {
  const N = t().nav;
  const L = t().lessons;
  const Q = t().quiz;
  const qz = APP_STATE.quiz;
  const isSki = qz.discipline === "ski";
  const isPriv = qz.format === "private";
  const key = `${isSki ? "ski" : "snow"}_${isPriv ? "private" : "friends"}`;
  const recTitle = Q.recTitles[key];
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal is-visible";

  const discLabel = isSki ? Q.optSki : Q.optSnow;
  const lvlLabel = qz.levelIdx === 0 ? Q.optFirst : qz.levelIdx === 1 ? Q.optBuild : Q.optImprove;
  const fmtLabel = isPriv ? Q.optPrivate : Q.optFriends;

  const imgSrc = isSki ? "assets/hero-skier-pro.png" : "assets/snowboard-sun.jpg";
  const why1Title = isSki
    ? qz.levelIdx === 0 ? Q.why1SkiTitle : Q.why1SkiBuildTitle
    : qz.levelIdx === 0 ? Q.why1SnowTitle : Q.why1SnowBuildTitle;
  const why1Text = isPriv ? Q.why1PrivateText : Q.why1FriendsText;

  document.getElementById("rec-mount").innerHTML = `
    ${buildBreadcrumbs([
      { label: N.home, route: "home" },
      { label: L.crumbSelf, route: "lessons" },
      { label: Q.recCrumbSelf }
    ])}
    <div class="sub-hero-split ${rev}">
      <h1 class="sub-hero-title pre-line">${escapeHtml(Q.recTitle)}</h1>
      <p class="sub-hero-lead pre-line">${escapeHtml(Q.recLead)}</p>
    </div>

    <div class="rec-main-grid ${rev}">
      <div class="rec-photo clickable" onclick="navigate('${isSki ? "ski-details" : "snow-details"}')">
        <img src="${imgSrc}" alt="${escapeHtml(recTitle)}" />
      </div>
      <div class="dark-surface-card" style="padding:52px; display:flex; flex-direction:column; justify-content:center;">
        <div class="eyebrow-lime">${escapeHtml(Q.recEyebrow)}</div>
        <h2 style="font-size:60px; font-weight:800; letter-spacing:-0.03em; margin-bottom:18px;">${escapeHtml(recTitle)}</h2>
        <div style="font-size:25px; font-weight:700; color:var(--lime); margin-bottom:28px;">
          ${escapeHtml(discLabel)} / ${escapeHtml(lvlLabel)} / ${escapeHtml(fmtLabel)}
        </div>
        <p class="step-text pre-line" style="font-size:25px; margin-bottom:26px;">${escapeHtml(isSki ? Q.recBodySki : Q.recBodySnow)}</p>
        <p class="pre-line" style="font-size:24px; line-height:1.45; color:#DCE2E6;">${escapeHtml(isSki ? Q.recSubSki : Q.recSubSnow)}</p>
      </div>
    </div>

    <div class="rec-why-card ${rev}">
      <div>
        <div class="eyebrow-lime" style="margin-bottom:16px;">${escapeHtml(Q.whyEyebrow)}</div>
        <div class="step-title">${escapeHtml(why1Title)}</div>
        <p class="step-text pre-line">${escapeHtml(why1Text)}</p>
      </div>
      <div style="padding-top:38px;">
        <div class="step-title">${escapeHtml(Q.why2Title)}</div>
        <p class="step-text pre-line">${escapeHtml(Q.why2Text)}</p>
      </div>
      <div>
        <button class="btn-chrome" style="width:100%;" onclick="navigate('book', { discipline: '${qz.discipline}', levelIdx: ${qz.levelIdx}, formatIdx: ${isPriv ? 0 : 1} })">
          <span>${escapeHtml(Q.bookBtn)}</span>
          <span class="arrow-ne">&#8599;</span>
        </button>
        <div style="font-size:19px; color:var(--text-muted); margin-top:16px;">${escapeHtml(Q.availNote)}</div>
      </div>
    </div>

    <div class="rec-links-row">
      <button style="font-size:24px; font-weight:700;" onclick="navigate('find-lesson')">${escapeHtml(Q.startAgain)}</button>
      <button style="font-size:24px; color:#DCE2E6;" onclick="navigate('lessons')">${escapeHtml(Q.compare)} &nbsp;&#8599;</button>
    </div>
  `;
}

/* ============================================================================
   7. OUR SCHOOL
   ============================================================================ */
function renderSchoolScreen(inPlace = false) {
  const N = t().nav;
  const S = t().school;
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal";

  document.getElementById("school-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: S.crumbSelf }])}
    <div class="sub-hero-split ${rev}">
      <h1 class="sub-hero-title pre-line">${escapeHtml(S.title)}</h1>
      <div>
        <div style="font-size:32px; font-weight:700; margin-bottom:20px; color:#FFF;">${escapeHtml(S.leadTitle)}</div>
        <p class="sub-hero-lead pre-line">${escapeHtml(S.leadText)}</p>
      </div>
    </div>

    <div class="school-feature-grid ${rev}">
      <div class="school-photo">
        <img src="assets/coach-duo.jpg" alt="Our school coaching" />
      </div>
      <div>
        <div class="eyebrow-lime">${escapeHtml(S.paceEyebrow)}</div>
        <h2 style="font-size:74px; font-weight:800; line-height:1.0; letter-spacing:-0.035em; margin-bottom:30px;" class="pre-line">${escapeHtml(S.paceTitle)}</h2>
        <p class="sub-hero-lead pre-line" style="margin-bottom:24px;">${escapeHtml(S.paceP1)}</p>
        <p class="sub-hero-lead pre-line">${escapeHtml(S.paceP2)}</p>
      </div>
    </div>

    <div class="school-approach-grid ${rev}">
      <div>
        <div class="eyebrow-lime">${escapeHtml(S.appEyebrow)}</div>
        <h2 style="font-size:66px; font-weight:800; line-height:1.02; letter-spacing:-0.035em;" class="pre-line">${escapeHtml(S.appTitle)}</h2>
      </div>
      <div>
        <div class="step-num">01</div>
        <div class="step-title">${escapeHtml(S.c1Title)}</div>
        <p class="step-text pre-line">${escapeHtml(S.c1Text)}</p>
      </div>
      <div>
        <div class="step-num">02</div>
        <div class="step-title">${escapeHtml(S.c2Title)}</div>
        <p class="step-text pre-line">${escapeHtml(S.c2Text)}</p>
      </div>
      <div>
        <div class="step-num">03</div>
        <div class="step-title">${escapeHtml(S.c3Title)}</div>
        <p class="step-text pre-line">${escapeHtml(S.c3Text)}</p>
      </div>
    </div>

    <div class="school-lime-banner ${rev}">
      <div>
        <h3 style="font-size:46px; font-weight:900; letter-spacing:-0.025em; margin-bottom:14px;">${escapeHtml(S.bannerTitle)}</h3>
        <p style="font-size:24px; color:rgba(8,12,13,0.85);">${escapeHtml(S.bannerText)}</p>
      </div>
      <button class="btn-chrome" style="min-width:400px;" onclick="navigate('lessons')">
        <span>${escapeHtml(S.bannerBtn)}</span>
        <span class="arrow-ne">&#8599;</span>
      </button>
    </div>
  `;
}

/* ============================================================================
   8. FAQ WITH CATEGORY DESCRIPTIONS & MEANINGFUL CTA ROUTING
   ============================================================================ */
function setFaqCategory(cat) {
  APP_STATE.faqCat = cat;
  renderFaqScreen(true);
}

function toggleFaqItem(id) {
  APP_STATE.faqOpenIds[id] = !APP_STATE.faqOpenIds[id];
  renderFaqScreen(true);
}

function handleFaqCta(route, topicIdx, formatIdx) {
  const opts = {};
  if (typeof topicIdx === "number" && topicIdx >= 0) opts.contactTopicIdx = topicIdx;
  if (typeof formatIdx === "number" && formatIdx >= 0) opts.formatIdx = formatIdx;
  navigate(route, opts);
}

function renderFaqScreen(inPlace = false) {
  const N = t().nav;
  const F = t().faq;
  const cat = APP_STATE.faqCat;
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal is-visible";

  const visibleItems = F.items.filter((it) => {
    if (cat === "all") return !it.onlyCategory;
    return it.cat === cat;
  });

  const anyOpen = visibleItems.some((it) => APP_STATE.faqOpenIds[it.id]);
  const catDesc = (F.catDescs && F.catDescs[cat]) || F.catDescs.all;
  const countFooter =
    cat === "start"
      ? F.countStart
      : cat === "equip"
      ? F.countEquip
      : cat === "book"
      ? F.countBook
      : "";

  document.getElementById("faq-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: F.crumbSelf }])}
    <div class="sub-hero-split ${rev}">
      <h1 class="sub-hero-title pre-line">${escapeHtml(F.title)}</h1>
      <p class="sub-hero-lead pre-line">${escapeHtml(F.lead)}</p>
    </div>

    <div class="faq-layout ${rev}">
      <div>
        <button type="button" class="faq-cat-all-btn ${cat === "all" ? "active" : ""}" onclick="setFaqCategory('all')">${escapeHtml(F.catAll)}</button>
        <button type="button" class="faq-cat-link ${cat === "start" ? "active" : ""}" onclick="setFaqCategory('start')">${escapeHtml(F.catStart)}</button>
        <button type="button" class="faq-cat-link ${cat === "equip" ? "active" : ""}" onclick="setFaqCategory('equip')">${escapeHtml(F.catEquip)}</button>
        <button type="button" class="faq-cat-link ${cat === "book" ? "active" : ""}" onclick="setFaqCategory('book')">${escapeHtml(F.catBook)}</button>

        <div class="faq-sidebar-guide">
          <div class="eyebrow-lime" style="margin-bottom:18px;">${escapeHtml(F.guideEyebrow)}</div>
          <p class="step-text pre-line" style="font-size:24px; margin-bottom:26px;">${escapeHtml(F.guideText)}</p>
          <button type="button" style="font-size:22px; font-weight:700; color:#FFF;" onclick="navigate('contact')">
            ${escapeHtml(F.guideLink)} &nbsp;&#8599;
          </button>
        </div>
      </div>

      <div>
        <div class="faq-cat-overview">${escapeHtml(catDesc)}</div>

        <div class="faq-accordion-list">
          ${visibleItems
            .map((it) => {
              const isOpen = !!APP_STATE.faqOpenIds[it.id];
              const tIdx = typeof it.ctaTopicIdx === "number" ? it.ctaTopicIdx : -1;
              const fIdx = typeof it.ctaFormatIdx === "number" ? it.ctaFormatIdx : -1;
              return `
                <div class="faq-acc-item ${isOpen ? "open" : ""}">
                  <button type="button" class="faq-acc-trigger" onclick="toggleFaqItem('${it.id}')">
                    <span>${escapeHtml(it.q)}</span>
                    <span class="faq-acc-icon">+</span>
                  </button>
                  <div class="faq-acc-panel">
                    <p class="faq-acc-answer">${escapeHtml(it.a)}</p>
                    ${it.detail ? `<p class="faq-acc-detail">${escapeHtml(it.detail)}</p>` : ""}
                    ${
                      it.ctaRoute
                        ? `<button type="button" class="faq-acc-cta" onclick="handleFaqCta('${it.ctaRoute}', ${tIdx}, ${fIdx})">${escapeHtml(it.ctaLabel)}</button>`
                        : ""
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        ${
          !anyOpen
            ? `<div style="margin-top:42px; font-size:22px; color:var(--text-muted);">${escapeHtml(F.collapsedHint)}</div>`
            : ""
        }
        ${
          countFooter
            ? `<div style="margin-top:58px; font-size:18px; font-weight:700; letter-spacing:0.04em; color:#DCE2E6;">${escapeHtml(countFooter)}</div>`
            : ""
        }
      </div>
    </div>
  `;

  document.getElementById("faq-bottom-mount").innerHTML = `
    <div>
      <h2 style="font-size:66px; font-weight:800; letter-spacing:-0.035em; margin-bottom:14px;">${escapeHtml(F.bottomTitle)}</h2>
      <p style="font-size:25px; color:var(--text-muted);">${escapeHtml(F.bottomLead)}</p>
    </div>
    <button type="button" class="btn-chrome" style="min-width:402px;" onclick="navigate('contact')">
      <span>${escapeHtml(F.bottomBtn)}</span>
      <span class="arrow-ne">&#8599;</span>
    </button>
  `;
}

/* ============================================================================
   9. BOOK A LESSON + CALENDAR + GMAIL SUBMISSION
   ============================================================================ */
function formatBookDate(B) {
  const d = APP_STATE.book.dateDay;
  if (!d) return "";
  return `${d.day} ${B.monthsShort[d.month]} ${d.year}`;
}

function toggleBookDropdown(name, e) {
  if (e) e.stopPropagation();
  syncBookInputsFromDOM();
  APP_STATE.book.openDropdown = APP_STATE.book.openDropdown === name ? null : name;
  renderBookScreen(true);
}

function selectBookOption(field, idx, e) {
  if (e) e.stopPropagation();
  syncBookInputsFromDOM();
  APP_STATE.book.openDropdown = null;

  // Meaningful semantic navigation if helper options are selected!
  if (field === "levelIdx" && idx === 3) {
    navigate("find-lesson");
    return;
  }
  if (field === "formatIdx" && idx === 2) {
    navigate("find-lesson");
    return;
  }
  if (field === "partIdx" && idx === 6) {
    navigate("contact", { contactTopicIdx: 0 });
    return;
  }

  APP_STATE.book[field] = idx;
  renderBookScreen(true);
}

function setBookDiscipline(disc) {
  syncBookInputsFromDOM();
  APP_STATE.book.discipline = disc;
  renderBookScreen(true);
}

function shiftCalMonth(delta, e) {
  if (e) e.stopPropagation();
  let m = APP_STATE.book.calMonth + delta;
  let y = APP_STATE.book.calYear;
  if (m < 0) { m = 11; y--; }
  if (m > 11) { m = 0; y++; }
  APP_STATE.book.calMonth = m;
  APP_STATE.book.calYear = y;
  renderBookScreen(true);
}

function pickTempCalDay(day, e) {
  if (e) e.stopPropagation();
  APP_STATE.book.tempCalDay = day;
  APP_STATE.book.dateDay = {
    year: APP_STATE.book.calYear,
    month: APP_STATE.book.calMonth,
    day
  };
  renderBookScreen(true);
}

function applyCalendarDate(e) {
  if (e) e.stopPropagation();
  APP_STATE.book.dateDay = {
    year: APP_STATE.book.calYear,
    month: APP_STATE.book.calMonth,
    day: APP_STATE.book.tempCalDay || 12
  };
  APP_STATE.book.openDropdown = null;
  renderBookScreen(true);
}

function toggleBookConsent() {
  syncBookInputsFromDOM();
  APP_STATE.book.consent = !APP_STATE.book.consent;
  if (APP_STATE.book.consent) delete APP_STATE.book.errors.consent;
  renderBookScreen(true);
}

function syncBookInputsFromDOM() {
  const n = document.getElementById("book-inp-name");
  const em = document.getElementById("book-inp-email");
  const ph = document.getElementById("book-inp-phone");
  const no = document.getElementById("book-inp-notes");
  if (n) APP_STATE.book.name = n.value;
  if (em) APP_STATE.book.email = em.value;
  if (ph) APP_STATE.book.phone = ph.value;
  if (no) APP_STATE.book.notes = no.value;
}

async function submitBookingEnquiry() {
  syncBookInputsFromDOM();
  const bk = APP_STATE.book;
  const B = t().book;
  const errs = {};
  if (!bk.name.trim()) errs.name = true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bk.email.trim())) errs.email = true;
  if (!bk.consent) errs.consent = true;

  bk.errors = errs;
  if (Object.keys(errs).length > 0) {
    renderBookScreen(true);
    window.scrollTo({ top: 180, behavior: "smooth" });
    return;
  }

  bk.sending = true;
  renderBookScreen(true);

  const discLabel = bk.discipline === "ski" ? B.skiing : B.snowboarding;
  const levelLabel = B.levels[bk.levelIdx] || B.levels[0];
  const formatLabel = B.formats[bk.formatIdx] || B.formats[0];
  const partLabel = B.participants[bk.partIdx] || B.participants[0];
  const dateStr = formatBookDate(B) || B.doneDateAgreed;

  bk.emailResult = await dispatchGmailNotification({
    kind: "Lesson Enquiry",
    lang: APP_STATE.lang,
    subject: `Ski & Snowboard School — ${discLabel} (${bk.name.trim()})`,
    name: bk.name.trim(),
    customerEmail: bk.email.trim(),
    phone: bk.phone.trim(),
    summary: `${discLabel} · ${levelLabel} · ${formatLabel} · ${partLabel}`,
    date: dateStr,
    details: bk.notes.trim()
  });

  bk.sending = false;
  bk.submitted = true;
  renderBookScreen(true);
  observeAppleReveals(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function buildCalendarGridHtml(B) {
  const y = APP_STATE.book.calYear;
  const m = APP_STATE.book.calMonth;
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const sel = APP_STATE.book.dateDay;

  const cells = [];
  for (let i = 0; i < firstDow; i++) {
    cells.push(`<span class="cal-day empty"></span>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const isSel =
      (sel && sel.year === y && sel.month === m && sel.day === d) ||
      (!sel && APP_STATE.book.tempCalDay === d);
    cells.push(
      `<button type="button" class="cal-day ${isSel ? "selected" : ""}" onclick="pickTempCalDay(${d}, event)">${d}</button>`
    );
  }

  return `
    <div class="custom-select-menu calendar-popover" onclick="event.stopPropagation()">
      <div class="cal-head">
        <div class="cal-month-label">${escapeHtml(B.months[m])} ${y}</div>
        <div class="cal-nav-btns">
          <button type="button" class="cal-nav-btn" onclick="shiftCalMonth(-1, event)">&lsaquo;</button>
          <button type="button" class="cal-nav-btn" onclick="shiftCalMonth(1, event)">&rsaquo;</button>
        </div>
      </div>
      <div class="cal-weekdays">
        ${B.weekdays.map((w) => `<span>${escapeHtml(w)}</span>`).join("")}
      </div>
      <div class="cal-days">${cells.join("")}</div>
      <div class="cal-foot-note">${escapeHtml(B.dateSubNote)}</div>
      <button type="button" class="btn-chrome cal-apply-btn" onclick="applyCalendarDate(event)">
        <span>${escapeHtml(B.applyDate)}</span>
      </button>
    </div>
  `;
}

function renderBookScreen(inPlace = false) {
  const N = t().nav;
  const B = t().book;
  const bk = APP_STATE.book;
  const discLabel = bk.discipline === "ski" ? B.skiing : B.snowboarding;
  const levelLabel = B.levels[bk.levelIdx] || B.levels[0];
  const formatLabel = B.formats[bk.formatIdx] || B.formats[0];
  const partLabel = B.participants[bk.partIdx] || B.participants[0];
  const dateStr = formatBookDate(B);

  if (bk.submitted) {
    document.getElementById("book-mount").innerHTML = `
      <div class="confirm-layout apple-reveal is-visible">
        <div>
          <div class="lime-check-badge">&#10003;</div>
          <h1 class="sub-hero-title pre-line" style="margin-bottom:34px;">${escapeHtml(B.doneTitle)}</h1>
          <p class="sub-hero-lead pre-line" style="margin-bottom:36px;">${escapeHtml(B.doneLead)}</p>
          <button class="btn-chrome" style="min-width:520px; margin-bottom:36px;" onclick="navigate('lessons')">
            <span>${escapeHtml(B.doneBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>
          <div>
            <button style="font-size:24px; font-weight:700;" onclick="navigate('home')">${escapeHtml(B.returnHome)}</button>
          </div>
        </div>

        <div class="dark-surface-card" style="padding:44px;">
          <div class="eyebrow-lime">${escapeHtml(B.doneCardEyebrow)}</div>
          <div style="font-size:25px; color:#DCE2E6; margin-bottom:22px;">${escapeHtml(discLabel)} &middot; ${escapeHtml(levelLabel)}</div>
          <div style="font-size:25px; color:#DCE2E6; margin-bottom:22px;">${escapeHtml(formatLabel)} &middot; ${escapeHtml(partLabel)}</div>
          <div style="font-size:23px; color:var(--text-muted);">${escapeHtml(dateStr ? B.sumDatePrefix + dateStr : B.doneDateAgreed)}</div>
          ${renderEmailDeliveryStatusHtml(bk.emailResult)}
        </div>
      </div>
    `;
    return;
  }

  const hasAnyError = Object.keys(bk.errors).length > 0;

  document.getElementById("book-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: B.crumbSelf }])}
    <div class="sub-hero-split">
      <h1 class="sub-hero-title pre-line">${escapeHtml(B.title)}</h1>
      <div>
        <p class="sub-hero-lead pre-line">${escapeHtml(B.lead)}</p>
        <div class="error-top-banner ${hasAnyError ? "visible" : ""}">${escapeHtml(B.errBanner)}</div>
      </div>
    </div>

    <div class="book-layout">
      <div>
        <div class="eyebrow-lime" style="margin-bottom:18px;">${escapeHtml(B.sec1)}</div>
        <h2 style="font-size:34px; font-weight:700; margin-bottom:24px;">${escapeHtml(B.whatTry)}</h2>

        <div class="filter-pills" style="margin-bottom:44px;">
          <button type="button" class="filter-pill ${bk.discipline === "ski" ? "active" : ""}" style="min-width:246px;" onclick="setBookDiscipline('ski')">${escapeHtml(B.skiing)}</button>
          <button type="button" class="filter-pill ${bk.discipline === "snow" ? "active" : ""}" style="min-width:308px;" onclick="setBookDiscipline('snow')">${escapeHtml(B.snowboarding)}</button>
        </div>

        <div class="form-grid-2">
          <div>
            <label class="field-label">${escapeHtml(B.lblLevel)}</label>
            <div class="custom-select ${bk.openDropdown === "level" ? "open" : ""}">
              <button type="button" class="custom-select-trigger" onclick="toggleBookDropdown('level', event)">
                <span>${escapeHtml(levelLabel)}</span>
                <span class="select-chevron">&#8964;</span>
              </button>
              <div class="custom-select-menu" onclick="event.stopPropagation()">
                ${B.levels
                  .map(
                    (opt, idx) =>
                      `<button type="button" class="select-opt ${bk.levelIdx === idx ? "selected" : ""}" onclick="selectBookOption('levelIdx', ${idx}, event)">${escapeHtml(opt)}</button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <div>
            <label class="field-label">${escapeHtml(B.lblFormat)}</label>
            <div class="custom-select ${bk.openDropdown === "format" ? "open" : ""}">
              <button type="button" class="custom-select-trigger" onclick="toggleBookDropdown('format', event)">
                <span>${escapeHtml(formatLabel)}</span>
                <span class="select-chevron">&#8964;</span>
              </button>
              <div class="custom-select-menu" onclick="event.stopPropagation()">
                ${B.formats
                  .map(
                    (opt, idx) =>
                      `<button type="button" class="select-opt ${bk.formatIdx === idx ? "selected" : ""}" onclick="selectBookOption('formatIdx', ${idx}, event)">${escapeHtml(opt)}</button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <div>
            <label class="field-label">${escapeHtml(B.lblDate)}</label>
            <div class="custom-select ${bk.openDropdown === "date" ? "open" : ""}">
              <button type="button" class="custom-select-trigger" onclick="toggleBookDropdown('date', event)">
                <span>${escapeHtml(dateStr || B.chooseDate)}</span>
                <span class="select-chevron">&#8964;</span>
              </button>
              ${buildCalendarGridHtml(B)}
            </div>
          </div>

          <div>
            <label class="field-label">${escapeHtml(B.lblParticipants)}</label>
            <div class="custom-select ${bk.openDropdown === "part" ? "open" : ""}">
              <button type="button" class="custom-select-trigger" onclick="toggleBookDropdown('part', event)">
                <span>${escapeHtml(partLabel)}</span>
                <span class="select-chevron">&#8964;</span>
              </button>
              <div class="custom-select-menu" onclick="event.stopPropagation()">
                ${B.participants
                  .map(
                    (opt, idx) =>
                      `<button type="button" class="select-opt ${bk.partIdx === idx ? "selected" : ""}" onclick="selectBookOption('partIdx', ${idx}, event)">${escapeHtml(opt)}</button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>

        <div class="eyebrow-lime" style="margin-top:52px; margin-bottom:24px;">${escapeHtml(B.sec2)}</div>

        <div class="form-grid-2">
          <div class="field-wrap ${bk.errors.name ? "has-error" : ""}">
            <label class="field-label" for="book-inp-name">${escapeHtml(B.lblName)}</label>
            <input id="book-inp-name" class="input-box" type="text" value="${escapeHtml(bk.name)}" placeholder="${escapeHtml(B.phName)}" />
            <div class="field-err-msg">${escapeHtml(B.errName)}</div>
          </div>

          <div class="field-wrap ${bk.errors.email ? "has-error" : ""}">
            <label class="field-label" for="book-inp-email">${escapeHtml(B.lblEmail)}</label>
            <input id="book-inp-email" class="input-box" type="email" value="${escapeHtml(bk.email)}" placeholder="${escapeHtml(B.phEmail)}" />
            <div class="field-err-msg">${escapeHtml(B.errEmail)}</div>
          </div>
        </div>

        <div style="margin-bottom:32px;">
          <label class="field-label" for="book-inp-phone">${escapeHtml(B.lblPhone)}</label>
          <input id="book-inp-phone" class="input-box" type="tel" value="${escapeHtml(bk.phone)}" placeholder="${escapeHtml(B.phPhone)}" />
        </div>

        <div>
          <label class="field-label" for="book-inp-notes">${escapeHtml(B.lblNotes)}</label>
          <textarea id="book-inp-notes" class="textarea-box" placeholder="${escapeHtml(B.phNotes)}">${escapeHtml(bk.notes)}</textarea>
        </div>

        <div class="consent-row ${bk.consent ? "checked" : ""} ${bk.errors.consent ? "has-error" : ""}" onclick="toggleBookConsent()">
          <span class="custom-checkbox">${bk.consent ? "&#10003;" : ""}</span>
          <div class="consent-text pre-line">
            ${escapeHtml(B.consentPrefix)}<button type="button" onclick="event.stopPropagation(); openLegalModal('privacy')">${escapeHtml(B.consentPrivacy)}</button>${escapeHtml(B.consentAnd)}<button type="button" onclick="event.stopPropagation(); openLegalModal('consent')">${escapeHtml(B.consentPersonal)}</button>.
            ${bk.errors.consent ? `<div style="color:var(--err-text); margin-top:8px;">${escapeHtml(B.errConsent)}</div>` : ""}
          </div>
        </div>

        <button type="button" class="btn-chrome" style="width:100%; height:72px; font-size:23px;" onclick="submitBookingEnquiry()" ${bk.sending ? "disabled" : ""}>
          <span>${escapeHtml(bk.sending ? B.sendingBtn : B.submitBtn)}</span>
          <span class="arrow-ne">&#8599;</span>
        </button>
        <div style="font-size:18px; color:var(--text-muted); margin-top:16px;">${escapeHtml(B.submitNote)}</div>
      </div>

      <div>
        <div class="summary-card">
          <div class="summary-top-bar"></div>
          <div class="eyebrow-lime" style="margin-bottom:18px;">${escapeHtml(B.sumEyebrow)}</div>
          <h3 style="font-size:44px; font-weight:800; line-height:1.06; letter-spacing:-0.03em; margin-bottom:32px;" class="pre-line">${escapeHtml(B.sumTitle)}</h3>

          <div class="summary-kv-row">
            <span class="summary-k">${escapeHtml(B.sumDisc)}</span>
            <span class="summary-v">${escapeHtml(discLabel)}</span>
          </div>
          <div class="summary-kv-row">
            <span class="summary-k">${escapeHtml(B.sumLevel)}</span>
            <span class="summary-v">${escapeHtml(levelLabel)}</span>
          </div>
          <div class="summary-kv-row">
            <span class="summary-k">${escapeHtml(B.sumFormat)}</span>
            <span class="summary-v">${escapeHtml(formatLabel)}</span>
          </div>
          <div class="summary-kv-row" style="margin-bottom:34px;">
            <span class="summary-k">${escapeHtml(B.sumPart)}</span>
            <span class="summary-v">${escapeHtml(partLabel)}</span>
          </div>

          <div style="font-size:19px; line-height:1.5; color:var(--text-muted);">
            <div>${escapeHtml(dateStr ? B.sumDatePrefix + dateStr + "." : B.sumDateEmpty)}</div>
            <div class="pre-line">${escapeHtml(B.sumPriceNote)}</div>
          </div>
        </div>

        <div class="book-side-photo">
          <img src="assets/coach-duo.jpg" alt="Coaching support" />
        </div>
        <h4 style="font-size:28px; font-weight:800; line-height:1.22; margin-bottom:16px;" class="pre-line">${escapeHtml(B.aloneTitle)}</h4>
        <p style="font-size:21px; line-height:1.48; color:var(--text-muted);" class="pre-line">${escapeHtml(B.aloneText)}</p>
      </div>
    </div>
  `;
}

/* ============================================================================
   10. ASK A QUESTION / CONTACT + GMAIL SUBMISSION
   ============================================================================ */
function syncContactInputs() {
  const n = document.getElementById("ct-name");
  const em = document.getElementById("ct-email");
  const q = document.getElementById("ct-question");
  if (n) APP_STATE.contact.name = n.value;
  if (em) APP_STATE.contact.email = em.value;
  if (q) APP_STATE.contact.question = q.value;
}

function toggleContactTopic(e) {
  if (e) e.stopPropagation();
  syncContactInputs();
  APP_STATE.contact.openTopic = !APP_STATE.contact.openTopic;
  renderContactScreen(true);
}

function selectContactTopic(idx, e) {
  if (e) e.stopPropagation();
  syncContactInputs();
  APP_STATE.contact.topicIdx = idx;
  APP_STATE.contact.openTopic = false;
  delete APP_STATE.contact.errors.topic;
  renderContactScreen(true);
}

function toggleContactConsent() {
  syncContactInputs();
  APP_STATE.contact.consent = !APP_STATE.contact.consent;
  if (APP_STATE.contact.consent) delete APP_STATE.contact.errors.consent;
  renderContactScreen(true);
}

async function submitContactForm() {
  syncContactInputs();
  const ct = APP_STATE.contact;
  const C = t().contact;
  const errs = {};
  if (!ct.name.trim()) errs.name = true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct.email.trim())) errs.email = true;
  if (ct.topicIdx < 0) errs.topic = true;
  if (!ct.question.trim()) errs.question = true;
  if (!ct.consent) errs.consent = true;

  ct.errors = errs;
  if (Object.keys(errs).length > 0) {
    renderContactScreen(true);
    return;
  }

  ct.sending = true;
  renderContactScreen(true);

  const topicLabel = C.topics[ct.topicIdx] || "";
  ct.emailResult = await dispatchGmailNotification({
    kind: "Question",
    lang: APP_STATE.lang,
    subject: `Ski & Snowboard School — Question: ${topicLabel}`,
    name: ct.name.trim(),
    customerEmail: ct.email.trim(),
    phone: "",
    summary: topicLabel,
    date: "—",
    details: ct.question.trim()
  });

  ct.sending = false;
  ct.sent = true;
  renderContactScreen(true);
  observeAppleReveals(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderContactScreen(inPlace = false) {
  const N = t().nav;
  const C = t().contact;
  const ct = APP_STATE.contact;

  if (ct.sent) {
    document.getElementById("contact-mount").innerHTML = `
      <div class="confirm-layout apple-reveal is-visible">
        <div>
          <div class="lime-check-badge">&#10003;</div>
          <h1 class="sub-hero-title pre-line" style="margin-bottom:34px;">${escapeHtml(C.sentTitle)}</h1>
          <p class="sub-hero-lead pre-line" style="margin-bottom:46px;">${escapeHtml(C.sentLead)}</p>
          <button class="btn-chrome" style="min-width:520px; margin-bottom:36px;" onclick="navigate('school')">
            <span>${escapeHtml(C.sentBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>
          <div>
            <button style="font-size:24px; font-weight:700;" onclick="navigate('home')">${escapeHtml(C.returnHome)}</button>
          </div>
        </div>

        <div class="dark-surface-card" style="padding:44px;">
          <div class="eyebrow-lime">${escapeHtml(C.nextEyebrow)}</div>
          <div style="font-size:24px; color:#DCE2E6; margin-bottom:24px;">${escapeHtml(C.next1)}</div>
          <div style="font-size:24px; color:#DCE2E6; margin-bottom:24px;">${escapeHtml(C.next2)}</div>
          <div style="font-size:24px; color:var(--text-muted);" class="pre-line">${escapeHtml(C.next3)}</div>
          ${renderEmailDeliveryStatusHtml(ct.emailResult)}
        </div>
      </div>
    `;
    return;
  }

  const topicDisplay = ct.topicIdx >= 0 ? C.topics[ct.topicIdx] : C.phTopic;

  document.getElementById("contact-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: C.crumbSelf }])}
    <div class="sub-hero-split">
      <h1 class="sub-hero-title pre-line">${escapeHtml(C.title)}</h1>
      <p class="sub-hero-lead pre-line">${escapeHtml(C.lead)}</p>
    </div>

    <div class="book-layout" style="grid-template-columns: 912px 612px;">
      <div>
        <div class="field-wrap ${ct.errors.name ? "has-error" : ""}" style="margin-bottom:28px;">
          <label class="field-label normal-case" for="ct-name">${escapeHtml(C.lblName)}</label>
          <input id="ct-name" class="input-box" type="text" value="${escapeHtml(ct.name)}" placeholder="${escapeHtml(C.phName)}" />
        </div>

        <div class="field-wrap ${ct.errors.email ? "has-error" : ""}" style="margin-bottom:28px;">
          <label class="field-label normal-case" for="ct-email">${escapeHtml(C.lblEmail)}</label>
          <input id="ct-email" class="input-box" type="email" value="${escapeHtml(ct.email)}" placeholder="${escapeHtml(C.phEmail)}" />
        </div>

        <div class="field-wrap ${ct.errors.topic ? "has-error" : ""}" style="margin-bottom:28px;">
          <label class="field-label normal-case">${escapeHtml(C.lblTopic)}</label>
          <div class="custom-select ${ct.openTopic ? "open" : ""}">
            <button type="button" class="custom-select-trigger" onclick="toggleContactTopic(event)">
              <span style="color:${ct.topicIdx >= 0 ? "#FFF" : "#8A949C"};">${escapeHtml(topicDisplay)}</span>
              <span class="select-chevron">&#8964;</span>
            </button>
            <div class="custom-select-menu" onclick="event.stopPropagation()">
              ${C.topics
                .map(
                  (tp, idx) =>
                    `<button type="button" class="select-opt ${ct.topicIdx === idx ? "selected" : ""}" onclick="selectContactTopic(${idx}, event)">${escapeHtml(tp)}</button>`
                )
                .join("")}
            </div>
          </div>
        </div>

        <div class="field-wrap ${ct.errors.question ? "has-error" : ""}">
          <label class="field-label normal-case" for="ct-question">${escapeHtml(C.lblQuestion)}</label>
          <textarea id="ct-question" class="textarea-box" style="height:178px;" placeholder="${escapeHtml(C.phQuestion)}">${escapeHtml(ct.question)}</textarea>
        </div>

        <div class="consent-row ${ct.consent ? "checked" : ""} ${ct.errors.consent ? "has-error" : ""}" onclick="toggleContactConsent()">
          <span class="custom-checkbox">${ct.consent ? "&#10003;" : ""}</span>
          <div class="consent-text">
            <div style="color:#DCE2E6; margin-bottom:4px;">${escapeHtml(C.consent1)}</div>
            <div style="font-size:17px;">${escapeHtml(C.consent2)}</div>
          </div>
        </div>

        ${
          Object.keys(ct.errors).length > 0
            ? `<div style="color:var(--err-text); font-size:19px; margin-bottom:18px;">${escapeHtml(C.errFields)}</div>`
            : ""
        }

        <div style="display:flex; align-items:center; gap:28px;">
          <button type="button" class="btn-chrome" style="min-width:414px; height:68px;" onclick="submitContactForm()" ${ct.sending ? "disabled" : ""}>
            <span>${escapeHtml(C.submitBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>
          <span style="font-size:18px; color:var(--text-muted);">${escapeHtml(C.reqNote)}</span>
        </div>
      </div>

      <div>
        <div class="dark-surface-card" style="padding:48px; margin-bottom:48px;">
          <div class="eyebrow-lime">${escapeHtml(C.helpEyebrow)}</div>
          <h3 style="font-size:46px; font-weight:800; line-height:1.06; letter-spacing:-0.03em; margin-bottom:26px;" class="pre-line">${escapeHtml(C.helpTitle)}</h3>
          <p class="step-text pre-line" style="font-size:23px; margin-bottom:32px;">${escapeHtml(C.helpText)}</p>
          <ul style="list-style:none; display:flex; flex-direction:column; gap:22px; font-size:23px;">
            <li><span style="color:var(--lime); margin-right:14px;">&bull;</span>${escapeHtml(C.helpB1)}</li>
            <li><span style="color:var(--lime); margin-right:14px;">&bull;</span>${escapeHtml(C.helpB2)}</li>
            <li><span style="color:var(--lime); margin-right:14px;">&bull;</span>${escapeHtml(C.helpB3)}</li>
          </ul>
        </div>

        <div class="eyebrow-lime" style="margin-bottom:16px;">${escapeHtml(C.quickEyebrow)}</div>
        <p class="step-text pre-line" style="font-size:23px; margin-bottom:28px;">${escapeHtml(C.quickText)}</p>
        <button class="btn-outline-pill" style="min-width:340px; justify-content:flex-start;" onclick="navigate('faq')">
          <span>${escapeHtml(C.quickBtn)} &nbsp;&#8599;</span>
        </button>
      </div>
    </div>
  `;
}

/* ============================================================================
   11. SEARCH SCREEN
   ============================================================================ */
function handleSearchInput(val) {
  APP_STATE.searchQuery = val;
  renderSearchResultsOnly();
}

function setSearchPreset(q) {
  APP_STATE.searchQuery = q;
  renderSearchScreen(true);
}

function renderSearchScreen() {
  const N = t().nav;
  const S = t().search;
  document.getElementById("search-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: S.crumbSelf }])}
    <div id="search-hero-head"></div>

    <div class="search-pill-bar">
      <input
        id="search-query-input"
        class="search-input"
        type="text"
        value="${escapeHtml(APP_STATE.searchQuery)}"
        placeholder="${escapeHtml(S.placeholder)}"
        oninput="handleSearchInput(this.value)"
      />
      <button type="button" class="search-clear-inline" onclick="setSearchPreset('')">
        <span>${escapeHtml(S.clear)}</span>
        <span>&times;</span>
      </button>
    </div>

    <div id="search-results-area" style="margin-bottom:96px;"></div>
  `;
  renderSearchResultsOnly();
}

function renderSearchResultsOnly() {
  const S = t().search;
  const qRaw = APP_STATE.searchQuery.trim();
  const qLower = qRaw.toLowerCase();

  const matches = !qLower
    ? S.entries.slice(0, 4)
    : S.entries.filter((e) => {
        const hay = `${e.eyebrow} ${e.title} ${e.desc} ${e.keywords}`.toLowerCase();
        return hay.includes(qLower);
      });

  const heroHead = document.getElementById("search-hero-head");
  const area = document.getElementById("search-results-area");
  if (!heroHead || !area) return;

  if (qRaw && matches.length === 0) {
    heroHead.innerHTML = `
      <div style="margin-bottom:58px;">
        <h1 class="sub-hero-title">${escapeHtml(S.titleEmpty)}</h1>
      </div>
    `;
    area.innerHTML = `
      <div class="dark-surface-card" style="padding:52px; margin-bottom:52px;">
        <div class="eyebrow-lime">${escapeHtml(S.noMatchEyebrow)}</div>
        <h2 style="font-size:60px; font-weight:800; letter-spacing:-0.03em; margin-bottom:22px;">
          ${escapeHtml(S.noMatchTitle.replace("{q}", qRaw))}
        </h2>
        <p class="step-text pre-line" style="font-size:25px; margin-bottom:36px;">${escapeHtml(S.noMatchText)}</p>
        <div style="display:flex; align-items:center; gap:24px;">
          <button class="btn-outline-pill" style="min-width:296px;" onclick="setSearchPreset('')">${escapeHtml(S.clear)}</button>
          <button class="btn-chrome" style="min-width:402px;" onclick="navigate('lessons')">
            <span>${escapeHtml(S.exploreBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>
        </div>
      </div>

      <div class="eyebrow-lime" style="margin-bottom:22px;">${escapeHtml(S.tryEyebrow)}</div>
      <div style="display:flex; gap:18px; flex-wrap:wrap;">
        ${S.suggestions
          .map(
            (sug) =>
              `<button class="btn-outline-pill" style="height:58px; font-size:20px;" onclick="setSearchPreset('${escapeHtml(sug)}')">${escapeHtml(sug)}</button>`
          )
          .join("")}
      </div>
    `;
  } else {
    heroHead.innerHTML = `
      <div class="sub-hero-split">
        <h1 class="sub-hero-title pre-line">${escapeHtml(S.titleResults)}</h1>
        <p class="sub-hero-lead pre-line">${escapeHtml(S.lead)}</p>
      </div>
    `;
    const countLine = qRaw
      ? S.countLabel.replace("{n}", matches.length).replace("{q}", qRaw)
      : `${matches.length}`;

    area.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:28px; padding-right:110px;">
        <div style="font-size:24px; font-weight:700;">${escapeHtml(countLine)}</div>
        <div class="eyebrow-lime" style="margin-bottom:0;">${escapeHtml(S.resultsHeader)}</div>
      </div>
      ${matches
        .map(
          (m) => `
          <div class="search-result-card" onclick="navigate('${m.route}')">
            <div>
              <div class="eyebrow-lime" style="margin-bottom:14px;">${escapeHtml(m.eyebrow)}</div>
              <div style="font-size:36px; font-weight:800; margin-bottom:12px;">${escapeHtml(m.title)}</div>
              <div style="font-size:22px; color:var(--text-muted);">${escapeHtml(m.desc)}</div>
            </div>
            <div style="font-size:22px; font-weight:700; white-space:nowrap; padding-right:80px;">
              ${escapeHtml(m.cta)} &nbsp;&#8599;
            </div>
          </div>
        `
        )
        .join("")}
    `;
  }
}

/* ============================================================================
   12. ACCOUNT SIGN IN & CHECK INBOX
   ============================================================================ */
async function submitAccountEmail() {
  const inp = document.getElementById("acc-email-inp");
  if (inp) APP_STATE.account.email = inp.value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(APP_STATE.account.email.trim())) {
    APP_STATE.account.error = true;
    renderAccountScreen(true);
    return;
  }
  APP_STATE.account.error = false;
  APP_STATE.account.emailResult = await dispatchGmailNotification({
    kind: "Sign-in Link",
    lang: APP_STATE.lang,
    subject: "Ski & Snowboard School — Magic Sign-in Link",
    name: APP_STATE.account.email.trim().split("@")[0],
    customerEmail: APP_STATE.account.email.trim(),
    phone: "",
    summary: "Passwordless Account Sign-in",
    date: "—",
    details: "Sign-in requested from Ski & Snowboard School website."
  });

  APP_STATE.account.inboxSent = true;
  renderAccountScreen(true);
  observeAppleReveals(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetAccountSignIn() {
  APP_STATE.account.inboxSent = false;
  renderAccountScreen(true);
}

function renderAccountScreen(inPlace = false) {
  const N = t().nav;
  const A = t().account;
  const acc = APP_STATE.account;
  const rev = inPlace ? "apple-reveal is-visible" : "apple-reveal is-visible";

  if (acc.inboxSent) {
    document.getElementById("account-mount").innerHTML = `
      <div class="confirm-layout apple-reveal is-visible">
        <div>
          <div class="lime-check-badge">&#10003;</div>
          <h1 class="sub-hero-title pre-line" style="margin-bottom:34px;">${escapeHtml(A.inboxTitle)}</h1>
          <p class="sub-hero-lead pre-line" style="margin-bottom:46px;">
            ${escapeHtml(A.inboxLead.replace("{email}", acc.email.trim() || "you@example.com"))}
          </p>
          <button class="btn-chrome" style="min-width:520px; margin-bottom:40px;" onclick="resetAccountSignIn()">
            <span>${escapeHtml(A.backBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>
          <div style="margin-bottom:18px;">
            <button style="font-size:24px; font-weight:700;" onclick="resetAccountSignIn()">${escapeHtml(A.anotherEmail)}</button>
          </div>
          <div>
            <button style="font-size:22px; color:var(--text-muted);" onclick="submitAccountEmail(); showToast('${escapeHtml(A.resentToast)}')">${escapeHtml(A.resend)}</button>
          </div>
        </div>

        <div class="dark-surface-card" style="padding:44px;">
          <div class="eyebrow-lime">${escapeHtml(A.didntEyebrow)}</div>
          <div style="font-size:24px; color:#DCE2E6; margin-bottom:24px;">${escapeHtml(A.didnt1)}</div>
          <div style="font-size:24px; color:#DCE2E6; margin-bottom:24px;" class="pre-line">${escapeHtml(A.didnt2)}</div>
          <div style="font-size:23px; color:var(--text-muted);">${escapeHtml(A.didnt3)}</div>
          ${renderEmailDeliveryStatusHtml(acc.emailResult)}
        </div>
      </div>
    `;
    return;
  }

  document.getElementById("account-mount").innerHTML = `
    ${buildBreadcrumbs([{ label: N.home, route: "home" }, { label: A.crumbSelf }])}
    <div class="account-grid ${rev}">
      <div>
        <h1 class="sub-hero-title pre-line" style="margin-bottom:34px;">${escapeHtml(A.title)}</h1>
        <p class="sub-hero-lead pre-line" style="font-size:32px; margin-bottom:78px;">${escapeHtml(A.lead)}</p>

        <div class="dark-surface-card" style="padding:44px;">
          <div class="eyebrow-lime" style="margin-bottom:18px;">${escapeHtml(A.leftEyebrow)}</div>
          <div style="font-size:36px; font-weight:800; margin-bottom:14px;">${escapeHtml(A.leftTitle)}</div>
          <p class="step-text" style="font-size:23px;">${escapeHtml(A.leftText)}</p>
        </div>
      </div>

      <div>
        <div class="dark-surface-card" style="padding:52px; margin-bottom:46px;">
          <div class="eyebrow-lime">${escapeHtml(A.cardEyebrow)}</div>
          <h2 style="font-size:52px; font-weight:800; letter-spacing:-0.03em; margin-bottom:16px;">${escapeHtml(A.cardTitle)}</h2>
          <p class="step-text" style="font-size:25px; margin-bottom:40px;">${escapeHtml(A.cardLead)}</p>

          <div class="field-wrap ${acc.error ? "has-error" : ""}" style="margin-bottom:28px;">
            <label class="field-label normal-case" for="acc-email-inp">${escapeHtml(A.lblEmail)}</label>
            <input
              id="acc-email-inp"
              class="input-box"
              style="background:#050708;"
              type="email"
              value="${escapeHtml(acc.email)}"
              placeholder="${escapeHtml(A.phEmail)}"
              onkeydown="if(event.key==='Enter') submitAccountEmail()"
            />
            <div class="field-err-msg">${escapeHtml(A.errEmail)}</div>
          </div>

          <button class="btn-chrome" style="width:100%; height:70px; font-size:23px; margin-bottom:30px;" onclick="submitAccountEmail()">
            <span>${escapeHtml(A.continueBtn)}</span>
            <span class="arrow-ne">&#8599;</span>
          </button>

          <p class="step-text pre-line" style="font-size:20px;">${escapeHtml(A.cardNote)}</p>
        </div>

        <div class="eyebrow-lime" style="margin-bottom:14px;">${escapeHtml(A.privEyebrow)}</div>
        <p class="step-text pre-line" style="font-size:21px;">${escapeHtml(A.privText)}</p>
      </div>
    </div>
  `;
}

/* ============================================================================
   COOKIE PREFERENCES & LEGAL MODALS
   ============================================================================ */
function openCookieModal() {
  renderCookieModal();
  document.getElementById("cookie-modal").classList.add("open");
}

function closeCookieModal() {
  document.getElementById("cookie-modal").classList.remove("open");
}

function toggleCookiePref(key) {
  APP_STATE.cookies[key] = !APP_STATE.cookies[key];
  renderCookieModal();
}

function setAllCookies(val) {
  APP_STATE.cookies.analytics = val;
  APP_STATE.cookies.personalisation = val;
  closeCookieModal();
}

function renderCookieModal() {
  const CK = t().cookies;
  const st = APP_STATE.cookies;
  document.getElementById("cookie-modal-inner").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:24px;">
      <h2 style="font-size:66px; font-weight:800; line-height:1.02; letter-spacing:-0.035em;" class="pre-line">${escapeHtml(CK.title)}</h2>
      <button class="lang-pop-close" style="font-size:34px;" onclick="closeCookieModal()">&times;</button>
    </div>
    <p class="step-text pre-line" style="font-size:24px; margin-bottom:36px;">${escapeHtml(CK.lead)}</p>

    <div class="cookie-row">
      <div>
        <div style="font-size:26px; font-weight:700; margin-bottom:8px;">${escapeHtml(CK.necTitle)}</div>
        <div style="font-size:20px; color:var(--text-muted);">${escapeHtml(CK.necDesc)}</div>
      </div>
      <div>
        <div class="toggle-switch on" style="cursor:default;"><span class="knob"></span></div>
        <div class="cookie-status-lbl">${escapeHtml(CK.alwaysActive)}</div>
      </div>
    </div>

    <div class="cookie-row">
      <div>
        <div style="font-size:26px; font-weight:700; margin-bottom:8px;">${escapeHtml(CK.anaTitle)}</div>
        <div style="font-size:20px; color:var(--text-muted);">${escapeHtml(CK.anaDesc)}</div>
      </div>
      <div>
        <button type="button" class="toggle-switch ${st.analytics ? "on" : ""}" onclick="toggleCookiePref('analytics')"><span class="knob"></span></button>
        <div class="cookie-status-lbl" style="text-align:left;">${escapeHtml(st.analytics ? CK.on : CK.off)}</div>
      </div>
    </div>

    <div class="cookie-row">
      <div>
        <div style="font-size:26px; font-weight:700; margin-bottom:8px;">${escapeHtml(CK.perTitle)}</div>
        <div style="font-size:20px; color:var(--text-muted);">${escapeHtml(CK.perDesc)}</div>
      </div>
      <div>
        <button type="button" class="toggle-switch ${st.personalisation ? "on" : ""}" onclick="toggleCookiePref('personalisation')"><span class="knob"></span></button>
        <div class="cookie-status-lbl" style="text-align:left;">${escapeHtml(st.personalisation ? CK.on : CK.off)}</div>
      </div>
    </div>

    <button class="btn-chrome" style="width:100%; height:66px; margin-bottom:20px;" onclick="closeCookieModal()">
      <span>${escapeHtml(CK.saveBtn)}</span>
    </button>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:24px; margin-bottom:28px;">
      <button class="btn-outline-pill" style="justify-content:flex-start;" onclick="setAllCookies(false)">${escapeHtml(CK.rejectBtn)}</button>
      <button class="btn-outline-pill" style="justify-content:flex-start;" onclick="setAllCookies(true)">${escapeHtml(CK.acceptBtn)}</button>
    </div>

    <button style="font-size:20px; color:var(--text-muted);" onclick="closeCookieModal(); openLegalModal('privacy')">
      ${escapeHtml(CK.privacyLink)} &nbsp;&#8599;
    </button>
  `;
}

function openLegalModal(key) {
  const LG = t().legal;
  const doc = LG[key] || LG.privacy;
  document.getElementById("legal-modal-inner").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
      <div class="eyebrow-lime" style="margin-bottom:0;">${escapeHtml(doc.eyebrow)}</div>
      <button class="lang-pop-close" style="font-size:32px;" onclick="closeLegalModal()">&times;</button>
    </div>
    <h2 style="font-size:52px; font-weight:800; letter-spacing:-0.03em; margin-bottom:24px;">${escapeHtml(doc.title)}</h2>
    <p style="font-size:23px; line-height:1.55; color:var(--text-muted); margin-bottom:38px;">${escapeHtml(doc.body)}</p>
    <button class="btn-chrome" style="min-width:260px;" onclick="closeLegalModal()">
      <span>${escapeHtml(LG.closeBtn)}</span>
    </button>
  `;
  document.getElementById("legal-modal").classList.add("open");
}

function closeLegalModal() {
  document.getElementById("legal-modal").classList.remove("open");
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("apple-toast");
  if (!el) return;
  el.innerHTML = `<span style="color:var(--lime);">&#10003;</span><span>${msg}</span>`;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

function renderActiveRoute(inPlace = false) {
  const r = APP_STATE.route;
  if (r === "lessons") renderLessonsScreen(inPlace);
  else if (r === "ski-details") renderDisciplineDetail("ski", inPlace);
  else if (r === "snow-details") renderDisciplineDetail("snow", inPlace);
  else if (r === "find-lesson") renderQuizScreen(inPlace);
  else if (r === "recommendation") renderRecommendationScreen(inPlace);
  else if (r === "school") renderSchoolScreen(inPlace);
  else if (r === "faq") renderFaqScreen(inPlace);
  else if (r === "book") renderBookScreen(inPlace);
  else if (r === "contact") renderContactScreen(inPlace);
  else if (r === "search") renderSearchScreen(inPlace);
  else if (r === "account") renderAccountScreen(inPlace);
}

function renderAll(inPlace = false) {
  renderNavbarAndHome();
  renderActiveRoute(inPlace);
}

/* ============================================================================
   BOOT + INITIAL URL HASH RESTORE
   ============================================================================ */
window.addEventListener("DOMContentLoaded", () => {
  applyViewportZoom();
  renderNavbarAndHome();

  const initialHash = (window.location.hash || "").replace(/^#/, "");
  const startRoute = VALID_ROUTES.includes(initialHash) ? initialHash : "home";
  navigate(startRoute, { replaceHistory: true, skipScroll: false });

  if (window.initLiquidChrome) {
    window.initLiquidChrome();
  }
});
