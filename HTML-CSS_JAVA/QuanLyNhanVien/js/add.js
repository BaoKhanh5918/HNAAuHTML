const STORAGE_KEY = "employees";
const CSV_URL = "datas/data.csv";

const fMaNV = document.getElementById("maNV");
const fHoTen = document.getElementById("hoTen");
const fSdt = document.getElementById("soDienThoai");
const fTk = document.getElementById("taiKhoan");
const fEmail = document.getElementById("email");
const fNam = document.getElementById("namSinh");

const btnSave = document.getElementById("btnSave");
const btnCancel = document.getElementById("btnCancel");

// Chuyển CSV thành mảng (dùng khi localStorage còn trống)
function parseCSV(text) {
    const lines = text
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter(line => line.trim() !== "");

    if (lines.length < 2) return [];

    const header = lines[0];
    let delimiter = ",";
    if (header.includes("\t")) delimiter = "\t";
    else if (header.includes(";")) delimiter = ";";

    return lines.slice(1).map(line => {
        const c = line.split(delimiter).map(item => item.trim());
        return {
            maNV: c[0],
            hoTen: c[1],
            soDienThoai: c[2],
            taiKhoan: c[3],
            email: c[4],
            namSinh: c[5]
        };
    });
}

// Lấy danh sách hiện có (để kiểm tra trùng mã)
// Trả về null nếu không đọc được dữ liệu
async function getEmployees() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);

    try {
        const res = await fetch(CSV_URL);
        if (!res.ok) throw new Error("Không đọc được file CSV");
        const list = parseCSV(await res.text());
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        return list;
    } catch (err) {
        console.error(err);
        return null;
    }
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function clearForm() {
    [fMaNV, fHoTen, fSdt, fTk, fEmail, fNam].forEach(input => (input.value = ""));
    fMaNV.focus();
}

// Lưu thông tin
btnSave.addEventListener("click", async () => {
    const maNV = fMaNV.value.trim();
    const hoTen = fHoTen.value.trim();
    const sdt = fSdt.value.trim();
    const tk = fTk.value.trim();
    const email = fEmail.value.trim();
    const nam = fNam.value.trim();

    // 1. Bắt buộc nhập đủ
    if (!maNV || !hoTen || !sdt || !tk || !email || !nam) {
        alert("Vui lòng nhập đầy đủ thông tin");
        return;
    }

    // 2. Số điện thoại >= 10 ký tự
    if (sdt.length < 10) {
        alert("Số điện thoại phải có ít nhất 10 ký tự");
        fSdt.focus();
        return;
    }

    // 3. Email đúng định dạng
    if (!isValidEmail(email)) {
        alert("Email không đúng định dạng");
        fEmail.focus();
        return;
    }

    // 4. Mã nhân viên không được trùng
    const employees = await getEmployees();
    if (employees === null) {
        alert("Chưa có dữ liệu nhân viên. Hãy mở index.html và chọn file data.csv trước, hoặc mở project bằng Live Server.");
        return;
    }

    const isDuplicate = employees.some(
        e => String(e.maNV).toLowerCase() === maNV.toLowerCase()
    );
    if (isDuplicate) {
        alert("Mã nhân viên đã tồn tại");
        fMaNV.focus();
        return;
    }

    // 5. Lưu thành công -> lưu localStorage, reset các ô input
    employees.push({
        maNV,
        hoTen,
        soDienThoai: sdt,
        taiKhoan: tk,
        email,
        namSinh: nam
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(employees));

    alert("Lưu thông tin thành công");
    clearForm();
});

// Huỷ -> quay lại trang danh sách
btnCancel.addEventListener("click", () => {
    window.location.href = "index.html";
});