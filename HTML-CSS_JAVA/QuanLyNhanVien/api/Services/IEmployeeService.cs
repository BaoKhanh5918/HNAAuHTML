using EmployeeApi.Contracts;

namespace EmployeeApi.Services;

public interface IEmployeeService
{
    Task<IReadOnlyList<EmployeeResponse>> GetAllAsync(CancellationToken cancellationToken);
    Task<EmployeeResponse?> GetByIdAsync(string id, CancellationToken cancellationToken);
    Task<EmployeeResponse?> CreateAsync(CreateEmployeeRequest request, CancellationToken cancellationToken);
    Task<EmployeeResponse?> UpdateAsync(string id, UpdateEmployeeRequest request, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(string id, CancellationToken cancellationToken);
}
