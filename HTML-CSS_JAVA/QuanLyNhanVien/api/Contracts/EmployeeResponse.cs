namespace EmployeeApi.Contracts;

/// <summary>Employee information returned by the API.</summary>
public sealed record EmployeeResponse(
    string Id,
    string Name,
    string Phone,
    string Account,
    string Email,
    string Year);
