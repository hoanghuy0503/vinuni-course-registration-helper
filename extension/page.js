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

  const lockInfo = (btn) => ({ disabled: btn.disabled, ariaDisabled: btn.getAttribute("aria-disabled") || (btn.hasAttribute("data-disabled") ? "true" : null), className: btn.getAttribute("class") || "" });

  // Ghi vào nhật ký để biết vì sao một dòng bị đọc là khóa hoặc không rõ
  function describe(section) {
    const { row } = sectionInfo(section);
    if (!row) return "";
    const btn = registerButton(row);
    return btn ? JSON.stringify(lockInfo(btn)) : "ô cuối: " + norm(cellsOf(row).pop().textContent).slice(0, 80);
  }

  // Trang ghi lý do khóa trong aria-label của nút, ví dụ "You have registered for more than the maximum number of credits"
  function lockReason(section) {
    const { row, status } = sectionInfo(section);
    const btn = row && status === "disabled" ? registerButton(row) : null;
    const text = btn ? (btn.getAttribute("aria-label") || btn.title || "").trim() : "";
    return REGISTER.includes(norm(text)) ? "" : text;
  }

  function rowStatus(row) {
    for (const el of row.querySelectorAll("*")) {
      const s = statusFromLabel(el.textContent);
      if (s) return s;
    }
    const btn = registerButton(row);
    if (!btn) return "unknown";
    return Logic.isLocked(lockInfo(btn)) ? "disabled" : "available";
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

  // Nút "Reload Data" của bảng lớp mở: làm mới danh sách mà không tải lại trang
  function reloadData() {
    const [first, second] = searchInputs();
    if (!first) return false;
    const after = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    const btn = [...document.querySelectorAll("button")].find((b) => visible(b) && !b.disabled && after(first, b) && !(second && after(second, b)) &&
      /^(reload|tải lại|làm mới|refresh)/.test(norm(b.getAttribute("aria-label") || b.title)));
    if (btn) btn.click();
    return !!btn;
  }

  // Nút chọn học kỳ ở góc trên, chữ trên nút là học kỳ đang chọn
  const termButton = () => [...document.querySelectorAll("[data-slot=dropdown-menu-trigger], [aria-haspopup=menu]")]
    .find((b) => visible(b) && /^\D+\d{4}(\s*-\s*\d{4})?$/.test(b.textContent.trim())) || null;
  const termSelected = (term) => {
    if (!term) return true;
    const b = termButton();
    return norm(b ? b.textContent : document.body.innerText).includes(norm(term));
  };
  function openTermMenu() {
    const b = termButton();
    if (!b) return;
    b.focus();
    b.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
  }
  function pickTerm(term) {
    const item = [...document.querySelectorAll("[role=menuitemradio], [role=menuitem], [role=option]")].find((e) => norm(e.textContent) === norm(term));
    if (item) item.click();
    return !!item;
  }

  // Popup "Confirmation Message". Trên trang thật nút xác nhận ghi "Register"; handbook ghi "Confirm".
  // So khớp đúng cả chữ nên không nhầm sang "Audit Registration".
  function confirmDialog() {
    for (const d of document.querySelectorAll("[role=dialog], [role=alertdialog], [data-slot$=dialog-content], .ant-modal, .modal")) {
      if (!visible(d)) continue;
      const button = [...d.querySelectorAll("button")].find((b) => visible(b) && [...CONFIRM, ...REGISTER].includes(norm(b.textContent)));
      if (button) return { dialog: d, button };
    }
    return null;
  }

  const dialogMatches = (dialog, section) =>
    [...dialog.querySelectorAll("*")].some((el) => norm(el.textContent) === norm(section)) ||
    norm(dialog.innerText).split(/[\s,;:()"']+/).includes(norm(section));   // mã lớp nằm chung dòng với chữ khác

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
    const loading = [...document.querySelectorAll(".ant-spin-spinning, [aria-busy=true], [data-slot=skeleton], .animate-spin")].some(visible);
    return { text: list.map((r) => norm(r.textContent)).join("|"), empty: !list.length, loading };
  }

  return { visible, isRegistrationPage, rows, openList, describe, sectionInfo, registerButton, typeSearch, reloadData, lockReason, termSelected, openTermMenu, pickTerm,
    confirmDialog, dialogMatches, pressRegister, pressConfirm, dismissDialog, captcha, watchMessages };
})();
