// =====================================================================
// TRANG THÊM MỚI NHÂN VIÊN (add.html)
// Dùng lại CsvStore, getEmployees, saveEmployees, tryApi từ main.js.
// Bọc trong IIFE để biến không trùng tên với main.js.
// =====================================================================
(() => {
    const inputMaNV = document.getElementById("maNV");
    const inputHoTen = document.getElementById("hoTen");
    const inputSdt = document.getElementById("soDienThoai");
    const inputTk = document.getElementById("taiKhoan");
    const inputEmail = document.getElementById("email");
    const inputNam = document.getElementById("namSinh");
    const requiredInputs = [inputMaNV, inputHoTen, inputSdt, inputTk, inputEmail, inputNam];
    let hasAttemptedSave = false;

    function updateRequiredFieldErrors() {
        requiredInputs.forEach(input => {
            const isMissing = !input.value.trim();
            input.classList.toggle("is-invalid", isMissing);
            if (isMissing) {
                input.setAttribute("aria-invalid", "true");
            } else {
                input.removeAttribute("aria-invalid");
            }
        });
    }

    requiredInputs.forEach(input => {
        input.addEventListener("input", () => {
            if (hasAttemptedSave) {
                updateRequiredFieldErrors();
            }
        });
    });

    // Làm trống các ô nhập
    function resetForm() {
        requiredInputs.forEach(input => {
            input.value = "";
            input.classList.remove("is-invalid");
            input.removeAttribute("aria-invalid");
        });
        hasAttemptedSave = false;
        inputMaNV.focus();
    }

    // Nhấn "Lưu thông tin"
    document.getElementById("btnSave").addEventListener("click", async () => {
        const id = inputMaNV.value.trim();
        const name = inputHoTen.value.trim();
        const phone = inputSdt.value.trim();
        const account = inputTk.value.trim();
        const email = inputEmail.value.trim();
        const year = inputNam.value.trim();

        // 1. Bắt buộc nhập đầy đủ
        hasAttemptedSave = true;
        updateRequiredFieldErrors();
        if (requiredInputs.some(input => !input.value.trim())) {
            alert("Vui lòng nhập đầy đủ thông tin");
            return;
        }

        // 2. Số điện thoại: là số, độ dài >= 10
        if (phone.length < 10 || isNaN(phone)) {
            alert("Số điện thoại phải là số và có độ dài lớn hơn hoặc bằng 10");
            inputSdt.focus();
            return;
        }

        // 3. Email đúng định dạng
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            alert("Email không đúng định dạng");
            inputEmail.focus();
            return;
        }

        try {
            // Chưa kết nối file CSV (và không có API) thì xin chọn file trước,
            // để kiểm tra trùng mã trên đúng file đang dùng
            if (!(await tryApi()) && !(await CsvStore.hasPermission())) {
                await CsvStore.connect();
            }

            const employees = await getEmployees();

            // 4. Mã nhân viên không được trùng
            const isDuplicate = employees.some(
                emp => String(emp.id).toLowerCase() === id.toLowerCase()
            );
            if (isDuplicate) {
                alert("Mã nhân viên đã tồn tại");
                inputMaNV.focus();
                return;
            }

            // 5. Lưu thành công -> ghi vào file CSV, làm trống các ô nhập
            employees.push({ id, name, phone, account, email, year });
            await saveEmployees(employees);

            alert("Lưu thông tin thành công!");
            resetForm();
        } catch (err) {
            CsvStore.handleError(err);
        }
    });

    // Nhấn "Huỷ" -> quay lại trang danh sách
    document.getElementById("btnCancel").addEventListener("click", () => {
        window.location.href = "index.html";
    });
})();