using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Administration;

internal sealed class StaffAccess
{
    public required string CustomerId { get; init; }
    public required string PermissionsJson { get; init; }
}

internal static class StaffPermissions
{
    internal const string Orders = "orders";
    internal const string Marketing = "marketing";
    internal const string Catalog = "catalog";
    internal const string Repairs = "repairs";
    internal const string SiteContent = "site-content";
    internal const string Dashboard = "dashboard";

    internal static readonly string[] Available = [Orders, Marketing, Catalog, Repairs, SiteContent, Dashboard];

    internal static T RequireStaffPermission<T>(this T endpoint, string permission) where T : IEndpointConventionBuilder =>
        endpoint.RequireAuthorization(policy => policy.RequireAuthenticatedUser().RequireAssertion(async context =>
        {
            if (context.User.IsInRole(AdministratorProvisioning.Role))
            {
                return true;
            }

            if (context.Resource is not HttpContext http || context.User.FindFirstValue(ClaimTypes.NameIdentifier) is not string id)
            {
                return false;
            }

            var database = http.RequestServices.GetRequiredService<AccountsDbContext>();
            var access = await database.StaffAccess.AsNoTracking().SingleOrDefaultAsync(item => item.CustomerId == id, http.RequestAborted);
            return access is not null && JsonSerializer.Deserialize<string[]>(access.PermissionsJson)!.Contains(permission);
        }));
}

internal static class StaffEndpoints
{
    internal sealed record Update(
        [property: Required, EmailAddress, StringLength(254)] string Email, string[] Permissions);

    internal static void MapStaff(this WebApplication app)
    {
        var staff = app.MapGroup("/api/admin/staff")
            .RequireAuthorization(policy => policy.RequireRole(AdministratorProvisioning.Role));
        staff.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        staff.MapGet("", ListAsync);
        staff.MapPut("", SaveAsync);
        staff.MapDelete("/{id}", RevokeAsync);
    }

    private static async Task<IResult> ListAsync(AccountsDbContext database, CancellationToken token)
    {
        var entries = await (from grant in database.StaffAccess.AsNoTracking()
                             join account in database.Users.AsNoTracking() on grant.CustomerId equals account.Id
                             orderby account.Email, account.Id
                             select new { account.Id, account.Email, account.FirstName, account.LastName, grant.PermissionsJson })
            .Take(100).ToListAsync(token);

        return Results.Ok(new
        {
            availablePermissions = StaffPermissions.Available,
            items = entries.Select(item => new
            {
                item.Id, item.Email, item.FirstName, item.LastName,
                permissions = JsonSerializer.Deserialize<string[]>(item.PermissionsJson)
            })
        });
    }

    private static async Task<IResult> SaveAsync(Update input, HttpRequest request, UserManager<CustomerAccount> users,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1"
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true)
            || input.Permissions is not { Length: > 0 and <= 6 }
            || input.Permissions.Any(permission => !StaffPermissions.Available.Contains(permission)))
        {
            return Results.BadRequest();
        }

        var account = await users.FindByEmailAsync(input.Email.Trim());
        if (account is not { EmailConfirmed: true })
        {
            return Results.NotFound();
        }

        if (await users.IsInRoleAsync(account, AdministratorProvisioning.Role))
        {
            return Results.Conflict();
        }

        var json = JsonSerializer.Serialize(input.Permissions.Distinct().Order());
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO StaffAccess (CustomerId, PermissionsJson)
            VALUES ({account.Id}, {json})
            ON CONFLICT (CustomerId) DO UPDATE SET PermissionsJson = excluded.PermissionsJson
            """, token);
        return Results.NoContent();
    }

    private static async Task<IResult> RevokeAsync(string id, HttpRequest request, AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var deleted = await database.StaffAccess.Where(item => item.CustomerId == id).ExecuteDeleteAsync(token);
        return deleted == 0 ? Results.NotFound() : Results.NoContent();
    }
}
