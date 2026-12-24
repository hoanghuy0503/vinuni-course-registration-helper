// Hàm thuần: không đụng tới trang, không lưu trữ.
const Logic = (() => {
  const norm = (s) => (s || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

  // Nhãn đúng như trong handbook (tiếng Việt / tiếng Anh)
  const LABELS = {
    registered: ["đã đăng ký", "registered"],
    full: ["hết chỗ", "đã hết chỗ", "full"],
    conflict: ["trùng lịch học", "trùng lịch", "conflict", "schedule conflict"],
  };
  const REGISTER = ["đăng ký", "register"];
  const CONFIRM = ["xác nhận", "confirm"];
  const CANCEL = ["hủy", "huỷ", "cancel"];

  const STATUS_TEXT = {
    registered: "đã đăng ký",
    available: "đăng ký được",
    full: "hết chỗ",
    conflict: "trùng lịch",
    disabled: "nút đăng ký bị khóa",
    unknown: "không đọc được trạng thái",
    missing: "không tìm thấy lớp",
  };

  function statusFromLabel(text) {
    const t = norm(text);
    return Object.keys(LABELS).find((k) => LABELS[k].includes(t)) || null;
  }

  // Phân loại thông báo của trang. Xét lỗi trước vì "không thành công" có chứa "thành công".
  function classifyMessage(text) {
    const t = norm(text);
    if (/hết chỗ|đã đầy|lớp đầy|hết slot|\bfull\b/.test(t)) return "full";
    if (/trùng lịch|conflict/.test(t)) return "conflict";
    if (/tiên quyết|học trước|prerequisite|pre-study/.test(t)) return "prerequisite";
    if (/quá tải|thử lại|timeout|timed out|too many|try again|gián đoạn|network|\b50[0234]\b|\b429\b/.test(t)) return "retry";
    if (/vượt quá|exceed/.test(t)) return "limit";
    if (/không thành công|thất bại|không thể|lỗi|unsuccessful|fail|error|cannot/.test(t)) return "error";
    if (/thành công|success/.test(t)) return "success";
    return null;
  }

  // Mỗi dòng là một lớp muốn đăng ký, theo cột Mã lớp (Section Code): "CECS1031-SPR27-01".
  // Muốn có lớp dự phòng thì ghi cùng dòng, cách nhau dấu phẩy: thử lần lượt, chỉ lấy một lớp.
  // Kiểu cũ "ARTS1030: AAASU261" vẫn nhận, phần trước dấu hai chấm được bỏ qua.
  function parseCourses(text) {
    const courses = [];
    const errors = [];
    const seen = new Set();
    text.split("\n").forEach((line, i) => {
      if (!line.trim() || line.trim().startsWith("#")) return;
      const sections = [...new Set(line.slice(line.indexOf(":") + 1).split(/[,;\s]+/).map((s) => s.toUpperCase()).filter(Boolean))];
      if (!sections.length) { errors.push(`Dòng ${i + 1} thiếu mã lớp. Ví dụ đúng: CECS1031-SPR27-01`); return; }
      const dup = sections.find((s) => seen.has(s));
      if (dup) { errors.push(`Dòng ${i + 1}: lớp ${dup} bị lặp`); return; }
      sections.forEach((s) => seen.add(s));
      courses.push({ code: sections[0], sections });
    });
    if (!courses.length && !errors.length) errors.push("Chưa nhập lớp nào.");
    return { courses, errors };
  }

  // "2027-01-05T08:00:00" hiểu là giờ Việt Nam, bất kể múi giờ của máy
  function parseOpenTime(value) {
    if (!value) return NaN;
    return Date.parse((value.length === 16 ? value + ":00" : value) + "+07:00");
  }

  // Header Date chỉ chính xác tới giây, nên ghép nhiều mẫu để thu hẹp độ lệch.
  // Mẫu: {sent, received, date} (ms). Trả về {offset, error}; giờ server = giờ máy + offset.
  function estimateOffset(samples) {
    let lo = -Infinity, hi = Infinity;
    for (const s of samples) {
      lo = Math.max(lo, s.date - s.received);
      hi = Math.min(hi, s.date + 1000 - s.sent);
    }
    if (!samples.length || lo > hi) return null;
    return { offset: Math.round((lo + hi) / 2), error: Math.round((hi - lo) / 2) };
  }

  function formatLeft(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const p = (n) => String(n).padStart(2, "0");
    const d = Math.floor(s / 86400);
    return (d ? `${d} ngày ` : "") + `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }

  // Chỉ xét đúng tên class. "disabled:opacity-50" là kiểu hiển thị KHI bị khóa, không có nghĩa là đang khóa.
  const LOCKED_CLASSES = ["disabled", "is-disabled", "btn-disabled", "ant-btn-disabled"];
  const isLocked = ({ disabled, ariaDisabled, className }) =>
    disabled === true || ariaDisabled === "true" || (className || "").split(/\s+/).some((c) => LOCKED_CLASSES.includes(c));

  return { norm, isLocked, REGISTER, CONFIRM, CANCEL, STATUS_TEXT, statusFromLabel, classifyMessage, parseCourses, parseOpenTime, estimateOffset, formatLeft };
})();
if (typeof module !== "undefined") module.exports = Logic;
