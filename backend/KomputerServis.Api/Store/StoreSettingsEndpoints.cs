using System.ComponentModel.DataAnnotations;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace KomputerServis.Api.Store;

internal static class StoreSettingsEndpoints
{
    internal sealed record UpdateRequest(
        [property: Required, StringLength(120)] string StoreName,
        [property: StringLength(2048)] string? LogoUrl,
        [property: StringLength(2048)] string? FaviconUrl,
        [property: StringLength(40)] string? WhatsAppNumber);

    internal static async Task<StoreSettings> GetAsync(
        AccountsDbContext database, IOptionsMonitor<StoreSettings> defaults, CancellationToken cancellationToken)
    {
        return await database.StoreBranding.AsNoTracking()
            .Where(branding => branding.Id == StoreBranding.SingletonId)
            .Select(branding => new StoreSettings
            {
                StoreName = branding.StoreName,
                LogoUrl = branding.LogoUrl,
                FaviconUrl = branding.FaviconUrl,
                WhatsAppNumber = branding.WhatsAppNumber
            })
            .SingleOrDefaultAsync(cancellationToken) ?? defaults.CurrentValue;
    }

    internal static async Task<IResult> UpdateAsync(UpdateRequest update, HttpRequest request,
        AccountsDbContext database, CancellationToken cancellationToken)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var errors = new Dictionary<string, string[]>();
        var logoUrl = ValidateImageUrl(update.LogoUrl, nameof(update.LogoUrl), errors);
        var faviconUrl = ValidateImageUrl(update.FaviconUrl, nameof(update.FaviconUrl), errors);
        var whatsAppNumber = RegistrationProfile.NormalizePhone(update.WhatsAppNumber);
        if (!string.IsNullOrWhiteSpace(update.WhatsAppNumber) && whatsAppNumber is null)
        {
            errors[nameof(update.WhatsAppNumber)] = ["WhatsApp nömrəsinin formatı düzgün deyil."];
        }

        if (errors.Count != 0)
        {
            return Results.ValidationProblem(errors);
        }

        // A single statement keeps the first write and concurrent replacements atomic.
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO StoreBranding (Id, StoreName, LogoUrl, FaviconUrl, WhatsAppNumber)
            VALUES ({StoreBranding.SingletonId}, {update.StoreName.Trim()}, {logoUrl}, {faviconUrl}, {whatsAppNumber})
            ON CONFLICT (Id) DO UPDATE SET
                StoreName = excluded.StoreName,
                LogoUrl = excluded.LogoUrl,
                FaviconUrl = excluded.FaviconUrl,
                WhatsAppNumber = excluded.WhatsAppNumber
            """, cancellationToken);

        return Results.NoContent();
    }

    private static string? ValidateImageUrl(string? value, string field, Dictionary<string, string[]> errors)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        if (!Uri.TryCreate(value.Trim(), UriKind.Absolute, out var url)
            || url.Scheme != Uri.UriSchemeHttps || url.UserInfo.Length != 0 || url.Host.Length == 0)
        {
            errors[field] = ["Şəkil üçün etibarlı HTTPS ünvanı daxil edin."];
            return null;
        }

        return url.AbsoluteUri;
    }
}
