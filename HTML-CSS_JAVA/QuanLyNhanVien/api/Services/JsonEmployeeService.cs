using System.Text;
using System.Text.Json;
using EmployeeApi.Contracts;

namespace EmployeeApi.Services;

internal sealed class JsonEmployeeService : IEmployeeService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly string _dataFilePath;
    private readonly string _seedCsvPath;
    private readonly SemaphoreSlim _fileLock = new(1, 1);

    public JsonEmployeeService(IHostEnvironment environment)
    {
        var dataDirectory = Path.Combine(environment.ContentRootPath, "data");
        Directory.CreateDirectory(dataDirectory);
        _dataFilePath = Path.Combine(dataDirectory, "employees.json");

        var parentCsvPath = Path.GetFullPath(Path.Combine(environment.ContentRootPath, "..", "data.csv"));
        var localCsvPath = Path.Combine(environment.ContentRootPath, "data.csv");
        _seedCsvPath = File.Exists(parentCsvPath) ? parentCsvPath : localCsvPath;
    }

    public async Task<IReadOnlyList<EmployeeResponse>> GetAllAsync(CancellationToken cancellationToken)
    {
        await _fileLock.WaitAsync(cancellationToken);
        try
        {
            var employees = await ReadEmployeesAsync(cancellationToken);
            return employees.Select(ToResponse).ToArray();
        }
        finally
        {
            _fileLock.Release();
        }
    }

    public async Task<EmployeeResponse?> GetByIdAsync(string id, CancellationToken cancellationToken)
    {
        await _fileLock.WaitAsync(cancellationToken);
        try
        {
            var employee = (await ReadEmployeesAsync(cancellationToken))
                .FirstOrDefault(item => item.Id.Equals(id, StringComparison.OrdinalIgnoreCase));
            return employee is null ? null : ToResponse(employee);
        }
        finally
        {
            _fileLock.Release();
        }
    }

    public async Task<EmployeeResponse?> CreateAsync(
        CreateEmployeeRequest request,
        CancellationToken cancellationToken)
    {
        await _fileLock.WaitAsync(cancellationToken);
        try
        {
            var employees = await ReadEmployeesAsync(cancellationToken);
            if (employees.Any(item => item.Id.Equals(request.Id, StringComparison.OrdinalIgnoreCase)))
            {
                return null;
            }

            var employee = new EmployeeRecord(
                request.Id.Trim(),
                request.Name.Trim(),
                request.Phone.Trim(),
                request.Account.Trim(),
                request.Email.Trim(),
                request.Year.Trim());
            employees.Add(employee);
            await WriteEmployeesAsync(employees, cancellationToken);
            return ToResponse(employee);
        }
        finally
        {
            _fileLock.Release();
        }
    }

    public async Task<EmployeeResponse?> UpdateAsync(
        string id,
        UpdateEmployeeRequest request,
        CancellationToken cancellationToken)
    {
        await _fileLock.WaitAsync(cancellationToken);
        try
        {
            var employees = await ReadEmployeesAsync(cancellationToken);
            var index = employees.FindIndex(item => item.Id.Equals(id, StringComparison.OrdinalIgnoreCase));
            if (index < 0)
            {
                return null;
            }

            var updated = employees[index] with
            {
                Name = request.Name.Trim(),
                Phone = request.Phone.Trim(),
                Account = request.Account.Trim(),
                Email = request.Email.Trim(),
                Year = request.Year.Trim()
            };
            employees[index] = updated;
            await WriteEmployeesAsync(employees, cancellationToken);
            return ToResponse(updated);
        }
        finally
        {
            _fileLock.Release();
        }
    }

    public async Task<bool> DeleteAsync(string id, CancellationToken cancellationToken)
    {
        await _fileLock.WaitAsync(cancellationToken);
        try
        {
            var employees = await ReadEmployeesAsync(cancellationToken);
            var removed = employees.RemoveAll(item =>
                item.Id.Equals(id, StringComparison.OrdinalIgnoreCase)) > 0;
            if (!removed)
            {
                return false;
            }

            await WriteEmployeesAsync(employees, cancellationToken);
            return true;
        }
        finally
        {
            _fileLock.Release();
        }
    }

    private async Task<List<EmployeeRecord>> ReadEmployeesAsync(CancellationToken cancellationToken)
    {
        if (File.Exists(_dataFilePath))
        {
            var json = await File.ReadAllTextAsync(_dataFilePath, cancellationToken);
            return JsonSerializer.Deserialize<List<EmployeeRecord>>(json, JsonOptions)
                ?? throw new InvalidDataException("Employee data file contains invalid JSON.");
        }

        if (!File.Exists(_seedCsvPath))
        {
            throw new FileNotFoundException("The employee seed CSV file was not found.", _seedCsvPath);
        }

        var csv = await File.ReadAllTextAsync(_seedCsvPath, cancellationToken);
        var employees = ParseCsv(csv);
        await WriteEmployeesAsync(employees, cancellationToken);
        return employees;
    }

    private async Task WriteEmployeesAsync(
        IReadOnlyList<EmployeeRecord> employees,
        CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(employees, JsonOptions);
        var temporaryPath = $"{_dataFilePath}.{Guid.NewGuid():N}.tmp";
        await File.WriteAllTextAsync(temporaryPath, json, cancellationToken);
        File.Move(temporaryPath, _dataFilePath, overwrite: true);
    }

    private static List<EmployeeRecord> ParseCsv(string csv)
    {
        var lines = csv.TrimStart('\uFEFF')
            .Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries);
        if (lines.Length < 2)
        {
            return [];
        }

        var employees = new List<EmployeeRecord>();
        foreach (var line in lines.Skip(1))
        {
            var columns = ParseCsvLine(line);
            if (columns.Length != 6)
            {
                throw new InvalidDataException("Each employee CSV row must contain six columns.");
            }

            employees.Add(new EmployeeRecord(
                columns[0], columns[1], columns[2], columns[3], columns[4], columns[5]));
        }

        return employees;
    }

    private static string[] ParseCsvLine(string line)
    {
        var fields = new List<string>();
        var field = new StringBuilder();
        var insideQuotes = false;

        for (var index = 0; index < line.Length; index++)
        {
            var character = line[index];
            if (character == '"')
            {
                if (insideQuotes && index + 1 < line.Length && line[index + 1] == '"')
                {
                    field.Append('"');
                    index++;
                }
                else
                {
                    insideQuotes = !insideQuotes;
                }
            }
            else if (character == ',' && !insideQuotes)
            {
                fields.Add(field.ToString().Trim());
                field.Clear();
            }
            else
            {
                field.Append(character);
            }
        }

        if (insideQuotes)
        {
            throw new InvalidDataException("Employee CSV contains an unclosed quoted field.");
        }

        fields.Add(field.ToString().Trim());
        return fields.ToArray();
    }

    private static EmployeeResponse ToResponse(EmployeeRecord employee) =>
        new(employee.Id, employee.Name, employee.Phone, employee.Account, employee.Email, employee.Year);

    private sealed record EmployeeRecord(
        string Id,
        string Name,
        string Phone,
        string Account,
        string Email,
        string Year);
}
