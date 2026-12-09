using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

internal static class GoogleAccountEndpoints
{
    private const string VerifiedEmailClaim = "komputerservis:google-email-verified";
    private const string HostedDomainClaim = "komputerservis:google-hosted-domain";
    private const string FinishPath = "/api/accounts/google/finish";

    internal static void ConfigureGoogle(this AuthenticationBuilder authentication, IConfiguration configuration)
    {
        var clientId = configuration["Authentication:Google:ClientId"];
        var clientSecret = configuration["Authentication:Google:ClientSecret"];
        if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(clientSecret))
        {
            return;
        }

        authentication.AddGoogle(options =>
        {
            options.ClientId = clientId;
            options.ClientSecret = clientSecret;
            options.SignInScheme = IdentityConstants.ExternalScheme;
            options.UsePkce = true;
            options.SaveTokens = false;
            options.ClaimActions.MapJsonKey(VerifiedEmailClaim, "verified_email", ClaimValueTypes.Boolean);
            options.ClaimActions.MapJsonKey(VerifiedEmailClaim, "email_verified", ClaimValueTypes.Boolean);
            options.ClaimActions.MapJsonKey(HostedDomainClaim, "hd");
            options.Events.OnRemoteFailure = context =>
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            };
        });
    }

    internal static void MapGoogleAccounts(this WebApplication app)
    {
        var google = app.MapGroup("/api/accounts/google").RequireRateLimiting("account-public");
        google.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        google.MapGet("/start", StartAsync);
        google.MapGet("/finish", FinishAsync);
        google.MapPost("/complete", CompleteAsync);
    }

    private static async Task<IResult> StartAsync(HttpContext context, IAuthenticationSchemeProvider schemes,
        SignInManager<CustomerAccount> signIn)
    {
        if (await schemes.GetSchemeAsync(GoogleDefaults.AuthenticationScheme) is null)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        await context.SignOutAsync(IdentityConstants.ExternalScheme);
        var properties = signIn.ConfigureExternalAuthenticationProperties(GoogleDefaults.AuthenticationScheme, FinishPath);
        return Results.Challenge(properties, [GoogleDefaults.AuthenticationScheme]);
    }

    private static async Task<IResult> FinishAsync(SignInManager<CustomerAccount> signIn, UserManager<CustomerAccount> users)
    {
        var info = await signIn.GetExternalLoginInfoAsync();
        if (info?.LoginProvider != GoogleDefaults.AuthenticationScheme || VerifiedEmail(info) is not string email)
        {
            return Results.Unauthorized();
        }

        var account = await users.FindByLoginAsync(info.LoginProvider, info.ProviderKey);
        if (account is not null)
        {
            var result = await signIn.ExternalLoginSignInAsync(info.LoginProvider, info.ProviderKey, isPersistent: false);
            return result.Succeeded ? Results.NoContent() : Results.Unauthorized();
        }

        return await users.FindByEmailAsync(email) is null
            ? Results.Ok(new { requiresProfile = true })
            : Results.Conflict();
    }

    private static async Task<IResult> CompleteAsync(RegistrationProfile profile, HttpContext context,
        SignInManager<CustomerAccount> signIn, UserManager<CustomerAccount> users,
        AccountsDbContext database, AccountConfirmation confirmation, CancellationToken cancellationToken)
    {
        if (context.Request.Headers["X-KomputerServis-Request"] != "1"
            || !Validator.TryValidateObject(profile, new ValidationContext(profile), null, true))
        {
            return Results.BadRequest();
        }

        var info = await signIn.GetExternalLoginInfoAsync();
        if (info?.LoginProvider != GoogleDefaults.AuthenticationScheme || VerifiedEmail(info) is not string email)
        {
            return Results.Unauthorized();
        }

        var account = new CustomerAccount
        {
            UserName = email, Email = email,
            EmailConfirmed = email.EndsWith("@gmail.com", StringComparison.OrdinalIgnoreCase)
                || !string.IsNullOrWhiteSpace(info.Principal.FindFirstValue(HostedDomainClaim)),
            FirstName = profile.FirstName.Trim(), LastName = profile.LastName.Trim(),
            Gender = profile.Gender.Trim(), Age = profile.Age!.Value,
            PhoneNumber = RegistrationProfile.NormalizePhone(profile.PhoneNumber)
        };

        try
        {
            await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
            if (await users.FindByLoginAsync(info.LoginProvider, info.ProviderKey) is not null
                || await users.FindByEmailAsync(email) is not null)
            {
                return Results.Conflict();
            }

            var created = await users.CreateAsync(account);
            if (!created.Succeeded)
            {
                return Results.BadRequest();
            }

            if (!(await users.AddLoginAsync(account, info)).Succeeded)
            {
                return Results.Conflict();
            }

            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqliteException
            { SqliteExtendedErrorCode: 2067 or 1555 })
        {
            return Results.Conflict();
        }

        await context.SignOutAsync(IdentityConstants.ExternalScheme);
        if (!account.EmailConfirmed)
        {
            await confirmation.SendAsync(account);
            return Results.Accepted();
        }

        await signIn.SignInAsync(account, isPersistent: false, authenticationMethod: info.LoginProvider);
        return Results.NoContent();
    }

    private static string? VerifiedEmail(ExternalLoginInfo info)
    {
        var email = info.Principal.FindFirstValue(ClaimTypes.Email);
        return email is { Length: > 0 and <= 254 } && new EmailAddressAttribute().IsValid(email)
            && info.Principal.FindAll(VerifiedEmailClaim).Any(claim => bool.TryParse(claim.Value, out var verified) && verified)
            ? email
            : null;
    }
}
