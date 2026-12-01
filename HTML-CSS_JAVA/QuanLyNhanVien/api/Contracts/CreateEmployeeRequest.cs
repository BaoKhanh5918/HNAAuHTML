using System.ComponentModel.DataAnnotations;

namespace EmployeeApi.Contracts;

/// <summary>Employee information submitted when creating an employee.</summary>
public sealed record CreateEmployeeRequest
{
    [Required, StringLength(30)]
    public required string Id { get; init; }

    [Required, StringLength(100)]
    public required string Name { get; init; }

    [Required, RegularExpression(@"^\d{10,15}$")]
    public required string Phone { get; init; }

    [Required, StringLength(50)]
    public required string Account { get; init; }

    [Required, EmailAddress, StringLength(254)]
    public required string Email { get; init; }

    [Required, RegularExpression(@"^\d{4}$")]
    public required string Year { get; init; }
}
