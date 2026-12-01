const API_URL = "http://localhost:5101/api/employees";

let employees = [];
let selectedEmployeeId = null;
let isAddingEmployee = false;

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

async function apiRequest(path = "", options = {}) {
    const response = await fetch(`${API_URL}${path}`, options);
    if (response.status === 204) return null;

    const body = await response.json();
    if (!response.ok) {
        throw new Error(body.detail || body.title || `Lỗi máy chủ (${response.status})`);
    }

    return body;
}

async function loadEmployees() {
    return apiRequest();
}

function showApiError(error) {
    const message = error instanceof Error ? error.message : "Không thể kết nối máy chủ.";
    console.error("Yêu cầu API thất bại:", error);
    alert(message);
}

function renderTable(visibleEmployees) {
    const tbody = document.getElementById("tableBody");
    tbody.innerHTML = "";

    if (visibleEmployees.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8">Không có dữ liệu nhân viên</td></tr>`;
        return;
    }

    visibleEmployees.forEach((employee, index) => {
        const row = document.createElement("tr");
        if (employee.id === selectedEmployeeId) {
            row.classList.add("selected-row");
        }

        const badgeClass = parseInt(employee.year, 10) >= 1996 ? "badge-orange" : "badge-green";
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${escapeHTML(employee.id)}</td>
            <td>${escapeHTML(employee.name)}</td>
            <td>${escapeHTML(employee.phone)}</td>
            <td>${escapeHTML(employee.account)}</td>
            <td>${escapeHTML(employee.email)}</td>
            <td><span class="badge-year ${badgeClass}">${escapeHTML(employee.year)}</span></td>
            <td>
                <button type="button" class="btn-delete" title="Xóa nhân viên" data-id="${escapeHTML(employee.id)}">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                </button>
            </td>
        `;

        row.addEventListener("click", event => {
            if (event.target.closest(".btn-delete")) return;
            if (isAddingEmployee) cancelAddingEmployee();

            selectedEmployeeId = employee.id;
            fillForm(employee);
            renderTable(visibleEmployees);
        });

        row.querySelector(".btn-delete").addEventListener("click", async event => {
            event.stopPropagation();
            if (!selectedEmployeeId || selectedEmployeeId !== employee.id) {
                alert("Bạn vui lòng chọn nhân viên cần xoá");
                return;
            }

            try {
                await apiRequest(`/${encodeURIComponent(employee.id)}`, { method: "DELETE" });
                employees = employees.filter(item => item.id !== employee.id);
                selectedEmployeeId = null;
                clearForm();
                renderTable(employees);
            } catch (error) {
                showApiError(error);
            }
        });

        tbody.appendChild(row);
    });
}

function fillForm(employee) {
    document.getElementById("maNV").value = employee.id;
    document.getElementById("hoTen").value = employee.name;
    document.getElementById("soDienThoai").value = employee.phone;
    document.getElementById("taiKhoan").value = employee.account;
    document.getElementById("email").value = employee.email;
    document.getElementById("namSinh").value = employee.year;
}

function clearForm() {
    document.getElementById("maNV").value = "";
    document.getElementById("hoTen").value = "";
    document.getElementById("soDienThoai").value = "";
    document.getElementById("taiKhoan").value = "";
    document.getElementById("email").value = "";
    document.getElementById("namSinh").value = "";
}

function setAddingMode(enabled) {
    isAddingEmployee = enabled;
    document.getElementById("maNV").disabled = !enabled;
    document.getElementById("btnSaveNew").hidden = !enabled;
    document.getElementById("btnCancelNew").hidden = !enabled;
    document.getElementById("btnAdd").disabled = enabled;
    document.getElementById("btnEdit").disabled = enabled;
}

function cancelAddingEmployee() {
    setAddingMode(false);
    selectedEmployeeId = null;
    clearForm();
}

function readForm() {
    return {
        id: document.getElementById("maNV").value.trim(),
        name: document.getElementById("hoTen").value.trim(),
        phone: document.getElementById("soDienThoai").value.trim(),
        account: document.getElementById("taiKhoan").value.trim(),
        email: document.getElementById("email").value.trim(),
        year: document.getElementById("namSinh").value.trim()
    };
}

function validateEmployee(employee) {
    if (!employee.id || !employee.name || !employee.phone ||
        !employee.account || !employee.email || !employee.year) {
        alert("Vui lòng nhập đầy đủ thông tin");
        return false;
    }
    if (!/^\d{10,}$/.test(employee.phone)) {
        alert("Số điện thoại phải có ít nhất 10 chữ số");
        return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(employee.email)) {
        alert("Email không đúng định dạng");
        return false;
    }
    return true;
}

document.getElementById("btnSearch").addEventListener("click", () => {
    const keyword = document.getElementById("inputSearch").value.trim().toLowerCase();
    if (!keyword) {
        renderTable(employees);
        return;
    }

    renderTable(employees.filter(employee =>
        employee.id.toLowerCase().includes(keyword)
    ));
});

document.getElementById("btnAdd").addEventListener("click", () => {
    selectedEmployeeId = null;
    clearForm();
    setAddingMode(true);
});

document.getElementById("btnSaveNew").addEventListener("click", async () => {
    const employee = readForm();
    if (!validateEmployee(employee)) return;

    try {
        const created = await apiRequest("", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(employee)
        });
        employees.push(created);
        setAddingMode(false);
        clearForm();
        renderTable(employees);
        alert("Đã thêm nhân viên và lưu thành công.");
    } catch (error) {
        showApiError(error);
    }
});

document.getElementById("btnCancelNew").addEventListener("click", () => {
    cancelAddingEmployee();
});

document.getElementById("btnEdit").addEventListener("click", async () => {
    const employee = readForm();
    if (!selectedEmployeeId) {
        alert("Vui lòng chọn một nhân viên trên bảng để sửa thông tin!");
        return;
    }
    if (!validateEmployee(employee)) return;

    const index = employees.findIndex(item => item.id === selectedEmployeeId);
    if (index === -1) return;

    const { id, ...updatedFields } = employee;
    try {
        employees[index] = await apiRequest(`/${encodeURIComponent(id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatedFields)
        });
        selectedEmployeeId = null;
        clearForm();
        renderTable(employees);
        alert("Đã cập nhật và lưu thành công.");
    } catch (error) {
        showApiError(error);
    }
});

window.addEventListener("DOMContentLoaded", async () => {
    const tbody = document.getElementById("tableBody");
    try {
        employees = await loadEmployees();
        renderTable(employees);
    } catch (error) {
        console.error("Không thể tải danh sách nhân viên:", error);
        tbody.innerHTML = `<tr><td colspan="8">Không kết nối được API. Hãy chạy backend bằng dotnet run trong thư mục api.</td></tr>`;
    }
});
