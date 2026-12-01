// =====================================================================
// PHẦN 1: ĐỌC / GHI DỮ LIỆU NHÂN VIÊN TRỰC TIẾP VÀO FILE CSV (datas/data.csv)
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
    const DELIMITER = "\t"; // Giữ đúng định dạng file hiện tại (các cột cách nhau bằng Tab)
    const BOM = String.fromCharCode(0xFEFF); // Giúp Excel nhận đúng tiếng Việt khi mở file UTF-8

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

    async function getSavedHandle() {
        if (!fileHandle && isSupported()) {
            fileHandle = (await runDb("readonly", store => store.get(HANDLE_KEY))) || null;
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

        if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") {
            fileHandle = null;
            await runDb("readwrite", store => store.delete(HANDLE_KEY));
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
        // Tìm vị trí cột theo tên; nếu file không có tên cột đó thì lấy theo thứ tự
        const positions = COLUMNS.map((col, i) => {
            const index = header.findIndex(name => name.trim() === col.header);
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
        return /[\t"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }

    function toCsv(employees) {
        const lines = [
            COLUMNS.map(col => col.header),
            ...employees.map(emp => COLUMNS.map(col => emp[col.key]))
        ].map(cells => cells.map(escapeCell).join(DELIMITER));

        return BOM + lines.join("\r\n") + "\r\n";
    }

    // Đọc danh sách nhân viên từ file CSV
    async function readEmployees() {
        const handle = await ensureHandle();
        const file = await handle.getFile();
        return parseEmployees(decode(await file.arrayBuffer()));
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

    return { isSupported, hasPermission, getFileName, connect, readEmployees, writeEmployees, handleError };
})();

// Lấy danh sách nhân viên từ file CSV (datas/data.csv)
async function getEmployees() {
    return CsvStore.readEmployees();
}

// Lưu danh sách nhân viên vào file CSV (datas/data.csv)
async function saveEmployees(list) {
    await CsvStore.writeEmployees(list);
}

// =====================================================================
// PHẦN 2: TRANG DANH SÁCH NHÂN VIÊN (index.html)
// =====================================================================
let selectedEmployeeId = null; // Lưu mã nhân viên đang được chọn trên bảng

// Đọc file CSV và hiển thị lên bảng
async function loadData() {
    try {
        renderTable(await getEmployees());
    } catch (err) {
        CsvStore.handleError(err);
    }
    await updateCsvStatus();
}

// Hiển thị trạng thái kết nối file CSV
async function updateCsvStatus() {
    const status = document.getElementById("csvStatus");
    if (!CsvStore.isSupported()) {
        status.textContent = "Trình duyệt không hỗ trợ đọc/ghi file. Vui lòng dùng Chrome hoặc Edge.";
    } else if (await CsvStore.hasPermission()) {
        status.textContent = `Đang dùng file: ${await CsvStore.getFileName()}`;
    } else {
        status.textContent = "Chưa kết nối. Bấm \"Kết nối file CSV\" và chọn file datas/data.csv";
    }
}

// 1. Load màn hình: Hiển thị danh sách nhân viên lên bảng
function renderTable(employees, emptyMessage = "Không có dữ liệu nhân viên") {
    const tbody = document.getElementById("employeeTableBody");
    tbody.innerHTML = "";

    if (employees.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8">${emptyMessage}</td></tr>`;
        return;
    }

    employees.forEach((emp, index) => {
        const tr = document.createElement("tr");
        if (emp.id === selectedEmployeeId) {
            tr.classList.add("selected-row");
        }

        // Tạo màu badge năm sinh
        const badgeClass = parseInt(emp.year) >= 1996 ? "badge-orange" : "badge-green";

        tr.innerHTML = `
            <td>${index + 1}</td>
            <td>${emp.id}</td>
            <td>${emp.name}</td>
            <td>${emp.phone}</td>
            <td>${emp.account}</td>
            <td>${emp.email}</td>
            <td><span class="badge-year ${badgeClass}">${emp.year}</span></td>
            <td>
                <button type="button" class="btn-delete" title="Xóa nhân viên" data-id="${emp.id}">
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
            fillForm(emp);
            renderTable(employees); // Cập nhật highlight dòng đang chọn
        });

        // 4. Nhấn vào hình ảnh xóa nhân viên
        const deleteBtn = tr.querySelector(".btn-delete");
        deleteBtn.addEventListener("click", async (e) => {
            e.stopPropagation(); // Ngăn sự kiện click lan ra thẻ tr

            // Kiểm tra điều kiện theo đúng yêu cầu đề bài
            if (!selectedEmployeeId || selectedEmployeeId !== emp.id) {
                alert("Bạn vui lòng chọn nhân viên cần xoá");
                return;
            }

            // Thực hiện xóa nhân viên khỏi file CSV và load lại danh sách mới
            try {
                let currentList = await getEmployees();
                currentList = currentList.filter(item => item.id !== emp.id);
                await saveEmployees(currentList);

                selectedEmployeeId = null;
                clearForm();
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
                emp.id.toLowerCase().includes(keyword.toLowerCase())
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

    // 6. Nhấn button "Sửa thông tin"
    document.getElementById("btnUpdate").addEventListener("click", async () => {
        const id = document.getElementById("empId").value.trim();
        if (!id) {
            alert("Vui lòng chọn một nhân viên trên bảng để sửa thông tin!");
            return;
        }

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

        // Cập nhật dữ liệu vào file CSV
        try {
            const employees = await getEmployees();
            const index = employees.findIndex(emp => emp.id === id);

            if (index !== -1) {
                employees[index] = { id, name, phone, account, email, year };
                await saveEmployees(employees);
                alert("Cập nhật thông tin nhân viên thành công!");
                selectedEmployeeId = null;
                clearForm();
                renderTable(employees);
            }
        } catch (err) {
            CsvStore.handleError(err);
        }
    });

    // Khởi chạy khi tải xong trang.
    // Chỉ tự đọc file khi đã được cấp quyền từ trước, nếu chưa thì chờ người dùng bấm "Kết nối file CSV".
    window.addEventListener("DOMContentLoaded", async () => {
        if (await CsvStore.hasPermission()) {
            await loadData();
        } else {
            renderTable([], "Chưa kết nối file CSV");
            await updateCsvStatus();
        }
    });
}

// main.js cũng được nạp ở add.html (để dùng phần đọc/ghi CSV),
// nên chỉ gắn sự kiện trang danh sách khi đang ở index.html
if (document.getElementById("employeeTableBody")) {
    initListPage();
}