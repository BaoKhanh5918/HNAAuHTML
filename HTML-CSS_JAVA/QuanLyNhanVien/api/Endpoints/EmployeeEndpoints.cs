using EmployeeApi.Contracts;
using EmployeeApi.Services;
using Microsoft.AspNetCore.Http.HttpResults;

namespace EmployeeApi.Endpoints;

public static class EmployeeEndpoints
{
    public static IEndpointRouteBuilder MapEmployeeEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/employees").WithTags("Employees");

        group.MapGet("/", async (IEmployeeService service, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAllAsync(cancellationToken)))
            .WithName("GetEmployees")
            .WithSummary("Get all employees")
            .WithDescription("Returns all employees stored by the API.");

        group.MapGet("/{id}", async Task<Results<Ok<EmployeeResponse>, NotFound>> (
                string id,
                IEmployeeService service,
                CancellationToken cancellationToken) =>
            {
                var employee = await service.GetByIdAsync(id, cancellationToken);
                return employee is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(employee);
            })
            .WithName("GetEmployeeById")
            .WithSummary("Get an employee by ID")
            .WithDescription("Returns one employee matching the supplied ID.")
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPost("/", async Task<Results<Created<EmployeeResponse>, Conflict>> (
                CreateEmployeeRequest request,
                IEmployeeService service,
                CancellationToken cancellationToken) =>
            {
                var employee = await service.CreateAsync(request, cancellationToken);
                return employee is null
                    ? TypedResults.Conflict()
                    : TypedResults.Created($"/api/employees/{Uri.EscapeDataString(employee.Id)}", employee);
            })
            .WithName("CreateEmployee")
            .WithSummary("Create an employee")
            .WithDescription("Creates an employee if its ID is not already in use.")
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPut("/{id}", async Task<Results<Ok<EmployeeResponse>, NotFound>> (
                string id,
                UpdateEmployeeRequest request,
                IEmployeeService service,
                CancellationToken cancellationToken) =>
            {
                var employee = await service.UpdateAsync(id, request, cancellationToken);
                return employee is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(employee);
            })
            .WithName("UpdateEmployee")
            .WithSummary("Update an employee")
            .WithDescription("Updates the employee fields for the supplied ID.")
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapDelete("/{id}", async Task<Results<NoContent, NotFound>> (
                string id,
                IEmployeeService service,
                CancellationToken cancellationToken) =>
            {
                var deleted = await service.DeleteAsync(id, cancellationToken);
                return deleted ? TypedResults.NoContent() : TypedResults.NotFound();
            })
            .WithName("DeleteEmployee")
            .WithSummary("Delete an employee")
            .WithDescription("Deletes the employee matching the supplied ID.")
            .ProducesProblem(StatusCodes.Status404NotFound);

        return endpoints;
    }
}
