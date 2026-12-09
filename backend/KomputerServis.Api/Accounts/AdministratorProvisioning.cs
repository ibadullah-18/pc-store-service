using Microsoft.AspNetCore.Identity;

namespace KomputerServis.Api.Accounts;

public static class AdministratorProvisioning
{
    public const string Role = "Administrator";

    public static async Task<IdentityResult> GrantAsync(
        string email, UserManager<CustomerAccount> users, RoleManager<IdentityRole> roles)
    {
        var account = await users.FindByEmailAsync(email.Trim());
        if (account is null || !await users.IsEmailConfirmedAsync(account))
        {
            return IdentityResult.Failed(new IdentityError
            {
                Code = "UnconfirmedAccount",
                Description = "A confirmed account is required."
            });
        }

        if (!await roles.RoleExistsAsync(Role))
        {
            var created = await roles.CreateAsync(new IdentityRole(Role));
            if (!created.Succeeded && !created.Errors.All(error => error.Code == "DuplicateRoleName"))
            {
                return created;
            }
        }

        return await users.IsInRoleAsync(account, Role)
            ? IdentityResult.Success
            : await users.AddToRoleAsync(account, Role);
    }
}
