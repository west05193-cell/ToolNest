(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const passwordOutput = $("password-output");
  const lengthInput = $("password-length");
  const lengthValue = $("length-value");
  const feedback = $("password-feedback");
  const strengthLabel = $("strength-label");
  const strengthFill = $("strength-fill");
  const HISTORY_KEY = "toolnest-activity-v1";
  let history = loadHistory();
  let textSaveTimer;

  const groups = {
    uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    lowercase: "abcdefghijklmnopqrstuvwxyz",
    numbers: "0123456789",
    symbols: "!@#$%^&*()-_=+[]{};:,.?/|~"
  };
  const ambiguous = new Set(["i", "l", "1", "I", "o", "O", "0"]);

  function loadHistory() {
    try { const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}"); return { passwords: Array.isArray(saved.passwords) ? saved.passwords : [], texts: Array.isArray(saved.texts) ? saved.texts : [] }; }
    catch (_) { return { passwords: [], texts: [] }; }
  }
  function saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }
    catch (_) { feedback.textContent = "Browser storage is full or unavailable; this session's tools still work."; }
  }
  function addHistory(type, entry) {
    history[type].unshift(entry);
    history[type] = history[type].slice(0, 50);
    saveHistory();
    renderHistory();
  }
  function renderChart(id, values, colorLabel) {
    const node = $(id);
    if (!values.length) { node.innerHTML = '<p class="empty-history">No activity recorded yet.</p>'; return; }
    const max = Math.max(1, ...values);
    node.innerHTML = values.slice(0, 12).reverse().map((v) => '<div class="chart-bar-wrap"><span class="chart-value">' + v + '</span><div class="chart-bar" style="height:' + Math.max(4, v / max * 75) + '%" title="' + colorLabel + ': ' + v + '"></div></div>').join("");
  }
  function renderList(id, entries, type) {
    const node = $(id);
    if (!entries.length) { node.innerHTML = ""; return; }
    node.innerHTML = entries.slice(0, 8).map((entry) => {
      const date = new Date(entry.at);
      const stamp = Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
      const detail = type === "password" ? entry.length + " characters · " + entry.strength : entry.words + " words · " + entry.characters + " characters";
      return '<div class="history-item"><span>' + detail + '</span><time>' + stamp + '</time></div>';
    }).join("");
  }
  function renderHistory() {
    $("password-total").textContent = history.passwords.length;
    $("text-total").textContent = history.texts.length;
    renderChart("password-chart", history.passwords.map(x => x.length), "Length");
    renderChart("text-chart", history.texts.map(x => x.words), "Words");
    renderList("password-history", history.passwords, "password");
    renderList("text-history", history.texts, "text");
  }

  function secureIndex(max) {
    if (!Number.isSafeInteger(max) || max < 1) throw new Error("Invalid random range.");
    const range = 0x100000000;
    const limit = Math.floor(range / max) * max;
    const buffer = new Uint32Array(1);
    let value;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = secureIndex(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function updateStrength(length, poolSize) {
    const entropy = length * Math.log2(Math.max(poolSize, 1));
    let label = "Weak", width = "25%";
    if (entropy >= 100) { label = "Very strong"; width = "100%"; }
    else if (entropy >= 70) { label = "Strong"; width = "75%"; }
    else if (entropy >= 45) { label = "Fair"; width = "50%"; }
    strengthLabel.textContent = label;
    strengthFill.style.width = width;
    strengthFill.style.background = entropy >= 70 ? "#5eead4" : entropy >= 45 ? "#facc75" : "#fb7185";
  }

  function generatePassword() {
    if (!window.crypto || !crypto.getRandomValues) {
      feedback.textContent = "Secure password generation is not supported in this browser.";
      return;
    }
    const selected = Object.keys(groups).filter((key) => $(key).checked);
    if (!selected.length) {
      feedback.textContent = "Select at least one character type.";
      passwordOutput.value = "";
      strengthLabel.textContent = "Choose character types";
      strengthFill.style.width = "0";
      return;
    }
    const omitAmbiguous = $("exclude-ambiguous").checked;
    const clean = (chars) => omitAmbiguous ? [...chars].filter((c) => !ambiguous.has(c)) : [...chars];
    const pools = selected.map((key) => clean(groups[key])).filter((pool) => pool.length);
    if (!pools.length) {
      feedback.textContent = "No characters are available with these settings.";
      return;
    }
    const all = [...new Set(pools.flat())];
    const length = Number(lengthInput.value);
    const result = pools.map((pool) => pool[secureIndex(pool.length)]);
    while (result.length < length) result.push(all[secureIndex(all.length)]);
    shuffle(result);
    passwordOutput.value = result.join("");
    updateStrength(length, all.length);
    feedback.textContent = "Generated securely on this device. Your password is not uploaded.";
    addHistory("passwords", { at: new Date().toISOString(), length, strength: strengthLabel.textContent });
  }

  lengthInput.addEventListener("input", () => {
    lengthValue.value = lengthInput.value;
    lengthValue.textContent = lengthInput.value;
    generatePassword();
  });
  ["uppercase", "lowercase", "numbers", "symbols", "exclude-ambiguous"].forEach((id) => {
    $(id).addEventListener("change", generatePassword);
  });
  $("generate-password").addEventListener("click", generatePassword);

  $("copy-password").addEventListener("click", async () => {
    if (!passwordOutput.value) {
      feedback.textContent = "Generate a password first.";
      return;
    }
    try {
      await navigator.clipboard.writeText(passwordOutput.value);
      feedback.textContent = "Password copied to clipboard.";
    } catch (_) {
      passwordOutput.select();
      const copied = document.execCommand("copy");
      feedback.textContent = copied ? "Password copied to clipboard." : "Copy is unavailable. Select and copy the password manually.";
      passwordOutput.setSelectionRange(0, 0);
    }
  });

  const textInput = $("text-input");
  function countText() {
    const text = textInput.value;
    const words = text.trim() ? (text.trim().match(/\S+/gu) || []).length : 0;
    const sentences = text.trim() ? (text.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/gu) || []).filter((s) => s.trim()).length : 0;
    const paragraphs = text.trim() ? text.trim().split(/\n\s*\n+/u).filter((p) => p.trim()).length : 0;
    const minutes = words ? Math.max(1, Math.ceil(words / 200)) : 0;
    $("word-count").textContent = words.toLocaleString();
    $("char-count").textContent = [...text].length.toLocaleString();
    $("no-space-count").textContent = [...text.replace(/\s/gu, "")].length.toLocaleString();
    $("sentence-count").textContent = sentences.toLocaleString();
    $("paragraph-count").textContent = paragraphs.toLocaleString();
    $("reading-time").textContent = minutes + (minutes === 1 ? " min" : " min");
  }
  textInput.addEventListener("input", countText);
  textInput.addEventListener("input", () => {
    clearTimeout(textSaveTimer);
    textSaveTimer = setTimeout(() => {
      const value = textInput.value;
      if (!value.trim()) return;
      const words = (value.trim().match(/\\S+/gu) || []).length;
      const characters = [...value].length;
      const last = history.texts[0];
      if (last && last.words === words && last.characters === characters) return;
      addHistory("texts", { at: new Date().toISOString(), words, characters });
    }, 900);
  });
  $("clear-text").addEventListener("click", () => {
    textInput.value = "";
    countText();
    textInput.focus();
    $("text-status").textContent = "Text cleared";
  });
  textInput.addEventListener("input", () => { $("text-status").textContent = "Live counting enabled"; });
  $("clear-history").addEventListener("click", () => {
    history = { passwords: [], texts: [] };
    try { localStorage.removeItem(HISTORY_KEY); } catch (_) {}
    renderHistory();
  });
  $("year").textContent = new Date().getFullYear();
  renderHistory();
  window.addEventListener("load", () => setTimeout(() => $("app-loader").classList.add("hidden"), 350));
  generatePassword();
  countText();
})();