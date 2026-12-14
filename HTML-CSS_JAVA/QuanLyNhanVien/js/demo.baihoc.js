"use strict";

const employees = getEmployees();

/* ===== Ví dụ 1: Duyệt mảng và hiển thị ra #employeeTableBody ===== */
function renderEmployeeTable(list) {
    const tableBody = document.getElementById("employeeTableBody");
    if (!tableBody) return;

    const rowsHtml = list.map(function (emp, index) {
        return `
            <tr>
                <td>${index + 1}</td>
                <td>${emp.id}</td>
                <td>${emp.name}</td>
                <td>${emp.phone}</td>
                <td>${emp.account}</td>
                <td>${emp.email}</td>
                <td>${emp.year}</td>
                <td><button type="button" class="btn-select">Chọn</button></td>
            </tr>
        `;
    }).join("");

    tableBody.innerHTML = rowsHtml;
}

renderEmployeeTable(employees);

const btnSearch = document.getElementById("btnSearch");
const searchIdInput = document.getElementById("searchId");

if (btnSearch && searchIdInput) {
    btnSearch.addEventListener("click", function () {
        const keyword = searchIdInput.value.trim().toLowerCase();
        if (keyword === "") {
            renderEmployeeTable(employees);
            return;
        }

        const matchedEmployees = employees.filter(function (emp) {
            return emp.id.toLowerCase().includes(keyword);
        });

        renderEmployeeTable(matchedEmployees);
        console.log(`Số lượng nhân viên tìm thấy: ${matchedEmployees.length}`);
    });
}
const registerForm = document.getElementById("registerForm");
const message = document.getElementById("message");

const errorIds = ["errFullName", "errAccount", "errEmail", "errPhone", "errYear", "errPassword", "errConfirm"];

function clearErrors() {
    errorIds.forEach(function (id) {
        document.getElementById(id).textContent = "";
    });
    message.textContent = "";
}

function showError(id, text) {
    document.getElementById(id).textContent = text;
}

if (registerForm) {
    registerForm.addEventListener("submit", function (event) {
        event.preventDefault();
        clearErrors();

        const fullName = document.getElementById("fullName").value.trim();
        const account = document.getElementById("account").value.trim();
        const email = document.getElementById("email").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const year = document.getElementById("year").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        let isValid = true;
        const currentYear = new Date().getFullYear();

        if (fullName === "") {
            showError("errFullName", "Vui lòng nhập họ tên");
            isValid = false;
        }

        if (!/^[a-zA-Z0-9_]{3,20}$/.test(account)) {
            showError("errAccount", "Tài khoản 3-20 ký tự, chỉ gồm chữ, số, dấu _");
            isValid = false;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showError("errEmail", "Email không hợp lệ");
            isValid = false;
        }

        if (!/^0\d{9}$/.test(phone)) {
            showError("errPhone", "SĐT gồm 10 số, bắt đầu bằng số 0");
            isValid = false;
        }

        if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > currentYear) {
            showError("errYear", `Năm sinh từ 1900 đến ${currentYear}`);
            isValid = false;
        }

        if (password.length < 6) {
            showError("errPassword", "Mật khẩu tối thiểu 6 ký tự");
            isValid = false;
        }

        if (confirmPassword !== password) {
            showError("errConfirm", "Mật khẩu nhập lại không khớp");
            isValid = false;
        }

    
        if (!isValid) return;

        const isAccountExists = users.some(function (user) {
            return user.account.toLowerCase() === account.toLowerCase();
        });

        const isEmailExists = users.some(function (user) {
            return user.email.toLowerCase() === email.toLowerCase();
        });

        if (isAccountExists) {
            showError("errAccount", "Tài khoản đã tồn tại");
            isValid = false;
        }

        if (isEmailExists) {
            showError("errEmail", "Email đã được sử dụng");
            isValid = false;
        }

        if (!isValid) return;

        const newUser = {
            id: "NV" + String(users.length + 1).padStart(3, "0"),
            fullName: fullName,
            account: account,
            email: email,
            phone: phone,
            year: year,
            password: password 
        };

       
        users.push(newUser);
        saveUsers(users);

        renderUserTable(users);

        message.textContent = `Đăng ký thành công! Tổng số tài khoản: ${users.length}`;
        message.style.color = "green";
        registerForm.reset();
    });

    
    registerForm.addEventListener("reset", clearErrors);
}