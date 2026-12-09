using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace KomputerServis.Api.Accounts;

internal static class PasswordRecoveryEndpoints
{
    internal sealed record Request([property: Required, EmailAddress, StringLength(254)] string Email);

    internal sealed record Reset(
        [property: Required, StringLength(128)] string Id,
        [property: Required, StringLength(4096)] string Token,
        [property: Required, StringLength(128, MinimumLength = RegistrationEndpoint.MinimumPasswordLength)] string Password);

    internal static void MapPasswordRecovery(this WebApplication app)
    {
        app.MapPost("/api/accounts/forgot-password", RequestAsync).RequireRateLimiting("account-public");
        app.MapPost("/api/accounts/reset-password", ResetAsync).RequireRateLimiting("account-public");
    }

    private static async Task<IResult> RequestAsync(Request request, UserManager<CustomerAccount> users,
        IEmailSender<CustomerAccount> sender, IOptions<AccountEmailOptions> options, ILoggerFactory loggerFactory)
    {
        if (!Validator.TryValidateObject(request, new ValidationContext(request), null, true))
        {
            return Results.BadRequest();
        }

        if (!Uri.TryCreate(options.Value.PasswordResetPage, UriKind.Absolute, out var page)
            || page.Scheme != Uri.UriSchemeHttps || page.Fragment.Length != 0 || page.UserInfo.Length != 0)
        {
            loggerFactory.CreateLogger("PasswordRecovery").LogWarning("Password recovery requires an HTTPS page URL.");
            return Results.NoContent();
        }

        var account = await users.FindByEmailAsync(request.Email.Trim());
        if (account is { EmailConfirmed: true } && await users.HasPasswordAsync(account))
        {
            var token = await users.GeneratePasswordResetTokenAsync(account);
            var fragment = QueryHelpers.AddQueryString("", new Dictionary<string, string?>
            {
                ["id"] = account.Id,
                ["token"] = token
            });
            var link = new UriBuilder(page) { Fragment = fragment.TrimStart('?') }.Uri.AbsoluteUri;
            await sender.SendPasswordResetLinkAsync(account, account.Email!, link);
        }

        return Results.NoContent();
    }

    private static async Task<IResult> ResetAsync(Reset request, UserManager<CustomerAccount> users)
    {
        if (!Validator.TryValidateObject(request, new ValidationContext(request), null, true))
        {
            return Results.BadRequest();
        }

        var account = await users.FindByIdAsync(request.Id);
        if (account is not { EmailConfirmed: true } || !await users.HasPasswordAsync(account))
        {
            return Results.BadRequest();
        }

        var result = await users.ResetPasswordAsync(account, request.Token, request.Password);
        return result.Succeeded ? Results.NoContent() : Results.BadRequest();
    }
}
