using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

internal static class RegistrationEndpoint
{
    internal const int MinimumPasswordLength = 12;

    internal sealed record Request(
        [property: Required, EmailAddress, StringLength(254)] string Email,
        [property: Required, StringLength(128, MinimumLength = MinimumPasswordLength)] string Password,
        [property: Required] RegistrationProfile Profile);

    internal static async Task<IResult> RegisterAsync(Request request, UserManager<CustomerAccount> users, AccountConfirmation confirmation)
    {
        var profile = request.Profile;
        var errors = new List<ValidationResult>();
        if (!Validator.TryValidateObject(profile, new ValidationContext(profile), errors, validateAllProperties: true))
        {
            return Results.ValidationProblem(errors
                .SelectMany(error => error.MemberNames.Select(member => (Member: member, Message: error.ErrorMessage!)))
                .GroupBy(error => error.Member)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Message).ToArray()));
        }

        var email = request.Email.Trim();
        var account = new CustomerAccount
        {
            UserName = email,
            Email = email,
            PhoneNumber = RegistrationProfile.NormalizePhone(request.Profile.PhoneNumber),
            FirstName = request.Profile.FirstName.Trim(),
            LastName = request.Profile.LastName.Trim(),
            Gender = request.Profile.Gender.Trim(),
            Age = request.Profile.Age!.Value
        };

        IdentityResult result;
        try
        {
            result = await users.CreateAsync(account, request.Password);
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqliteException
            { SqliteExtendedErrorCode: 2067 })
        {
            // The unique username index also protects simultaneous registration requests.
            return Results.NoContent();
        }

        if (result.Succeeded)
        {
            await confirmation.SendAsync(account);
            return Results.NoContent();
        }

        if (result.Errors.All(error => error.Code is "DuplicateEmail" or "DuplicateUserName"))
        {
            return Results.NoContent();
        }

        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["account"] = result.Errors.Select(error => error.Description).ToArray()
        });
    }
}
