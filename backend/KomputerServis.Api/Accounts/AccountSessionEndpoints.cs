using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Identity;

namespace KomputerServis.Api.Accounts;

internal static class AccountSessionEndpoints
{
    internal sealed record LoginRequest(
        [property: Required, EmailAddress, StringLength(254)] string Email,
        [property: Required, StringLength(128)] string Password);

    internal sealed record ConfirmationRequest(
        [property: Required, StringLength(128)] string Id,
        [property: Required, StringLength(4096)] string Token);

    internal static async Task<IResult> LoginAsync(LoginRequest request, SignInManager<CustomerAccount> signIn)
    {
        var result = await signIn.PasswordSignInAsync(
            request.Email.Trim(), request.Password, isPersistent: false, lockoutOnFailure: true);

        return result.Succeeded ? Results.NoContent() : Results.Unauthorized();
    }

    internal static async Task<IResult> ConfirmEmailAsync(
        ConfirmationRequest request, UserManager<CustomerAccount> users)
    {
        var account = await users.FindByIdAsync(request.Id);
        if (account is null)
        {
            return InvalidConfirmation();
        }

        var result = await users.ConfirmEmailAsync(account, request.Token);
        return result.Succeeded ? Results.NoContent() : InvalidConfirmation();
    }

    internal static async Task<IResult> GetProfileAsync(
        ClaimsPrincipal principal, HttpResponse response, UserManager<CustomerAccount> users)
    {
        response.Headers.CacheControl = "no-store";
        var account = await users.GetUserAsync(principal);
        return account is null
            ? Results.Unauthorized()
            : Results.Ok(new
            {
                account.Email, account.FirstName, account.LastName, account.Gender, account.Age, account.PhoneNumber
            });
    }

    internal static async Task<IResult> LogoutAsync(
        HttpRequest request, SignInManager<CustomerAccount> signIn)
    {
        // Cross-origin browser requests need CORS permission to include this header.
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        await signIn.SignOutAsync();
        return Results.NoContent();
    }

    private static IResult InvalidConfirmation() =>
        Results.BadRequest(new { message = "Təsdiq kodu etibarsızdır və ya müddəti bitib." });
}
