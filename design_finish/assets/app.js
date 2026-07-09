(function () {
  // --- Session and auth state ---
  var STORAGE_KEY = "gutcheck_user";
  var _supabaseClientPromise = null;

  function injectScrollFix() {
    if (document.getElementById("gutcheck-scroll-fix")) return;
    var style = document.createElement("style");
    style.id = "gutcheck-scroll-fix";
    style.textContent = [
      "html, body { height: 100dvh !important; min-height: 100dvh !important; overflow: hidden !important; }",
      "body { overflow: hidden !important; }",
      ".screen { height: 100dvh !important; min-height: 100dvh !important; overflow: hidden !important; }",
      ".body, .form, .scroll, .content, .content-scroll, .main, .main-content, .main-scroll, .chat-area { overflow-y: auto !important; -webkit-overflow-scrolling: touch; }",
      ".tab-bar, .cta { flex-shrink: 0 !important; }"
    ].join("\n");
    document.head.appendChild(style);
  }

  function injectSkeletonStyles() {
    if (document.getElementById("gutcheck-skeleton-style")) return;
    var style = document.createElement("style");
    style.id = "gutcheck-skeleton-style";
    style.textContent = [
      ".gc-skel { color: transparent !important; background: linear-gradient(90deg, #e4dfd0 25%, #f2ede0 37%, #e4dfd0 63%) !important; background-size: 400% 100% !important; animation: gc-skel-shimmer 1.4s ease infinite; border-radius: 6px; box-shadow: none !important; border-color: transparent !important; }",
      ".gc-skel * { visibility: hidden !important; }",
      "@keyframes gc-skel-shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }",
      ".gc-spin { animation: gc-spin-rotate 0.8s linear infinite; transform-origin: center; }",
      "@keyframes gc-spin-rotate { to { transform: rotate(360deg); } }"
    ].join("\n");
    document.head.appendChild(style);
  }

  // Marks an element as loading (calm shimmer, no spinner) while keeping its
  // box the same size so nothing jumps around when real content lands.
  function showSkeleton(el) {
    if (!el) return;
    if (!el.dataset.gcSkelOriginal) el.dataset.gcSkelOriginal = el.textContent;
    el.classList.add("gc-skel");
  }

  function setLoadedText(el, text) {
    if (!el) return;
    el.classList.remove("gc-skel");
    el.textContent = text;
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function defaultUser() {
    return {
      user_id: "",
      name: "",
      email: "",
      age: 34,
      ethnicity: "South Asian",
      gender: "Female",
      smoker: false,
      weight: 65,
      height_cm: 165,
      focus_areas: [],
      onboarded: false,
      created_at: todayIso()
    };
  }

  function getUser() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return Object.assign(defaultUser(), parsed);
    } catch (_err) {
      return null;
    }
  }

  function setUser(patch) {
    var next = Object.assign(defaultUser(), getUser() || {}, patch || {});
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function clearUser() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function isLoginRoute(pathname) {
    return pathname === "/" || /\/01-register\.html$/.test(pathname) || /\/14-sign-in\.html$/.test(pathname);
  }

  function requireUser() {
    var user = getUser();
    if (!user || !user.user_id) {
      location.href = "14-sign-in.html";
      return null;
    }
    return user;
  }

  async function signOutAndRedirect() {
    try {
      var sb = await getSupabaseClient();
      var result = await sb.auth.signOut();
      if (result && result.error) throw result.error;
    } catch (err) {
      console.warn("Sign out failed", err);
    }
    clearUser();
    location.href = "14-sign-in.html";
  }

  async function getSupabaseClient() {
    if (_supabaseClientPromise) return _supabaseClientPromise;
    _supabaseClientPromise = (async function () {
      var cfg = await get("/api/public-config").catch(function () { return {}; });
      var url = cfg.supabase_url || "";
      var key = cfg.supabase_anon_key || "";

      if (!url || !key) {
        throw new Error("Supabase auth is not configured. Missing SUPABASE_URL or SUPABASE_ANON_KEY.");
      }

      var mod = await import("https://esm.sh/@supabase/supabase-js@2?bundle");
      return mod.createClient(url, key, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true
        }
      });
    })();
    return _supabaseClientPromise;
  }

  async function getCurrentSessionUser() {
    try {
      var sb = await getSupabaseClient();
      var result = await sb.auth.getSession();
      if (result.error) throw result.error;
      var session = result.data && result.data.session;
      var sUser = session && session.user;
      if (!sUser) return null;
      return {
        id: sUser.id,
        email: sUser.email || "",
        name: (sUser.user_metadata && sUser.user_metadata.name) || ""
      };
    } catch (err) {
      console.warn("Auth session check failed", err);
      return null;
    }
  }

  async function ensureSessionUserOnClient() {
    var sessionUser = await getCurrentSessionUser();
    if (!sessionUser) return null;
    return setUser({
      user_id: sessionUser.id,
      email: sessionUser.email || (getUser() && getUser().email) || "",
      name: sessionUser.name || (getUser() && getUser().name) || ""
    });
  }

  async function enforceRouteAuth() {
    var pathname = location.pathname || "/";
    var loginRoute = isLoginRoute(pathname);
    var sessionUser = await ensureSessionUserOnClient();

    if (loginRoute && sessionUser) {
      try {
        await hydrateUserFromProfile(sessionUser.user_id);
        location.href = "08-account.html";
      } catch (_missingProfile) {
        location.href = "02-onboarding-1.html";
      }
      return false;
    }

    if (!loginRoute && !sessionUser) {
      clearUser();
      location.href = "14-sign-in.html";
      return false;
    }

    return true;
  }

  async function hydrateUserFromProfile(userId) {
    var profile = await get("/api/profile/" + encodeURIComponent(userId));
    var current = getUser() || defaultUser();
    return setUser({
      user_id: profile.user_id,
      name: profile.name || current.name,
      email: current.email,
      age: profile.age,
      ethnicity: profile.ethnicity,
      gender: profile.gender,
      smoker: !!profile.smoker,
      weight: profile.weight != null ? profile.weight : current.weight,
      height_cm: profile.height_cm != null ? profile.height_cm : current.height_cm,
      family_history: !!profile.family_history,
      gp_name: profile.gp_name || "",
      gp_email: profile.gp_email || "",
      emergency_contact: profile.emergency_contact || "",
      onboarded: true
    });
  }

  async function request(path, options) {
    var res = await fetch(path, options || {});
    if (!res.ok) {
      var detail = "";
      try {
        var payload = await res.json();
        detail = payload.detail || JSON.stringify(payload);
      } catch (_err) {
        detail = res.statusText;
      }
      throw new Error(path + " failed: " + res.status + " " + detail);
    }
    return res.json();
  }

  function get(path) {
    return request(path);
  }

  function post(path, body) {
    return request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
  }

  async function saveProfileField(patch) {
    var user = requireUser();
    if (!user) return;
    var next = setUser(patch);
    try {
      await post("/api/profile", {
        user_id: next.user_id,
        name: next.name,
        age: Number(next.age),
        ethnicity: next.ethnicity,
        gender: next.gender,
        focus_areas: next.focus_areas || [],
        smoker: !!next.smoker,
        weight: next.weight != null ? Number(next.weight) : null,
        height_cm: next.height_cm != null ? Number(next.height_cm) : null,
        family_history: !!next.family_history,
        gp_name: next.gp_name || "",
        gp_email: next.gp_email || "",
        emergency_contact: next.emergency_contact || ""
      });
    } catch (err) {
      console.warn("Profile field save failed", err);
    }
    return next;
  }

  function showRedFlagPrompt() {
    if (document.getElementById("gutcheck-red-flag")) return;
    var overlay = document.createElement("div");
    overlay.id = "gutcheck-red-flag";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(58,36,67,0.45);z-index:9999;display:flex;align-items:flex-end;justify-content:center;";
    overlay.innerHTML =
      '<div style="background:#FDEDEA;border-top:4px solid #D4625A;border-radius:20px 20px 0 0;padding:22px 24px 26px;max-width:430px;width:100%;box-shadow:0 -4px 20px rgba(0,0,0,0.15);font-family:\'Nunito\',sans-serif;">' +
        '<div style="font-size:15px;font-weight:800;color:#B0453B;margin-bottom:8px;">Worth a call to your GP</div>' +
        '<p style="font-size:14px;line-height:1.55;color:#3A2443;margin-bottom:14px;">Based on what you have been logging, it is worth booking a GP appointment soon. You do not need to wait for it to get worse. Your report is ready whenever you are.</p>' +
        '<a href="https://111.nhs.uk/" target="_blank" rel="noopener" style="display:block;text-align:center;background:#D4625A;color:white;padding:13px;border-radius:14px;font-weight:700;text-decoration:none;margin-bottom:10px;">Book my GP, NHS 111</a>' +
        '<button id="gutcheck-red-flag-dismiss" style="width:100%;padding:12px;background:transparent;border:1.5px solid rgba(58,36,67,0.2);border-radius:14px;font-family:\'Nunito\',sans-serif;font-weight:600;color:#3A2443;cursor:pointer;">Got it</button>' +
      "</div>";
    document.body.appendChild(overlay);
    document.getElementById("gutcheck-red-flag-dismiss").addEventListener("click", function () {
      overlay.remove();
    });
  }

  // Rotating, time-of-day-aware encouragement (backend home_greeting service —
  // never the same message twice in a row) swapped in for the static
  // "Tap anything that feels true..." copy on the log pages.
  function applyPersonalizedGreeting(userId) {
    var subtextEl = document.getElementById("log-subtext");
    if (!subtextEl) return;
    showSkeleton(subtextEl);
    get("/api/greeting/" + encodeURIComponent(userId))
      .then(function (greeting) {
        var parts = [];
        if (greeting && greeting.headline) parts.push(greeting.headline);
        if (greeting && greeting.subtext && greeting.subtext !== greeting.headline) parts.push(greeting.subtext);
        if (parts.length) {
          setLoadedText(subtextEl, parts.join(" "));
        } else {
          subtextEl.classList.remove("gc-skel");
        }
      })
      .catch(function (err) {
        console.warn("Greeting load failed", err);
        subtextEl.classList.remove("gc-skel");
      });
  }

  // --- Auth pages (register/sign-in) ---
  function initRegisterPage() {
    if (!/01-register\.html$/.test(location.pathname)) return;
    var inputs = document.querySelectorAll("input");
    var createBtn = document.querySelector(".btn.btn-primary");
    var googleBtn = document.querySelector(".btn.btn-ghost");
    var loginLink = document.querySelector(".login-row a");
    var passwordInput = inputs[1];
    if (!createBtn) return;

    async function registerAndContinue() {
      var email = inputs[0] ? normalizeEmail(inputs[0].value) : "";
      var password = passwordInput ? String(passwordInput.value || "") : "";
      if (!email) {
        alert("Please enter your email to continue.");
        return;
      }

      if (password.length < 8) {
        alert("Please enter a password with at least 8 characters.");
        return;
      }

      var nameFromEmail = email ? email.split("@")[0].replace(/[._-]/g, " ") : "Priya Sharma";
      var name = nameFromEmail.replace(/\b\w/g, function (m) { return m.toUpperCase(); });

      try {
        var sb = await getSupabaseClient();
        var res = await sb.auth.signUp({
          email: email,
          password: password,
          options: {
            data: { name: name || "" },
            emailRedirectTo: window.location.origin
          }
        });
        if (res.error) throw res.error;

        var authUser = res.data && res.data.user;
        var session = res.data && res.data.session;

        if (!authUser) {
          alert("Account created. Please verify your email, then log in.");
          return;
        }

        setUser({ email: email, name: name || "", user_id: authUser.id, onboarded: false });

        if (!session) {
          alert("Account created. Please verify your email, then log in.");
          return;
        }

        try {
          await hydrateUserFromProfile(authUser.id);
          location.href = "08-account.html";
        } catch (_missingProfile) {
          location.href = "02-onboarding-1.html";
        }
      } catch (err) {
        console.warn("Sign up failed", err);
        alert("Sign up failed. If you already have an account, use Log in.");
      }
    }

    createBtn.addEventListener("click", async function (e) {
      e.preventDefault();
      await registerAndContinue();
    });

    if (googleBtn) {
      googleBtn.addEventListener("click", function (e) {
        e.preventDefault();
        alert("Google sign in is not enabled yet in this build.");
      });
    }

    if (loginLink) {
      loginLink.setAttribute("href", "14-sign-in.html");
    }

    if (inputs[0]) {
      inputs[0].addEventListener("keydown", async function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          await registerAndContinue();
        }
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener("keydown", async function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          await registerAndContinue();
        }
      });
    }
  }

  function initSignInPage() {
    if (!/14-sign-in\.html$/.test(location.pathname)) return;
    var inputs = document.querySelectorAll("input");
    var signInBtn = document.querySelector(".btn.btn-primary");
    var googleBtn = document.querySelector(".btn.btn-ghost");
    var createLink = document.querySelector(".login-row a");
    var passwordInput = inputs[1];
    if (!signInBtn) return;

    async function loginWithPassword() {
      var email = inputs[0] ? normalizeEmail(inputs[0].value) : "";
      var password = passwordInput ? String(passwordInput.value || "") : "";
      if (!email) {
        alert("Enter your email, then tap Sign in.");
        return;
      }
      if (!password) {
        alert("Enter your password to sign in.");
        return;
      }

      try {
        var sb = await getSupabaseClient();
        var res = await sb.auth.signInWithPassword({ email: email, password: password });
        if (res.error) throw res.error;

        var authUser = res.data && res.data.user;
        if (!authUser) {
          alert("Could not sign in. Please try again.");
          return;
        }

        setUser({
          email: email,
          user_id: authUser.id,
          name: (authUser.user_metadata && authUser.user_metadata.name) || ""
        });

        try {
          await hydrateUserFromProfile(authUser.id);
          location.href = "08-account.html";
        } catch (_missingProfile) {
          location.href = "02-onboarding-1.html";
        }
      } catch (err) {
        console.warn("Login failed", err);
        alert("Sign in failed. Please check your email and password.");
      }
    }

    signInBtn.addEventListener("click", async function (e) {
      e.preventDefault();
      await loginWithPassword();
    });

    if (googleBtn) {
      googleBtn.addEventListener("click", function (e) {
        e.preventDefault();
        alert("Google sign in is not enabled yet in this build.");
      });
    }

    if (createLink) createLink.setAttribute("href", "01-register.html");

    if (inputs[0]) {
      inputs[0].addEventListener("keydown", async function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          await loginWithPassword();
        }
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener("keydown", async function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          await loginWithPassword();
        }
      });
    }
  }

  function initAccountActions() {
    if (!/08-account\.html$/.test(location.pathname)) return;

    var signOutBtn = document.querySelector(".sign-out-btn");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", async function () {
        await signOutAndRedirect();
      });
    }

    document.querySelectorAll("[data-overlay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var overlay = document.getElementById(btn.dataset.overlay);
        if (overlay) overlay.classList.add("open");
      });
    });
    document.querySelectorAll("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var overlay = document.getElementById(btn.dataset.close);
        if (overlay) overlay.classList.remove("open");
      });
    });

    document.querySelectorAll(".switch").forEach(function (sw) {
      sw.addEventListener("click", function () { sw.classList.toggle("off"); });
    });

    var gpSaveBtn = document.getElementById("gp-save");
    if (gpSaveBtn) {
      gpSaveBtn.addEventListener("click", async function () {
        var name = document.getElementById("gp-name").value.trim();
        var email = document.getElementById("gp-email").value.trim();
        var warn = document.getElementById("gp-warn");
        if (!name || !email) {
          if (warn) warn.classList.add("show");
          return;
        }
        if (warn) warn.classList.remove("show");
        await saveProfileField({ gp_name: name, gp_email: email });
        updateProfileStrength();
        var overlay = document.getElementById("gp-overlay");
        if (overlay) overlay.classList.remove("open");
      });
    }

    var ecSaveBtn = document.getElementById("ec-save");
    if (ecSaveBtn) {
      ecSaveBtn.addEventListener("click", async function () {
        var name = document.getElementById("ec-name").value.trim();
        var rel = document.getElementById("ec-rel").value.trim();
        var phone = document.getElementById("ec-phone").value.trim();
        var warn = document.getElementById("ec-warn");
        if (!name || !rel || !phone) {
          if (warn) warn.classList.add("show");
          return;
        }
        if (warn) warn.classList.remove("show");
        var emergencyContact = name + " (" + rel + ") - " + phone;
        await saveProfileField({ emergency_contact: emergencyContact });
        updateProfileStrength();
        var overlay = document.getElementById("ec-overlay");
        if (overlay) overlay.classList.remove("open");
      });
    }
  }

  function updateProfileStrength() {
    var user = getUser();
    if (!user) return;
    var fill = document.getElementById("strength-fill");
    var pctEl = document.getElementById("strength-pct");
    var gpItem = document.getElementById("gp-item");
    var ecItem = document.getElementById("ec-item");
    var gpSub = document.getElementById("gp-sub");
    var ecSub = document.getElementById("ec-sub");
    var gpBtn = document.getElementById("gp-add-btn");
    var ecBtn = document.getElementById("ec-add-btn");
    if (!fill && !pctEl) return;

    var gpDone = !!(user.gp_name && user.gp_email);
    var ecDone = !!user.emergency_contact;
    var pct = 72 + (gpDone ? 14 : 0) + (ecDone ? 14 : 0);

    if (fill) fill.style.width = pct + "%";
    if (pctEl) setLoadedText(pctEl, pct + "%");

    // Once saved, show the actual GP/emergency-contact details here instead of
    // hiding the row — so the user can see at a glance what's on file, with
    // an easy way to edit it, rather than the row just disappearing.
    if (gpItem) gpItem.classList.remove("gc-skel");
    if (gpSub) setLoadedText(gpSub, gpDone ? (user.gp_name + " · " + user.gp_email) : "Share your report in one tap");
    if (gpBtn) gpBtn.textContent = gpDone ? "Edit" : "Add";

    if (ecItem) ecItem.classList.remove("gc-skel");
    if (ecSub) setLoadedText(ecSub, ecDone ? user.emergency_contact : "Handy to have in place");
    if (ecBtn) ecBtn.textContent = ecDone ? "Edit" : "Add";
  }

  // --- Onboarding flow ---
  function initOnboardingStep1() {
    if (!/02-onboarding-1\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var ageValueEl = document.querySelector(".field-value");
    var slider = document.querySelector(".slider");
    var nameInput = document.querySelector(".name-input");
    var sexOpts = document.querySelectorAll(".sex-opt");
    var continueBtn = document.querySelector(".btn-primary");
    var skipBtn = document.querySelector(".skip-btn");

    if (nameInput) nameInput.value = user.name || "";

    function paintSlider() {
      var min = Number(slider.min || 0);
      var max = Number(slider.max || 100);
      var pct = ((Number(slider.value) - min) / (max - min)) * 100;
      slider.style.background = "linear-gradient(90deg, var(--sage) " + pct + "%, var(--border) " + pct + "%)";
    }

    if (slider) {
      slider.value = String(user.age || 34);
      if (ageValueEl) ageValueEl.textContent = slider.value + " years old";
      paintSlider();
      slider.addEventListener("input", function () {
        if (ageValueEl) ageValueEl.textContent = slider.value + " years old";
        paintSlider();
      });
    }

    sexOpts.forEach(function (opt) {
      opt.addEventListener("click", function () {
        sexOpts.forEach(function (s) { s.classList.remove("selected");
          var sub = s.querySelector(".sex-opt-sub");
          if (sub) sub.textContent = "Tap to select";
        });
        opt.classList.add("selected");
        var subSel = opt.querySelector(".sex-opt-sub");
        if (subSel) subSel.textContent = "Selected";
      });
    });

    if (continueBtn) {
      continueBtn.addEventListener("click", function (e) {
        e.preventDefault();
        var selected = document.querySelector(".sex-opt.selected .sex-opt-label");
        setUser({
          name: nameInput ? nameInput.value.trim() : user.name,
          age: slider ? Number(slider.value) : user.age,
          gender: selected ? selected.textContent.trim() : user.gender
        });
        location.href = "03-onboarding-2.html";
      });
    }

    if (skipBtn) skipBtn.setAttribute("href", "08-account.html");
  }

  function initOnboardingStep2() {
    if (!/03-onboarding-2\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var smokerOpts = document.querySelectorAll(".toggle-opt");
    var heightCmInput = document.querySelector("#h-cm-view .hw-input");
    var heightFtInputs = document.querySelectorAll("#h-ft-view .hw-input-sm");
    var heightFtInput = heightFtInputs[0];
    var heightInInput = heightFtInputs[1];
    var heightUnitBtns = document.querySelectorAll(".unit-toggle-h .unit-btn");
    var weightUnitBtns = document.querySelectorAll(".unit-toggle-w .unit-btn");
    var weightRow = weightUnitBtns.length ? weightUnitBtns[0].closest(".hw-input-row") : null;
    var weightInput = weightRow ? weightRow.querySelector(".hw-input") : null;
    var ethChips = document.querySelectorAll(".eth-chip");
    var continueBtn = document.querySelector(".btn-primary");
    var backBtn = document.querySelector(".back-btn");
    var KG_TO_LBS = 2.20462;
    var CM_TO_IN = 0.393701;
    var currentWeightUnit = "kg";
    var currentHeightUnit = "cm";

    if (weightInput) weightInput.value = String(Math.round(user.weight || 65));
    if (heightCmInput) heightCmInput.value = String(Math.round(user.height_cm || 165));

    function cmToFtIn(cm) {
      var totalIn = cm * CM_TO_IN;
      var ft = Math.floor(totalIn / 12);
      var inches = Math.round(totalIn % 12);
      return { ft: ft, inches: inches };
    }

    smokerOpts.forEach(function (opt) {
      opt.addEventListener("click", function () {
        smokerOpts.forEach(function (o) { o.classList.remove("active"); });
        opt.classList.add("active");
      });
    });

    heightUnitBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextUnit = btn.textContent.trim().toLowerCase();
        if (nextUnit !== currentHeightUnit) {
          if (nextUnit === "ft" && heightCmInput && heightFtInput && heightInInput) {
            var parts = cmToFtIn(Number(heightCmInput.value) || 165);
            heightFtInput.value = String(parts.ft);
            heightInInput.value = String(parts.inches);
          } else if (nextUnit === "cm" && heightCmInput && heightFtInput && heightInInput) {
            var totalIn = (Number(heightFtInput.value) || 0) * 12 + (Number(heightInInput.value) || 0);
            heightCmInput.value = String(Math.round(totalIn / CM_TO_IN));
          }
          currentHeightUnit = nextUnit;
        }
        heightUnitBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
        var isFt = nextUnit === "ft";
        var cmView = document.getElementById("h-cm-view");
        var ftView = document.getElementById("h-ft-view");
        if (cmView) cmView.style.display = isFt ? "none" : "flex";
        if (ftView) ftView.style.display = isFt ? "flex" : "none";
      });
    });

    weightUnitBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextUnit = btn.textContent.trim().toLowerCase();
        if (nextUnit !== currentWeightUnit && weightInput) {
          var raw = Number(weightInput.value);
          if (!isNaN(raw)) {
            var converted = nextUnit === "lbs" ? raw * KG_TO_LBS : raw / KG_TO_LBS;
            weightInput.value = String(Math.round(converted));
          }
          currentWeightUnit = nextUnit;
        }
        weightUnitBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
      });
    });

    ethChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        ethChips.forEach(function (c) { c.classList.remove("active"); });
        chip.classList.add("active");
      });
    });

    if (continueBtn) {
      continueBtn.addEventListener("click", function (e) {
        e.preventDefault();
        var activeSmoker = document.querySelector(".toggle-opt.active .toggle-opt-label");
        var activeEth = document.querySelector(".eth-chip.active");
        var smokerText = activeSmoker ? activeSmoker.textContent.toLowerCase() : "";

        var weightKg = weightInput ? Number(weightInput.value || user.weight || 65) : user.weight;
        if (currentWeightUnit === "lbs" && weightInput) weightKg = weightKg / KG_TO_LBS;

        var heightCm = user.height_cm || 165;
        if (currentHeightUnit === "cm" && heightCmInput) {
          heightCm = Number(heightCmInput.value) || heightCm;
        } else if (currentHeightUnit === "ft" && heightFtInput && heightInInput) {
          var totalIn = (Number(heightFtInput.value) || 0) * 12 + (Number(heightInInput.value) || 0);
          heightCm = Math.round(totalIn / CM_TO_IN);
        }

        setUser({
          smoker: smokerText.indexOf("non-smoker") === -1,
          weight: Math.round(weightKg * 10) / 10,
          height_cm: heightCm,
          ethnicity: activeEth ? activeEth.textContent.trim() : user.ethnicity
        });
        location.href = "04-onboarding-3.html";
      });
    }

    if (backBtn) backBtn.setAttribute("href", "02-onboarding-1.html");
  }

  function initOnboardingStep3() {
    if (!/04-onboarding-3\.html$/.test(location.pathname)) return;
    var saveBtn = document.querySelector(".btn-primary");
    var skipBtn = document.querySelector(".btn-ghost");
    var familySwitch = document.querySelector(".toggle-switch");
    var existingUser = getUser();

    // If GP or emergency contact details were already saved (onboarding revisit,
    // or added later from Account), prefill them so nobody has to type them twice.
    if (existingUser) {
      var prefillInputs = document.querySelectorAll("input");
      if (prefillInputs[0] && existingUser.gp_name) prefillInputs[0].value = existingUser.gp_name;
      if (prefillInputs[1] && existingUser.gp_email) prefillInputs[1].value = existingUser.gp_email;
      if (existingUser.emergency_contact) {
        var ecParts = existingUser.emergency_contact.split(" - ");
        if (prefillInputs[2] && ecParts[0]) prefillInputs[2].value = ecParts[0];
        if (prefillInputs[3] && ecParts[1]) prefillInputs[3].value = ecParts[1];
      }
    }

    if (familySwitch) {
      familySwitch.setAttribute("role", "switch");
      familySwitch.setAttribute("tabindex", "0");
      familySwitch.setAttribute("aria-pressed", "false");
      if (existingUser && existingUser.family_history) {
        familySwitch.classList.add("on");
        familySwitch.setAttribute("aria-pressed", "true");
      }
      var toggleFamilySwitch = function () {
        var on = familySwitch.classList.toggle("on");
        familySwitch.setAttribute("aria-pressed", String(on));
      };
      familySwitch.addEventListener("click", toggleFamilySwitch);
      familySwitch.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleFamilySwitch();
        }
      });
    }

    async function saveProfileAndContinue() {
      var user = requireUser();
      if (!user) return;
      var inputs = document.querySelectorAll("input");
      var familyOn = !!document.querySelector(".toggle-switch.on");
      var gpName = inputs[0] ? inputs[0].value.trim() : "";
      var gpEmail = inputs[1] ? inputs[1].value.trim() : "";
      var emergencyName = inputs[2] ? inputs[2].value.trim() : "";
      var emergencyPhone = inputs[3] ? inputs[3].value.trim() : "";
      var emergencyContact = [emergencyName, emergencyPhone].filter(Boolean).join(" - ");

      setUser({
        family_history: familyOn,
        gp_name: gpName,
        gp_email: gpEmail,
        emergency_contact: emergencyContact,
        onboarded: true
      });

      try {
        await post("/api/profile", {
          user_id: user.user_id,
          name: user.name,
          age: Number(user.age),
          ethnicity: user.ethnicity,
          gender: user.gender,
          focus_areas: user.focus_areas || [],
          smoker: !!user.smoker,
          weight: user.weight != null ? Number(user.weight) : null,
          height_cm: user.height_cm != null ? Number(user.height_cm) : null,
          family_history: familyOn,
          gp_name: gpName,
          gp_email: gpEmail,
          emergency_contact: emergencyContact
        });
      } catch (err) {
        console.warn("Profile save failed", err);
      }
    }

    if (saveBtn) {
      saveBtn.addEventListener("click", async function (e) {
        e.preventDefault();
        await saveProfileAndContinue();
        location.href = "05-meet-gus.html";
      });
    }

    if (skipBtn) {
      skipBtn.addEventListener("click", function (e) {
        e.preventDefault();
        setUser({ onboarded: true });
        location.href = "05-meet-gus.html";
      });
    }

    var backBtn = document.querySelector(".back-btn");
    if (backBtn) backBtn.setAttribute("href", "03-onboarding-2.html");
  }

  function initMeetLumni() {
    if (!/05-meet-gus\.html$/.test(location.pathname)) return;
    var primary = document.querySelector(".btn-primary");
    var ghost = document.querySelector(".btn-ghost");
    if (primary) primary.addEventListener("click", function (e) { e.preventDefault(); location.href = "06-how-it-works.html"; });
    if (ghost) ghost.addEventListener("click", function (e) { e.preventDefault(); location.href = "08-account.html"; });
  }

  function initHowItWorks() {
    if (!/06-how-it-works\.html$/.test(location.pathname)) return;
    var skip = document.querySelector(".skip-lnk");
    var outline = document.querySelectorAll(".btn-outline");
    var primary = document.querySelector(".btn-primary");
    if (skip) skip.setAttribute("href", "08-account.html");
    if (outline[0]) outline[0].addEventListener("click", function (e) { e.preventDefault(); location.href = "05-meet-gus.html"; });
    if (outline[1]) outline[1].addEventListener("click", function (e) { e.preventDefault(); location.href = "08-account.html"; });
    if (primary) primary.addEventListener("click", function (e) { e.preventDefault(); location.href = "08-account.html"; });
  }

  // --- Main app pages ---
  var LOG_ITEMS = [
    { id: "stool", icon: "💩", label: "Stool", type: "stool", required: true },
    { id: "blood", icon: "🩸", label: "Blood", type: "severity", required: true,
      reasons: ["Haemorrhoids", "Diet", "Straining", "Unknown"] },
    { id: "pain", icon: "😖", label: "Pain", type: "severity",
      reasons: ["Cramps", "Gas", "Bloating", "Unknown"] },
    { id: "bloating", icon: "💨", label: "Bloating", type: "severity",
      reasons: ["Diet", "Stress", "Hormones", "Unknown"] },
    { id: "nausea", icon: "🤢", label: "Nausea", type: "severity",
      reasons: ["Food", "Medication", "Anxiety", "Unknown"] },
    { id: "fatigue", icon: "😴", label: "Fatigue", type: "severity",
      reasons: ["Poor sleep", "Stress", "Diet", "Unknown"] },
    { id: "weight", icon: "⚖️", label: "Weight change", type: "weight",
      reasons: ["Diet change", "Exercise", "Illness", "Unknown"] },
    { id: "stress", icon: "😤", label: "Stress", type: "severity",
      reasons: ["Work", "Family", "Money", "Health", "Unknown"] },
    { id: "mood", icon: "😊", label: "Mood", type: "mood",
      reasons: ["Sleep", "Diet", "Stress", "Hormones", "Unknown"] },
    { id: "medication", icon: "💊", label: "Medication", type: "medication" },
    { id: "other", icon: "➕", label: "Other", type: "other" }
  ];

  var BRISTOL_SHAPES = [
    '<svg viewBox="0 0 24 28" fill="#7FB6A4"><circle cx="12" cy="5" r="4"/><circle cx="8" cy="13" r="4"/><circle cx="16" cy="21" r="4"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#7FB6A4"><ellipse cx="12" cy="14" rx="8" ry="12"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#7FB6A4"><rect x="6" y="2" width="12" height="24" rx="6"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#7FB6A4"><rect x="5" y="2" width="14" height="24" rx="7"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#AED0C8"><ellipse cx="7" cy="10" rx="5" ry="7"/><ellipse cx="17" cy="18" rx="5" ry="7"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#AED0C8"><path d="M4 4 Q12 8 20 4 Q16 16 20 24 Q12 20 4 24 Q8 16 4 4Z"/></svg>',
    '<svg viewBox="0 0 24 28" fill="#E4DFF0"><ellipse cx="12" cy="18" rx="10" ry="4"/></svg>'
  ];
  var BRISTOL_DESC = ["Separate hard lumps", "Lumpy sausage", "Cracked sausage", "Smooth sausage", "Soft blobs", "Fluffy pieces", "Watery"];
  var LOG_COLOURS = [
    { hex: "#8B6352", label: "Brown" },
    { hex: "#3D1F0E", label: "Dark brown" },
    { hex: "#6B8E4E", label: "Green" },
    { hex: "#C9A84C", label: "Yellow" },
    { hex: "#1A1A1A", label: "Black" },
    { hex: "#F2DEC8", label: "Pale" }
  ];
  var MOOD_FACES = [["😞", "Very low"], ["😟", "Low"], ["😐", "Neutral"], ["🙂", "Good"], ["😁", "Great"]];
  var SEVERITY_SCORE = { Mild: 2, Moderate: 3, Severe: 5 };

  function initLogGrid() {
    if (!/09-log-grid\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var logged = {};
    var currentId = null;
    var scratch = {};

    var greetingEl = document.getElementById("greeting");
    if (greetingEl) {
      var h = new Date().getHours();
      var g = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
      var firstName = (user.name || "there").trim().split(/\s+/)[0] || "there";
      greetingEl.textContent = g + ", " + firstName + ".";
    }
    applyPersonalizedGreeting(user.user_id);

    var btnTap = document.getElementById("btn-tap");
    var btnChat = document.getElementById("btn-chat");
    if (btnChat) btnChat.addEventListener("click", function () { location.href = "10-log-chat.html"; });
    if (btnTap) btnTap.classList.add("active");

    function buildGrid() {
      var grid = document.getElementById("symptom-grid");
      if (!grid) return;
      grid.innerHTML = "";
      LOG_ITEMS.forEach(function (item) {
        var cell = document.createElement("div");
        cell.className = "sym-cell" + (logged[item.id] ? " logged" : "");
        var html = '<div class="sym-icon">' + item.icon + '</div><div class="sym-label">' + item.label + "</div>";
        if (item.required) html += '<div class="req-tag">Required</div>';
        if (logged[item.id]) html += '<div class="sym-summary">' + logged[item.id].summary + '</div>';
        cell.innerHTML = html;
        cell.addEventListener("click", function () { openDetail(item.id); });
        grid.appendChild(cell);
      });
    }

    function detailHTML(item) {
      var h = "";
      if (item.type === "stool") {
        h += '<div class="sec">Stool type</div><div class="bristol-row">';
        for (var i = 0; i < 7; i++) {
          var a = scratch.bristolType === i + 1 ? " active" : "";
          h += '<div class="btype' + a + '" data-b="' + (i + 1) + '"><div class="btype-num">' + (i + 1) + '</div><div class="btype-shape">' + BRISTOL_SHAPES[i] + "</div></div>";
        }
        h += "</div>";
        if (scratch.bristolType) {
          h += '<div style="font-size:11.5px;color:var(--plum-muted);margin-top:8px;font-weight:600">' + BRISTOL_DESC[scratch.bristolType - 1] + "</div>";
        }
        h += '<div class="sec">Colour</div><div class="swatch-row">';
        LOG_COLOURS.forEach(function (c, ci) {
          var ca = scratch.colour === ci ? " active" : "";
          h += '<div class="swatch-wrap" data-ci="' + ci + '"><div class="swatch' + ca + '" style="background:' + c.hex + '"></div><div class="swatch-label">' + c.label + "</div></div>";
        });
        h += "</div>";
        h += '<div style="margin-top:14px"><input class="detail-input" id="colour-note" placeholder="+ Describe a different colour" value="' + (scratch.colourNote || "") + '"></div>';
      } else if (item.type === "severity") {
        h += '<div class="sec">How bad is it?</div><div class="sev-row">';
        ["Mild", "Moderate", "Severe"].forEach(function (s) {
          var a = scratch.severity === s ? " active" : "";
          h += '<button class="sev-btn' + a + '" data-s="' + s + '">' + s + "</button>";
        });
        h += "</div>";
        if (item.reasons) {
          h += '<div class="sec">Possible reason</div><div class="chip-row">';
          item.reasons.forEach(function (r) {
            var a = scratch.reason === r ? " active" : "";
            h += '<div class="chip' + a + '" data-r="' + r + '">' + r + "</div>";
          });
          h += "</div>";
        }
      } else if (item.type === "weight") {
        h += '<div class="sec">Direction</div><div class="weight-row">';
        ["Lost weight", "Gained weight"].forEach(function (w) {
          var a = scratch.direction === w ? " active" : "";
          h += '<button class="weight-btn' + a + '" data-w="' + w + '">' + w + "</button>";
        });
        h += "</div>";
        h += '<div class="sec">Possible reason</div><div class="chip-row">';
        item.reasons.forEach(function (r) {
          var a = scratch.reason === r ? " active" : "";
          h += '<div class="chip' + a + '" data-r="' + r + '">' + r + "</div>";
        });
        h += "</div>";
      } else if (item.type === "mood") {
        h += '<div class="sec">How is your mood?</div><div class="mood-row">';
        MOOD_FACES.forEach(function (m, mi) {
          var a = scratch.mood === mi ? " active" : "";
          h += '<button class="mood-btn' + a + '" data-m="' + mi + '"><div class="mood-emoji">' + m[0] + '</div><div class="mood-label">' + m[1] + "</div></button>";
        });
        h += "</div>";
        h += '<div class="sec">Possible reason</div><div class="chip-row">';
        item.reasons.forEach(function (r) {
          var a = scratch.reason === r ? " active" : "";
          h += '<div class="chip' + a + '" data-r="' + r + '">' + r + "</div>";
        });
        h += "</div>";
      } else if (item.type === "medication") {
        h += '<div class="sec">Medication taken today</div><input class="detail-input" id="med-input" placeholder="e.g. Omeprazole, Ibuprofen" value="' + (scratch.medication || "") + '">';
      } else if (item.type === "other") {
        h += '<div class="sec">Add a custom symptom</div><div class="add-row"><input class="detail-input" id="other-input" placeholder="Describe it in a word or two"><button class="add-btn" id="add-tag-btn">Add</button></div><div class="tag-list" id="tag-list"></div>';
      }
      return h;
    }

    function renderTags() {
      var list = document.getElementById("tag-list");
      if (!list) return;
      list.innerHTML = "";
      (scratch.tags || []).forEach(function (t, ti) {
        var div = document.createElement("div");
        div.className = "tag";
        div.innerHTML = t + '<span class="tag-x" data-i="' + ti + '">×</span>';
        div.querySelector(".tag-x").addEventListener("click", function () {
          scratch.tags.splice(parseInt(this.dataset.i, 10), 1);
          renderTags();
        });
        list.appendChild(div);
      });
    }

    function addTag() {
      var inp = document.getElementById("other-input");
      var v = inp.value.trim();
      if (!v) return;
      if (!scratch.tags) scratch.tags = [];
      scratch.tags.push(v);
      inp.value = "";
      renderTags();
    }

    function bindDetail(item) {
      var scrollEl = document.getElementById("detail-scroll");
      if (item.type === "stool") {
        scrollEl.querySelectorAll(".btype").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".btype").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.bristolType = parseInt(el.dataset.b, 10);
            var existing = scrollEl.querySelector(".btype-desc");
            if (existing) existing.remove();
            var desc = document.createElement("div");
            desc.className = "btype-desc";
            desc.style.cssText = "font-size:11.5px;color:var(--plum-muted);margin-top:8px;font-weight:600";
            desc.textContent = BRISTOL_DESC[scratch.bristolType - 1];
            scrollEl.querySelector(".bristol-row").insertAdjacentElement("afterend", desc);
          });
        });
        scrollEl.querySelectorAll(".swatch-wrap").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".swatch").forEach(function (e) { e.classList.remove("active"); });
            el.querySelector(".swatch").classList.add("active");
            scratch.colour = parseInt(el.dataset.ci, 10);
            scratch.colourNote = "";
            var cnEl = document.getElementById("colour-note");
            if (cnEl) cnEl.value = "";
          });
        });
        var cn = document.getElementById("colour-note");
        if (cn) cn.addEventListener("input", function () {
          scratch.colourNote = cn.value;
          if (cn.value) {
            scrollEl.querySelectorAll(".swatch").forEach(function (e) { e.classList.remove("active"); });
            delete scratch.colour;
          }
        });
      } else if (item.type === "severity") {
        scrollEl.querySelectorAll(".sev-btn").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".sev-btn").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.severity = el.dataset.s;
          });
        });
        scrollEl.querySelectorAll(".chip").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".chip").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.reason = el.dataset.r;
          });
        });
      } else if (item.type === "weight") {
        scrollEl.querySelectorAll(".weight-btn").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".weight-btn").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.direction = el.dataset.w;
          });
        });
        scrollEl.querySelectorAll(".chip").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".chip").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.reason = el.dataset.r;
          });
        });
      } else if (item.type === "mood") {
        scrollEl.querySelectorAll(".mood-btn").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".mood-btn").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.mood = parseInt(el.dataset.m, 10);
          });
        });
        scrollEl.querySelectorAll(".chip").forEach(function (el) {
          el.addEventListener("click", function () {
            scrollEl.querySelectorAll(".chip").forEach(function (e) { e.classList.remove("active"); });
            el.classList.add("active");
            scratch.reason = el.dataset.r;
          });
        });
      } else if (item.type === "medication") {
        var mi = document.getElementById("med-input");
        if (mi) mi.addEventListener("input", function () { scratch.medication = mi.value; });
      } else if (item.type === "other") {
        if (!scratch.tags) scratch.tags = [];
        renderTags();
        var addBtn = document.getElementById("add-tag-btn");
        if (addBtn) addBtn.addEventListener("click", addTag);
        var otherInput = document.getElementById("other-input");
        if (otherInput) otherInput.addEventListener("keydown", function (e) {
          if (e.key === "Enter") { e.preventDefault(); addTag(); }
        });
      }
    }

    function openDetail(id) {
      currentId = id;
      var item = LOG_ITEMS.filter(function (i) { return i.id === id; })[0];
      scratch = logged[id] ? JSON.parse(JSON.stringify(logged[id].data)) : {};

      var titleEl = document.getElementById("detail-title");
      if (titleEl) titleEl.textContent = item.icon + " " + item.label;
      var scrollEl = document.getElementById("detail-scroll");
      scrollEl.innerHTML = detailHTML(item);
      scrollEl.scrollTop = 0;
      bindDetail(item);
      var detailView = document.getElementById("detail-view");
      if (detailView) detailView.classList.add("open");
    }

    function makeSummary(item) {
      var d = scratch;
      if (item.type === "stool") {
        var parts = [];
        if (d.bristolType) parts.push("Type " + d.bristolType);
        if (d.colour !== undefined) parts.push(LOG_COLOURS[d.colour].label);
        if (d.colourNote) parts.push(d.colourNote);
        return parts.length ? parts.join(", ") : "Logged";
      }
      if (item.type === "severity") return d.severity ? (d.reason ? d.severity + " · " + d.reason : d.severity) : "Logged";
      if (item.type === "weight") return d.direction || "Logged";
      if (item.type === "mood") return d.mood !== undefined ? MOOD_FACES[d.mood][1] : "Logged";
      if (item.type === "medication") return d.medication || "Logged";
      if (item.type === "other") return (d.tags && d.tags.length) ? d.tags.join(", ") : "Logged";
      return "Logged";
    }

    var doneBtn = document.getElementById("done-btn");
    if (doneBtn) doneBtn.addEventListener("click", function () {
      if (!currentId) return;
      var item = LOG_ITEMS.filter(function (i) { return i.id === currentId; })[0];
      var mi = document.getElementById("med-input");
      if (mi) scratch.medication = mi.value;
      var cn = document.getElementById("colour-note");
      if (cn && cn.value) scratch.colourNote = cn.value;
      logged[currentId] = { summary: makeSummary(item), data: JSON.parse(JSON.stringify(scratch)) };
      if (logged.stool && logged.blood) {
        var warnEl = document.getElementById("blood-warn");
        if (warnEl) warnEl.classList.remove("show");
      }
      var detailView = document.getElementById("detail-view");
      if (detailView) detailView.classList.remove("open");
      buildGrid();
      currentId = null;
    });

    var detailBack = document.getElementById("detail-back");
    if (detailBack) detailBack.addEventListener("click", function () {
      var detailView = document.getElementById("detail-view");
      if (detailView) detailView.classList.remove("open");
      currentId = null;
    });

    var saveBtn = document.getElementById("save-btn");
    if (saveBtn) saveBtn.addEventListener("click", async function () {
      if (!logged.stool || !logged.blood) {
        var warnEl = document.getElementById("blood-warn");
        if (warnEl) warnEl.classList.add("show");
        return;
      }

      var symptoms = Object.keys(logged);
      var maxSeverity = 1;
      var notesParts = [];
      Object.keys(logged).forEach(function (id) {
        var item = LOG_ITEMS.filter(function (i) { return i.id === id; })[0];
        notesParts.push(item.label + ": " + logged[id].summary);
        var sev = SEVERITY_SCORE[logged[id].data.severity];
        if (sev && sev > maxSeverity) maxSeverity = sev;
      });
      var bristolType = logged.stool.data.bristolType || null;
      var stoolColour = logged.stool.data.colourNote
        || (logged.stool.data.colour != null ? LOG_COLOURS[logged.stool.data.colour].label : null);

      try {
        var result = await post("/api/symptoms", {
          user_id: user.user_id,
          symptoms: symptoms,
          severity: maxSeverity,
          bristol_type: bristolType,
          stool_colour: stoolColour,
          input_mode: "tap",
          notes: notesParts.join(" | ")
        });
        if (result && result.red_flag) {
          showRedFlagPrompt();
          window.setTimeout(function () { location.href = "08-account.html"; }, 6000);
        } else {
          location.href = "08-account.html";
        }
      } catch (err) {
        console.error(err);
        alert("Could not save your log right now.");
      }
    });

    buildGrid();
  }

  function appendChatMessage(container, role, text) {
    var row = document.createElement("div");
    row.className = "msg " + (role === "user" ? "user" : "gus");

    var contentWrap = document.createElement("div");
    var bubble = document.createElement("div");
    bubble.className = "bubble " + (role === "user" ? "user-bubble" : "gus-bubble");
    bubble.textContent = text;

    var time = document.createElement("div");
    time.className = "msg-time";
    if (role === "user") time.style.textAlign = "right";
    time.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    contentWrap.appendChild(bubble);
    contentWrap.appendChild(time);

    if (role !== "user") {
      var avatar = document.createElement("img");
      avatar.className = "msg-avatar";
      avatar.src = "assets/lumi-face.svg";
      avatar.style.objectFit = "contain";
      avatar.style.borderRadius = "50%";
      row.appendChild(avatar);
    }

    row.appendChild(contentWrap);
    container.appendChild(row);
    container.scrollTop = container.scrollHeight;
  }

  var SYMPTOM_LABELS = {
    stool: { emoji: "💩", label: "Stool" },
    blood: { emoji: "🩸", label: "Blood" },
    pain: { emoji: "😖", label: "Pain / cramping" },
    bloating: { emoji: "💨", label: "Bloating" },
    fatigue: { emoji: "😴", label: "Fatigue" },
    nausea: { emoji: "🤢", label: "Nausea" },
    weight: { emoji: "⚖️", label: "Weight change" },
    stress: { emoji: "😤", label: "Stress" },
    mood: { emoji: "😊", label: "Mood" },
    medication: { emoji: "💊", label: "Medication" },
    other: { emoji: "📝", label: "Something noted" }
  };

  function initChatMode() {
    if (!/10-log-chat\.html$/.test(location.pathname)) return;

    var user = requireUser();
    if (!user) return;
    var chatArea = document.getElementById("chat-area");
    var input = document.querySelector(".text-input");
    var send = document.querySelector(".send-btn");
    var voiceBtn = document.querySelector(".voice-btn");
    var confirmCard = document.getElementById("confirm-card");
    var confirmItems = document.getElementById("confirm-items");
    var confirmYes = document.querySelector(".confirm-yes");
    var confirmNo = document.querySelector(".confirm-no");
    var modeBtns = document.querySelectorAll(".mode-btn");
    var backBtn = document.querySelector(".back-btn");
    var greetingEl = document.getElementById("greeting");
    var lumiOpen = document.getElementById("lumi-open");

    if (greetingEl) {
      var h = new Date().getHours();
      var g = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
      var firstName = (user.name || "there").trim().split(/\s+/)[0] || "there";
      greetingEl.textContent = g + ", " + firstName + ".";
    }
    if (lumiOpen) {
      var openName = (user.name || "there").trim().split(/\s+/)[0] || "there";
      lumiOpen.textContent = "Hi " + openName + ". How are you feeling today? Tell me in your own words, or just say what's on your mind.";
    }
    applyPersonalizedGreeting(user.user_id);

    if (modeBtns[0]) modeBtns[0].addEventListener("click", function () { location.href = "09-log-grid.html"; });
    if (backBtn) {
      backBtn.addEventListener("click", function (e) {
        e.preventDefault();
        location.href = "09-log-grid.html";
      });
    }
    if (voiceBtn) {
      voiceBtn.addEventListener("click", function () {
        alert("Voice input is not enabled yet in this build. Please type for now.");
      });
    }

    var history = [];
    // Union of symptom ids extracted across every message in this conversation —
    // the user may mention different symptoms turn by turn before confirming.
    // Extraction is server-side (any language in, canonical English ids out), so
    // it works the same whether the user writes in English, Tagalog, or anything
    // else.
    var extracted = [];

    function mergeExtracted(newIds) {
      (newIds || []).forEach(function (id) {
        if (extracted.indexOf(id) === -1) extracted.push(id);
      });
    }

    function renderConfirmCard() {
      if (!confirmCard || !confirmItems) return;
      if (!extracted.length) {
        confirmCard.style.display = "none";
        return;
      }
      confirmItems.innerHTML = extracted.map(function (id) {
        var meta = SYMPTOM_LABELS[id] || SYMPTOM_LABELS.other;
        return '<div class="confirm-item"><span class="confirm-emoji">' + meta.emoji + "</span> " + meta.label + "</div>";
      }).join("");
      confirmCard.style.display = "block";
    }

    async function sendMessage() {
      if (!input) return;
      var text = input.value.trim();
      if (!text) return;
      appendChatMessage(chatArea, "user", text);
      history.push({ role: "user", content: text });
      input.value = "";

      try {
        var demographic = [user.ethnicity, user.gender, "age " + user.age].filter(Boolean).join(", ");
        var res = await post("/api/chat", {
          question: text,
          history: history,
          demographic: demographic
        });
        mergeExtracted(res.extracted_symptoms);
        renderConfirmCard();
        var answer = res.answer || "Thanks. I noted that.";
        appendChatMessage(chatArea, "assistant", answer);
        history.push({ role: "assistant", content: answer });
      } catch (err) {
        appendChatMessage(chatArea, "assistant", "I could not reach the service. Please try again.");
      }
    }

    if (send) send.addEventListener("click", sendMessage);
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      });
    }

    if (confirmYes) {
      confirmYes.addEventListener("click", async function () {
        try {
          var result = await post("/api/symptoms", {
            user_id: user.user_id,
            symptoms: extracted.length ? extracted : ["other"],
            severity: 2,
            input_mode: "say",
            notes: "Logged from chat: " + history.filter(function (m) { return m.role === "user"; }).map(function (m) { return m.content; }).join(" / ")
          });
          if (result && result.red_flag) {
            showRedFlagPrompt();
            window.setTimeout(function () { location.href = "08-account.html"; }, 6000);
          } else {
            location.href = "08-account.html";
          }
        } catch (_err) {
          alert("Could not save chat log right now.");
        }
      });
    }

    if (confirmNo) {
      confirmNo.addEventListener("click", function () {
        if (confirmCard) confirmCard.style.display = "none";
        if (input) input.focus();
      });
    }
  }

  async function hydrateTrendsPersonal() {
    if (!/11-trends-personal\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var insight = document.getElementById("insight-text");
    var insightSub = document.getElementById("insight-sub");
    var replyCard = document.getElementById("insight-reply-card");
    var replyInput = document.getElementById("insight-reply-input");
    var replySend = document.getElementById("insight-reply-send");
    var replyAnswer = document.getElementById("insight-reply-answer");
    var subEl = document.querySelector(".sub");
    var rangeSelect = document.getElementById("range-select");
    var freqCard = document.getElementById("freq-card");
    var filterToggle = document.getElementById("filter-toggle");
    var symChipsPanel = document.getElementById("sym-chips");
    var filterChevron = document.getElementById("filter-chevron");
    var filterCount = document.getElementById("filter-count");
    var legend = document.getElementById("tl-legend");
    var toggle = document.querySelectorAll(".tab-toggle .ttab");
    if (toggle[1]) toggle[1].addEventListener("click", function () { location.href = "12-trends-global.html"; });

    // Fixed categorical order — validated for CVD separation, chroma and
    // contrast against the card surface (dataviz skill's validate_palette.js,
    // all 6 checks pass). Same colors drive the chart bars and the legend, so
    // identity never drifts between the two.
    var SYM_COLORS = { pain: "#C97A0A", blood: "#C14B42", bloating: "#049C88", fatigue: "#5C9C3E", nausea: "#B8860B", stress: "#7A4FA3", mood: "#A34584" };
    var SYM_LABELS = { pain: "Pain", bloating: "Bloating", blood: "Blood", fatigue: "Fatigue", nausea: "Nausea", stress: "Stress", mood: "Mood" };
    var SYM_ORDER = ["blood", "pain", "bloating", "fatigue", "nausea", "stress", "mood"];

    var fullHistory = [];

    function activeSymptoms() {
      var out = [];
      document.querySelectorAll(".sym-chip.active").forEach(function (chip) { out.push(chip.dataset.sym); });
      return out;
    }

    function updateLegend() {
      if (!legend) return;
      legend.innerHTML = "";
      document.querySelectorAll(".sym-chip.active").forEach(function (chip) {
        var sym = chip.dataset.sym;
        var el = document.createElement("div");
        el.className = "legend-item";
        var key = document.createElement("div");
        key.className = "legend-dot";
        key.style.background = "none";
        key.style.width = "14px";
        key.style.height = "2px";
        key.style.borderRadius = "1px";
        key.style.background = SYM_COLORS[sym] || "#8A7595";
        el.appendChild(key);
        el.appendChild(document.createTextNode(SYM_LABELS[sym] || sym));
        legend.appendChild(el);
      });
      if (filterCount) filterCount.textContent = String(document.querySelectorAll(".sym-chip.active").length);
    }

    document.querySelectorAll(".sym-chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        chip.classList.toggle("active");
        updateLegend();
        renderFrequency();
        renderTimeline();
      });
    });

    // Comprehensive symptom timeline: one real line per symptom (not a
    // decorative sparkline). Each point is a rolling 3-day frequency for
    // that symptom, so the line reads as a trend rather than a flat spike;
    // a filled dot marks each day the symptom was actually logged, so real
    // events stay directly visible under the trend line.
    function renderTimeline() {
      var svg = document.getElementById("chart-svg");
      var chartArea = document.getElementById("chart-area");
      var emptyEl = document.getElementById("tl-empty");
      var tooltip = document.getElementById("chart-tooltip");
      if (!svg || !chartArea) return;

      var days = Number((rangeSelect && rangeSelect.value) || 14);
      var since = new Date();
      since.setDate(since.getDate() - (days - 1));
      since.setHours(0, 0, 0, 0);

      var periodLogs = fullHistory.filter(function (h) { return new Date(h.created_at) >= since; });
      chartArea.classList.remove("gc-skel");
      if (tooltip) tooltip.style.display = "none";

      if (!periodLogs.length) {
        svg.style.display = "none";
        if (emptyEl) emptyEl.style.display = "block";
        return;
      }
      if (emptyEl) emptyEl.style.display = "none";
      svg.style.display = "block";
      svg.innerHTML = "";

      var active = activeSymptoms();
      var series = active.length ? SYM_ORDER.filter(function (s) { return active.indexOf(s) !== -1; }) : SYM_ORDER;

      // Raw per-day hits first, so the chart width matches the number of
      // days exactly (horizontally scrollable for longer periods).
      var dayData = [];
      for (var i = days - 1; i >= 0; i--) {
        var dayDate = new Date();
        dayDate.setDate(dayDate.getDate() - i);
        var daySymptoms = [];
        periodLogs.forEach(function (h) {
          if (sameDay(new Date(h.created_at), dayDate)) {
            (h.symptoms || []).forEach(function (s) { if (daySymptoms.indexOf(s) === -1) daySymptoms.push(s); });
          }
        });
        dayData.push({ date: dayDate, symptoms: daySymptoms });
      }

      var colSlot = 26;
      var chartHeight = 150;
      var topPad = 10;
      var baseline = 118;
      var plotHeight = baseline - topPad;
      var svgWidth = Math.max(chartArea.clientWidth || 300, days * colSlot);
      svg.setAttribute("viewBox", "0 0 " + svgWidth + " " + chartHeight);
      svg.setAttribute("width", svgWidth);
      svg.setAttribute("height", chartHeight);
      svg.setAttribute("preserveAspectRatio", "xMinYMin meet");

      var ns = "http://www.w3.org/2000/svg";

      // Recessive gridlines: baseline plus two light reference steps.
      [baseline, topPad + plotHeight * 0.5].forEach(function (gy, gi) {
        var gridLine = document.createElementNS(ns, "line");
        gridLine.setAttribute("x1", "0");
        gridLine.setAttribute("x2", String(svgWidth));
        gridLine.setAttribute("y1", String(gy));
        gridLine.setAttribute("y2", String(gy));
        gridLine.setAttribute("stroke", "#E4DFD0");
        gridLine.setAttribute("stroke-width", "1");
        if (gi === 1) gridLine.setAttribute("opacity", "0.6");
        svg.appendChild(gridLine);
      });

      var labelEvery = days <= 14 ? 1 : days <= 21 ? 2 : 3;
      var windowSize = Math.min(3, days);

      // Rolling frequency (0..1) per symptom per day, smoothing raw hits
      // into a real trend line instead of a flat 0/1 spike per day.
      function rolledValue(sym, idx) {
        var start = Math.max(0, idx - windowSize + 1);
        var hits = 0;
        for (var d = start; d <= idx; d++) {
          if (dayData[d].symptoms.indexOf(sym) !== -1) hits++;
        }
        return hits / windowSize;
      }

      function xFor(idx) { return idx * colSlot + colSlot / 2; }
      function yFor(value) { return baseline - value * plotHeight; }

      // One line + event markers per active symptom, in fixed categorical order.
      series.forEach(function (sym) {
        var color = SYM_COLORS[sym] || "#8A7595";
        var points = dayData.map(function (day, idx) { return { x: xFor(idx), y: yFor(rolledValue(sym, idx)) }; });

        var poly = document.createElementNS(ns, "polyline");
        poly.setAttribute("points", points.map(function (p) { return p.x + "," + p.y; }).join(" "));
        poly.setAttribute("fill", "none");
        poly.setAttribute("stroke", color);
        poly.setAttribute("stroke-width", "2");
        poly.setAttribute("stroke-linejoin", "round");
        poly.setAttribute("stroke-linecap", "round");
        svg.appendChild(poly);

        dayData.forEach(function (day, idx) {
          if (day.symptoms.indexOf(sym) === -1) return;
          var marker = document.createElementNS(ns, "circle");
          marker.setAttribute("cx", String(points[idx].x));
          marker.setAttribute("cy", String(points[idx].y));
          marker.setAttribute("r", "4");
          marker.setAttribute("fill", color);
          marker.setAttribute("stroke", "#FBF6EC");
          marker.setAttribute("stroke-width", "2");
          svg.appendChild(marker);
        });
      });

      // Shared crosshair: one vertical hairline + one tooltip listing every
      // active series' value at that day, so the pointer never has to land
      // on a specific line to read it.
      var crosshair = document.createElementNS(ns, "line");
      crosshair.setAttribute("y1", String(topPad));
      crosshair.setAttribute("y2", String(baseline));
      crosshair.setAttribute("stroke", "#8A7595");
      crosshair.setAttribute("stroke-width", "1");
      crosshair.setAttribute("opacity", "0");
      svg.appendChild(crosshair);

      var hitLayer = document.createElementNS(ns, "rect");
      hitLayer.setAttribute("x", "0");
      hitLayer.setAttribute("y", "0");
      hitLayer.setAttribute("width", String(svgWidth));
      hitLayer.setAttribute("height", String(chartHeight));
      hitLayer.setAttribute("fill", "transparent");
      svg.appendChild(hitLayer);

      // Day-number axis labels, drawn last so they sit above the lines.
      dayData.forEach(function (day, idx) {
        if (idx % labelEvery !== 0) return;
        var label = document.createElementNS(ns, "text");
        label.setAttribute("x", String(xFor(idx)));
        label.setAttribute("y", String(baseline + 14));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("font-size", "9.5");
        label.setAttribute("font-family", "Nunito, sans-serif");
        label.setAttribute("font-weight", "600");
        label.setAttribute("fill", "#8A7595");
        label.textContent = String(day.date.getDate());
        svg.appendChild(label);
      });

      function showAt(idx) {
        if (!tooltip) return;
        idx = Math.max(0, Math.min(dayData.length - 1, idx));
        var day = dayData[idx];
        var cx = xFor(idx);
        crosshair.setAttribute("x1", String(cx));
        crosshair.setAttribute("x2", String(cx));
        crosshair.setAttribute("opacity", "1");

        var dateLabel = day.date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
        tooltip.innerHTML = "";
        var head = document.createElement("div");
        head.style.fontWeight = "700";
        head.style.marginBottom = "2px";
        head.textContent = dateLabel;
        tooltip.appendChild(head);

        var hitSymptoms = series.filter(function (s) { return day.symptoms.indexOf(s) !== -1; });
        if (!hitSymptoms.length) {
          var none = document.createElement("div");
          none.textContent = "Nothing logged";
          tooltip.appendChild(none);
        } else {
          hitSymptoms.forEach(function (sym) {
            var row = document.createElement("div");
            row.style.display = "flex";
            row.style.alignItems = "center";
            row.style.gap = "6px";
            var key = document.createElement("span");
            key.style.display = "inline-block";
            key.style.width = "10px";
            key.style.height = "2px";
            key.style.background = SYM_COLORS[sym] || "#8A7595";
            row.appendChild(key);
            var text = document.createElement("span");
            text.textContent = SYM_LABELS[sym] || sym;
            row.appendChild(text);
            tooltip.appendChild(row);
          });
        }

        var left = Math.min(Math.max(cx - 60, 0), svgWidth - 130);
        tooltip.style.left = left + "px";
        tooltip.style.top = "4px";
        tooltip.style.display = "block";
      }

      function hide() {
        tooltip && (tooltip.style.display = "none");
        crosshair.setAttribute("opacity", "0");
      }

      function handleMove(evt) {
        var rect = svg.getBoundingClientRect();
        var clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
        var relX = ((clientX - rect.left) / rect.width) * svgWidth;
        var idx = Math.round((relX - colSlot / 2) / colSlot);
        showAt(idx);
      }

      hitLayer.addEventListener("pointermove", handleMove);
      hitLayer.addEventListener("pointerdown", handleMove);
      hitLayer.addEventListener("pointerleave", hide);
      hitLayer.addEventListener("touchmove", handleMove, { passive: true });

      // Keep the most recent days in view when the chart overflows the card.
      chartArea.scrollLeft = chartArea.scrollWidth;
    }

    if (filterToggle) {
      filterToggle.addEventListener("click", function () {
        var isOpen = symChipsPanel.classList.contains("open");
        symChipsPanel.classList.toggle("open", !isOpen);
        filterToggle.classList.toggle("open", !isOpen);
        if (filterChevron) filterChevron.classList.toggle("open", !isOpen);
      });
    }

    function renderFrequency() {
      if (!freqCard) return;
      var days = Number((rangeSelect && rangeSelect.value) || 14);
      var since = new Date();
      since.setDate(since.getDate() - days);

      var periodLogs = fullHistory.filter(function (h) { return new Date(h.created_at) >= since; });
      var counts = {};
      periodLogs.forEach(function (h) {
        (h.symptoms || []).forEach(function (s) {
          counts[s] = (counts[s] || 0) + 1;
        });
      });

      var active = activeSymptoms();
      var rows = Array.prototype.slice.call(freqCard.querySelectorAll(".freq-row[data-sym]"));

      rows.forEach(function (row) {
        var sym = row.dataset.sym;
        var count = counts[sym] || 0;
        var visible = count > 0 && (!active.length || active.indexOf(sym) !== -1);
        row.style.display = visible ? "" : "none";
        row.dataset.count = String(count);
        var countNode = row.querySelector(".freq-count");
        var barNode = row.querySelector(".freq-bar");
        if (countNode) countNode.textContent = count + "/" + days;
        if (barNode) barNode.style.width = Math.round((count / days) * 100) + "%";
      });

      // Sort visible rows by count, most frequent first — real re-ordering, not just cosmetic.
      rows.sort(function (a, b) { return Number(b.dataset.count) - Number(a.dataset.count); })
        .forEach(function (row) { freqCard.appendChild(row); });
    }

    if (rangeSelect) {
      rangeSelect.addEventListener("change", function () {
        var val = rangeSelect.value;
        var label = val === "30" ? "last month" : "last " + val + " days";
        if (subEl) subEl.textContent = "Patterns Lumi has noticed over the " + label + ".";
        renderFrequency();
        renderTimeline();
      });
    }

    updateLegend();

    if (replySend && replyInput) {
      replySend.addEventListener("click", async function () {
        var text = replyInput.value.trim();
        if (!text) return;
        replySend.disabled = true;
        var origLabel = replySend.textContent;
        replySend.textContent = "Sending…";
        try {
          var demographic = [user.ethnicity, user.gender, "age " + user.age].filter(Boolean).join(", ");
          var res = await post("/api/chat", { question: text, history: [], demographic: demographic });
          if (replyAnswer) {
            replyAnswer.textContent = res.answer || "Thanks for telling me, I've noted that.";
            replyAnswer.style.display = "block";
          }
          replyInput.value = "";
          replyInput.style.display = "none";
          replySend.style.display = "none";
        } catch (err) {
          console.warn("Insight reply failed", err);
          replySend.disabled = false;
          replySend.textContent = origLabel;
          alert("Could not send that to Lumi right now. Please try again.");
        }
      });
    }

    try {
      var results = await Promise.all([
        get("/api/trends/" + encodeURIComponent(user.user_id)),
        get("/api/history/" + encodeURIComponent(user.user_id))
      ]);

      var trend = results[0] || {};
      fullHistory = results[1] || [];

      setLoadedText(insight, trend.narration || "Keep logging and Lumi will start noticing patterns here.");
      setLoadedText(insightSub, (trend.highlights && trend.highlights[0]) || "Your report captures this automatically, so you will not forget.");
      if (replyCard && trend.narration) replyCard.style.display = "flex";

      renderFrequency();
      renderTimeline();
    } catch (err) {
      console.warn("Trends hydrate failed", err);
      setLoadedText(insight, "Could not load your trends right now.");
      setLoadedText(insightSub, "Please try again in a moment.");
      var chartAreaFallback = document.getElementById("chart-area");
      if (chartAreaFallback) chartAreaFallback.classList.remove("gc-skel");
    }
  }

  async function hydrateTrendsCommunity() {
    if (!/12-trends-global\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var belongCount = document.getElementById("belong-count");
    var bloatingStat = document.getElementById("stat-bloating-pct");
    var bristol4Stat = document.getElementById("stat-bristol4-pct");
    var cooccurrenceStat = document.getElementById("stat-cooccurrence-pct");
    var reportRateStat = document.getElementById("stat-report-rate-pct");
    var rankCard = document.getElementById("rank-card");
    var ageBandChips = document.querySelectorAll("#age-band-chips .chip");
    var toggle = document.querySelectorAll(".tab-toggle .ttab");
    var eduBtn = document.querySelector(".edu-btn");
    if (toggle[0]) toggle[0].addEventListener("click", function () { location.href = "11-trends-personal.html"; });
    if (eduBtn) eduBtn.addEventListener("click", function () { location.href = "08-account.html"; });

    var RANK_SYMPTOMS = ["bloating", "pain", "fatigue", "changed_bowel_habit", "nausea"];

    async function refresh(ageBand) {
      if (belongCount) showSkeleton(belongCount);
      [bloatingStat, bristol4Stat, cooccurrenceStat, reportRateStat].forEach(showSkeleton);

      try {
        var impact = await get("/api/community-impact?age_band=" + encodeURIComponent(ageBand));
        setLoadedText(belongCount, (impact.total_contributors != null ? impact.total_contributors : "0") + " people");
      } catch (err) {
        console.warn("Community impact load failed", err);
        setLoadedText(belongCount, "0 people");
      }

      var statsUrl = "/api/community-stats?ethnicity=" + encodeURIComponent(user.ethnicity)
        + "&gender=" + encodeURIComponent(user.gender) + "&age_band=" + encodeURIComponent(ageBand);
      get(statsUrl).then(function (stats) {
        setLoadedText(bloatingStat, Math.round(stats.bloating_pct || 0) + "%");
        setLoadedText(bristol4Stat, Math.round(stats.bristol4_pct || 0) + "%");
        setLoadedText(cooccurrenceStat, Math.round(stats.cooccurrence_pct || 0) + "%");
        setLoadedText(reportRateStat, Math.round(stats.report_rate_pct || 0) + "%");
      }).catch(function (err) {
        console.warn("Community stats load failed", err);
        [bloatingStat, bristol4Stat, cooccurrenceStat, reportRateStat].forEach(function (el) { setLoadedText(el, "--%"); });
      });

      try {
        var results = await Promise.all(RANK_SYMPTOMS.map(function (sym) {
          return post("/api/patterns", {
            symptoms: [sym],
            ethnicity: user.ethnicity,
            gender: user.gender,
            age_band: ageBand
          }).catch(function () { return { percentage: 0 }; });
        }));

        var pctBySym = {};
        RANK_SYMPTOMS.forEach(function (sym, i) { pctBySym[sym] = results[i].percentage || 0; });

        if (rankCard) {
          var rows = Array.prototype.slice.call(rankCard.querySelectorAll(".rank-row[data-sym]"));
          rows.forEach(function (row) {
            var pct = pctBySym[row.dataset.sym] || 0;
            var bar = row.querySelector(".rank-bar");
            var pctNode = row.querySelector(".rank-pct");
            row.classList.remove("gc-skel");
            if (bar) bar.style.width = Math.round(pct) + "%";
            if (pctNode) pctNode.textContent = Math.round(pct) + "%";
            row.dataset.pct = String(pct);
          });
          rows.sort(function (a, b) { return Number(b.dataset.pct) - Number(a.dataset.pct); })
            .forEach(function (row) { rankCard.appendChild(row); });
        }
      } catch (err) {
        console.warn("Community hydrate failed", err);
        if (rankCard) rankCard.querySelectorAll(".rank-row").forEach(function (row) { row.classList.remove("gc-skel"); });
      }
    }

    ageBandChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        ageBandChips.forEach(function (c) { c.classList.remove("active"); });
        chip.classList.add("active");
        refresh(chip.dataset.band);
      });
    });

    var activeChip = document.querySelector("#age-band-chips .chip.active");
    refresh(activeChip ? activeChip.dataset.band : "all");
  }

  async function hydrateReport() {
    if (!/13-report\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    try {
      var freshProfile = await get("/api/profile/" + encodeURIComponent(user.user_id));
      user = setUser(freshProfile);
    } catch (err) {
      console.warn("Could not refresh profile for report", err);
    }

    var headerSub = document.getElementById("header-sub");
    var preView = document.getElementById("pre-view");
    var reportView = document.getElementById("report-view");
    var generateBtn = document.getElementById("generate-btn");
    var rcDate = document.getElementById("rc-date");
    var rcPatient = document.getElementById("rc-patient");
    var rcSummary = document.getElementById("rc-summary");
    var shareBtn = document.getElementById("share-btn");
    var shareConfirm = document.getElementById("share-confirm");
    var shareConfirmText = document.getElementById("share-confirm-text");
    var downloadBtn = document.getElementById("download-btn");
    var gpView = document.getElementById("gp-view");
    var gpBack = document.getElementById("gp-back");
    var gpNameInput = document.getElementById("gp-name-input");
    var gpEmailInput = document.getElementById("gp-email-input");
    var gpWarn = document.getElementById("gp-warn");
    var gpSaveBtn = document.getElementById("gp-save-btn");

    var WEEK_MAP = { "7": 1, "14": 2, "30": 4, "custom": 8 };
    var currentWeeks = 2;

    function dateRangeLabel(weeks) {
      var end = new Date();
      var start = new Date();
      start.setDate(end.getDate() - weeks * 7);
      var fmt = { day: "numeric", month: "short" };
      return start.toLocaleDateString(undefined, fmt) + " – " + end.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    }

    var generateBtnOrig = generateBtn.innerHTML;
    generateBtn.addEventListener("click", async function () {
      if (generateBtn.disabled) return;
      var activeChip = document.querySelector(".period-chip.active");
      var val = activeChip ? activeChip.dataset.val : "14";
      currentWeeks = WEEK_MAP[val] || 2;

      generateBtn.disabled = true;
      generateBtn.innerHTML = '<svg class="gc-spin" width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-dasharray="30 40"/></svg> Putting it together…';

      var result;
      var failed = false;
      try {
        result = await post("/api/report/generate", { user_id: user.user_id, weeks: currentWeeks });
      } catch (err) {
        console.warn("Report generation failed", err);
        failed = true;
        result = { narrative: "Your report could not be generated right now. Please try again.", period_weeks: currentWeeks };
      } finally {
        generateBtn.disabled = false;
        generateBtn.innerHTML = generateBtnOrig;
      }

      if (failed) {
        alert("Your report could not be generated right now. Please try again.");
        return;
      }

      var dateLabel = dateRangeLabel(result.period_weeks || currentWeeks);
      if (rcDate) rcDate.textContent = dateLabel;
      if (headerSub) headerSub.textContent = "Covering " + dateLabel + ".";
      if (rcPatient) {
        var bits = [(user.name || "Patient") + ", " + (user.gender || "") + ", age " + user.age + "."];
        bits.push(user.smoker ? "Smoker." : "Non-smoker.");
        if (user.ethnicity) bits.push(user.ethnicity + " background.");
        bits.push(user.family_history ? "Family history of colon cancer." : "No known family history of colon cancer.");
        rcPatient.textContent = bits.join(" ");
      }
      if (rcSummary) rcSummary.textContent = result.narrative || "";

      if (preView) preView.classList.add("hidden");
      if (reportView) reportView.classList.remove("hidden");
    });

    document.querySelectorAll(".period-chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        document.querySelectorAll(".period-chip").forEach(function (c) { c.classList.remove("active"); });
        chip.classList.add("active");
      });
    });

    function showShared(gpName) {
      if (shareConfirmText) shareConfirmText.textContent = "Shared with " + gpName + ".";
      if (shareConfirm) shareConfirm.classList.add("show");
      if (shareBtn) shareBtn.style.display = "none";
    }

    async function downloadPdf() {
      if (!downloadBtn) return;
      var orig = downloadBtn.innerHTML;
      downloadBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2.5 8.5l4.5 4.5 8-8" stroke="#3A2443" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Downloading…';
      try {
        var res = await fetch("/api/report/pdf/" + encodeURIComponent(user.user_id) + "?weeks=" + currentWeeks);
        if (!res.ok) throw new Error("PDF request failed: " + res.status);
        var blob = await res.blob();
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "gutcheck-report.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        console.warn("PDF download failed", err);
        alert("Could not download the PDF right now. Please try again.");
      } finally {
        downloadBtn.innerHTML = orig;
      }
    }
    if (downloadBtn) downloadBtn.addEventListener("click", downloadPdf);

    async function emailToGp() {
      try {
        var result = await post("/api/report/email", { user_id: user.user_id, weeks: currentWeeks });
        showShared(result.gp_name || user.gp_name);
      } catch (err) {
        console.warn("Email send failed", err);
        var detail = /\d{3} (.+)$/.exec((err && err.message) || "");
        alert((detail && detail[1]) || "Could not send the report to your GP right now. You can still download the PDF.");
      }
    }

    if (shareBtn) {
      shareBtn.addEventListener("click", async function () {
        if (user.gp_name && user.gp_email) {
          await emailToGp();
        } else {
          if (gpNameInput) gpNameInput.value = user.gp_name || "";
          if (gpEmailInput) gpEmailInput.value = user.gp_email || "";
          if (gpView) gpView.classList.add("open");
        }
      });
    }

    if (gpBack) {
      gpBack.addEventListener("click", function () {
        if (gpView) gpView.classList.remove("open");
        if (gpWarn) gpWarn.classList.remove("show");
      });
    }

    if (gpSaveBtn) {
      gpSaveBtn.addEventListener("click", async function () {
        var name = gpNameInput ? gpNameInput.value.trim() : "";
        var email = gpEmailInput ? gpEmailInput.value.trim() : "";
        if (!name || !email) {
          if (gpWarn) gpWarn.classList.add("show");
          return;
        }
        if (gpWarn) gpWarn.classList.remove("show");
        user = await saveProfileField({ gp_name: name, gp_email: email });
        if (gpView) gpView.classList.remove("open");
        await emailToGp();
      });
    }
  }

  function startOfWeek(date) {
    var day = date.getDay();
    var diff = (day === 0 ? -6 : 1) - day;
    var monday = new Date(date);
    monday.setDate(date.getDate() + diff);
    monday.setHours(0, 0, 0, 0);
    return monday;
  }

  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function computeWeekStatus(history) {
    var today = new Date();
    var monday = startOfWeek(today);
    var loggedDates = (history || []).map(function (h) { return new Date(h.created_at); });
    var days = [];
    for (var i = 0; i < 7; i++) {
      var dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + i);
      days.push({
        date: dayDate,
        logged: loggedDates.some(function (d) { return sameDay(d, dayDate); }),
        isToday: sameDay(dayDate, today)
      });
    }
    return days;
  }

  function renderWeekGrid(history) {
    var dayCols = document.querySelectorAll(".week-grid .day-col");
    if (!dayCols.length) return 0;

    var days = computeWeekStatus(history);
    var weekCount = 0;
    var checkSvg = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 7l3 3 6-6" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    dayCols.forEach(function (col, i) {
      var circle = col.querySelector(".day-circle");
      if (!circle) return;
      var day = days[i];

      circle.classList.remove("logged", "empty", "today-pending", "gc-skel");
      circle.innerHTML = "";
      if (day.logged) {
        circle.classList.add("logged");
        circle.innerHTML = checkSvg;
        weekCount++;
      } else if (day.isToday) {
        circle.classList.add("today-pending");
        circle.innerHTML = '<div class="today-dot"></div>';
      } else {
        circle.classList.add("empty");
      }
    });

    return weekCount;
  }

  async function hydrateAccount() {
    if (!/08-account\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var profileName = document.getElementById("profile-name");
    var profileEmail = document.getElementById("profile-email");
    var consistStreak = document.getElementById("consist-streak");
    var consistToday = document.getElementById("consist-today");
    var consistWeek = document.getElementById("consist-week");
    var consistNudge = document.getElementById("consist-nudge");
    var gpNameInput = document.getElementById("gp-name");
    var gpEmailInput = document.getElementById("gp-email");
    var ecNameInput = document.getElementById("ec-name");

    // Cached local values render immediately (real data, just not freshly
    // confirmed by the server yet) so the page isn't blank while loading.
    if (profileName) setLoadedText(profileName, user.name || "there");
    if (profileEmail) setLoadedText(profileEmail, user.email || "");

    try {
      var result = await Promise.all([
        get("/api/stats/" + encodeURIComponent(user.user_id)),
        get("/api/profile/" + encodeURIComponent(user.user_id)).catch(function () { return null; }),
        get("/api/history/" + encodeURIComponent(user.user_id)).catch(function () { return []; })
      ]);

      var stat = result[0] || {};
      var profile = result[1];
      var history = result[2] || [];
      if (profile) user = setUser(profile);

      if (profileName) setLoadedText(profileName, user.name || "there");
      if (profileEmail) setLoadedText(profileEmail, user.email || "");
      // Distinct consecutive days logged, not raw log count — logging five
      // times in one day is still a one-day streak.
      if (consistStreak) setLoadedText(consistStreak, stat.streak != null ? String(stat.streak) : "0");

      var weekCount = renderWeekGrid(history);
      if (consistWeek) setLoadedText(consistWeek, weekCount + "/7");

      var today = new Date();
      var todayLogCount = history.filter(function (h) { return sameDay(new Date(h.created_at), today); }).length;
      var loggedToday = todayLogCount > 0;
      if (consistToday) {
        setLoadedText(consistToday, todayLogCount === 0 ? "Not yet today" : todayLogCount === 1 ? "1 log today" : todayLogCount + " logs today");
      }
      if (consistNudge) {
        setLoadedText(
          consistNudge,
          loggedToday
            ? "Nicely done, you have already logged today."
            : "You haven't logged today yet. A quick log now keeps your streak alive and helps spot patterns sooner."
        );
      }

      if (gpNameInput) gpNameInput.value = user.gp_name || "";
      if (gpEmailInput) gpEmailInput.value = user.gp_email || "";
      if (ecNameInput && user.emergency_contact) ecNameInput.value = user.emergency_contact.split(" (")[0];

      updateProfileStrength();
    } catch (err) {
      console.warn("Account hydrate failed", err);
      if (consistStreak) setLoadedText(consistStreak, "--");
      if (consistToday) setLoadedText(consistToday, "");
      if (consistWeek) setLoadedText(consistWeek, "-/7");
      if (consistNudge) setLoadedText(consistNudge, "Could not load your week right now.");
      var gpItemFallback = document.getElementById("gp-item");
      var ecItemFallback = document.getElementById("ec-item");
      if (gpItemFallback) gpItemFallback.classList.remove("gc-skel");
      if (ecItemFallback) ecItemFallback.classList.remove("gc-skel");
    }
  }

  // --- Global app wiring ---
  function initTabs() {
    var tabs = document.querySelectorAll(".tab-bar .tab");
    if (!tabs.length) return;
    var urlByLabel = {
      "Log": "09-log-grid.html",
      "Trends": "11-trends-personal.html",
      "Report": "13-report.html",
      "Account": "08-account.html"
    };
    tabs.forEach(function (tab) {
      var labelEl = tab.querySelector(".tab-label");
      var url = labelEl ? urlByLabel[labelEl.textContent.trim()] : null;
      if (!url) return;
      tab.style.cursor = "pointer";
      tab.addEventListener("click", function () {
        location.href = url;
      });
    });
  }

  async function ensureProfile() {
    var user = getUser();
    if (!user || !user.user_id || !user.onboarded) return;
    try {
      await post("/api/profile", {
        user_id: user.user_id,
        name: user.name,
        age: Number(user.age),
        ethnicity: user.ethnicity,
        gender: user.gender,
        focus_areas: user.focus_areas || [],
        smoker: !!user.smoker,
        weight: user.weight != null ? Number(user.weight) : null,
        height_cm: user.height_cm != null ? Number(user.height_cm) : null,
        family_history: !!user.family_history,
        gp_name: user.gp_name || "",
        gp_email: user.gp_email || "",
        emergency_contact: user.emergency_contact || ""
      });
    } catch (err) {
      console.warn("Profile bootstrap failed", err);
    }
  }

  async function init() {
    injectScrollFix();
    injectSkeletonStyles();

    initRegisterPage();
    initSignInPage();
    var canContinue = await enforceRouteAuth();
    if (!canContinue) return;

    ensureProfile();
    initOnboardingStep1();
    initOnboardingStep2();
    initOnboardingStep3();
    initMeetLumni();
    initHowItWorks();
    initAccountActions();
    initTabs();

    initLogGrid();
    initChatMode();
    hydrateTrendsPersonal();
    hydrateTrendsCommunity();
    hydrateReport();
    hydrateAccount();
  }

  window.GutCheckApp = {
    getUser: getUser,
    setUser: setUser,
    get: get,
    post: post,
    init: init
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
