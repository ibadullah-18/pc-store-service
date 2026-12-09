using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace KomputerServis.Api.Accounts;

internal sealed class AccountConfirmation(
    UserManager<CustomerAccount> users,
    IEmailSender<CustomerAccount> sender,
    IOptions<AccountEmailOptions> options,
    ILogger<AccountConfirmation> logger)
{
    internal sealed record Request([property: Required, EmailAddress, StringLength(254)] string Email);

    internal static async Task<IResult> ResendAsync(Request request, UserManager<CustomerAccount> users, AccountConfirmation confirmation)
    {
        var account = await users.FindByEmailAsync(request.Email.Trim());
        if (account is { EmailConfirmed: false })
        {
            await confirmation.SendAsync(account);
        }

        return Results.NoContent();
    }

    internal async Task SendAsync(CustomerAccount account)
    {
        if (!Uri.TryCreate(options.Value.ConfirmationPage, UriKind.Absolute, out var page)
            || page.Scheme != Uri.UriSchemeHttps || page.Fragment.Length != 0)
        {
            logger.LogWarning("Account confirmation requires an HTTPS confirmation page URL.");
            return;
        }

        var token = await users.GenerateEmailConfirmationTokenAsync(account);
        var fragment = QueryHelpers.AddQueryString("", new Dictionary<string, string?>
        {
            ["id"] = account.Id,
            ["token"] = token
        });

        var link = new UriBuilder(page) { Fragment = fragment.TrimStart('?') }.Uri.AbsoluteUri;
        await sender.SendConfirmationLinkAsync(account, account.Email!, link);
    }
}
