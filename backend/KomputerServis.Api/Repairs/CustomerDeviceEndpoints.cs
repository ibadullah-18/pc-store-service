using System.Security.Claims;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Repairs;

internal static class CustomerDeviceEndpoints
{
    internal static void MapCustomerDevices(this WebApplication app)
    {
        var devices = app.MapGroup("/api/accounts/devices").RequireAuthorization();
        devices.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        devices.MapGet("", ListAsync);
        devices.MapGet("/{id:guid}", GetAsync);
        devices.MapPost("", CreateAsync);
        devices.MapPut("/{id:guid}", ReplaceAsync);
        devices.MapDelete("/{id:guid}", DeleteAsync);
    }

    private static async Task<IResult> ListAsync(ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        var devices = await Owned(database, user).OrderByDescending(device => device.CreatedUtc)
            .ThenBy(device => device.Id).ToListAsync(token);
        var profiles = devices.Select(device => new { Device = device, Details = DeviceDetails.FromSnapshot(device.Details) }).ToArray();
        var keys = profiles.Select(profile => ModelKey(profile.Details)).Distinct().ToArray();
        var images = await database.DeviceModelImages.AsNoTracking().Where(item => keys.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, item => item.ImageUrl, token);
        return Results.Ok(profiles.Select(profile =>
            View(profile.Device, profile.Details, images.GetValueOrDefault(ModelKey(profile.Details)))));
    }

    private static async Task<IResult> GetAsync(Guid id, ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        var device = await Owned(database, user).SingleOrDefaultAsync(device => device.Id == id, token);
        return device is null ? Results.NotFound() : Results.Ok(await ViewAsync(device, database, token));
    }

    private static async Task<IResult> CreateAsync(DeviceDetails input, HttpRequest request, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !input.IsValid())
        {
            return Results.BadRequest();
        }

        var device = new CustomerDevice { CustomerId = CustomerId(user), Details = input.AsSnapshot() };
        database.CustomerDevices.Add(device);
        await database.SaveChangesAsync(token);
        return Results.Created($"/api/accounts/devices/{device.Id}", await ViewAsync(device, database, token));
    }

    private static async Task<IResult> ReplaceAsync(Guid id, DeviceDetails input, HttpRequest request,
        ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !input.IsValid())
        {
            return Results.BadRequest();
        }

        var snapshot = input.AsSnapshot();
        var updated = await Owned(database, user).Where(device => device.Id == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(device => device.Details, snapshot), token);
        return updated == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> DeleteAsync(Guid id, HttpRequest request, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request))
        {
            return Results.BadRequest();
        }

        var deleted = await Owned(database, user).Where(device => device.Id == id).ExecuteDeleteAsync(token);
        return deleted == 0 ? Results.NotFound() : Results.NoContent();
    }

    internal static bool CanWrite(HttpRequest request) => request.Headers["X-KomputerServis-Request"] == "1";

    internal static string CustomerId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    internal static IQueryable<CustomerDevice> Owned(AccountsDbContext database, ClaimsPrincipal user) =>
        database.CustomerDevices.AsNoTracking().Where(device => device.CustomerId == CustomerId(user));

    private static async Task<object> ViewAsync(CustomerDevice device, AccountsDbContext database, CancellationToken token)
    {
        var details = DeviceDetails.FromSnapshot(device.Details);
        var key = ModelKey(details);
        var image = await database.DeviceModelImages.AsNoTracking().Where(item => item.Id == key)
            .Select(item => item.ImageUrl).SingleOrDefaultAsync(token);
        return View(device, details, image);
    }

    private static string ModelKey(DeviceDetails details) =>
        DeviceModelImages.Key(details.Type, details.Brand, details.Model);

    private static object View(CustomerDevice device, DeviceDetails details, string? imageUrl) =>
        new { device.Id, device.CreatedUtc, Details = details, ImageUrl = imageUrl };
}
