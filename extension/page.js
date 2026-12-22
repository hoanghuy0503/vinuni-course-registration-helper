// Đọc và thao tác trên trang đăng ký. Nút Đăng ký / Xác nhận chỉ được bấm trong
// pressRegister và pressConfirm, và chỉ khi đúng mã lớp. Không có chỗ nào hủy môn đã đăng ký.
const Page = (() => {
  const { norm, REGISTER, CONFIRM, CANCEL, statusFromLabel } = Logic;
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const isRegistrationPage = () => /\/dang-ky-tin-chi\/?$/.test(location.pathname);
  const cellsOf = (row) => [...row.querySelectorAll(":scope > td, :scope > [role=cell], :scope > [role=gridcell]")];
  const rows = () => [...document.querySelectorAll("tr, [role=row]")].filter((r) => visible(r) && cellsOf(r).length > 1);

  // Dòng có ô đúng bằng mã lớp. Bỏ ô đầu tiên vì đó là số thứ tự.
  const rowsOf = (section) =>
    rows().filter((row) => cellsOf(row).slice(1).some((c) => norm(c.textContent) === norm(section)));

  function registerButton(row) {
    return [...row.querySelectorAll("button, [role=button], a")].find((b) => REGISTER.includes(norm(b.textContent))) || null;
  }

  function rowStatus(row) {
    for (const el of row.querySelectorAll("*")) {
      const s = statusFromLabel(el.textContent);
      if (s) return s;
    }
    const btn = registerButton(row);
    if (!btn) return "unknown";
    const locked = btn.disabled || btn.getAttribute("aria-disabled") === "true" || /\bdisabled\b/.test(btn.className);
    return locked ? "disabled" : "available";
  }

  // Lớp có thể nằm ở cả bảng lớp mở và bảng đã đăng ký: "đã đăng ký" ở bất kỳ bảng nào là đủ.
  function sectionInfo(section) {
    const found = rowsOf(section).map((row) => ({ row, status: rowStatus(row) }));
    return found.find((f) => f.status === "registered") || found[0] || { row: null, status: "missing" };
  }

  // Trang có 2 ô tìm kiếm giống nhau; ô của bảng lớp mở đứng trước, ô sau thuộc bảng đã đăng ký.
  const searchInputs = () => [...document.querySelectorAll("input")].filter(
    (i) => visible(i) && /^(tìm theo|search by)/.test(norm(i.placeholder)));
  const searchInput = () => searchInputs()[0] || null;

  function typeSearch(text) {
    const input = searchInput();
    if (!input) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    for (const type of ["keydown", "keypress", "keyup"])
      input.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
    return true;
  }

  function clickSearchIcon() {
    const input = searchInput();
    let box = input && input.parentElement;
    for (let i = 0; box && i < 4; i++, box = box.parentElement) {
      const buttons = [...box.querySelectorAll("button")];
      // Chỉ bấm khi trong khung đó có đúng 1 nút, và nút không có chữ (nút kính lúp)
      if (buttons.length === 1 && !norm(buttons[0].textContent)) { buttons[0].click(); return true; }
      if (buttons.length) return false;
    }
    return false;
  }

  // Popup "Thông báo xác nhận"
  function confirmDialog() {
    for (const d of document.querySelectorAll("[role=dialog], .ant-modal, .modal")) {
      if (!visible(d)) continue;
      const button = [...d.querySelectorAll("button")].find((b) => visible(b) && CONFIRM.includes(norm(b.textContent)));
      if (button) return { dialog: d, button };
    }
    return null;
  }

  const dialogMatches = (dialog, section) =>
    [...dialog.querySelectorAll("*")].some((el) => norm(el.textContent) === norm(section));

  function pressRegister(section) {
    const { row, status } = sectionInfo(section);
    const button = row && status === "available" ? registerButton(row) : null;
    if (!button || confirmDialog()) return false;
    button.click();
    return true;
  }

  function pressConfirm(section) {
    const d = confirmDialog();
    if (!d || d.button.disabled || !dialogMatches(d.dialog, section)) return false;
    d.button.click();
    return true;
  }

  // Đóng popup xác nhận còn treo của đúng lớp này (nút Hủy trong popup, không phải hủy môn)
  function dismissDialog(section) {
    const d = confirmDialog();
    if (!d || !dialogMatches(d.dialog, section)) return;
    const cancel = [...d.dialog.querySelectorAll("button")].find((b) => visible(b) && CANCEL.includes(norm(b.textContent)));
    if (cancel) cancel.click();
  }

  const captcha = () =>
    [...document.querySelectorAll("iframe")].some((f) => /^https:\/\/challenges\.cloudflare\.com\//.test(f.src) && visible(f)) ||
    /^(just a moment|chờ một chút)/i.test(document.title);

  const showsTerm = (term) => !term || norm(document.body.innerText).includes(norm(term));

  // Gọi cb(text) cho mỗi thông báo mới hiện ra ngoài bảng
  function watchMessages(cb) {
    new MutationObserver((muts) => {
      const seen = new Set();
      for (const m of muts) for (const n of m.addedNodes) {
        const el = n.nodeType === 1 ? n : n.parentElement;
        if (!el || el.closest("table, [role=table], #vinuni-dkmh")) continue;
        const text = (el.innerText || "").replace(/\s+/g, " ").trim();
        if (text && text.length <= 300 && !seen.has(text)) { seen.add(text); cb(text); }
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: false });
  }

  // Nội dung bảng lớp mở, để biết kết quả tìm kiếm đã về hay chưa
  function openList() {
    const [first, second] = searchInputs();
    const after = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    const list = first ? rows().filter((r) => after(first, r) && !(second && after(second, r))) : [];
    const loading = [...document.querySelectorAll(".ant-spin-spinning, [aria-busy=true]")].some(visible);
    return { text: list.map((r) => norm(r.textContent)).join("|"), empty: !list.length, loading };
  }

  return { visible, isRegistrationPage, rows, openList, sectionInfo, registerButton, typeSearch, clickSearchIcon,
    confirmDialog, dialogMatches, pressRegister, pressConfirm, dismissDialog, captcha, showsTerm, watchMessages };
})();
