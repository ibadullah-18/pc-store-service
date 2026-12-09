using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Repairs;

internal sealed class DeviceModelImage
{
    public required string Id { get; init; }
    public required string ImageUrl { get; init; }
}

internal static class DeviceModelImages
{
    internal sealed record Input(
        [property: Required] string Type, [property: Required, StringLength(120)] string Model,
        [property: StringLength(100)] string? Brand, [property: StringLength(2048)] string? ImageUrl);

    internal static void MapDeviceModelImages(this WebApplication app) =>
        app.MapPut("/api/admin/device-model-images", UpdateAsync)
            .RequireStaffPermission(StaffPermissions.Repairs);

    internal static string Key(string type, string? brand, string model) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new[] { type, brand?.Trim().ToUpperInvariant() ?? "", model.Trim().ToUpperInvariant() })));

    private static async Task<IResult> UpdateAsync(Input input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CustomerDeviceEndpoints.CanWrite(request) || input.Type is not ("laptop" or "desktop")
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true))
        {
            return Results.BadRequest();
        }

        var key = Key(input.Type, input.Brand, input.Model);
        if (string.IsNullOrWhiteSpace(input.ImageUrl))
        {
            await database.DeviceModelImages.Where(item => item.Id == key).ExecuteDeleteAsync(token);
            return Results.NoContent();
        }

        if (!Uri.TryCreate(input.ImageUrl.Trim(), UriKind.Absolute, out var image)
            || image.Scheme != Uri.UriSchemeHttps || image.UserInfo.Length != 0 || image.Host.Length == 0)
        {
            return Results.BadRequest();
        }

        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO DeviceModelImages (Id, ImageUrl)
            VALUES ({key}, {image.AbsoluteUri})
            ON CONFLICT (Id) DO UPDATE SET ImageUrl = excluded.ImageUrl
            """, token);
        return Results.NoContent();
    }
}
