using System.ComponentModel.DataAnnotations;

namespace EmployeeApi.Contracts;

/// <summary>Employee fields submitted when updating an existing employee.</summary>
public sealed record UpdateEmployeeRequest
{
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
