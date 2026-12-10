/* ==========================================================================
   JANMAT 24x7 — Newsroom Application Logic (Vanilla JS)
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.JANMAT_DATA;
  const STORAGE_KEYS = {
    lang: "khabar_lang",
    saved: "khabar_saved_ids",
    pollVote: "khabar_poll_vote",
    fontSize: "khabar_reader_font",
    theme: "khabar_theme",
    customStories: "khabar_custom_stories"
  };

  let state = {
    lang: localStorage.getItem(STORAGE_KEYS.lang) || "en",
    theme: localStorage.getItem(STORAGE_KEYS.theme) || "light",
    activeSection: "all",
    activeStateFilter: "all",
    searchQuery: "",
    tickerIndex: 0,
    tickerPaused: false,
    weatherIndex: 0,
    savedIds: JSON.parse(localStorage.getItem(STORAGE_KEYS.saved) || "[]"),
    customStories: JSON.parse(localStorage.getItem(STORAGE_KEYS.customStories) || "[]"),
    liveArticles: [],
    pollVote: localStorage.getItem(STORAGE_KEYS.pollVote) || null,
    readerFontSize: Number(localStorage.getItem(STORAGE_KEYS.fontSize) || 16),
    currentArticleId: null,
    activeChannel: "national",
    cmsUploadedDataUrl: ""
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const articleMap = new Map(DATA.articles.map((a) => [a.id, a]));

  function t(obj) {
    if (typeof obj === "string") return obj;
    if (!obj) return "";
    return obj[state.lang] || obj.en || "";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = $("toastMsg");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  /* ---------- CLOCK & WEATHER TICKER ---------- */
  function updateClock() {
    const now = new Date();
    const opts = {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    };
    const formatted = now.toLocaleString("en-IN", opts) + " IST";
    $("istClock").textContent = formatted;
    if ($("studioClock")) {
      $("studioClock").textContent = now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }) + " IST";
    }
  }

  function rotateWeather() {
    state.weatherIndex = (state.weatherIndex + 1) % DATA.weatherCities.length;
    $("weatherTicker").textContent = DATA.weatherCities[state.weatherIndex];
  }

  /* ---------- I18N STATIC LABELS ---------- */
  function applyStaticI18n() {
    const dict = DATA.ui[state.lang];
    document.documentElement.lang = state.lang === "hi" ? "hi" : "en";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (dict[key]) el.setAttribute("placeholder", dict[key]);
    });

    document.querySelectorAll(".edition-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });
  }

  /* ---------- BREAKING TICKER ---------- */
  function renderBreakingTicker() {
    const id = DATA.breakingIds[state.tickerIndex % DATA.breakingIds.length];
    const article = articleMap.get(id);
    if (!article) return;
    const btn = $("breakingHeadlineBtn");
    btn.textContent = `${t(article.kicker)} — ${t(article.title)}`;
    btn.dataset.articleId = article.id;
  }

  function stepTicker(delta) {
    const total = DATA.breakingIds.length;
    state.tickerIndex = (state.tickerIndex + delta + total) % total;
    renderBreakingTicker();
  }

  /* ---------- FRONT PAGE: TOP HEADINGS, LEAD, SUBLEADS, RAIL ---------- */
  function renderTopHeadings() {
    const items = DATA.articles.filter((a) => a.isTopHeading).slice(0, 8);
    $("topHeadingsList").innerHTML = items
      .map(
        (a) => `
        <li class="headings-item">
          <div class="headings-meta-row">
            <span class="tag-kicker">${escapeHtml(t(a.kicker))}</span>
            ${a.badge ? `<span class="tag-badge">${escapeHtml(t(a.badge))}</span>` : ""}
            <span class="tag-time">${escapeHtml(t(a.time))}</span>
          </div>
          <button type="button" class="headings-link" data-open-article="${a.id}">
            ${escapeHtml(t(a.title))}
          </button>
        </li>`
      )
      .join("");
  }

  function renderLeadAndSubLeads() {
    const lead = DATA.articles.find((a) => a.isLead) || DATA.articles[0];
    const highlights = (lead.highlights && t(lead.highlights)) || [];

    $("leadStoryCard").innerHTML = `
      <div class="lead-kicker-bar">
        <span class="lead-badge">${escapeHtml(t(lead.badge || { en: "LEAD STORY", hi: "प्रमुख ख़बर" }))}</span>
        <span class="tag-kicker">${escapeHtml(t(lead.kicker))}</span>
        <span class="lead-time">• ${escapeHtml(t(lead.time))}</span>
      </div>
      <h1 class="lead-headline" data-open-article="${lead.id}">${escapeHtml(t(lead.title))}</h1>
      <div class="lead-media" data-open-article="${lead.id}">
        <img src="${escapeHtml(lead.image)}" alt="${escapeHtml(t(lead.title))}" />
      </div>
      <p class="lead-deck">${escapeHtml(t(lead.summary))}</p>
      ${
        highlights.length
          ? `<ul class="lead-highlights">${highlights
              .map((h) => `<li>${escapeHtml(h)}</li>`)
              .join("")}</ul>`
          : ""
      }
    `;

    const subLeads = DATA.articles.filter((a) => a.isSubLead).slice(0, 2);
    $("subLeadsGrid").innerHTML = subLeads
      .map(
        (a) => `
        <article class="sublead-card" data-open-article="${a.id}">
          <div class="thumb-wrap">
            <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
          </div>
          <span class="card-kicker">${escapeHtml(t(a.kicker))}</span>
          <h3>${escapeHtml(t(a.title))}</h3>
        </article>`
      )
      .join("");
  }

  function renderRightRail() {
    // Live timeline
    $("liveTimelineList").innerHTML = DATA.liveTimeline
      .map(
        (item) => `
        <li class="live-entry">
          <span class="live-entry-time">${escapeHtml(t(item.time))}</span>
          <div class="live-entry-text" data-open-article="${item.articleId}">
            ${escapeHtml(t(item.text))}
          </div>
        </li>`
      )
      .join("");

    // Most Read
    const mostRead = DATA.articles.filter((a) => a.isMostRead).slice(0, 5);
    $("mostReadList").innerHTML = mostRead
      .map(
        (a, idx) => `
        <li class="most-read-item" data-open-article="${a.id}">
          <span class="most-read-rank">${idx + 1}</span>
          <span class="most-read-title">${escapeHtml(t(a.title))}</span>
        </li>`
      )
      .join("");

    renderPoll();
  }

  function renderPoll() {
    const poll = DATA.poll;
    const dict = DATA.ui[state.lang];
    $("pollQuestion").textContent = t(poll.question);

    const totalVotes = poll.options.reduce((sum, opt) => {
      return sum + opt.votes + (state.pollVote === opt.id ? 1 : 0);
    }, 0);

    $("pollOptions").innerHTML = poll.options
      .map((opt) => {
        const count = opt.votes + (state.pollVote === opt.id ? 1 : 0);
        const pct = Math.round((count / totalVotes) * 100);
        const isVoted = Boolean(state.pollVote);
        return `
          <button type="button" class="poll-option-btn ${state.pollVote === opt.id ? "selected" : ""}" data-poll-opt="${opt.id}">
            <span class="poll-bar-fill" style="width:${isVoted ? pct : 0}%"></span>
            <span class="poll-option-label">${escapeHtml(t(opt.label))}</span>
            ${isVoted ? `<span class="poll-option-pct">${pct}%</span>` : ""}
          </button>`;
      })
      .join("");

    $("pollFootnote").textContent = state.pollVote
      ? `${dict.votedMsg} ${totalVotes.toLocaleString("en-IN")}`
      : dict.votePrompt;
  }

  /* ---------- SECTION-WISE RENDERERS ---------- */
  function renderPoliticsSection() {
    let polArticles = DATA.articles.filter((a) => a.section === "politics");
    if (state.activeStateFilter !== "all") {
      const stateMatches = DATA.articles.filter(
        (a) => a.state === state.activeStateFilter && (a.section === "politics" || a.section === "states")
      );
      if (stateMatches.length) polArticles = stateMatches;
    }

    const featured = polArticles[0];
    const rest = polArticles.slice(1, 5);

    if (!featured) {
      $("politicsGrid").innerHTML = "";
      return;
    }

    $("politicsGrid").innerHTML = `
      <article class="featured-horizontal-card" data-open-article="${featured.id}">
        <div class="card-img">
          <img src="${escapeHtml(featured.image)}" alt="${escapeHtml(t(featured.title))}" loading="lazy" />
        </div>
        <div>
          <span class="card-kicker-inline">${escapeHtml(t(featured.kicker))}</span>
          <h3>${escapeHtml(t(featured.title))}</h3>
          <p>${escapeHtml(t(featured.summary))}</p>
          <div class="card-meta-line" style="margin-top:8px;">${escapeHtml(featured.dateline)} • ${escapeHtml(t(featured.time))}</div>
        </div>
      </article>
      <div class="story-stack-list">
        ${rest
          .map(
            (a) => `
            <article class="stack-row-card" data-open-article="${a.id}">
              <div class="row-thumb">
                <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
              </div>
              <div>
                <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
                <h4>${escapeHtml(t(a.title))}</h4>
                <div class="card-meta-line">${escapeHtml(t(a.time))}</div>
              </div>
            </article>`
          )
          .join("")}
      </div>
    `;
  }

  function renderStatesSection() {
    const items = DATA.articles.filter((a) => a.section === "states").slice(0, 4);
    $("statesGrid").innerHTML = items
      .map(
        (a) => `
        <article class="state-card" data-open-article="${a.id}">
          <span class="state-pill">${escapeHtml(t(a.kicker))}</span>
          <h4>${escapeHtml(t(a.title))}</h4>
          <p>${escapeHtml(t(a.summary))}</p>
        </article>`
      )
      .join("");
  }

  function renderSportsSection() {
    $("scoreboardStrip").innerHTML = DATA.scoreboard
      .map(
        (m) => `
        <div class="score-card">
          <div class="score-status">
            <span>${escapeHtml(m.status)}</span>
            <span class="score-series">${escapeHtml(m.series)}</span>
          </div>
          <div class="score-teams">
            <div class="score-team-row"><span>${escapeHtml(m.teamA)}</span><span>${escapeHtml(m.scoreA)}</span></div>
            <div class="score-team-row"><span>${escapeHtml(m.teamB)}</span><span>${escapeHtml(m.scoreB)}</span></div>
          </div>
          <div class="score-summary">${escapeHtml(t(m.summary))}</div>
        </div>`
      )
      .join("");

    const sportsItems = DATA.articles.filter((a) => a.section === "sports");
    const lead = sportsItems[0];
    const others = sportsItems.slice(1, 4);

    $("sportsGrid").innerHTML = `
      <article class="sports-lead-card" data-open-article="${lead.id}">
        <img src="${escapeHtml(lead.image)}" alt="${escapeHtml(t(lead.title))}" loading="lazy" />
        <div class="sports-lead-overlay">
          <span class="lead-badge">${escapeHtml(t(lead.kicker))}</span>
          <h3>${escapeHtml(t(lead.title))}</h3>
          <p>${escapeHtml(t(lead.summary))}</p>
        </div>
      </article>
      <div class="story-stack-list">
        ${others
          .map(
            (a) => `
            <article class="stack-row-card" data-open-article="${a.id}">
              <div class="row-thumb">
                <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
              </div>
              <div>
                <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
                <h4>${escapeHtml(t(a.title))}</h4>
                <div class="card-meta-line">${escapeHtml(a.dateline)} • ${escapeHtml(t(a.time))}</div>
              </div>
            </article>`
          )
          .join("")}
      </div>
    `;
  }

  function renderBusinessSection() {
    $("marketCardsStrip").innerHTML = DATA.markets
      .map(
        (m) => `
        <div class="market-card">
          <div class="market-card-name">${escapeHtml(m.name)}</div>
          <div class="market-card-val">${escapeHtml(m.value)}</div>
          <div class="market-card-chg ${m.up ? "is-up" : "is-down"}">${m.up ? "▲" : "▼"} ${escapeHtml(m.change)}</div>
        </div>`
      )
      .join("");

    const bizItems = DATA.articles.filter((a) => a.section === "business").slice(0, 4);
    $("businessGrid").innerHTML = bizItems
      .map(
        (a) => `
        <article class="grid-news-card" data-open-article="${a.id}">
          <div class="thumb-box">
            <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
          </div>
          <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
          <h4>${escapeHtml(t(a.title))}</h4>
          <div class="card-meta-line">${escapeHtml(t(a.time))}</div>
        </article>`
      )
      .join("");
  }

  function renderCompactSection(sectionKey, containerId) {
    const items = DATA.articles.filter((a) => a.section === sectionKey);
    const lead = items[0];
    const rest = items.slice(1, 4);

    if (!lead) return;
    $(containerId).innerHTML = `
      <article class="compact-lead" data-open-article="${lead.id}">
        <div class="thumb-box">
          <img src="${escapeHtml(lead.image)}" alt="${escapeHtml(t(lead.title))}" loading="lazy" />
        </div>
        <span class="card-kicker-inline">${escapeHtml(t(lead.kicker))}</span>
        <h3>${escapeHtml(t(lead.title))}</h3>
        <p>${escapeHtml(t(lead.summary))}</p>
      </article>
      <div>
        ${rest
          .map(
            (a) => `
            <article class="compact-text-link" data-open-article="${a.id}">
              <span class="card-kicker-inline">${escapeHtml(t(a.kicker))} • ${escapeHtml(t(a.time))}</span>
              <h4>${escapeHtml(t(a.title))}</h4>
            </article>`
          )
          .join("")}
      </div>
    `;
  }

  function renderOpinionSection() {
    const items = DATA.articles.filter((a) => a.section === "opinion").slice(0, 3);
    $("opinionGrid").innerHTML = items
      .map(
        (a) => `
        <article class="opinion-card" data-open-article="${a.id}">
          <div class="opinion-author">${escapeHtml(t(a.kicker))} • ${escapeHtml(a.byline)}</div>
          <h4>${escapeHtml(t(a.title))}</h4>
          <p>${escapeHtml(t(a.summary))}</p>
        </article>`
      )
      .join("");
  }

  function renderWorldSection() {
    const worldItems = DATA.articles.filter((a) => a.section === "world").slice(0, 4);
    $("worldGrid").innerHTML = worldItems
      .map(
        (a) => `
        <article class="grid-news-card" data-open-article="${a.id}">
          <div class="thumb-box">
            <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
          </div>
          <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
          <h4>${escapeHtml(t(a.title))}</h4>
          <div class="card-meta-line">${escapeHtml(a.dateline)} • ${escapeHtml(t(a.time))}</div>
        </article>`
      )
      .join("");
  }

  function renderVisualStories() {
    $("visualStoriesGrid").innerHTML = DATA.visualStories
      .map(
        (v) => `
        <article class="visual-card" data-open-article="${v.articleId}">
          <img src="${escapeHtml(v.image)}" alt="${escapeHtml(t(v.title))}" loading="lazy" />
          <div class="visual-card-caption">
            <span>${escapeHtml(t(v.tag))}</span>
            <h4>${escapeHtml(t(v.title))}</h4>
          </div>
        </article>`
      )
      .join("");
  }

  /* ---------- SEARCH & SECTION FILTERING ---------- */
  function renderSearchResults() {
    const q = state.searchQuery.trim().toLowerCase();
    const searchSec = $("searchResultsSection");
    const dict = DATA.ui[state.lang];

    if (!q) {
      searchSec.hidden = true;
      return;
    }

    const matches = DATA.articles.filter((a) => {
      const hay = [
        a.title.en,
        a.title.hi,
        a.summary.en,
        a.summary.hi,
        a.kicker.en,
        a.kicker.hi,
        a.dateline,
        a.section
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    searchSec.hidden = false;
    $("searchResultsTitle").textContent = `${dict.searchTitle} "${state.searchQuery}" (${matches.length})`;

    if (!matches.length) {
      $("searchResultsGrid").innerHTML = `<p style="grid-column:1/-1;color:var(--text-muted);">${escapeHtml(dict.noSearchResults)}</p>`;
      return;
    }

    $("searchResultsGrid").innerHTML = matches
      .map(
        (a) => `
        <article class="grid-news-card" data-open-article="${a.id}">
          <div class="thumb-box">
            <img src="${escapeHtml(a.image)}" alt="${escapeHtml(t(a.title))}" loading="lazy" />
          </div>
          <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
          <h4>${escapeHtml(t(a.title))}</h4>
          <div class="card-meta-line">${escapeHtml(a.dateline)} • ${escapeHtml(t(a.time))}</div>
        </article>`
      )
      .join("");
  }

  function updateSectionNavHighlight(section) {
    state.activeSection = section;
    document.querySelectorAll(".nav-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.section === section);
    });
  }

  /* ---------- ARTICLE READER MODAL ---------- */
  function openArticleModal(articleId) {
    const article = articleMap.get(articleId);
    if (!article) return;
    state.currentArticleId = articleId;

    $("modalCategory").textContent = `${t(article.kicker)} • ${article.dateline}`;
    $("modalHeadline").textContent = t(article.title);
    $("modalDeck").textContent = t(article.summary);
    $("modalByline").textContent = article.byline;
    $("modalTime").textContent = t(article.time);
    $("modalImage").src = article.image;
    $("modalImage").alt = t(article.title);
    $("modalCaption").textContent = article.caption ? t(article.caption) : `${article.dateline} Bureau`;

    const paragraphs = t(article.body) || [];
    $("modalProse").innerHTML = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
    $("modalProse").style.fontSize = `${state.readerFontSize}px`;

    if (article.externalUrl) {
      $("modalExternalLink").href = article.externalUrl;
      $("modalSourceCta").hidden = false;
    } else {
      $("modalSourceCta").hidden = true;
    }

    const related = DATA.articles.filter((a) => a.id !== article.id && a.section === article.section).slice(0, 3);
    $("modalRelatedList").innerHTML = related
      .map((r) => `<li data-open-article="${r.id}">${escapeHtml(t(r.title))}</li>`)
      .join("");

    syncModalSaveButton();
    $("articleModal").hidden = false;
    $("articleModal").setAttribute("aria-hidden", "false");
    $("articleModal").querySelector(".article-modal-sheet").scrollTop = 0;
    document.body.style.overflow = "hidden";
  }

  function closeArticleModal() {
    $("articleModal").hidden = true;
    $("articleModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    state.currentArticleId = null;
  }

  function syncModalSaveButton() {
    const isSaved = state.savedIds.includes(state.currentArticleId);
    const btn = $("modalSaveBtn");
    btn.classList.toggle("saved-active", isSaved);
    btn.textContent = isSaved ? "★ Saved" : "★ Save";
  }

  function toggleSaveArticle(articleId) {
    if (!articleId) return;
    const idx = state.savedIds.indexOf(articleId);
    if (idx === -1) {
      state.savedIds.unshift(articleId);
    } else {
      state.savedIds.splice(idx, 1);
    }
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(state.savedIds));
    updateSavedBadge();
    if (state.currentArticleId === articleId) syncModalSaveButton();
    renderSavedDrawer();
  }

  function updateSavedBadge() {
    $("savedCount").textContent = state.savedIds.length;
  }

  function renderSavedDrawer() {
    const dict = DATA.ui[state.lang];
    const valid = state.savedIds.map((id) => articleMap.get(id)).filter(Boolean);
    if (!valid.length) {
      $("savedDrawerList").innerHTML = `<p style="color:var(--text-muted);font-size:13.5px;">${escapeHtml(dict.emptySaved)}</p>`;
      return;
    }
    $("savedDrawerList").innerHTML = valid
      .map(
        (a) => `
        <div class="saved-item-row">
          <div>
            <span class="card-kicker-inline">${escapeHtml(t(a.kicker))}</span>
            <div class="saved-item-title" data-open-article="${a.id}">${escapeHtml(t(a.title))}</div>
          </div>
          <button type="button" class="remove-saved-btn" data-remove-saved="${a.id}">×</button>
        </div>`
      )
      .join("");
  }

  /* ---------- LIVE TV DESK MODAL ---------- */
  function renderLiveTvChannel(channelKey) {
    state.activeChannel = channelKey;
    const ch = DATA.liveChannels[channelKey];
    if (!ch) return;

    $("liveTvPoster").src = ch.poster;
    $("liveChannelTag").textContent = ch.tag;
    $("liveLowerThird").textContent = t(ch.headline);
    $("liveTvShowTitle").textContent = ch.tag;
    $("liveRundownList").innerHTML = ch.rundown
      .map((r) => `<li><strong>${escapeHtml(r.time)}</strong>${escapeHtml(r.text)}</li>`)
      .join("");

    document.querySelectorAll(".channel-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.channel === channelKey);
    });
  }

  function openLiveTvModal() {
    renderLiveTvChannel(state.activeChannel);
    $("liveTvModal").hidden = false;
    $("liveTvModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLiveTvModal() {
    $("liveTvModal").hidden = true;
    $("liveTvModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  /* ---------- FULL RENDER ---------- */
  function renderAll() {
    applyStaticI18n();
    renderBreakingTicker();
    renderTopHeadings();
    renderLeadAndSubLeads();
    renderRightRail();
    renderWorldSection();
    renderPoliticsSection();
    renderStatesSection();
    renderSportsSection();
    renderBusinessSection();
    renderCompactSection("tech", "techGrid");
    renderCompactSection("entertainment", "entertainmentGrid");
    renderOpinionSection();
    renderVisualStories();
    renderSearchResults();
    updateSavedBadge();
    renderSavedDrawer();
    if (state.currentArticleId) {
      openArticleModal(state.currentArticleId);
    }
  }

  /* ---------- EVENT LISTENERS ---------- */
  function bindEvents() {
    // Edition switcher
    document.querySelectorAll(".edition-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        localStorage.setItem(STORAGE_KEYS.lang, state.lang);
        renderAll();
        fetchLiveNews(false);
      });
    });

    // Live RSS refresh
    $("refreshLiveBtn").addEventListener("click", () => fetchLiveNews(true));

    // Theme toggle (Light / Dark)
    $("themeToggleBtn").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem(STORAGE_KEYS.theme, state.theme);
      applyTheme();
    });

    // Trending topic chips quick-filter
    $("trendingChips").addEventListener("click", (e) => {
      const chip = e.target.closest(".topic-chip");
      if (!chip) return;
      const query = chip.dataset.chip;
      const isSame = state.searchQuery.toLowerCase() === query.toLowerCase();
      state.searchQuery = isSame ? "" : query;
      $("newsSearchInput").value = state.searchQuery;
      $("clearSearchBtn").hidden = !state.searchQuery;
      document.querySelectorAll(".topic-chip").forEach((c) => {
        c.classList.toggle("active", !isSame && c === chip);
      });
      renderSearchResults();
      if (state.searchQuery) {
        $("searchResultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    // Global click delegation for articles, poll, saved removal
    document.addEventListener("click", (e) => {
      const articleTrigger = e.target.closest("[data-open-article]");
      if (articleTrigger) {
        $("savedDrawer").hidden = true;
        closeCmsModal();
        openArticleModal(articleTrigger.dataset.openArticle);
        return;
      }

      const pollBtn = e.target.closest("[data-poll-opt]");
      if (pollBtn) {
        state.pollVote = pollBtn.dataset.pollOpt;
        localStorage.setItem(STORAGE_KEYS.pollVote, state.pollVote);
        renderPoll();
        return;
      }

      const removeSaved = e.target.closest("[data-remove-saved]");
      if (removeSaved) {
        toggleSaveArticle(removeSaved.dataset.removeSaved);
        return;
      }
    });

    // Breaking ticker controls
    $("breakingHeadlineBtn").addEventListener("click", () => {
      const id = $("breakingHeadlineBtn").dataset.articleId;
      if (id) openArticleModal(id);
    });
    $("tickerPrevBtn").addEventListener("click", () => stepTicker(-1));
    $("tickerNextBtn").addEventListener("click", () => stepTicker(1));
    $("tickerPauseBtn").addEventListener("click", () => {
      state.tickerPaused = !state.tickerPaused;
      $("tickerPauseBtn").textContent = state.tickerPaused ? "▶" : "❚❚";
    });

    // State tabs in Politics
    $("stateTabs").addEventListener("click", (e) => {
      const tab = e.target.closest(".state-tab");
      if (!tab) return;
      state.activeStateFilter = tab.dataset.state;
      document.querySelectorAll(".state-tab").forEach((tEl) => {
        tEl.classList.toggle("active", tEl === tab);
      });
      renderPoliticsSection();
    });

    // Primary nav smooth highlight
    document.querySelectorAll(".nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        updateSectionNavHighlight(link.dataset.section);
        $("primaryNav").classList.remove("mobile-open");
      });
    });

    // Mobile menu
    $("mobileMenuBtn").addEventListener("click", () => {
      $("primaryNav").classList.toggle("mobile-open");
    });

    // Search
    $("newsSearchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      $("clearSearchBtn").hidden = !state.searchQuery;
      renderSearchResults();
    });

    $("clearSearchBtn").addEventListener("click", () => {
      state.searchQuery = "";
      $("newsSearchInput").value = "";
      $("clearSearchBtn").hidden = true;
      renderSearchResults();
    });

    // Article modal controls
    $("closeArticleModal").addEventListener("click", closeArticleModal);
    $("articleModal").addEventListener("click", (e) => {
      if (e.target === $("articleModal")) closeArticleModal();
    });
    $("fontUpBtn").addEventListener("click", () => {
      state.readerFontSize = Math.min(22, state.readerFontSize + 1);
      localStorage.setItem(STORAGE_KEYS.fontSize, state.readerFontSize);
      $("modalProse").style.fontSize = `${state.readerFontSize}px`;
    });
    $("fontDownBtn").addEventListener("click", () => {
      state.readerFontSize = Math.max(14, state.readerFontSize - 1);
      localStorage.setItem(STORAGE_KEYS.fontSize, state.readerFontSize);
      $("modalProse").style.fontSize = `${state.readerFontSize}px`;
    });
    $("modalSaveBtn").addEventListener("click", () => toggleSaveArticle(state.currentArticleId));
    $("modalShareBtn").addEventListener("click", () => {
      const url = `${window.location.href.split("#")[0]}#story=${state.currentArticleId}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).catch(() => {});
      }
      showToast(DATA.ui[state.lang].copiedLink);
    });

    // Live TV modal
    $("openLiveTvBtn").addEventListener("click", openLiveTvModal);
    $("closeLiveTvModal").addEventListener("click", closeLiveTvModal);
    $("liveTvModal").addEventListener("click", (e) => {
      if (e.target === $("liveTvModal")) closeLiveTvModal();
    });
    document.querySelectorAll(".channel-btn").forEach((btn) => {
      btn.addEventListener("click", () => renderLiveTvChannel(btn.dataset.channel));
    });

    // Saved drawer
    $("openSavedBtn").addEventListener("click", () => {
      renderSavedDrawer();
      $("savedDrawer").hidden = false;
      $("savedDrawer").setAttribute("aria-hidden", "false");
    });
    $("closeSavedDrawer").addEventListener("click", () => {
      $("savedDrawer").hidden = true;
      $("savedDrawer").setAttribute("aria-hidden", "true");
    });
    $("savedDrawer").addEventListener("click", (e) => {
      if (e.target === $("savedDrawer")) {
        $("savedDrawer").hidden = true;
        $("savedDrawer").setAttribute("aria-hidden", "true");
      }
    });

    // E-Paper & Newsletter
    $("epaperBtn").addEventListener("click", () => {
      showToast(DATA.ui[state.lang].epaperToast);
    });
    $("newsletterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      $("newsletterMsg").textContent = DATA.ui[state.lang].subscribedOk;
      $("newsletterEmail").value = "";
    });

    // Escape closes overlays
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeArticleModal();
        closeLiveTvModal();
        closeCmsModal();
        $("savedDrawer").hidden = true;
      }
    });

    bindCmsEvents();
  }

  /* ---------- NEWSROOM STUDIO / CUSTOM CMS ---------- */
  function saveCustomStories() {
    try {
      localStorage.setItem(STORAGE_KEYS.customStories, JSON.stringify(state.customStories));
    } catch (_err) {
      showToast("Storage full — try a smaller image or an image URL.");
    }
  }

  function rebuildArticleCatalog() {
    const hasCustomLead = state.customStories.some((s) => s.isLead);
    const hasLive = state.liveArticles.length > 0;

    let livePrepared = state.liveArticles.map((a) => ({ ...a, isLead: false, isSubLead: false }));
    if (hasLive) {
      if (!hasCustomLead) {
        const leadIdx = livePrepared.findIndex((a) => a.image && a.image.startsWith("http") && a.section === "politics");
        const pickLead = leadIdx >= 0 ? leadIdx : livePrepared.findIndex((a) => a.image && a.image.startsWith("http"));
        if (pickLead >= 0) livePrepared[pickLead].isLead = true;
      }
      let subCount = 0;
      for (let i = 0; i < livePrepared.length && subCount < 2; i++) {
        if (!livePrepared[i].isLead && livePrepared[i].image && livePrepared[i].image.startsWith("http") && (livePrepared[i].section === "world" || livePrepared[i].section === "sports" || livePrepared[i].section === "tech")) {
          livePrepared[i].isSubLead = true;
          subCount++;
        }
      }
    }

    const useLiveLead = hasCustomLead || livePrepared.some((a) => a.isLead);
    const useLiveSubs = livePrepared.filter((a) => a.isSubLead).length >= 2;

    const liveOrBase = hasLive
      ? [
          ...livePrepared,
          ...BASE_ARTICLES.filter((a) => a.isLead || a.isSubLead || a.section === "states" || a.section === "opinion")
        ]
      : BASE_ARTICLES;

    const normalizedBase = liveOrBase.map((a) => ({
      ...a,
      isLead: useLiveLead && !a.isCustom && a.id === "lead-1" ? false : a.isLead,
      isSubLead: useLiveSubs && !a.isCustom && (a.id === "sub-1" || a.id === "sub-2") ? false : a.isSubLead
    }));
    DATA.articles = [...state.customStories, ...normalizedBase];

    articleMap.clear();
    DATA.articles.forEach((a) => articleMap.set(a.id, a));

    const liveVisuals = DATA.articles
      .filter((a) => a.image && a.image.startsWith("http"))
      .slice(0, 4)
      .map((a) => ({
        articleId: a.id,
        tag: a.kicker,
        image: a.image,
        title: a.title
      }));
    if (liveVisuals.length >= 4) {
      DATA.visualStories = liveVisuals;
    }

    const customBreaking = state.customStories.filter((s) => s.isBreaking).map((s) => s.id);
    const liveTopIds = state.liveArticles.filter((a) => a.isTopHeading).slice(0, 5).map((a) => a.id);
    const fallbackBreaking = liveTopIds.length ? [...liveTopIds, ...BASE_BREAKING_IDS.slice(0, 2)] : BASE_BREAKING_IDS;
    DATA.breakingIds = [...new Set([...customBreaking, ...fallbackBreaking])];
  }

  function renderCmsList() {
    const dict = DATA.ui[state.lang];
    $("cmsCustomCount").textContent = state.customStories.length;
    if (!state.customStories.length) {
      $("cmsCustomList").innerHTML = `<p style="color:var(--text-muted);font-size:13px;">${escapeHtml(dict.cmsEmptyList)}</p>`;
      return;
    }

    $("cmsCustomList").innerHTML = state.customStories
      .map((s) => {
        const badges = [
          s.section.toUpperCase(),
          s.isLead ? "LEAD" : "",
          s.isTopHeading ? "TOP" : "",
          s.isMostRead ? "TRENDING" : "",
          s.isBreaking ? "BREAKING" : ""
        ].filter(Boolean);
        return `
          <div class="cms-custom-item">
            <div class="cms-badges-row">
              ${badges.map((b) => `<span class="cms-mini-badge">${escapeHtml(b)}</span>`).join("")}
            </div>
            <h4>${escapeHtml(t(s.title))}</h4>
            <div class="cms-item-actions">
              <button type="button" data-open-article="${s.id}">View</button>
              <button type="button" data-cms-edit="${s.id}">Edit</button>
              <button type="button" data-cms-delete="${s.id}">Delete</button>
            </div>
          </div>`;
      })
      .join("");
  }

  function resetCmsForm() {
    $("cmsForm").reset();
    $("cmsEditId").value = "";
    state.cmsUploadedDataUrl = "";
    $("cmsImagePreview").src = "assets/tech-bengaluru.jpg";
    $("cmsIsTopHeading").checked = true;
    $("cmsIsMostRead").checked = true;
    $("cmsIsBreaking").checked = false;
    $("cmsIsLead").checked = false;
    $("cmsSubmitBtn").textContent = DATA.ui[state.lang].cmsPublishSubmit;
  }

  function openCmsModal() {
    renderCmsList();
    $("cmsModal").hidden = false;
    $("cmsModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeCmsModal() {
    $("cmsModal").hidden = true;
    $("cmsModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function compressImageFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function bindCmsEvents() {
    $("openCmsBtn").addEventListener("click", openCmsModal);
    $("closeCmsModal").addEventListener("click", closeCmsModal);
    $("cmsModal").addEventListener("click", (e) => {
      if (e.target === $("cmsModal")) closeCmsModal();
    });

    $("cmsResetBtn").addEventListener("click", resetCmsForm);

    $("cmsImageUrl").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      if (val) {
        state.cmsUploadedDataUrl = "";
        $("cmsImagePreview").src = val;
      }
    });

    $("cmsImageFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageFile(file, (dataUrl) => {
        state.cmsUploadedDataUrl = dataUrl;
        $("cmsImageUrl").value = "";
        $("cmsImagePreview").src = dataUrl;
      });
    });

    document.querySelectorAll(".cms-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cmsUploadedDataUrl = "";
        $("cmsImageUrl").value = btn.dataset.preset;
        $("cmsImagePreview").src = btn.dataset.preset;
      });
    });

    $("cmsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = $("cmsEditId").value.trim();
      const title = $("cmsTitle").value.trim();
      const summary = $("cmsSummary").value.trim();
      const bodyRaw = $("cmsBody").value.trim();
      if (!title || !summary || !bodyRaw) return;

      const section = $("cmsSection").value;
      const stateVal = $("cmsState").value;
      const kicker = ($("cmsKicker").value.trim() || section).toUpperCase();
      const dateline = ($("cmsDateline").value.trim() || "NEW DELHI").toUpperCase();
      const byline = $("cmsByline").value.trim() || "By GenZ Adda Desk";
      const imgSrc =
        state.cmsUploadedDataUrl || $("cmsImageUrl").value.trim() || SECTION_IMAGES[section] || "assets/tech-bengaluru.jpg";
      const paragraphs = bodyRaw
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean);

      const isLead = $("cmsIsLead").checked;
      if (isLead) {
        state.customStories = state.customStories.map((s) => ({ ...s, isLead: false }));
      }

      const storyObj = {
        id: editId || `custom-${Date.now()}`,
        isCustom: true,
        section,
        state: stateVal,
        isLead,
        isTopHeading: $("cmsIsTopHeading").checked,
        isMostRead: $("cmsIsMostRead").checked,
        isBreaking: $("cmsIsBreaking").checked,
        badge: { en: kicker, hi: kicker },
        kicker: { en: kicker, hi: kicker },
        time: { en: "Just now", hi: "अभी" },
        image: imgSrc,
        caption: { en: `${dateline} • GenZ Adda Studio`, hi: `${dateline} • जेन-ज़ी अड्डा स्टूडियो` },
        byline,
        dateline,
        title: { en: title, hi: title },
        summary: { en: summary, hi: summary },
        body: { en: paragraphs, hi: paragraphs }
      };

      if (editId) {
        state.customStories = state.customStories.map((s) => (s.id === editId ? storyObj : s));
        showToast(DATA.ui[state.lang].cmsUpdatedToast);
      } else {
        state.customStories.unshift(storyObj);
        showToast(DATA.ui[state.lang].cmsPublishedToast);
      }

      saveCustomStories();
      rebuildArticleCatalog();
      renderAll();
      renderCmsList();
      resetCmsForm();
    });

    $("cmsCustomList").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-cms-edit]");
      if (editBtn) {
        const story = state.customStories.find((s) => s.id === editBtn.dataset.cmsEdit);
        if (!story) return;
        $("cmsEditId").value = story.id;
        $("cmsTitle").value = t(story.title);
        $("cmsSummary").value = t(story.summary);
        $("cmsSection").value = story.section;
        $("cmsState").value = story.state || "all";
        $("cmsKicker").value = t(story.kicker);
        $("cmsDateline").value = story.dateline || "";
        $("cmsByline").value = story.byline || "";
        $("cmsBody").value = (t(story.body) || []).join("\n\n");
        $("cmsIsTopHeading").checked = Boolean(story.isTopHeading);
        $("cmsIsMostRead").checked = Boolean(story.isMostRead);
        $("cmsIsBreaking").checked = Boolean(story.isBreaking);
        $("cmsIsLead").checked = Boolean(story.isLead);
        if (story.image && story.image.startsWith("data:")) {
          state.cmsUploadedDataUrl = story.image;
          $("cmsImageUrl").value = "";
        } else {
          state.cmsUploadedDataUrl = "";
          $("cmsImageUrl").value = story.image || "";
        }
        $("cmsImagePreview").src = story.image || "assets/tech-bengaluru.jpg";
        $("cmsSubmitBtn").textContent = DATA.ui[state.lang].cmsUpdateSubmit;
        return;
      }

      const delBtn = e.target.closest("[data-cms-delete]");
      if (delBtn) {
        const id = delBtn.dataset.cmsDelete;
        state.customStories = state.customStories.filter((s) => s.id !== id);
        saveCustomStories();
        rebuildArticleCatalog();
        renderAll();
        renderCmsList();
        showToast(DATA.ui[state.lang].cmsDeletedToast);
      }
    });

    $("cmsExportBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.customStories, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "genz-adda-stories.json";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  /* ---------- LIVE RSS INTEGRATION (INDIA + GLOBAL) ---------- */
  const BASE_ARTICLES = DATA.articles.slice();
  const BASE_BREAKING_IDS = DATA.breakingIds.slice();
  const SECTION_IMAGES = {
    world: "assets/lead-parliament.svg",
    politics: "assets/lead-parliament.svg",
    sports: "assets/cricket-stadium.svg",
    business: "assets/markets-mumbai.svg",
    tech: "assets/tech-bengaluru.jpg",
    entertainment: "assets/cinema-premiere.svg",
    states: "assets/infra-train.jpg"
  };

  function normalizeLiveItems(items) {
    return items.map((item, idx) => {
      const sec = item.section || "world";
      const img = item.image || SECTION_IMAGES[sec] || "assets/lead-parliament.svg";
      const kickerLabel = (item.source || sec.toUpperCase()).toUpperCase();
      const summaryText = item.summary || item.title;
      return {
        id: `live-${sec}-${idx}-${Date.now()}`,
        section: sec,
        state: "all",
        isTopHeading: item.isTopHeading || false,
        isMostRead: idx < 2 && (sec === "politics" || sec === "world" || sec === "sports"),
        externalUrl: item.link || "",
        badge: { en: "LIVE WIRE", hi: "लाइव फ़ीड" },
        kicker: { en: kickerLabel, hi: kickerLabel },
        time: { en: item.timeAgo || "Live", hi: item.timeAgo || "ताज़ा" },
        image: img,
        caption: {
          en: `${item.source || "Wire Service"} • Live RSS Desk`,
          hi: `${item.source || "न्यूज़ वायर"} • लाइव फ़ीड`
        },
        byline: item.source || "Wire Desk",
        dateline: item.region === "global" ? "GLOBAL" : "INDIA",
        title: { en: item.title, hi: item.title },
        summary: { en: summaryText, hi: summaryText },
        body: {
          en: [
            summaryText,
            `Source: ${item.source || "News Desk"} (${item.published || "Latest Edition"}). Click the button below to read the full coverage on the publisher's site.`
          ],
          hi: [
            summaryText,
            `स्रोत: ${item.source || "न्यूज़ डेस्क"} (${item.published || "ताज़ा संस्करण"})। पूरी रिपोर्ट पढ़ने के लिए नीचे दिए गए मूल स्रोत बटन पर क्लिक करें।`
          ]
        }
      };
    });
  }

  async function fetchLiveNews(showNotice) {
    if (!window.location.protocol.startsWith("http")) return;
    const statusEl = $("liveFeedStatusText");
    if (statusEl) statusEl.textContent = state.lang === "hi" ? "लोड हो रहा..." : "SYNCING...";

    try {
      const res = await fetch(`/api/live-news?lang=${encodeURIComponent(state.lang)}&t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (!payload || !Array.isArray(payload.items) || !payload.items.length) return;

      state.liveArticles = normalizeLiveItems(payload.items);
      rebuildArticleCatalog();

      const topLiveIds = state.liveArticles.filter((a) => a.isTopHeading).slice(0, 6).map((a) => a.id);
      if (topLiveIds.length && !state.customStories.some((s) => s.isBreaking)) {
        state.tickerIndex = 0;
      }

      if (statusEl) statusEl.textContent = state.lang === "hi" ? "लाइव: भारत + विश्व" : "LIVE: INDIA + GLOBAL";
      renderAll();
      if (showNotice) showToast(DATA.ui[state.lang].liveSyncOk);
    } catch (_err) {
      if (statusEl) statusEl.textContent = DATA.ui[state.lang].liveFeedLoading;
    }
  }

  function applyTheme() {
    const isDark = state.theme === "dark";
    document.body.classList.toggle("theme-dark", isDark);
    const btn = $("themeToggleBtn");
    if (btn) btn.textContent = isDark ? "☀ Light" : "☾ Dark";
  }

  /* ---------- IMAGE FALLBACK ---------- */
  document.addEventListener(
    "error",
    (e) => {
      const target = e.target;
      if (target && target.tagName === "IMG" && !target.dataset.fallbackApplied) {
        target.dataset.fallbackApplied = "1";
        target.src = "assets/lead-parliament.svg";
      }
    },
    true
  );

  /* ---------- INIT ---------- */
  applyTheme();
  rebuildArticleCatalog();
  updateClock();
  setInterval(updateClock, 15000);
  setInterval(rotateWeather, 5500);
  setInterval(() => {
    if (!state.tickerPaused) stepTicker(1);
  }, 4500);

  bindEvents();
  renderAll();
  fetchLiveNews(false);
})();
