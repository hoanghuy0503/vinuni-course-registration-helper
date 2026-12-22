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
    if (/không thành công|thất bại|không thể|lỗi|vượt quá|unsuccessful|fail|error|cannot|exceed/.test(t)) return "error";
    if (/thành công|success/.test(t)) return "success";
    return null;
  }

  // Mỗi dòng: "ARTS1030: AAASU261, AAASU262" (lớp chính trước, dự phòng sau)
  function parseCourses(text) {
    const courses = [];
    const errors = [];
    text.split("\n").forEach((line, i) => {
      if (!line.trim() || line.trim().startsWith("#")) return;
      const at = line.indexOf(":");
      const code = at < 0 ? "" : line.slice(0, at).trim().toUpperCase();
      const sections = at < 0 ? [] : [...new Set(line.slice(at + 1).split(/[,;]/).map((s) => s.trim().toUpperCase()).filter(Boolean))];
      if (!code || !sections.length) errors.push(`Dòng ${i + 1} sai mẫu. Ví dụ đúng: ARTS1030: AAASU261, AAASU262`);
      else if (courses.some((c) => c.code === code)) errors.push(`Dòng ${i + 1}: môn ${code} bị lặp`);
      else courses.push({ code, sections });
    });
    if (!courses.length && !errors.length) errors.push("Chưa nhập môn nào.");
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

  return { norm, REGISTER, CONFIRM, STATUS_TEXT, statusFromLabel, classifyMessage, parseCourses, parseOpenTime, estimateOffset, formatLeft };
})();
if (typeof module !== "undefined") module.exports = Logic;
