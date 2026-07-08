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
      ".body, .scroll, .content, .content-scroll, .main, .main-content, .chat-area { overflow-y: auto !important; -webkit-overflow-scrolling: touch; }",
      ".tab-bar { flex-shrink: 0 !important; }"
    ].join("\n");
    document.head.appendChild(style);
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
        location.href = "07-home.html";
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

      if (password.length < 6) {
        alert("Please enter a password with at least 6 characters.");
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
          location.href = "07-home.html";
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
          location.href = "07-home.html";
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
    if (!signOutBtn) return;
    signOutBtn.addEventListener("click", async function () {
      await signOutAndRedirect();
    });
  }

  // --- Onboarding flow ---
  function initOnboardingStep1() {
    if (!/02-onboarding-1\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var ageValueEl = document.querySelector(".field-value");
    var slider = document.querySelector(".slider");
    var sexOpts = document.querySelectorAll(".sex-opt");
    var continueBtn = document.querySelector(".btn-primary");
    var skipBtn = document.querySelector(".skip-btn");

    if (slider) {
      slider.value = String(user.age || 34);
      if (ageValueEl) ageValueEl.textContent = slider.value + " years old";
      slider.addEventListener("input", function () {
        if (ageValueEl) ageValueEl.textContent = slider.value + " years old";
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
          age: slider ? Number(slider.value) : user.age,
          gender: selected ? selected.textContent.trim() : user.gender
        });
        location.href = "03-onboarding-2.html";
      });
    }

    if (skipBtn) skipBtn.setAttribute("href", "07-home.html");
  }

  function initOnboardingStep2() {
    if (!/03-onboarding-2\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var smokerOpts = document.querySelectorAll(".toggle-opt");
    var weightInput = document.querySelector(".big-input");
    var ethChips = document.querySelectorAll(".eth-chip");
    var continueBtn = document.querySelector(".btn-primary");
    var backBtn = document.querySelector(".back-btn");

    if (weightInput) weightInput.value = String(user.weight || 65);

    smokerOpts.forEach(function (opt) {
      opt.addEventListener("click", function () {
        smokerOpts.forEach(function (o) { o.classList.remove("active"); });
        opt.classList.add("active");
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
        setUser({
          smoker: smokerText.indexOf("non-smoker") === -1,
          weight: weightInput ? Number(weightInput.value || user.weight || 65) : user.weight,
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

    async function saveProfileAndContinue() {
      var user = requireUser();
      if (!user) return;
      var inputs = document.querySelectorAll("input");
      var familyOn = !!document.querySelector(".toggle-switch");
      var gpName = inputs[0] ? inputs[0].value.trim() : "";
      var gpEmail = inputs[1] ? inputs[1].value.trim() : "";
      var emergencyName = inputs[2] ? inputs[2].value.trim() : "";
      var emergencyPhone = inputs[3] ? inputs[3].value.trim() : "";

      setUser({
        family_history: familyOn,
        gp_name: gpName,
        gp_email: gpEmail,
        emergency_contact: [emergencyName, emergencyPhone].filter(Boolean).join(" - "),
        onboarded: true
      });

      try {
        await post("/api/profile", {
          user_id: user.user_id,
          name: user.name,
          age: Number(user.age),
          ethnicity: user.ethnicity,
          gender: user.gender,
          focus_areas: user.focus_areas || []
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
    if (ghost) ghost.addEventListener("click", function (e) { e.preventDefault(); location.href = "07-home.html"; });
  }

  function initHowItWorks() {
    if (!/06-how-it-works\.html$/.test(location.pathname)) return;
    var skip = document.querySelector(".skip-lnk");
    var outline = document.querySelectorAll(".btn-outline");
    var primary = document.querySelector(".btn-primary");
    if (skip) skip.setAttribute("href", "07-home.html");
    if (outline[0]) outline[0].addEventListener("click", function (e) { e.preventDefault(); location.href = "05-meet-gus.html"; });
    if (outline[1]) outline[1].addEventListener("click", function (e) { e.preventDefault(); location.href = "07-home.html"; });
    if (primary) primary.addEventListener("click", function (e) { e.preventDefault(); location.href = "07-home.html"; });
  }

  // --- Main app pages ---
  async function hydrateHome() {
    if (!/07-home\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var greetingBig = document.querySelector(".greeting-big");
    var greetingSmall = document.querySelector(".greeting-small");
    var streakSub = document.querySelector(".streak-sub");
    var streakNum = document.querySelector(".streak-num");
    var streakHeadline = document.querySelector(".streak-headline");
    var gusBubble = document.querySelector(".gus-bubble");
    var gusFloat = document.querySelector(".gus-float");
    var logNowBtn = document.querySelector(".log-now-btn");
    var quickFillBtn = document.querySelector(".quick-fill");

    function openChat() {
      location.href = "10-log-chat.html";
    }

    if (logNowBtn) logNowBtn.addEventListener("click", function () { location.href = "09-log-grid.html"; });
    if (quickFillBtn) quickFillBtn.addEventListener("click", function () { location.href = "09-log-grid.html"; });

    if (greetingSmall) {
      greetingSmall.textContent = "";
      greetingSmall.style.display = "none";
    }

    if (gusFloat) {
      gusFloat.style.cursor = "pointer";
      gusFloat.addEventListener("click", openChat);
    }

    if (gusBubble) {
      var firstName = (user.name || "there").trim().split(/\s+/)[0] || "there";
      gusBubble.textContent = "Hey " + firstName + ", have a chat about how you are feeling. Tap to chat.";
      gusBubble.style.cursor = "pointer";
      gusBubble.style.transition = "opacity 240ms ease, transform 240ms ease";
      gusBubble.addEventListener("click", openChat);

      // Keep the nudge visible briefly, then tuck it away while leaving the icon tappable.
      window.setTimeout(function () {
        gusBubble.style.opacity = "0";
        gusBubble.style.transform = "translateY(6px)";
        gusBubble.style.pointerEvents = "none";
      }, 4500);
    }

    if (greetingBig) greetingBig.textContent = "Welcome back, " + (user.name || "friend") + " \ud83d\udc4b";

    try {
      var results = await Promise.all([
        get("/api/greeting/" + encodeURIComponent(user.user_id)),
        get("/api/stats/" + encodeURIComponent(user.user_id)),
        get("/api/insights/" + encodeURIComponent(user.user_id))
      ]);

      var greeting = results[0] || {};
      var stats = results[1] || {};
      var insights = (results[2] && results[2].insights) || [];

      if (streakSub && typeof stats.streak === "number") streakSub.textContent = stats.streak + " day streak";
      if (streakNum && typeof stats.total_logs === "number") streakNum.textContent = String(stats.total_logs);
      if (streakHeadline && stats.level_name) streakHeadline.textContent = "Level: " + stats.level_name;
      // Keep the home chat prompt focused on opening Lumni quickly.
      void insights;
    } catch (err) {
      console.warn("Home hydrate failed", err);
    }
  }

  function initLogGrid() {
    if (!/09-log-grid\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var map = {
      "Blood": "blood",
      "Changed habit": "changed_bowel_habit",
      "Pain": "pain",
      "Bloating": "bloating",
      "Fatigue": "fatigue",
      "Weight change": "weight_change"
    };

    var symptomCells = document.querySelectorAll(".symptom-cell");
    symptomCells.forEach(function (cell) {
      cell.addEventListener("click", function () {
        cell.classList.toggle("selected");
      });
    });

    var bTypes = document.querySelectorAll(".bristol-type");
    var modeBtns = document.querySelectorAll(".mode-btn");
    var backBtn = document.querySelector(".back-btn");

    if (modeBtns[1]) modeBtns[1].addEventListener("click", function () { location.href = "10-log-chat.html"; });
    if (backBtn) {
      backBtn.setAttribute("href", "07-home.html");
      backBtn.addEventListener("click", function (e) {
        e.preventDefault();
        location.href = "07-home.html";
      });
    }
    bTypes.forEach(function (b) {
      b.addEventListener("click", function () {
        bTypes.forEach(function (x) { x.classList.remove("selected"); });
        b.classList.add("selected");
      });
    });

    var saveBtn = document.querySelector(".save-btn");
    if (!saveBtn) return;

    saveBtn.addEventListener("click", async function () {
      var selected = [];
      var severity = 2;

      symptomCells.forEach(function (cell) {
        if (!cell.classList.contains("selected")) return;
        var nameNode = cell.querySelector(".symptom-name");
        var name = nameNode ? nameNode.textContent.trim() : "";
        if (map[name]) selected.push(map[name]);
        var activeSev = cell.querySelectorAll(".sev.active").length;
        if (activeSev > severity) severity = activeSev;
      });

      if (!selected.length) {
        alert("Please select at least one symptom.");
        return;
      }

      try {
        await post("/api/symptoms", {
          user_id: user.user_id,
          symptoms: selected,
          severity: Math.max(1, Math.min(5, severity)),
          notes: "Logged from design grid",
          age: Number(user.age),
          ethnicity: user.ethnicity,
          gender: user.gender
        });
        location.href = "07-home.html";
      } catch (err) {
        console.error(err);
        alert("Could not save your log right now.");
      }
    });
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

  function initChatMode() {
    if (!/10-log-chat\.html$/.test(location.pathname)) return;

    var user = requireUser();
    if (!user) return;
    var chatArea = document.querySelector(".chat-area");
    var input = document.querySelector(".text-input");
    var send = document.querySelector(".send-btn");
    var confirmYes = document.querySelector(".confirm-yes");
    var confirmNo = document.querySelector(".confirm-no");
    var modeBtns = document.querySelectorAll(".mode-btn");
    var backBtn = document.querySelector(".back-btn");

    if (modeBtns[0]) modeBtns[0].addEventListener("click", function () { location.href = "09-log-grid.html"; });
    if (backBtn) {
      backBtn.setAttribute("href", "07-home.html");
      backBtn.addEventListener("click", function (e) {
        e.preventDefault();
        location.href = "07-home.html";
      });
    }

    var history = [];
    var extracted = ["pain"];

    function extractSymptoms(text) {
      var t = (text || "").toLowerCase();
      var out = [];
      if (t.indexOf("blood") >= 0) out.push("blood");
      if (t.indexOf("pain") >= 0 || t.indexOf("cramp") >= 0) out.push("pain");
      if (t.indexOf("bloat") >= 0) out.push("bloating");
      if (t.indexOf("fatigue") >= 0 || t.indexOf("tired") >= 0) out.push("fatigue");
      if (!out.length) out.push("other");
      return out;
    }

    async function sendMessage() {
      if (!input) return;
      var text = input.value.trim();
      if (!text) return;
      appendChatMessage(chatArea, "user", text);
      history.push({ role: "user", content: text });
      extracted = extractSymptoms(text);
      input.value = "";

      try {
        var demographic = [user.ethnicity, user.gender, "age " + user.age].filter(Boolean).join(", ");
        var res = await post("/api/chat", {
          question: text,
          history: history,
          demographic: demographic
        });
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
          await post("/api/symptoms", {
            user_id: user.user_id,
            symptoms: extracted,
            severity: 2,
            notes: "Logged from chat mode",
            age: Number(user.age),
            ethnicity: user.ethnicity,
            gender: user.gender
          });
          location.href = "07-home.html";
        } catch (_err) {
          alert("Could not save chat log right now.");
        }
      });
    }

    if (confirmNo) {
      confirmNo.addEventListener("click", function () {
        extracted = ["other"];
      });
    }
  }

  async function hydrateTrendsPersonal() {
    if (!/11-trends-personal\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var insight = document.querySelector(".insight-text");
    var insightSub = document.querySelector(".insight-sub");
    var rows = document.querySelectorAll(".freq-row");
    var toggle = document.querySelectorAll(".tab-toggle .ttab");
    if (toggle[1]) toggle[1].addEventListener("click", function () { location.href = "12-trends-global.html"; });

    try {
      var results = await Promise.all([
        get("/api/trends/" + encodeURIComponent(user.user_id)),
        get("/api/history/" + encodeURIComponent(user.user_id))
      ]);

      var trend = results[0] || {};
      var history = results[1] || [];

      if (insight && trend.narration) insight.textContent = trend.narration;
      if (insightSub && trend.highlights && trend.highlights.length) insightSub.textContent = trend.highlights[0];

      var counts = {};
      history.forEach(function (h) {
        (h.symptoms || []).forEach(function (s) {
          counts[s] = (counts[s] || 0) + 1;
        });
      });

      var top = Object.keys(counts)
        .sort(function (a, b) { return counts[b] - counts[a]; })
        .slice(0, 4);

      rows.forEach(function (row, idx) {
        var name = top[idx];
        if (!name) return;
        var count = counts[name];
        var max = counts[top[0]] || 1;
        var pct = Math.round((count / max) * 100);

        var nameNode = row.querySelector(".freq-name");
        var countNode = row.querySelector(".freq-count");
        var barNode = row.querySelector(".freq-bar");
        if (nameNode) nameNode.textContent = name.replace(/_/g, " ");
        if (countNode) countNode.textContent = count + " days";
        if (barNode) barNode.style.width = pct + "%";
      });
    } catch (err) {
      console.warn("Trends hydrate failed", err);
    }
  }

  async function hydrateTrendsCommunity() {
    if (!/12-trends-global\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;
    var statBig = document.querySelectorAll(".stat-big");
    var toggle = document.querySelectorAll(".tab-toggle .ttab");
    if (toggle[0]) toggle[0].addEventListener("click", function () { location.href = "11-trends-personal.html"; });

    try {
      var impact = await get("/api/community-impact");
      var patterns = await post("/api/patterns", {
        symptoms: ["bloating", "pain"],
        ethnicity: user.ethnicity,
        gender: user.gender
      });

      if (statBig[0] && impact.total_contributors != null) statBig[0].textContent = String(impact.total_contributors);
      if (statBig[1] && patterns.percentage != null) statBig[1].textContent = String(patterns.percentage) + "%";
    } catch (err) {
      console.warn("Community hydrate failed", err);
    }
  }

  async function hydrateReport() {
    if (!/13-report\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var reportBodies = document.querySelectorAll(".report-section-body");
    var gusNote = document.querySelector(".gus-note-text");
    var gpLink = document.querySelector(".gp-prompt a");
    if (gpLink) gpLink.setAttribute("href", "08-account.html");

    async function refresh(weeks) {
      try {
        var result = await get("/api/summary/" + encodeURIComponent(user.user_id) + "?weeks=" + weeks);
        if (reportBodies[2] && result.narrative) reportBodies[2].innerHTML = "<p>" + result.narrative + "</p>";
        if (reportBodies[3] && result.questions && result.questions.length) {
          reportBodies[3].innerHTML = result.questions.map(function (q) { return "<p>- " + q + "</p>"; }).join("");
        }
        if (gusNote) gusNote.textContent = "Your report covers " + (result.period_weeks || weeks) + " weeks and is ready to share.";
      } catch (err) {
        console.warn("Summary load failed", err);
      }
    }

    var chips = document.querySelectorAll(".period-chip");
    var weekMap = [1, 2, 4, 8];
    chips.forEach(function (chip, idx) {
      chip.addEventListener("click", function () {
        chips.forEach(function (c) { c.classList.remove("active"); });
        chip.classList.add("active");
        refresh(weekMap[idx] || 2);
      });
    });

    refresh(2);
  }

  async function hydrateAccount() {
    if (!/08-account\.html$/.test(location.pathname)) return;
    var user = requireUser();
    if (!user) return;

    var profileName = document.querySelector(".profile-name");
    var profileEmail = document.querySelector(".profile-email");
    var profileBadge = document.querySelector(".profile-badge");
    var stats = document.querySelectorAll(".stat-num");

    if (profileName) profileName.textContent = user.name;
    if (profileEmail) profileEmail.textContent = user.email;

    try {
      var result = await Promise.all([
        get("/api/stats/" + encodeURIComponent(user.user_id)),
        get("/api/profile/" + encodeURIComponent(user.user_id)).catch(function () { return null; })
      ]);

      var stat = result[0] || {};
      var profile = result[1];
      if (profile) setUser(profile);

      if (profileBadge && stat.total_logs != null) profileBadge.textContent = stat.total_logs + " days with GutCheck";
      if (stats[0] && stat.total_logs != null) stats[0].textContent = String(stat.total_logs);
      if (stats[1] && stat.streak != null) stats[1].textContent = stat.streak + "/7";
    } catch (err) {
      console.warn("Account hydrate failed", err);
    }
  }

  // --- Global app wiring ---
  function initTabs() {
    var tabs = document.querySelectorAll(".tab-bar .tab");
    if (!tabs.length) return;
    var urls = ["07-home.html", "09-log-grid.html", "10-log-chat.html", "11-trends-personal.html", "13-report.html", "08-account.html"];
    tabs.forEach(function (tab, i) {
      tab.style.cursor = "pointer";
      tab.addEventListener("click", function () {
        location.href = urls[i];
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
        focus_areas: user.focus_areas || []
      });
    } catch (err) {
      console.warn("Profile bootstrap failed", err);
    }
  }

  async function init() {
    injectScrollFix();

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

    hydrateHome();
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
