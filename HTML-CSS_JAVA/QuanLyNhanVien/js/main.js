// =====================================================================
// PHẦN 1: ĐỌC / GHI DỮ LIỆU NHÂN VIÊN TRỰC TIẾP VÀO FILE CSV
// Dùng File System Access API (chỉ có trên Chrome/Edge): trình duyệt chỉ được
// đọc/ghi file sau khi người dùng tự chọn file và bấm cho phép.
// Phần này được dùng chung cho cả index.html và add.html.
// =====================================================================
const CsvStore = (() => {
    // Thứ tự cột và tên cột trong file CSV
    const COLUMNS = [
        { key: "id", header: "empId" },
        { key: "name", header: "empName" },
        { key: "phone", header: "empPhone" },
        { key: "account", header: "empAccount" },
        { key: "email", header: "empEmail" },
        { key: "year", header: "empYear" }
    ];
    const DELIMITER = ",";
    const BOM = String.fromCharCode(0xFEFF); // Giúp Excel nhận đúng tiếng Việt khi mở file UTF-8

    // Các đường dẫn thử lần lượt khi đọc file CSV mặc định (chưa kết nối)
    const DEFAULT_CSV_PATHS = ["datas/data.csv", "data.csv"];

    // IndexedDB dùng để nhớ file đã chọn, lần sau mở trang không phải chọn lại
    const DB_NAME = "QuanLyNhanVien";
    const DB_STORE = "fileHandles";
    const HANDLE_KEY = "dataCsv";

    let fileHandle = null;

    function openDb() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => request.result.createObjectStore(DB_STORE);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function runDb(mode, action) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const request = action(db.transaction(DB_STORE, mode).objectStore(DB_STORE));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    function isSupported() {
        return "showOpenFilePicker" in window;
    }

    async function forgetHandle() {
        fileHandle = null;
        await runDb("readwrite", store => store.delete(HANDLE_KEY));
    }

    async function getSavedHandle() {
        if (!fileHandle && isSupported()) {
            fileHandle = (await runDb("readonly", store => store.get(HANDLE_KEY))) || null;
        }
        if (fileHandle && !fileHandle.name.toLowerCase().endsWith(".csv")) {
            await forgetHandle();
        }
        return fileHandle;
    }

    // Đã có quyền đọc/ghi file chưa (không hiện hộp thoại hỏi người dùng)
    async function hasPermission() {
        const handle = await getSavedHandle();
        return !!handle && (await handle.queryPermission({ mode: "readwrite" })) === "granted";
    }

    async function getFileName() {
        const handle = await getSavedHandle();
        return handle ? handle.name : "";
    }

    // Kết nối tới file CSV: xin quyền với file đã chọn trước đó, hoặc mở hộp thoại chọn file.
    // Trình duyệt bắt buộc hàm này phải được gọi từ một thao tác click của người dùng.
    async function connect(pickNewFile = false) {
        if (!isSupported()) {
            throw new Error("Trình duyệt không hỗ trợ đọc/ghi file. Vui lòng dùng Chrome hoặc Edge.");
        }

        let handle = pickNewFile ? null : await getSavedHandle();
        if (!handle) {
            [handle] = await window.showOpenFilePicker({
                types: [{ description: "File CSV", accept: { "text/csv": [".csv"] } }],
                multiple: false
            });
        }

        if (!handle.name.toLowerCase().endsWith(".csv")) {
            await forgetHandle();
            throw new Error(`Bạn đã chọn "${handle.name}". Vui lòng chọn file data.csv, không chọn file Excel .xlsx.`);
        }

        if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") {
            await forgetHandle();
            throw new Error("Bạn chưa cấp quyền đọc/ghi file CSV");
        }

        await runDb("readwrite", store => store.put(handle, HANDLE_KEY));
        fileHandle = handle;
        return handle;
    }

    async function ensureHandle() {
        return (await hasPermission()) ? fileHandle : connect();
    }

    // File lưu bằng UTF-8 thì đọc UTF-8, nếu không (Excel lưu kiểu ANSI) thì đọc theo bảng mã tiếng Việt Windows
    function decode(buffer) {
        try {
            return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
        } catch {
            return new TextDecoder("windows-1258").decode(buffer);
        }
    }

    // Tách nội dung CSV thành mảng các dòng, mỗi dòng là mảng các ô (hỗ trợ ô nằm trong dấu ngoặc kép)
    function parseRows(text) {
        const firstLine = text.split(/\r?\n/)[0];
        const delimiter = firstLine.includes("\t") ? "\t" : firstLine.includes(";") ? ";" : ",";

        const rows = [];
        let row = [];
        let cell = "";
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            if (inQuotes) {
                if (char === '"' && text[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else if (char === '"') {
                    inQuotes = false;
                } else {
                    cell += char;
                }
            } else if (char === '"') {
                inQuotes = true;
            } else if (char === delimiter) {
                row.push(cell);
                cell = "";
            } else if (char === "\r" || char === "\n") {
                if (char === "\r" && text[i + 1] === "\n") i++;
                row.push(cell);
                rows.push(row);
                row = [];
                cell = "";
            } else {
                cell += char;
            }
        }
        if (cell || row.length) {
            row.push(cell);
            rows.push(row);
        }

        return rows.filter(r => r.some(value => value.trim() !== ""));
    }

    function parseEmployees(text) {
        const rows = parseRows(text);
        if (rows.length === 0) return [];

        const [header, ...dataRows] = rows;
        const normalizedHeader = header.map(name =>
            name.replace(/^\uFEFF/, "").trim().toLowerCase()
        );
        // Tìm vị trí cột theo tên; nếu file không có tên cột đó thì lấy theo thứ tự
        const positions = COLUMNS.map((col, i) => {
            const index = normalizedHeader.findIndex(name => name === col.header.toLowerCase());
            return index === -1 ? i : index;
        });

        return dataRows.map(cells => {
            const emp = {};
            COLUMNS.forEach((col, i) => {
                emp[col.key] = (cells[positions[i]] || "").trim();
            });
            return emp;
        });
    }

    function escapeCell(value) {
        const text = String(value ?? "");
        return /[,;"\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }

    function toCsv(employees) {
        const lines = [
            COLUMNS.map(col => col.header),
            ...employees.map(emp => COLUMNS.map(col => emp[col.key]))
        ].map(cells => cells.map(escapeCell).join(DELIMITER));

        return BOM + lines.join("\r\n") + "\r\n";
    }

    // Đọc danh sách nhân viên từ file CSV đã kết nối
    async function readEmployees() {
        const handle = await ensureHandle();
        const file = await handle.getFile();
        return parseEmployees(decode(await file.arrayBuffer()));
    }

    // Đọc file CSV nằm cùng project (khi chưa kết nối), thử lần lượt các đường dẫn
    async function readDefaultEmployees() {
        for (const path of DEFAULT_CSV_PATHS) {
            try {
                const response = await fetch(path, { cache: "no-store" });
                if (response.ok) {
                    return parseEmployees(decode(await response.arrayBuffer()));
                }
            } catch {
                // thử đường dẫn tiếp theo
            }
        }
        throw new Error("Không đọc được file data.csv");
    }

    // Ghi đè toàn bộ danh sách nhân viên vào file CSV
    async function writeEmployees(employees) {
        const handle = await ensureHandle();
        const writable = await handle.createWritable();
        await writable.write(toCsv(employees));
        await writable.close();
    }

    function handleError(err) {
        if (err.name === "AbortError") return; // Người dùng đóng hộp thoại chọn file
        console.error(err);
        if (err.name === "NoModificationAllowedError") {
            alert("Không ghi được file CSV. Hãy đóng file nếu đang mở bằng Excel rồi thử lại.");
            return;
        }
        alert("Lỗi đọc/ghi file CSV: " + err.message);
    }

    return { isSupported, hasPermission, getFileName, connect, readEmployees, readDefaultEmployees, writeEmployees, handleError };
})();

// =====================================================================
// PHẦN 2: API (tuỳ chọn) - nếu API tại localhost:5101 đang chạy thì ưu tiên dùng
// =====================================================================
const API_BASE_URL = "http://localhost:5101";

async function readApiEmployees() {
    const response = await fetch(`${API_BASE_URL}/api/employees`, { cache: "no-store" });
    if (!response.ok) {
        throw new Error(`API nhân viên trả về mã lỗi ${response.status}`);
    }
    return response.json();
}

async function tryApi() {
    try {
        await readApiEmployees();
        return true;
    } catch {
        return false;
    }
}

// Lấy danh sách nhân viên từ API; nếu API chưa chạy thì đọc file CSV
async function getEmployees() {
    if (await tryApi()) {
        return readApiEmployees();
    }
    if (!(await CsvStore.hasPermission())) {
        return CsvStore.readDefaultEmployees();
    }
    return CsvStore.readEmployees();
}

// Đồng bộ thay đổi sang API; nếu API chưa chạy thì ghi trực tiếp vào CSV
async function saveEmployees(list) {
    if (!(await tryApi())) {
        await CsvStore.writeEmployees(list);
        return;
    }

    const current = await readApiEmployees();
    const currentIds = new Set(current.map(emp => emp.id));
    const nextIds = new Set(list.map(emp => emp.id));

    for (const emp of list) {
        const payload = {
            id: emp.id,
            name: emp.name,
            phone: emp.phone,
            account: emp.account,
            email: emp.email,
            year: emp.year
        };

        if (currentIds.has(emp.id)) {
            const response = await fetch(`${API_BASE_URL}/api/employees/${encodeURIComponent(emp.id)}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: payload.name,
                    phone: payload.phone,
                    account: payload.account,
                    email: payload.email,
                    year: payload.year
                })
            });
            if (!response.ok) throw new Error(`Không sửa được nhân viên ${emp.id}`);
        } else {
            const response = await fetch(`${API_BASE_URL}/api/employees`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (!response.ok) throw new Error(`Không thêm được nhân viên ${emp.id}`);
        }
    }

    for (const emp of current) {
        if (!nextIds.has(emp.id)) {
            const response = await fetch(`${API_BASE_URL}/api/employees/${encodeURIComponent(emp.id)}`, {
                method: "DELETE"
            });
            if (!response.ok) throw new Error(`Không xoá được nhân viên ${emp.id}`);
        }
    }
}

// =====================================================================
// PHẦN 3: TRANG DANH SÁCH NHÂN VIÊN (index.html)
// =====================================================================
let selectedEmployeeId = null; // Lưu mã nhân viên đang được chọn trên bảng

// Chống chèn HTML khi hiển thị dữ liệu
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// Bật / tắt chế độ sửa: khoá các ô và ẩn/hiện nút Lưu, Huỷ
function setEditMode(on) {
    ["empName", "empPhone", "empAccount", "empEmail", "empYear"].forEach(id => {
        document.getElementById(id).readOnly = !on;
    });
    document.getElementById("btnUpdate").classList.toggle("hidden", on);
    document.getElementById("btnSave").classList.toggle("hidden", !on);
    document.getElementById("btnCancelEdit").classList.toggle("hidden", !on);
}

// Đọc dữ liệu và hiển thị lên bảng
async function loadData() {
    try {
        renderTable(await getEmployees());
    } catch (err) {
        if (!(await CsvStore.hasPermission())) {
            renderTable([], "Chưa kết nối file CSV");
        } else {
            CsvStore.handleError(err);
        }
    }
    await updateCsvStatus();
}

// Hiển thị trạng thái kết nối file CSV
async function updateCsvStatus() {
    const status = document.getElementById("csvStatus");
    if (await tryApi()) {
        status.textContent = "Đang kết nối API nhân viên tại " + API_BASE_URL;
    } else if (!CsvStore.isSupported()) {
        status.textContent = "Trình duyệt không hỗ trợ đọc/ghi file. Vui lòng dùng Chrome hoặc Edge.";
    } else if (await CsvStore.hasPermission()) {
        status.textContent = `Đang dùng file: ${await CsvStore.getFileName()}`;
    } else {
        status.textContent = "Chưa kết nối. Bấm \"Kết nối file CSV\" và chọn file data.csv";
    }
}

// 1. Load màn hình: Hiển thị danh sách nhân viên lên bảng
function renderTable(employees, emptyMessage = "Không có dữ liệu nhân viên") {
    const tbody = document.getElementById("employeeTableBody");
    tbody.innerHTML = "";

    if (employees.length === 0) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="8">${escapeHtml(emptyMessage)}</td></tr>`;
        return;
    }

    employees.forEach((emp, index) => {
        const tr = document.createElement("tr");
        if (emp.id === selectedEmployeeId) {
            tr.classList.add("selected-row");
        }

        const badgeClass = Number(emp.year) >= 1996 ? "badge-orange" : "badge-green";

        tr.innerHTML = `
            <td>${index + 1}</td>
            <td>${escapeHtml(emp.id)}</td>
            <td>${escapeHtml(emp.name)}</td>
            <td>${escapeHtml(emp.phone)}</td>
            <td>${escapeHtml(emp.account)}</td>
            <td>${escapeHtml(emp.email)}</td>
            <td><span class="badge-year ${badgeClass}">${escapeHtml(emp.year)}</span></td>
            <td>
                <button type="button" class="btn-delete" title="Xóa nhân viên">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                </button>
            </td>
        `;

        // 5. Chọn một dòng trên table -> Đổ dữ liệu lên các textbox
        tr.addEventListener("click", (e) => {
            // Nếu click trực tiếp vào nút xóa thì xử lý ở sự kiện nút xóa
            if (e.target.closest(".btn-delete")) return;

            selectedEmployeeId = emp.id;
            setEditMode(false);      // chọn dòng khác thì thoát chế độ sửa
            fillForm(emp);
            renderTable(employees);  // Cập nhật highlight dòng đang chọn
        });

        // 4. Nhấn vào hình ảnh xóa nhân viên -> xoá luôn, có hỏi xác nhận
        const deleteBtn = tr.querySelector(".btn-delete");
        deleteBtn.addEventListener("click", async (e) => {
            e.stopPropagation(); // Ngăn sự kiện click lan ra thẻ tr

            if (!confirm(`Bạn có chắc muốn xoá nhân viên ${emp.id}?`)) return;

            try {
                let currentList = await getEmployees();
                currentList = currentList.filter(item => item.id !== emp.id);
                await saveEmployees(currentList);

                // Chỉ làm trống form khi dòng bị xoá chính là dòng đang chọn
                if (selectedEmployeeId === emp.id) {
                    selectedEmployeeId = null;
                    clearForm();
                }
                renderTable(currentList);
            } catch (err) {
                CsvStore.handleError(err);
            }
        });

        tbody.appendChild(tr);
    });
}

// Đổ dữ liệu nhân viên lên form phía trên
function fillForm(emp) {
    document.getElementById("empId").value = emp.id;
    document.getElementById("empName").value = emp.name;
    document.getElementById("empPhone").value = emp.phone;
    document.getElementById("empAccount").value = emp.account;
    document.getElementById("empEmail").value = emp.email;
    document.getElementById("empYear").value = emp.year;
}

// Làm trống form phía trên
function clearForm() {
    document.getElementById("empId").value = "";
    document.getElementById("empName").value = "";
    document.getElementById("empPhone").value = "";
    document.getElementById("empAccount").value = "";
    document.getElementById("empEmail").value = "";
    document.getElementById("empYear").value = "";
    setEditMode(false);
}

// Gắn sự kiện cho các nút trên trang danh sách
function initListPage() {
    // Nhấn button "Kết nối file CSV": chọn file / cấp quyền đọc ghi.
    // Nếu đã kết nối rồi thì bấm lại để chọn file CSV khác.
    document.getElementById("btnConnectCsv").addEventListener("click", async () => {
        try {
            await CsvStore.connect(await CsvStore.hasPermission());
            selectedEmployeeId = null;
            clearForm();
            await loadData();
        } catch (err) {
            CsvStore.handleError(err);
        }
    });

    // 2. Nhấn button "Tìm kiếm"
    document.getElementById("btnSearch").addEventListener("click", async () => {
        const keyword = document.getElementById("searchId").value.trim();

        try {
            if (!keyword) {
                alert("Bạn cần nhập mã nhân viên");
                renderTable(await getEmployees());
                return;
            }

            const allEmployees = await getEmployees();
            const filtered = allEmployees.filter(emp =>
                String(emp.id).toLowerCase().includes(keyword.toLowerCase())
            );
            renderTable(filtered);
        } catch (err) {
            CsvStore.handleError(err);
        }
    });

    // 3. Nhấn button "Thêm mới nhân viên" -> Chuyển sang trang add.html
    document.getElementById("btnGoToAdd").addEventListener("click", () => {
        window.location.href = "add.html";
    });

    // 6. Nhấn button "Sửa thông tin": mở khoá các ô để chỉnh sửa
    document.getElementById("btnUpdate").addEventListener("click", () => {
        const id = document.getElementById("empId").value.trim();
        if (!id) {
            alert("Vui lòng chọn một nhân viên trên bảng để sửa thông tin!");
            return;
        }
        setEditMode(true);
        document.getElementById("empName").focus();
    });

    // 7. Nhấn button "Lưu thông tin": kiểm tra rồi ghi vào file CSV / API
    document.getElementById("btnSave").addEventListener("click", async () => {
        const id = document.getElementById("empId").value.trim();
        const name = document.getElementById("empName").value.trim();
        const phone = document.getElementById("empPhone").value.trim();
        const account = document.getElementById("empAccount").value.trim();
        const email = document.getElementById("empEmail").value.trim();
        const year = document.getElementById("empYear").value.trim();

        // Kiểm tra hợp lệ cơ bản khi cập nhật
        if (!name || !phone || !account || !email || !year) {
            alert("Vui lòng nhập đầy đủ thông tin");
            return;
        }
        if (phone.length < 10 || isNaN(phone)) {
            alert("Số điện thoại phải là số và có độ dài lớn hơn hoặc bằng 10");
            return;
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            alert("Email không đúng định dạng");
            return;
        }

        try {
            const employees = await getEmployees();
            const index = employees.findIndex(emp => emp.id === id);

            if (index !== -1) {
                employees[index] = { id, name, phone, account, email, year };
                await saveEmployees(employees);
                alert("Lưu thông tin thành công!");
                selectedEmployeeId = null;
                clearForm();              // đã gồm setEditMode(false)
                renderTable(employees);
            }
        } catch (err) {
            CsvStore.handleError(err);    // lỗi thì vẫn ở chế độ sửa để thử lại
        }
    });

    // 8. Nhấn button "Huỷ": bỏ thay đổi, trả lại dữ liệu cũ
    document.getElementById("btnCancelEdit").addEventListener("click", async () => {
        try {
            const emp = (await getEmployees()).find(e => e.id === selectedEmployeeId);
            if (emp) fillForm(emp);
        } catch (err) {
            CsvStore.handleError(err);
        }
        setEditMode(false);
    });

    // Khởi chạy khi tải xong trang.
    // Chỉ tự đọc file khi đã được cấp quyền từ trước, nếu chưa thì chờ người dùng bấm "Kết nối file CSV".
    window.addEventListener("DOMContentLoaded", async () => {
        setEditMode(false);               // khoá các ô ngay từ đầu
        await loadData();
    });
}

// main.js cũng được nạp ở add.html (để dùng phần đọc/ghi CSV),
// nên chỉ gắn sự kiện trang danh sách khi đang ở index.html
if (document.getElementById("employeeTableBody")) {
    initListPage();
}