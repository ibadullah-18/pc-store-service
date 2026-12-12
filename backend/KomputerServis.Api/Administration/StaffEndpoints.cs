using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.Sqlite;

namespace KomputerServis.Api.Administration;

internal sealed class StaffAccess
{
    public required string CustomerId { get; init; }
    public required string PermissionsJson { get; set; }
}

internal static class StaffPermissions
{
    internal const string Orders = "orders";
    internal const string CashPayments = "cash-payments";
    internal const string Marketing = "marketing";
    internal const string Catalog = "catalog";
    internal const string Repairs = "repairs";
    internal const string SiteContent = "site-content";
    internal const string Dashboard = "dashboard";

    internal static readonly string[] Available = [Orders, CashPayments, Marketing, Catalog, Repairs, SiteContent, Dashboard];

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

        // Tells the admin UI which modules to show; each module still checks its own permission.
        app.MapGet("/api/admin/me", GetAccessAsync).RequireAuthorization();
    }

    private static async Task<IResult> GetAccessAsync(ClaimsPrincipal user, HttpResponse response,
        AccountsDbContext database, CancellationToken token)
    {
        response.Headers.CacheControl = "no-store";
        if (user.IsInRole(AdministratorProvisioning.Role))
        {
            return Results.Ok(new { administrator = true, permissions = StaffPermissions.Available });
        }

        var id = user.FindFirstValue(ClaimTypes.NameIdentifier);
        var access = id is null ? null
            : await database.StaffAccess.AsNoTracking().SingleOrDefaultAsync(item => item.CustomerId == id, token);
        return access is null
            ? Results.StatusCode(StatusCodes.Status403Forbidden)
            : Results.Ok(new { administrator = false, permissions = JsonSerializer.Deserialize<string[]>(access.PermissionsJson) });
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
            || input.Permissions is not { Length: > 0 } || input.Permissions.Length > StaffPermissions.Available.Length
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
        var access = await database.StaffAccess.FindAsync([account.Id], token);
        if (access is null)
        {
            database.StaffAccess.Add(new StaffAccess { CustomerId = account.Id, PermissionsJson = json });
        }
        else
        {
            access.PermissionsJson = json;
        }

        return await SaveChangesAsync(database, token);
    }

    private static async Task<IResult> RevokeAsync(string id, HttpRequest request, AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var access = await database.StaffAccess.FindAsync([id], token);
        if (access is null)
        {
            return Results.NotFound();
        }

        database.StaffAccess.Remove(access);
        return await SaveChangesAsync(database, token);
    }

    private static async Task<IResult> SaveChangesAsync(AccountsDbContext database, CancellationToken token)
    {
        try
        {
            await database.SaveChangesAsync(token);
            return Results.NoContent();
        }
        catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException
            || exception.InnerException is SqliteException { SqliteExtendedErrorCode: 1555 or 2067 })
        {
            return Results.Conflict();
        }
    }
}