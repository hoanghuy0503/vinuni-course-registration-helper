// Điều phối: chờ giờ mở -> đi qua từng môn -> chờ BẠN bấm nút -> đọc kết quả.
(() => {
  const { $ } = Panel;
  const WARN_BEFORE = 120_000;   // báo trước giờ mở 2 phút
  const SEARCH_GAP = 1500;       // hai lần tìm kiếm cách nhau ít nhất 1,5 giây
  const RETRY_GAP = 1500;        // trang báo quá tải thì chờ 1,5 giây rồi mới mời bấm lại
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let cfg = { openTime: "", term: "", coursesText: "", autoReload: true };
  let run = { phase: "idle", results: {}, warned: false };  // phase: idle | waiting | running | dry | done
  let logs = [];
  let token = 0;                 // tăng lên để hủy vòng chạy cũ
  let offset = 0;
  let lastSearch = 0;
  let confirmedAt = 0;           // lúc bạn bấm "Xác nhận" gần nhất
  let message = null;            // thông báo gần nhất của trang sau khi bạn bấm
  let skipped = false;

  const save = () => chrome.storage.local.set({ cfg, run, logs });
  const now = () => Date.now() + offset;

  function log(text) {
    const t = new Date(now() + 7 * 3600_000).toISOString().replace("T", " ").slice(0, 23);
    logs.push(`${t}  ${text}`);
    logs = logs.slice(-1000);
    $("log").textContent = logs.slice(-100).join("\n");
    $("log").scrollTop = $("log").scrollHeight;
    save();
  }

  function setPhase(phase) {
    run.phase = phase;
    const busy = ["waiting", "running", "dry"].includes(phase);
    $("form").hidden = busy;
    $("stop").hidden = !busy;
    $("reload").hidden = !["waiting", "running"].includes(phase);
    $("clockbox").hidden = phase !== "waiting";
    $("skip").hidden = true;
    const courses = Logic.parseCourses(cfg.coursesText).courses;
    $("retry").hidden = !(phase === "done" && !run.dry && courses.some((c) => !run.results[c.code]?.ok));
    if (!busy) Panel.highlight(null);
    save();
  }

  class Cancelled extends Error {}
  // Mọi vòng chờ đều đi qua đây: dừng nếu đã hủy, tạm dừng khi có CAPTCHA.
  async function pause(my, ms) {
    await sleep(ms);
    if (my !== token) throw new Cancelled();
    if (!Page.captcha()) return;
    Panel.highlight(null);
    log("Gặp CAPTCHA, tạm dừng chờ bạn giải.");
    Panel.beep(5);
    while (Page.captcha()) {
      Panel.status("Gặp CAPTCHA. Hãy tự giải, xong tôi chạy tiếp.", "act");
      await sleep(500);
      if (my !== token) throw new Cancelled();
    }
    log("CAPTCHA đã xong, chạy tiếp.");
  }

  async function syncClock(my) {
    const samples = [];
    for (let i = 0; i < 4; i++) {
      try {
        const sent = Date.now();
        const res = await fetch(location.origin + location.pathname, { method: "HEAD", cache: "no-store" });
        const date = Date.parse(res.headers.get("date"));
        if (date) samples.push({ sent, received: Date.now(), date });
      } catch { /* mất mạng thoáng qua: bỏ mẫu này */ }
      await pause(my, 1270);     // lệch nhịp giây để thu hẹp sai số
    }
    const est = Logic.estimateOffset(samples);
    if (est) {
      offset = run.offset = est.offset;   // lưu lại để còn đúng sau khi tải lại trang
      $("sync").textContent = `Theo giờ server. Máy bạn lệch ${(-offset / 1000).toFixed(1)} giây (sai số ±${(est.error / 1000).toFixed(1)}).`;
    } else $("sync").textContent = "Không đo được giờ server, đang dùng giờ của máy.";
    log($("sync").textContent);
  }

  async function waitForOpen(my) {
    const openAt = Logic.parseOpenTime(cfg.openTime);
    if (now() < openAt) await syncClock(my);
    let late = false;
    while (now() < openAt) {
      late = true;
      const left = openAt - now();
      $("clock").textContent = Logic.formatLeft(left);
      if (left <= WARN_BEFORE && !run.warned) {
        run.warned = true;
        log("Sắp tới giờ mở: nhắc tải lại trang để kiểm tra đăng nhập.");
        Panel.beep(4);
      }
      if (left <= WARN_BEFORE)
        Panel.status(run.reloaded ? "Phiên đăng nhập còn hiệu lực. Chờ mở cổng, giữ tab này hiển thị."
          : "Sắp mở cổng. Bấm \"Tải lại trang\" để chắc chắn bạn vẫn còn đăng nhập.", run.reloaded ? "" : "warn");
      else Panel.status("Đang chờ giờ mở. Giữ tab này hiển thị và đừng để máy ngủ.");
      await pause(my, Math.min(250, Math.max(20, left)));
    }
    log("Tới giờ mở cổng.");
    setPhase("running");
    if (late && cfg.autoReload) {
      Panel.beep(3);
      await save();
      await sleep(400);
      location.reload();
      await sleep(60_000);       // trang đang tải lại, script mới sẽ chạy tiếp
    }
  }

  async function waitForList(my) {
    const start = Date.now();
    let told = "";
    for (;;) {
      const hasRows = Page.rows().length > 0;
      if (hasRows && Page.showsTerm(cfg.term)) return;
      const text = hasRows ? `Hãy chọn học kỳ "${cfg.term}" trên trang.` : "Đang chờ danh sách lớp hiện ra...";
      const slow = hasRows || Date.now() - start > 15_000;
      Panel.status(slow && !hasRows ? "Chưa thấy danh sách lớp. Chờ thêm, hoặc bấm \"Tải lại trang\"." : text, slow ? "warn" : "");
      if (slow && told !== text) { told = text; log(text); Panel.beep(2); }
      await pause(my, 300);
    }
  }

  async function search(my, course) {
    const allSeen = () => course.sections.every((s) => Page.sectionInfo(course.code, s).row) || Page.registeredRow(course.code);
    if (allSeen()) return;
    await pause(my, Math.max(0, lastSearch + SEARCH_GAP - Date.now()));
    // Trang đầu có thể tình cờ toàn môn này dù chưa lọc, khi đó phải chờ lâu hơn mới tin
    const enough = Page.filteredBy(course.code) ? 3000 : 750;
    lastSearch = Date.now();
    if (!Page.typeSearch(course.code)) { log("Không thấy ô tìm kiếm trên trang."); return; }
    let filteredFor = 0;
    for (let waited = 0; waited < 5000; waited += 250) {
      await pause(my, 250);
      if (allSeen()) return;
      // Bảng đã lọc theo môn mà vẫn thiếu một mã lớp: mã đó không có
      filteredFor = Page.filteredBy(course.code) ? filteredFor + 250 : 0;
      if (filteredFor >= enough) return;
      // Enter không ăn thì bấm kính lúp, đúng một lần
      if (waited === 1750 && !filteredFor) { lastSearch = Date.now(); Page.clickSearchIcon(); }
    }
  }

  // Chờ trạng thái rõ ràng, vì bảng có thể đang tải
  async function settledStatus(my, course, section) {
    let info;
    for (let waited = 0; waited <= 3000; waited += 250) {
      info = Page.sectionInfo(course.code, section);
      if (!["missing", "unknown", "disabled"].includes(info.status)) break;
      if (info.status === "missing" && Page.filteredBy(course.code) && waited >= 500) break;
      await pause(my, 250);
    }
    return info.status;
  }

  // Làm nổi nút và chờ bạn bấm. Trả về {ok, reason}.
  async function waitForUser(my, course, section) {
    const label = `${course.code} lớp ${section}`;
    log(`${label}: mời bạn bấm Đăng ký.`);
    Panel.beep(1);
    skipped = false; message = null; confirmedAt = 0;
    let scrolled = false, wrongDialog = false, missingSince = 0, holdUntil = 0, okSince = 0;
    try {
      for (;;) {
        const { row, status } = Page.sectionInfo(course.code, section);
        const dialog = Page.confirmDialog();
        $("skip").hidden = !!dialog;
        if (status === "registered") return { ok: true, reason: "Đăng ký thành công" };
        if (skipped) return { ok: false, reason: "bạn bỏ qua" };
        if (message) {
          const { kind, text } = message;
          message = null;
          log(`Trang báo: ${text}`);
          if (kind === "success") okSince = Date.now();
          else if (kind === "retry") { holdUntil = Date.now() + RETRY_GAP; confirmedAt = 0; }
          else return { ok: false, reason: text };
        }
        if (okSince && Date.now() - okSince > 5000) return { ok: true, reason: "Trang báo thành công, hãy kiểm tra lại danh sách" };
        if (!dialog && (status === "full" || status === "conflict")) return { ok: false, reason: Logic.STATUS_TEXT[status] };

        if (dialog) {
          const match = Page.dialogMatches(dialog.dialog, section);
          Panel.highlight(match ? dialog.button : null, "Bấm Xác nhận");
          Panel.status(match ? `${label}\nBấm "Xác nhận" trong popup.` : `Popup này không phải lớp ${section}. Hãy bấm Hủy.`, "act");
          if (!match && !wrongDialog) { wrongDialog = true; log(`Popup không khớp lớp ${section}.`); Panel.beep(2); }
        } else if (okSince || (confirmedAt && Date.now() - confirmedAt < 8000)) {
          Panel.highlight(null);
          Panel.status(`${label}\nĐang chờ kết quả...`);
        } else if (Date.now() < holdUntil) {
          Panel.highlight(null);
          Panel.status(`${label}\nTrang đang quá tải, chờ một chút rồi bấm lại.`, "warn");
        } else {
          wrongDialog = false;
          const button = row && status === "available" ? Page.registerButton(row) : null;
          if (button && !scrolled) { scrolled = true; button.scrollIntoView({ block: "center", inline: "center" }); }
          Panel.highlight(button, `Bấm Đăng ký: ${section}`);
          Panel.status(button ? `${label}\nBấm "Đăng ký" ở nút được khoanh đỏ.` : `${label}\nĐang đọc lại trạng thái lớp...`, button ? "act" : "");
          if (button) missingSince = 0;
          else if (!missingSince) missingSince = Date.now();
          else if (Date.now() - missingSince > 6000) {
            if (row) return { ok: false, reason: Logic.STATUS_TEXT[status] };
            missingSince = 0; scrolled = false;
            await search(my, course);   // bạn đã đổi ô tìm kiếm hoặc sang trang khác
          }
        }
        await pause(my, 200);
      }
    } finally {
      Panel.highlight(null);
      $("skip").hidden = true;
    }
  }

  async function processCourse(my, course, dry) {
    Panel.status(`${course.code}\nĐang tìm lớp...`);
    await search(my, course);
    const already = Page.registeredRow(course.code);
    if (already) {
      const mine = course.sections.find((s) => Page.sectionInfo(course.code, s).status === "registered");
      return { ok: true, section: mine || "lớp khác", reason: "Đã đăng ký từ trước" };
    }
    const reasons = [];
    for (const section of course.sections) {
      const status = await settledStatus(my, course, section);
      log(`${course.code} lớp ${section}: ${Logic.STATUS_TEXT[status]}.`);
      if (status === "registered") return { ok: true, section, reason: "Đã đăng ký" };
      if (status !== "available") { reasons.push(`${section}: ${Logic.STATUS_TEXT[status]}`); continue; }
      if (dry) {
        const button = Page.registerButton(Page.sectionInfo(course.code, section).row);
        button.scrollIntoView({ block: "center", inline: "center" });
        Panel.highlight(button, `Chạy thử: sẽ chọn ${section}`);
        Panel.status(`${course.code}\nChạy thử: sẽ mời bạn bấm lớp ${section}.`);
        await pause(my, 1500);
        Panel.highlight(null);
        return { ok: true, section, reason: ["Chạy thử: sẽ chọn lớp này", ...reasons].join("; ") };
      }
      const r = await waitForUser(my, course, section);
      if (r.ok) return { ok: true, section, reason: r.reason };
      log(`${course.code} lớp ${section}: không được (${r.reason}).`);
      reasons.push(`${section}: ${r.reason}`);
    }
    return { ok: false, reason: reasons.join("; ") };
  }

  async function execute() {
    const my = ++token;
    try {
      if (run.phase === "waiting") await waitForOpen(my);
      const dry = run.phase === "dry";
      const { courses } = Logic.parseCourses(cfg.coursesText);
      await waitForList(my);
      for (const course of courses) {
        if (run.results[course.code]) continue;   // đã xong trước khi tải lại trang
        const r = await processCourse(my, course, dry);
        run.results[course.code] = r;
        Panel.results(courses, run.results);
        log(`${course.code}: ${r.ok ? "OK " + r.section : "CHƯA ĐƯỢC"} (${r.reason})`);
      }
      const ok = courses.filter((c) => run.results[c.code].ok).length;
      const text = dry ? `Chạy thử xong: ${ok}/${courses.length} môn có lớp chọn được.`
        : `Xong: ${ok}/${courses.length} môn. Hãy kiểm tra lại danh sách lớp đã đăng ký ở cuối trang.`;
      log(text);
      setPhase("done");
      Panel.status(text, ok < courses.length ? "warn" : "");
      Panel.beep(2);
    } catch (e) {
      if (e instanceof Cancelled) return;
      log(`Lỗi của extension: ${e.message}`);
      setPhase("done");
      Panel.status(`Extension gặp lỗi: ${e.message}\nHãy đăng ký bằng tay.`, "act");
      Panel.beep(5);
    }
  }

  function start(phase) {
    readForm();
    const { errors } = Logic.parseCourses(cfg.coursesText);
    if (phase === "waiting" && Number.isNaN(Logic.parseOpenTime(cfg.openTime))) errors.push("Chưa nhập giờ mở cổng.");
    if (errors.length) { Panel.status(errors.join("\n"), "warn"); return; }
    run = { phase, offset, dry: phase === "dry", results: {}, warned: false, reloaded: false };
    Panel.results([], {});
    log(phase === "dry" ? "Bắt đầu chạy thử." : `Bắt đầu chờ giờ mở ${cfg.openTime.replace("T", " ")}.`);
    setPhase(phase);
    navigator.wakeLock?.request("screen").catch(() => {});
    execute();
  }

  function readForm() {
    cfg = { openTime: $("openTime").value, term: $("term").value.trim(), coursesText: $("courses").value, autoReload: $("autoReload").checked };
    save();
  }

  function wire() {
    $("openTime").value = cfg.openTime; $("term").value = cfg.term;
    $("courses").value = cfg.coursesText; $("autoReload").checked = cfg.autoReload;
    for (const id of ["openTime", "term", "courses", "autoReload"]) $(id).addEventListener("change", readForm);
    $("start").onclick = () => start("waiting");
    $("dry").onclick = () => start("dry");
    $("beep").onclick = () => setTimeout(() => Panel.beep(3), 100);
    $("sound").onclick = Panel.unlockAudio;
    $("skip").onclick = () => { skipped = true; };
    $("reload").onclick = async () => { await save(); location.reload(); };
    $("stop").onclick = () => { token++; log("Bạn đã bấm Dừng."); setPhase("idle"); Panel.status("Đã dừng."); };
    $("retry").onclick = () => {
      for (const [code, r] of Object.entries(run.results)) if (!r.ok) delete run.results[code];
      log("Thử lại các môn chưa được.");
      setPhase("running"); execute();
    };
    $("clearLog").onclick = () => { logs = []; $("log").textContent = ""; save(); };
    $("saveLog").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([logs.join("\n") + "\n"], { type: "text/plain" }));
      a.download = "log.txt"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }

  async function init() {
    const s = await chrome.storage.local.get(["cfg", "run", "logs"]);
    cfg = { ...cfg, ...s.cfg }; run = { ...run, ...s.run }; logs = s.logs || [];
    offset = run.offset || 0;
    wire();
    $("log").textContent = logs.slice(-100).join("\n");
    const { courses } = Logic.parseCourses(cfg.coursesText);
    Panel.results(courses, run.results);
    setPhase(run.phase);
    Panel.status(run.phase === "done" ? "Lần chạy trước đã xong, kết quả ở dưới." : "Nhập thông tin rồi bấm Chạy thử để kiểm tra trước.");

    // Nhận biết lúc BẠN bấm Xác nhận, để chỉ đọc thông báo liên quan
    window.addEventListener("click", (e) => {
      const b = e.target instanceof Element && e.target.closest("button");
      if (e.isTrusted && b && Logic.CONFIRM.includes(Logic.norm(b.textContent))) { confirmedAt = Date.now(); log("Bạn đã bấm Xác nhận."); }
    }, true);
    Page.watchMessages((text) => {
      if (!confirmedAt || Date.now() - confirmedAt > 30_000) return;
      const kind = Logic.classifyMessage(text);
      if (kind) message = { kind, text };
    });
    setInterval(Panel.placeRing, 200);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && ["waiting", "running"].includes(run.phase)) navigator.wakeLock?.request("screen").catch(() => {});
    });

    // Trang là SPA: hiện/ẩn bảng theo đường dẫn
    let started = false;
    const route = () => {
      Panel.mount(Page.isRegistrationPage());
      if (started || !Page.isRegistrationPage()) return;
      started = true;
      if (["waiting", "running", "dry"].includes(run.phase)) {
        // Hết phiên thì trang sẽ tự chuyển sang trang đăng nhập trong vài giây đầu
        if (run.phase === "waiting" && run.warned)
          setTimeout(() => { if (Page.isRegistrationPage()) { run.reloaded = true; log("Đã tải lại trang, vẫn còn đăng nhập."); } }, 5000);
        execute();
      }
    };
    route();
    setInterval(route, 500);
  }

  init();
})();
