// Bảng điều khiển nổi, khung làm nổi nút, và âm thanh.
const Panel = (() => {
  const host = document.createElement("div");
  host.id = "vinuni-dkmh";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, sans-serif; }
    .panel { position: fixed; left: 16px; bottom: 16px; width: 340px; max-height: 80vh; overflow: auto; z-index: 2147483647;
      background: #fff; color: #1b2430; border: 1px solid #c3cedb; border-radius: 8px; box-shadow: 0 6px 24px #0003; font-size: 13px; line-height: 1.45; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #1f4e89; color: #fff; font-weight: 600; position: sticky; top: 0; }
    header button { background: none; border: 0; color: #fff; padding: 2px 8px; font-size: 16px; }
    .body { padding: 12px; display: grid; gap: 10px; }
    .min .body { display: none; }
    label { display: grid; gap: 3px; font-weight: 600; }
    label.check { display: flex; align-items: center; gap: 6px; font-weight: 400; }
    input:not([type=checkbox]), textarea { width: 100%; padding: 6px 8px; border: 1px solid #9fb0c3; border-radius: 5px; font-size: 13px; background: #fff; color: #1b2430; }
    textarea { height: 84px; font-family: ui-monospace, monospace; resize: vertical; }
    .row { display: flex; flex-wrap: wrap; gap: 6px; }
    button { cursor: pointer; padding: 6px 10px; border-radius: 5px; border: 1px solid #1f4e89; background: #fff; color: #1f4e89; font-size: 13px; }
    button.main { background: #1f4e89; color: #fff; }
    button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid #e08a00; outline-offset: 1px; }
    .status { padding: 8px 10px; border-radius: 5px; background: #eaf2fb; font-weight: 600; white-space: pre-line; }
    .status.warn { background: #fff0cc; } .status.act { background: #d22630; color: #fff; }
    .clock { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .muted { color: #56657a; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; } td { padding: 4px 6px 4px 0; border-top: 1px solid #e2e8ef; vertical-align: top; }
    .ok { color: #1a7a35; font-weight: 600; } .bad { color: #b3202a; font-weight: 600; }
    pre { margin: 0; max-height: 120px; overflow: auto; font: 11px/1.5 ui-monospace, monospace; white-space: pre-wrap; background: #f5f7fa; padding: 6px; border-radius: 5px; }
    [hidden] { display: none !important; }
    .ring { position: fixed; z-index: 2147483646; pointer-events: none; border: 4px solid #d22630; border-radius: 8px; box-shadow: 0 0 0 5px #d2263044; }
    .ring span { position: absolute; right: -4px; bottom: calc(100% + 6px); white-space: nowrap; background: #d22630; color: #fff; padding: 3px 8px; border-radius: 5px; font-size: 13px; font-weight: 600; }
  </style>
  <div class="ring" hidden><span></span></div>
  <div class="panel">
    <header><span>Hỗ trợ đăng ký tín chỉ</span><button id="min" aria-label="Thu gọn hoặc mở rộng">–</button></header>
    <div class="body">
      <div id="status" class="status" role="status"></div>
      <div id="clockbox" hidden><div class="clock" id="clock"></div><div class="muted" id="sync"></div></div>
      <button id="sound" class="main" hidden>Bấm để bật âm thanh</button>
      <div class="row">
        <button id="skip" hidden>Bỏ qua lớp này</button>
        <button id="reload" hidden>Tải lại trang</button>
        <button id="stop" hidden>Dừng</button>
      </div>
      <div id="form" class="body" style="padding:0">
        <label>Giờ mở cổng (giờ Việt Nam)<input id="openTime" type="datetime-local" step="1"></label>
        <label>Học kỳ, đúng như trên trang<input id="term" placeholder="Ví dụ: Spring 2027"></label>
        <label>Mã lớp muốn đăng ký, mỗi dòng một lớp<textarea id="courses" spellcheck="false" placeholder="CECS1031-SPR27-01"></textarea></label>
        <label class="check"><input id="auto" type="checkbox"> Tự động đăng ký (tự bấm Đăng ký và Xác nhận)</label>
        <label>Số lần thử tối đa mỗi lớp<input id="maxTries" type="number" min="1" max="100"></label>
        <label class="check"><input id="autoReload" type="checkbox"> Tự tải lại trang một lần khi mở cổng</label>
        <div class="row"><button id="start" class="main">Bắt đầu chờ giờ mở</button><button id="dry">Chạy thử</button><button id="beep">Thử âm thanh</button></div>
      </div>
      <table id="results" hidden></table>
      <button id="retry" hidden>Thử lại các lớp chưa được</button>
      <details><summary>Nhật ký</summary><pre id="log"></pre><div class="row" style="margin-top:6px"><button id="saveLog">Tải log.txt</button><button id="clearLog">Xóa nhật ký</button></div></details>
    </div>
  </div>`;
  const $ = (id) => root.getElementById(id);
  const ring = root.querySelector(".ring");
  const panel = root.querySelector(".panel");
  $("min").onclick = () => { $("min").textContent = panel.classList.toggle("min") ? "+" : "–"; };

  let target = null;
  function placeRing() {
    const ok = target && target.isConnected && Page.visible(target);
    ring.hidden = !ok;
    if (!ok) return;
    const r = target.getBoundingClientRect();
    Object.assign(ring.style, { left: r.left - 8 + "px", top: r.top - 8 + "px", width: r.width + 16 + "px", height: r.height + 16 + "px" });
  }
  function highlight(el, label = "") {
    target = el;
    ring.firstElementChild.textContent = label;
    placeRing();
  }
  window.addEventListener("scroll", placeRing, true);
  window.addEventListener("resize", placeRing);

  // Chrome chỉ cho phát âm thanh sau khi người dùng đã bấm vào trang ít nhất một lần
  let audio = null;
  function unlockAudio() {
    audio = audio || new AudioContext();
    audio.resume().then(() => { $("sound").hidden = audio.state === "running"; });
  }
  window.addEventListener("pointerdown", unlockAudio, true);
  function beep(times = 3) {
    if (!audio || audio.state !== "running") { $("sound").hidden = false; return; }
    for (let i = 0; i < times; i++) {
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + i * 0.3;
      osc.frequency.value = 880; gain.gain.value = 0.3;
      osc.connect(gain).connect(audio.destination);
      osc.start(t); osc.stop(t + 0.18);
    }
  }

  function status(text, kind = "") { 
    if ($("status").textContent !== text) $("status").textContent = text;
    $("status").className = "status " + kind;
  }

  function results(courses, res) {
    const table = $("results");
    table.replaceChildren(...courses.filter((c) => res[c.code]).map((c) => {
      const r = res[c.code], tr = document.createElement("tr");
      [[c.code, ""], [r.ok ? r.section : "Chưa được", r.ok ? "ok" : "bad"], [r.reason, "muted"]].forEach(([text, cls]) => {
        const td = document.createElement("td"); td.textContent = text; td.className = cls; tr.append(td);
      });
      return tr;
    }));
    table.hidden = !table.childElementCount;
  }

  function mount(show) {
    if (show && !host.isConnected) document.documentElement.append(host);
    if (!show && host.isConnected) host.remove();
  }

  return { $, highlight, placeRing, beep, unlockAudio, status, results, mount };
})();
