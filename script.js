(() => {
  const ALL_GENRES = "__ALL__";
  const INTERNAL_VIEWS = ["home", "musica", "bio", "contatti"];

  const state = {
    tracks: [],
    filteredTracks: [],
    currentTrackIndex: -1,
    isPlaying: false,
    shuffle: false,
    repeat: false,
    activeGenre: ALL_GENRES,
    search: "",
    featuredLimit: 3,
    enabledViews: new Set(["home", "musica", "bio"]),
    activeView: "home",
    labels: {
      standby: "Standby",
      playing: "Playing",
      player_empty_title: "Seleziona una traccia",
      player_empty_sub: "Pronto all'ascolto",
      catalog_kicker: "CATALOGO COMPLETO",
      catalog_title: "Musica",
      catalog_all: "Tutte",
      search_placeholder: "Cerca traccia o BPM...",
      track_singular: "traccia",
      track_plural: "tracce",
      no_bpm: "STUDIO",
      empty_tracks: "Nessuna traccia disponibile.",
      empty_filter: "Nessuna traccia corrisponde ai filtri selezionati.",
      bio_kicker: "IDENTITÀ",
      contact_kicker: "RETE & CANALI",
      empty_socials: "Aggiungi email e link social direttamente dal pannello /admin quando vuoi.",
    },
    audioCtx: null,
    analyser: null,
    freqData: null,
    audioReady: false,
  };

  const els = {
    intro: document.getElementById("intro-overlay"),
    header: document.getElementById("site-header"),
    navLinks: document.getElementById("nav-links"),
    footerLinks: document.getElementById("footer-links"),
    menuToggle: document.getElementById("menu-toggle"),
    liveLabel: document.querySelector(".live-label"),
    cursorGlow: document.getElementById("cursor-glow"),
    audio: document.getElementById("audio-el"),
    playerTitle: document.getElementById("player-title"),
    playerSub: document.getElementById("player-sub"),
    playerDisc: document.getElementById("player-disc"),
    btnPlay: document.getElementById("btn-play"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    btnShuffle: document.getElementById("btn-shuffle"),
    btnRepeat: document.getElementById("btn-repeat"),
    btnMute: document.getElementById("btn-mute"),
    volumeWrap: document.querySelector(".volume-wrap"),
    seekBar: document.getElementById("seek-bar"),
    volumeBar: document.getElementById("volume-bar"),
    timeCurrent: document.getElementById("time-current"),
    timeDuration: document.getElementById("time-duration"),
    homeGrid: document.getElementById("home-tracks-grid"),
    allGrid: document.getElementById("all-tracks-grid"),
    genreFilters: document.getElementById("genre-filters"),
    searchInput: document.getElementById("track-search"),
    catalogCounter: document.getElementById("catalog-counter"),
    homeTrackCount: document.getElementById("home-track-count"),
    heroCtaPrimary: document.getElementById("hero-cta-primary"),
    heroCtaSecondary: document.getElementById("hero-cta-secondary"),
    featuredLinkBtn: document.getElementById("featured-link-btn"),
    homeBioSection: document.getElementById("home-bio-section"),
    bgCanvas: document.getElementById("bg-canvas"),
    heroViz: document.getElementById("hero-viz"),
    playerViz: document.getElementById("player-viz"),
  };

  /* ---------------- UTILITIES ---------------- */
  function escapeHtml(value = "") {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toSafeUrl(path) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    const clean = String(path).trim().replace(/^\/+/, "");
    return clean
      .split("/")
      .map((seg) => {
        try {
          return encodeURIComponent(decodeURIComponent(seg));
        } catch {
          return encodeURIComponent(seg);
        }
      })
      .join("/");
  }

  function toExternalUrl(url) {
    const s = String(url || "").trim();
    if (!s) return "";
    if (/^(https?:\/\/|mailto:)/i.test(s)) return s;
    if (/^www\./i.test(s)) return `https://${s}`;
    return "";
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  /* ---------------- INTRO ACCIAIO ---------------- */
  let introClosed = false;
  function closeIntro() {
    if (introClosed) return;
    introClosed = true;
    els.intro.classList.add("opening");
    document.body.classList.remove("intro-lock");
    setTimeout(() => {
      els.intro.classList.add("done");
    }, 900);
    revealInitial();
  }

  setTimeout(closeIntro, 2600);
  els.intro.addEventListener("click", closeIntro);
  els.intro.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " " || e.key === "Escape") closeIntro();
  });

  /* ---------------- NAVIGAZIONE SPA DINAMICA ---------------- */
  function getFallbackView() {
    if (state.enabledViews.has("home")) return "home";
    const first = [...state.enabledViews][0];
    return first || "home";
  }

  function switchView(viewName, updateHash = true) {
    const fallback = getFallbackView();
    const target = state.enabledViews.has(viewName) ? viewName : fallback;
    state.activeView = target;

    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("active", v.dataset.viewPanel === target);
    });
    document.querySelectorAll(".nav-link[data-view]").forEach((link) => {
      link.classList.toggle("active", link.dataset.view === target);
    });

    els.navLinks.classList.remove("open");
    els.menuToggle.setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (updateHash) history.replaceState(null, "", `#${target}`);
    setTimeout(revealInitial, 100);
  }

  document.addEventListener("click", (e) => {
    const viewTrigger = e.target.closest("[data-view]");
    if (viewTrigger) {
      e.preventDefault();
      switchView(viewTrigger.dataset.view);
      return;
    }
    if (e.target.closest(".nav-link[href]")) {
      els.navLinks.classList.remove("open");
      els.menuToggle.setAttribute("aria-expanded", "false");
    }
  });

  els.menuToggle.addEventListener("click", () => {
    const open = els.navLinks.classList.toggle("open");
    els.menuToggle.setAttribute("aria-expanded", String(open));
  });

  window.addEventListener("scroll", () => {
    els.header.classList.toggle("scrolled", window.scrollY > 24);
  });

  /* ---------------- CARICAMENTO DATI JSON ---------------- */
  async function loadJson(path) {
    const res = await fetch(`${path}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} su ${path}`);
    return res.json();
  }

  async function initData() {
    try {
      const [home, settings, tracksData] = await Promise.all([
        loadJson("data/home.json"),
        loadJson("data/settings.json"),
        loadJson("data/tracks.json"),
      ]);
      applyHome(home);
      applySettings(settings);
      state.tracks = Array.isArray(tracksData.items) ? tracksData.items : [];
      buildGenreFilters();
      renderHomeTracks();
      renderCatalogTracks();

      const initialHash = location.hash.replace("#", "");
      if (initialHash) {
        switchView(initialHash, true);
      } else {
        switchView(getFallbackView(), false);
      }
    } catch (err) {
      console.error("Errore caricamento dati:", err);
      const msg = `
        <div class="empty-state">
          Per caricare le tracce e i testi, apri il progetto con <strong>Live Server (Go Live)</strong> in VS Code oppure pubblicalo su Netlify.
        </div>`;
      els.homeGrid.innerHTML = msg;
      els.allGrid.innerHTML = msg;
    }
  }

  function applyHome(home = {}) {
    if (home.intro_tag) document.getElementById("intro-tag").textContent = home.intro_tag;
    if (home.intro_skip) document.getElementById("intro-skip").textContent = home.intro_skip;
    if (home.hero_image) document.getElementById("hero-image").src = toSafeUrl(home.hero_image);
    if (home.eyebrow) document.getElementById("hero-eyebrow").textContent = home.eyebrow;
    if (home.title) document.getElementById("hero-title").textContent = home.title;
    if (home.subtitle) document.getElementById("hero-subtitle").textContent = home.subtitle;
    if (home.cta_primary) els.heroCtaPrimary.textContent = home.cta_primary;
    if (home.cta_secondary) els.heroCtaSecondary.textContent = home.cta_secondary;
    if (home.featured_kicker) document.getElementById("featured-kicker").textContent = home.featured_kicker;
    if (home.featured_title) document.getElementById("featured-title").textContent = home.featured_title;
    if (home.featured_link) document.getElementById("featured-link-text").textContent = home.featured_link;
    if (home.bio_preview_kicker) document.getElementById("home-bio-kicker").textContent = home.bio_preview_kicker;
    if (home.bio_preview_link) document.getElementById("home-bio-link").textContent = home.bio_preview_link;

    const limit = Number(home.featured_limit);
    state.featuredLimit = Number.isFinite(limit) && limit >= 1 ? Math.min(limit, 12) : 3;
  }

  function renderMenu(menuItems, s) {
    const fallbackMenu = [
      { id: "home", label: "Home", enabled: true },
      { id: "musica", label: "Musica", enabled: true },
      { id: "bio", label: "Bio", enabled: true },
    ];
    const source = Array.isArray(menuItems) && menuItems.length ? menuItems : fallbackMenu;
    const activeItems = source.filter((item) => item && item.enabled !== false && item.label);

    const enabledInternal = activeItems
      .filter((item) => INTERNAL_VIEWS.includes(item.id))
      .map((item) => item.id);
    state.enabledViews = new Set(enabledInternal.length ? enabledInternal : ["home"]);

    const navHtml = activeItems
      .map((item) => {
        if (INTERNAL_VIEWS.includes(item.id)) {
          const activeClass = item.id === state.activeView ? " active" : "";
          return `<a href="#${escapeHtml(item.id)}" class="nav-link${activeClass}" data-view="${escapeHtml(item.id)}">${escapeHtml(item.label)}</a>`;
        }
        const safeExt = toExternalUrl(item.url);
        if (!safeExt) return "";
        return `<a href="${escapeHtml(safeExt)}" class="nav-link" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`;
      })
      .join("");
    els.navLinks.innerHTML = navHtml;

    const footerHtml = activeItems
      .map((item) => {
        if (INTERNAL_VIEWS.includes(item.id)) {
          return `<a href="#${escapeHtml(item.id)}" data-view="${escapeHtml(item.id)}">${escapeHtml(item.label)}</a>`;
        }
        const safeExt = toExternalUrl(item.url);
        if (!safeExt) return "";
        return `<a href="${escapeHtml(safeExt)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`;
      })
      .join("");
    const adminLink =
      s.show_admin_link !== false
        ? `<a href="admin/" class="footer-admin-link">${escapeHtml(s.admin_link_label || "Admin")}</a>`
        : "";
    els.footerLinks.innerHTML = footerHtml + adminLink;

    // Nasconde automaticamente collegamenti e blocchi verso sezioni spente dal menu
    const hasMusica = state.enabledViews.has("musica");
    const hasBio = state.enabledViews.has("bio");
    els.heroCtaPrimary.style.display = hasMusica ? "" : "none";
    els.featuredLinkBtn.style.display = hasMusica ? "" : "none";
    els.heroCtaSecondary.style.display = hasBio ? "" : "none";
    els.homeBioSection.style.display = hasBio ? "" : "none";
  }

  function applySettings(s = {}) {
    if (s.site_title) document.title = s.site_title;
    if (s.labels && typeof s.labels === "object") {
      state.labels = { ...state.labels, ...s.labels };
    }

    renderMenu(s.menu, s);

    // Applica etichette personalizzabili dell'interfaccia
    els.liveLabel.textContent = state.isPlaying ? state.labels.playing : state.labels.standby;
    if (state.currentTrackIndex === -1) {
      els.playerTitle.textContent = state.labels.player_empty_title;
      els.playerSub.textContent = state.labels.player_empty_sub;
    }
    document.getElementById("catalog-kicker").textContent = state.labels.catalog_kicker;
    document.getElementById("catalog-title").textContent = state.labels.catalog_title;
    els.searchInput.placeholder = state.labels.search_placeholder;
    document.getElementById("bio-kicker").textContent = state.labels.bio_kicker;
    document.getElementById("contact-kicker").textContent = state.labels.contact_kicker;

    if (s.bio_title) {
      document.getElementById("home-bio-title").textContent = s.bio_title;
      document.getElementById("bio-title").textContent = s.bio_title;
    }
    if (s.bio_lead) {
      document.getElementById("home-bio-lead").textContent = s.bio_lead;
      document.getElementById("bio-lead").textContent = s.bio_lead;
    }
    if (s.bio_body) document.getElementById("bio-body").textContent = s.bio_body;

    const stats = Array.isArray(s.stats) ? s.stats : [];
    const statsHtml = stats
      .map(
        (item) => `
        <div class="stat-card">
          <span>${escapeHtml(item.label)}</span>
          <strong>${escapeHtml(item.value)}</strong>
        </div>`
      )
      .join("");
    document.getElementById("home-bio-stats").innerHTML = statsHtml;
    document.getElementById("bio-stats").innerHTML = statsHtml;

    if (s.contact_title) document.getElementById("contact-title").textContent = s.contact_title;
    if (s.contact_text) document.getElementById("contact-text").textContent = s.contact_text;

    const emailWrap = document.getElementById("contact-email-wrap");
    emailWrap.innerHTML = s.email
      ? `<a class="btn btn-silver" href="mailto:${escapeHtml(s.email)}">${escapeHtml(s.email)}</a>`
      : "";

    const socialLabels = {
      suno: "Suno",
      youtube: "YouTube",
      instagram: "Instagram",
      tiktok: "TikTok",
      soundcloud: "SoundCloud",
      spotify: "Spotify",
    };
    const socialsObj = s.socials || {};
    const activeSocials = Object.entries(socialsObj)
      .map(([key, url]) => [key, toExternalUrl(url)])
      .filter(([, url]) => Boolean(url));
    const socialsWrap = document.getElementById("contact-socials");
    socialsWrap.innerHTML = activeSocials.length
      ? activeSocials
          .map(
            ([key, url]) => `
            <a class="social-card" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
              <span>${escapeHtml(socialLabels[key] || key)}</span>
              <span>↗</span>
            </a>`
          )
          .join("")
      : `<div class="empty-state">${escapeHtml(state.labels.empty_socials)}</div>`;

    const year = new Date().getFullYear();
    document.getElementById("footer-note").textContent = `© ${year} ${s.footer_note || "DEK Audio Project"}`;
  }

  /* ---------------- RENDER TRACCE & FILTRI ---------------- */
  function createTrackCard(track, globalIndex) {
    const coverHtml = track.cover
      ? `<img src="${escapeHtml(toSafeUrl(track.cover))}" alt="${escapeHtml(track.title)}" loading="lazy" />`
      : `<div class="metal-disc" aria-hidden="true"></div>`;

    const isCurrent = state.currentTrackIndex === globalIndex;
    const isPlaying = isCurrent && state.isPlaying;

    return `
      <article class="track-card reveal in-view ${isCurrent ? "is-current" : ""} ${isPlaying ? "is-playing" : ""}" data-track-index="${globalIndex}">
        <div class="track-visual">
          <span class="track-badge">${escapeHtml(track.genre || "Electronic")}</span>
          ${coverHtml}
          <button type="button" class="card-play-btn" aria-label="Riproduci ${escapeHtml(track.title)}">
            <svg class="icon-play" viewBox="0 0 24 24"><polygon points="7 4 20 12 7 20 7 4"/></svg>
            <svg class="icon-pause" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          </button>
        </div>
        <div class="track-info">
          <h3 class="track-title">${escapeHtml(track.title)}</h3>
          <div class="track-meta">
            <span>${escapeHtml(track.bpm ? `${track.bpm} BPM` : state.labels.no_bpm)}</span>
            <span>${escapeHtml(track.date || "")}</span>
          </div>
        </div>
      </article>`;
  }

  function renderHomeTracks() {
    const total = state.tracks.length;
    els.homeTrackCount.textContent = total ? `(${total})` : "";
    let featured = state.tracks
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.featured);
    if (!featured.length) featured = state.tracks.map((t, i) => ({ t, i }));
    featured = featured.slice(0, state.featuredLimit);

    els.homeGrid.innerHTML = featured.length
      ? featured.map(({ t, i }) => createTrackCard(t, i)).join("")
      : `<div class="empty-state">${escapeHtml(state.labels.empty_tracks)}</div>`;
    attachCardEffects(els.homeGrid);
  }

  function buildGenreFilters() {
    const genres = [...new Set(state.tracks.map((t) => t.genre).filter(Boolean))];
    const buttons = [
      `<button type="button" class="filter-pill ${state.activeGenre === ALL_GENRES ? "active" : ""}" data-genre="${ALL_GENRES}">${escapeHtml(state.labels.catalog_all)}</button>`,
      ...genres.map(
        (g) => `
        <button type="button" class="filter-pill ${g === state.activeGenre ? "active" : ""}" data-genre="${escapeHtml(g)}">
          ${escapeHtml(g)}
        </button>`
      ),
    ];
    els.genreFilters.innerHTML = buttons.join("");
  }

  function renderCatalogTracks() {
    const q = state.search.trim().toLowerCase();
    const list = state.tracks
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => {
        const matchGenre = state.activeGenre === ALL_GENRES || t.genre === state.activeGenre;
        const matchSearch =
          !q ||
          String(t.title || "").toLowerCase().includes(q) ||
          String(t.genre || "").toLowerCase().includes(q) ||
          String(t.bpm || "").includes(q);
        return matchGenre && matchSearch;
      });

    state.filteredTracks = list;
    const unit = list.length === 1 ? state.labels.track_singular : state.labels.track_plural;
    els.catalogCounter.textContent = `${list.length} ${unit}`;
    els.allGrid.innerHTML = list.length
      ? list.map(({ t, i }) => createTrackCard(t, i)).join("")
      : `<div class="empty-state">${escapeHtml(state.labels.empty_filter)}</div>`;
    attachCardEffects(els.allGrid);
  }

  els.genreFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-genre]");
    if (!btn) return;
    state.activeGenre = btn.dataset.genre;
    els.genreFilters.querySelectorAll(".filter-pill").forEach((p) => {
      p.classList.toggle("active", p.dataset.genre === state.activeGenre);
    });
    renderCatalogTracks();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderCatalogTracks();
  });

  /* ---------------- TILT 3D + CLICK PLAY CARD ---------------- */
  function attachCardEffects(container) {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    container.querySelectorAll(".track-card").forEach((card) => {
      card.addEventListener("click", () => {
        const idx = Number(card.dataset.trackIndex);
        if (idx === state.currentTrackIndex) togglePlayPause();
        else loadAndPlay(idx);
      });

      if (!finePointer) return;
      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        card.style.setProperty("--mx", `${x * 100}%`);
        card.style.setProperty("--my", `${y * 100}%`);
        const rotY = (x - 0.5) * 9;
        const rotX = (0.5 - y) * 9;
        card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-4px)`;
      });
      card.addEventListener("mouseleave", () => {
        card.style.transform = "";
      });
    });
  }

  /* ---------------- PLAYER & WEB AUDIO (ZERO AUTOPLAY) ---------------- */
  function initAudioEngine() {
    if (state.audioReady) {
      if (state.audioCtx && state.audioCtx.state === "suspended") {
        state.audioCtx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      state.audioCtx = new AudioContext();
      const source = state.audioCtx.createMediaElementSource(els.audio);
      state.analyser = state.audioCtx.createAnalyser();
      state.analyser.fftSize = 128;
      source.connect(state.analyser);
      state.analyser.connect(state.audioCtx.destination);
      state.freqData = new Uint8Array(state.analyser.frequencyBinCount);
      state.audioReady = true;
    } catch {
      state.analyser = null;
    }
  }

  function updateCardPlayingStates() {
    document.querySelectorAll(".track-card").forEach((card) => {
      const idx = Number(card.dataset.trackIndex);
      const isCurrent = idx === state.currentTrackIndex;
      card.classList.toggle("is-current", isCurrent);
      card.classList.toggle("is-playing", isCurrent && state.isPlaying);
    });
    document.body.classList.toggle("is-playing", state.isPlaying);
    els.liveLabel.textContent = state.isPlaying ? state.labels.playing : state.labels.standby;
  }

  function loadAndPlay(index) {
    const track = state.tracks[index];
    if (!track) return;

    state.currentTrackIndex = index;
    els.audio.src = toSafeUrl(track.audio);
    els.audio.load();
    els.audio.volume = Number(els.volumeBar.value);

    els.playerTitle.textContent = track.title || "Senza titolo";
    els.playerSub.textContent = `${track.genre || "Electronic"}${track.bpm ? ` · ${track.bpm} BPM` : ""}`;
    els.playerDisc.style.backgroundImage = track.cover ? `url("${toSafeUrl(track.cover)}")` : "";

    initAudioEngine();
    els.audio
      .play()
      .then(() => {
        state.isPlaying = true;
        updateCardPlayingStates();
      })
      .catch(() => {
        state.isPlaying = false;
        els.playerSub.textContent = "Impossibile avviare il file audio";
        updateCardPlayingStates();
      });
  }

  function togglePlayPause() {
    if (!state.tracks.length) return;
    if (state.currentTrackIndex === -1) {
      loadAndPlay(0);
      return;
    }
    if (els.audio.paused) {
      initAudioEngine();
      els.audio
        .play()
        .then(() => {
          state.isPlaying = true;
          updateCardPlayingStates();
        })
        .catch(() => {});
    } else {
      els.audio.pause();
      state.isPlaying = false;
      updateCardPlayingStates();
    }
  }

  function playNext() {
    if (!state.tracks.length) return;
    let next = state.currentTrackIndex + 1;
    if (state.shuffle && state.tracks.length > 1) {
      do {
        next = Math.floor(Math.random() * state.tracks.length);
      } while (next === state.currentTrackIndex);
    } else if (next >= state.tracks.length) {
      next = 0;
    }
    loadAndPlay(next);
  }

  function playPrev() {
    if (!state.tracks.length) return;
    if (els.audio.currentTime > 3) {
      els.audio.currentTime = 0;
      return;
    }
    const prev = state.currentTrackIndex <= 0 ? state.tracks.length - 1 : state.currentTrackIndex - 1;
    loadAndPlay(prev);
  }

  els.btnPlay.addEventListener("click", togglePlayPause);
  els.btnNext.addEventListener("click", playNext);
  els.btnPrev.addEventListener("click", playPrev);
  els.btnShuffle.addEventListener("click", () => {
    state.shuffle = !state.shuffle;
    els.btnShuffle.classList.toggle("active", state.shuffle);
  });
  els.btnRepeat.addEventListener("click", () => {
    state.repeat = !state.repeat;
    els.audio.loop = state.repeat;
    els.btnRepeat.classList.toggle("active", state.repeat);
  });

  els.audio.addEventListener("timeupdate", () => {
    const dur = els.audio.duration || 0;
    const cur = els.audio.currentTime || 0;
    els.timeCurrent.textContent = formatTime(cur);
    els.timeDuration.textContent = formatTime(dur);
    if (dur > 0) els.seekBar.value = String((cur / dur) * 100);
  });

  els.audio.addEventListener("loadedmetadata", () => {
    els.timeDuration.textContent = formatTime(els.audio.duration);
  });

  els.audio.addEventListener("ended", () => {
    if (!state.repeat) playNext();
  });

  els.seekBar.addEventListener("input", () => {
    if (!els.audio.duration) return;
    els.audio.currentTime = (Number(els.seekBar.value) / 100) * els.audio.duration;
  });

  els.volumeBar.addEventListener("input", () => {
    const val = Number(els.volumeBar.value);
    els.audio.volume = val;
    els.audio.muted = val === 0;
    els.volumeWrap.classList.toggle("is-muted", els.audio.muted);
  });

  els.btnMute.addEventListener("click", () => {
    els.audio.muted = !els.audio.muted;
    els.volumeWrap.classList.toggle("is-muted", els.audio.muted);
  });

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    if (e.code === "Space" && introClosed) {
      e.preventDefault();
      togglePlayPause();
    }
  });

  /* ---------------- PARTICELLE & CURSORE ---------------- */
  const bgCtx = els.bgCanvas.getContext("2d");
  let particles = [];
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };

  function resizeCanvases() {
    els.bgCanvas.width = window.innerWidth;
    els.bgCanvas.height = window.innerHeight;
    els.heroViz.width = window.innerWidth;
    els.heroViz.height = 110;
    const count = Math.min(48, Math.floor((window.innerWidth * window.innerHeight) / 28000));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * els.bgCanvas.width,
      y: Math.random() * els.bgCanvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.4 + 0.5,
    }));
  }

  window.addEventListener("resize", resizeCanvases);
  window.addEventListener("mousemove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
    els.cursorGlow.style.opacity = "1";
    els.cursorGlow.style.left = `${e.clientX}px`;
    els.cursorGlow.style.top = `${e.clientY}px`;
  });

  /* ---------------- VISUALIZER AUDIO + SFONDO ---------------- */
  const heroCtx = els.heroViz.getContext("2d");
  const playerCtx = els.playerViz.getContext("2d");

  function drawFrame(t) {
    const w = els.bgCanvas.width;
    const h = els.bgCanvas.height;
    bgCtx.clearRect(0, 0, w, h);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;

      bgCtx.fillStyle = "rgba(220, 228, 240, 0.36)";
      bgCtx.beginPath();
      bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      bgCtx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < 120) {
          bgCtx.strokeStyle = `rgba(210, 220, 235, ${(1 - dist / 120) * 0.08})`;
          bgCtx.lineWidth = 0.6;
          bgCtx.beginPath();
          bgCtx.moveTo(p.x, p.y);
          bgCtx.lineTo(q.x, q.y);
          bgCtx.stroke();
        }
      }
      if (pointer.active) {
        const distP = Math.hypot(p.x - pointer.x, p.y - pointer.y);
        if (distP < 150) {
          bgCtx.strokeStyle = `rgba(245, 248, 255, ${(1 - distP / 150) * 0.14})`;
          bgCtx.beginPath();
          bgCtx.moveTo(p.x, p.y);
          bgCtx.lineTo(pointer.x, pointer.y);
          bgCtx.stroke();
        }
      }
    }

    if (state.analyser && state.freqData && state.isPlaying) {
      state.analyser.getByteFrequencyData(state.freqData);
    }

    const hw = els.heroViz.width;
    const hh = els.heroViz.height;
    heroCtx.clearRect(0, 0, hw, hh);
    const barCount = Math.min(72, Math.floor(hw / 18));
    const step = hw / barCount;
    for (let i = 0; i < barCount; i++) {
      let amp = 0.08 + Math.sin(t * 0.002 + i * 0.25) * 0.05;
      if (state.analyser && state.freqData && state.isPlaying) {
        const idx = Math.floor((i / barCount) * (state.freqData.length * 0.8));
        amp = Math.max(0.06, state.freqData[idx] / 255);
      }
      const barH = amp * hh * 0.82;
      const grad = heroCtx.createLinearGradient(0, hh - barH, 0, hh);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.72)");
      grad.addColorStop(1, "rgba(150, 160, 175, 0.06)");
      heroCtx.fillStyle = grad;
      heroCtx.fillRect(i * step + step * 0.25, hh - barH, step * 0.5, barH);
    }

    const pw = els.playerViz.width;
    const ph = els.playerViz.height;
    playerCtx.clearRect(0, 0, pw, ph);
    const pBars = 22;
    const pStep = pw / pBars;
    for (let i = 0; i < pBars; i++) {
      let amp = 0.1;
      if (state.analyser && state.freqData && state.isPlaying) {
        const idx = Math.floor((i / pBars) * (state.freqData.length * 0.75));
        amp = Math.max(0.12, state.freqData[idx] / 255);
      }
      const bh = amp * ph;
      playerCtx.fillStyle = state.isPlaying ? "rgba(245, 248, 255, 0.88)" : "rgba(130, 140, 155, 0.3)";
      playerCtx.fillRect(i * pStep + 1, (ph - bh) / 2, pStep - 2.2, bh);
    }

    requestAnimationFrame(drawFrame);
  }

  /* ---------------- SCROLL REVEAL ---------------- */
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  function revealInitial() {
    document.querySelectorAll(".view.active .reveal").forEach((el) => observer.observe(el));
  }

  /* ---------------- AVVIO ---------------- */
  resizeCanvases();
  initData();
  requestAnimationFrame(drawFrame);
})();