// Điều phối: chờ giờ mở -> đi qua từng lớp -> tự bấm nút, hoặc chờ BẠN bấm nếu tắt chế độ tự động -> đọc kết quả.
(() => {
  const { $ } = Panel;
  const WARN_BEFORE = 120_000;   // báo trước giờ mở 2 phút
  const SEARCH_GAP = 500;        // hai lần tìm kiếm cách nhau ít nhất 0,5 giây
  const PREPARE_BEFORE = 20_000; // trước giờ mở 20 giây thì tìm sẵn lớp đầu tiên
  const RETRY_GAP = 1500;        // hai lần thử đăng ký cách nhau ít nhất 1,5 giây
  const KEEP_TRYING = 5 * 60_000; // lớp chưa mở / chưa thấy: thử lại tối đa 5 phút sau giờ mở
  const MISSING_ROUNDS = 3;      // không tìm thấy lớp thì chỉ thử lại vài lượt, có thể do nhập sai mã
  const UNKNOWN_ERRORS = 3;      // lỗi không rõ nguyên nhân: thử 3 lần rồi mới chuyển lớp
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let cfg = { openTime: "", term: "", coursesText: "", auto: false, maxTries: 30 };
  let run = { phase: "idle", results: {}, warned: false, round: 0 };  // phase: idle | waiting | running | dry | done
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
    $("reload").hidden = phase !== "waiting";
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

  const backoff = (n) => Math.min(10_000, 2000 * 2 ** n);   // 2, 4, 8, rồi 10 giây

  async function waitForOpen(my) {
    const openAt = Logic.parseOpenTime(cfg.openTime);
    if (now() < openAt) await syncClock(my);
    const { courses } = Logic.parseCourses(cfg.coursesText);
    let prepared = false;
    while (now() < openAt) {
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
      if (left <= PREPARE_BEFORE && !prepared) {
        prepared = true;
        if (await ensureTerm(my)) await search(my, courses[0].sections[0]);
        else log(`Chưa chọn được học kỳ "${cfg.term}".`);
        continue;
      }
      await pause(my, Math.min(250, Math.max(20, left)));
    }
    log("Tới giờ mở cổng.");
    run.openedAt = Date.now();
    setPhase("running");
    Panel.beep(3);               // không tải lại trang: trang tự mở khóa nút khi tới giờ
  }

  // Trang luôn mở ở học kỳ hiện tại, nên phải chọn lại học kỳ cần đăng ký sau mỗi lần mở trang
  async function ensureTerm(my) {
    for (let i = 0; i < 3 && !Page.termSelected(cfg.term); i++) {
      Page.openTermMenu();
      await pause(my, 400);
      if (!Page.pickTerm(cfg.term)) continue;
      for (let w = 0; w < 3000 && !Page.termSelected(cfg.term); w += 200) await pause(my, 200);
      if (Page.termSelected(cfg.term)) log(`Đã chọn học kỳ ${cfg.term}.`);
    }
    return Page.termSelected(cfg.term);
  }

  async function waitForList(my) {
    const start = Date.now();
    let told = "", triedTerm = false;
    for (;;) {
      const termOk = Page.termSelected(cfg.term);
      const hasRows = Page.rows().length > 0;
      if (termOk && hasRows && !Page.openList().loading) return;
      if (!termOk && hasRows && !triedTerm) { triedTerm = true; await ensureTerm(my); continue; }
      const text = termOk || !hasRows ? "Đang chờ danh sách lớp hiện ra..." : `Hãy chọn học kỳ "${cfg.term}" trên trang.`;
      const slow = (!termOk && hasRows) || Date.now() - start > 15_000;
      Panel.status(slow && (termOk || !hasRows) ? "Chưa thấy danh sách lớp, có thể server đang chậm. Tôi vẫn chờ, bạn chỉ nên tải lại trang nếu trang trắng hẳn." : text, slow ? "warn" : "");
      if (slow && told !== text) { told = text; log(text); Panel.beep(2); }
      await pause(my, 300);
    }
  }

  // Gõ mã lớp vào ô tìm kiếm và chờ dòng của lớp đó hiện ra
  // fresh: lấy dữ liệu mới bằng nút Reload Data của trang (không có nút đó thì tìm lại từ đầu)
  async function search(my, section, fresh = false) {
    const found = () => !!Page.sectionInfo(section).row;
    if (found() && !fresh) return;
    await pause(my, Math.max(0, lastSearch + SEARCH_GAP - Date.now()));
    if (found() && !fresh) return;
    if (fresh) {
      await pause(my, Math.max(0, lastSearch + RETRY_GAP - Date.now()));
      lastSearch = Date.now();
      if (Page.reloadData()) {
        await pause(my, 300);
        for (let w = 0; w < 10_000 && (Page.openList().loading || Page.openList().empty); w += 150) await pause(my, 150);
        if (found()) return;
      } else Page.typeSearch("");
      await pause(my, RETRY_GAP);
    }
    const before = Page.openList().text;
    lastSearch = Date.now();
    if (!Page.typeSearch(section)) { log("Không thấy ô tìm kiếm trên trang."); return; }
    const start = Date.now();
    let last = before, since = start;
    while (Date.now() - start < 20_000) {
      await pause(my, 150);
      if (found()) return;
      const list = Page.openList();
      if (list.loading || list.text !== last) { last = list.text; since = Date.now(); continue; }
      const stable = Date.now() - since;
      // Bảng đã đổi và đứng yên mà không có lớp này: coi như không có.
      // Bảng trống thì chờ lâu hơn, vì có thể dữ liệu chưa về.
      if (list.text !== before && stable >= (list.empty ? 2500 : 1000)) return;
      if (list.text === before && stable >= 6000) return;
    }
  }

  // Chờ trạng thái rõ ràng, vì bảng có thể đang tải
  async function settledStatus(my, section) {
    let info;
    for (let waited = 0; waited <= 3000; waited += 250) {
      info = Page.sectionInfo(section);
      if (!["missing", "unknown", "disabled"].includes(info.status)) break;
      if (info.status === "missing" && waited >= 500) break;
      await pause(my, 250);
    }
    return info.status;
  }

  // Đăng ký một lớp: tự bấm nếu bật chế độ tự động, không thì làm nổi nút chờ bạn bấm.
  // Trả về {ok, reason}.
  async function registerSection(my, section) {
    const label = `Lớp ${section}`;
    let auto = cfg.auto;
    let tries = 0, pressedAt = 0, confirmedDialog = null, wrongSince = 0;
    log(auto ? `${label}: bắt đầu tự đăng ký.` : `${label}: mời bạn bấm Đăng ký.`);
    if (!auto) Panel.beep(1);
    skipped = false; message = null; confirmedAt = 0;
    let errors = 0;
    let scrolled = false, wrongDialog = false, missingSince = 0, holdUntil = 0, okSince = 0;
    try {
      for (;;) {
        const { row, status } = Page.sectionInfo(section);
        const dialog = Page.confirmDialog();
        $("skip").hidden = !!dialog;
        if (status === "registered") return { ok: true, reason: "Đăng ký thành công" };
        if (skipped) return { ok: false, reason: "bạn bỏ qua" };
        if (message) {
          const { kind, text } = message;
          message = null;
          log(`Trang báo: ${text}`);
          if (kind === "success") okSince = Date.now();
          else if (kind === "retry" || (auto && kind === "error" && ++errors < UNKNOWN_ERRORS)) { holdUntil = Date.now() + RETRY_GAP; confirmedAt = 0; }
          else return { ok: false, reason: text };
        }
        if (okSince && Date.now() - okSince > 5000) return { ok: true, reason: "Trang báo thành công, hãy kiểm tra lại danh sách" };
        if (!dialog && (status === "full" || status === "conflict")) return { ok: false, reason: Logic.STATUS_TEXT[status] };

        if (auto && dialog && (status === "full" || status === "conflict")) { Page.dismissDialog(section); await pause(my, 300); continue; }

        if (dialog) {
          const match = Page.dialogMatches(dialog.dialog, section);
          if (auto && match) {
            wrongSince = 0;
            Panel.highlight(null);
            Panel.status(`${label}\nTự đăng ký: đang xác nhận...`);
            const waiting = Date.now() < holdUntil || (confirmedAt && Date.now() - confirmedAt < 8000);
            // Chỉ xác nhận popup do chính lần bấm Đăng ký này mở ra
            if (!waiting && pressedAt) {
              if (confirmedDialog === dialog.dialog && ++tries > cfg.maxTries) return { ok: false, reason: `đã thử ${cfg.maxTries} lần` };
              if (Page.pressConfirm(section)) { confirmedDialog = dialog.dialog; confirmedAt = Date.now(); log(`${label}: đã tự bấm Xác nhận.`); }
            }
            await pause(my, 100);
            continue;
          }
          if (auto) {   // popup của lớp trước có thể đang mờ dần, nên chờ 1 giây mới kết luận
            wrongSince = wrongSince || Date.now();
            if (Date.now() - wrongSince < 1000) { await pause(my, 100); continue; }
            auto = false;
            log(`${label}: popup sai mã lớp, tắt tự động cho lớp này.`);
          }
          Panel.highlight(match ? dialog.button : null, "Bấm để xác nhận");
          Panel.status(match ? `${label}\nBấm nút xác nhận (Register) trong popup.` : `Popup này không phải lớp ${section}. Hãy bấm Hủy.`, "act");
          if (!match && !wrongDialog) { wrongDialog = true; log(`Popup không khớp lớp ${section}.`); Panel.beep(2); }
        } else if (okSince || (confirmedAt && Date.now() - confirmedAt < 8000)) {
          Panel.highlight(null);
          Panel.status(`${label}\nĐang chờ kết quả...`);
        } else if (Date.now() < holdUntil) {
          Panel.highlight(null);
          Panel.status(`${label}\nTrang đang quá tải, chờ một chút rồi bấm lại.`, "warn");
        } else {
          wrongDialog = false; wrongSince = 0;
          const button = row && status === "available" ? Page.registerButton(row) : null;
          if (button && !scrolled) { scrolled = true; button.scrollIntoView({ block: "center", inline: "center" }); }
          if (auto && button) {
            missingSince = 0;
            Panel.highlight(button, `Tự đăng ký: ${section}`);
            Panel.status(`${label}\nTự đăng ký, lần ${Math.max(tries, 1)}/${cfg.maxTries}.`);
            // Đã bấm thì chờ popup tối đa 5 giây trước khi bấm lại
            if (Date.now() - pressedAt >= (confirmedAt || holdUntil >= pressedAt ? RETRY_GAP : 5000)) {
              if (++tries > cfg.maxTries) return { ok: false, reason: `đã thử ${cfg.maxTries} lần` };
              confirmedAt = 0;
              if (Page.pressRegister(section)) { pressedAt = Date.now(); log(`${label}: đã tự bấm Đăng ký (lần ${tries}).`); }
            }
            await pause(my, 100);
            continue;
          }
          Panel.highlight(button, `Bấm Đăng ký: ${section}`);
          Panel.status(button ? `${label}\nBấm "Đăng ký" ở nút được khoanh đỏ.` : `${label}\nĐang đọc lại trạng thái lớp...`, button ? "act" : "");
          if (button) missingSince = 0;
          else if (!missingSince) missingSince = Date.now();
          else if (Date.now() - missingSince > 6000) {
            if (row) return { ok: false, reason: Logic.STATUS_TEXT[status], soft: status };
            missingSince = 0; scrolled = false;
            await search(my, section);   // bạn đã đổi ô tìm kiếm hoặc sang trang khác
          }
        }
        await pause(my, 200);
      }
    } finally {
      if (cfg.auto && my === token) Page.dismissDialog(section);
      Panel.highlight(null);
      $("skip").hidden = true;
    }
  }

  // soft: lý do có thể tự hết (nút còn khóa, chưa thấy lớp), nên sẽ thử lại ở lượt sau
  async function processCourse(my, course, dry, fresh) {
    let soft = null;
    const registered = () => course.sections.find((s) => Page.sectionInfo(s).status === "registered");
    if (registered()) return { ok: true, section: registered(), reason: "Đã đăng ký từ trước" };
    const reasons = [];
    for (const section of course.sections) {
      // Kết quả của lần thử trước có thể về muộn: đã có lớp thì không đăng ký thêm lớp nữa
      if (registered()) return { ok: true, section: registered(), reason: "Đã đăng ký" };
      Panel.status(`Lớp ${section}\nĐang tìm...`);
      await search(my, section, fresh);
      let status = await settledStatus(my, section);
      if (status === "missing" && !dry) {
        log(`Lớp ${section}: chưa thấy, tìm lại lần nữa.`);
        await search(my, section, true);
        status = await settledStatus(my, section);
      }
      log(`Lớp ${section}: ${Logic.STATUS_TEXT[status]}.`);
      if (status === "registered") return { ok: true, section, reason: "Đã đăng ký" };
      if (["disabled", "unknown"].includes(status)) log(`Chi tiết nút của ${section}: ${Page.describe(section)}`);
      const why = Page.lockReason(section);
      if (why) log(`Trang ghi lý do khóa: ${why}`);
      const permanent = /credit|tín chỉ|prerequisite|tiên quyết|học trước/i.test(why);   // chờ thêm cũng không mở
      if (["disabled", "unknown"].includes(status)) soft = permanent ? soft : "locked";
      else if (status === "missing") soft = soft || "missing";
      if (status !== "available") { reasons.push(`${section}: ${Logic.STATUS_TEXT[status]}${why ? ` (${why})` : ""}`); continue; }
      if (dry) {
        const button = Page.registerButton(Page.sectionInfo(section).row);
        button.scrollIntoView({ block: "center", inline: "center" });
        Panel.highlight(button, `Chạy thử: sẽ chọn ${section}`);
        Panel.status(`Lớp ${section}\nChạy thử: sẽ chọn lớp này, không bấm gì.`);
        await pause(my, 1500);
        Panel.highlight(null);
        return { ok: true, section, reason: ["Chạy thử: sẽ chọn lớp này", ...reasons].join("; ") };
      }
      const r = await registerSection(my, section);
      if (r.ok) return { ok: true, section, reason: r.reason };
      log(`Lớp ${section}: không được (${r.reason}).`);
      if (r.soft) soft = "locked";
      reasons.push(`${section}: ${r.reason}`);
    }
    return { ok: false, reason: reasons.join("; "), soft };
  }

  async function execute() {
    const my = ++token;
    try {
      if (run.phase === "waiting") await waitForOpen(my);
      const dry = run.phase === "dry";
      const { courses } = Logic.parseCourses(cfg.coursesText);
      const isSoft = (r) => r && !r.ok && r.soft && (r.soft !== "missing" || run.round < MISSING_ROUNDS);
      for (;;) {
        await waitForList(my);
        for (const course of courses) {
          const old = run.results[course.code];
          if (old && (old.round === run.round || !old.soft)) continue;   // đã có kết quả, hoặc đã thử trong lượt này
          const r = await processCourse(my, course, dry, run.round > 0);
          run.results[course.code] = { ...r, round: run.round };
          Panel.results(courses, run.results);
          log(`${course.code}: ${r.ok ? "OK " + r.section : "CHƯA ĐƯỢC"} (${r.reason})`);
        }
        const left = courses.filter((c) => isSoft(run.results[c.code]));
        if (dry || !left.length || Date.now() - run.openedAt > KEEP_TRYING) break;
        const wait = backoff(run.round);
        log(`Còn ${left.length} lớp chưa mở hoặc chưa thấy, thử lại sau ${wait / 1000} giây.`);
        Panel.status(`Còn ${left.length} lớp chưa mở hoặc chưa thấy.\nTôi làm mới danh sách và thử lại sau ${wait / 1000} giây.`, "warn");
        // Lớp nào không cần thử nữa thì giữ kết quả, để lượt sau bỏ qua
        for (const c of courses) if (!left.includes(c)) run.results[c.code].soft = null;
        run.round++;
        await pause(my, wait);
        while (Page.confirmDialog()) await pause(my, 300);   // bạn đang tự bấm
      }
      const ok = courses.filter((c) => run.results[c.code].ok).length;
      const text = dry ? `Chạy thử xong: ${ok}/${courses.length} lớp chọn được.`
        : `Xong: ${ok}/${courses.length} lớp. Hãy kiểm tra lại danh sách lớp đã đăng ký ở cuối trang.`;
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
    run = { phase, offset, dry: phase === "dry", results: {}, warned: false, reloaded: false, round: 0, openedAt: 0 };
    Panel.results([], {});
    log(phase === "dry" ? "Bắt đầu chạy thử." : `Bắt đầu chờ giờ mở ${cfg.openTime.replace("T", " ")}${cfg.auto ? ", tự động đăng ký" : ""}.`);
    setPhase(phase);
    navigator.wakeLock?.request("screen").catch(() => {});
    execute();
  }

  function readForm() {
    cfg = { openTime: $("openTime").value, term: $("term").value.trim(), coursesText: $("courses").value,
      auto: $("auto").checked, maxTries: Math.min(100, Math.max(1, parseInt($("maxTries").value, 10) || 30)) };
    save();
  }

  function wire() {
    $("openTime").value = cfg.openTime; $("term").value = cfg.term;
    $("courses").value = cfg.coursesText;
    $("auto").checked = cfg.auto; $("maxTries").value = cfg.maxTries;
    for (const id of ["openTime", "term", "courses", "auto", "maxTries"]) $(id).addEventListener("change", readForm);
    $("start").onclick = () => start("waiting");
    $("dry").onclick = () => start("dry");
    $("beep").onclick = () => setTimeout(() => Panel.beep(3), 100);
    $("sound").onclick = Panel.unlockAudio;
    $("skip").onclick = () => { skipped = true; };
    $("reload").onclick = async () => { await save(); location.reload(); };
    $("stop").onclick = () => { token++; log("Bạn đã bấm Dừng."); setPhase("idle"); Panel.status("Đã dừng."); };
    $("retry").onclick = () => {
      for (const [code, r] of Object.entries(run.results)) if (!r.ok) delete run.results[code];
      log("Thử lại các lớp chưa được.");
      run.round = 0; run.openedAt = Date.now();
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
      if (e.isTrusted && b && Page.confirmDialog()?.button === b) { confirmedAt = Date.now(); log("Bạn đã bấm Xác nhận."); }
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
