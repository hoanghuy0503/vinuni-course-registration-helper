// Đọc trang đăng ký. File này KHÔNG bấm nút Đăng ký / Xác nhận / Hủy ở bất kỳ đâu;
// thao tác duy nhất lên trang là gõ mã môn vào ô tìm kiếm và bấm nút kính lúp cạnh nó.
const Page = (() => {
  const { norm, REGISTER, CONFIRM, statusFromLabel } = Logic;
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const isRegistrationPage = () => /\/dang-ky-tin-chi\/?$/.test(location.pathname);
  const cellsOf = (row) => [...row.querySelectorAll(":scope > td, :scope > [role=cell], :scope > [role=gridcell]")];
  const rows = () => [...document.querySelectorAll("tr, [role=row]")].filter((r) => visible(r) && cellsOf(r).length > 1);

  function rowsOf(code, section) {
    return rows().filter((row) => {
      const texts = cellsOf(row).map((c) => norm(c.textContent));
      const codeAt = texts.indexOf(norm(code));
      // Tìm mã lớp ở các cột sau mã môn, để mã ngắn như "1" không khớp nhầm cột TT
      return codeAt >= 0 && (!section || texts.indexOf(norm(section), codeAt + 1) > codeAt);
    });
  }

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
  function sectionInfo(code, section) {
    const found = rowsOf(code, section).map((row) => ({ row, status: rowStatus(row) }));
    return found.find((f) => f.status === "registered") || found[0] || { row: null, status: "missing" };
  }

  const registeredRow = (code) => rowsOf(code).find((r) => rowStatus(r) === "registered") || null;

  // Trang có 2 ô tìm kiếm giống nhau; ô của bảng lớp mở đứng trước.
  function searchInput() {
    return [...document.querySelectorAll("input")].find(
      (i) => visible(i) && /^(tìm theo|search by)/.test(norm(i.placeholder))) || null;
  }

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

  // Bảng lớp mở (bảng đầu tiên sau ô tìm kiếm) đã lọc xong: mọi dòng đều là môn này
  function filteredBy(code) {
    const input = searchInput();
    const first = input && rows().find((r) => input.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING);
    const table = first && first.closest("table, [role=table], [role=grid]");
    const list = table ? rows().filter((r) => table.contains(r)) : [];
    return list.length > 0 && list.every((r) => cellsOf(r).some((c) => norm(c.textContent) === norm(code)));
  }

  return { visible, isRegistrationPage, rows, filteredBy, sectionInfo, registeredRow, registerButton, typeSearch, clickSearchIcon,
    confirmDialog, dialogMatches, captcha, showsTerm, watchMessages };
})();
